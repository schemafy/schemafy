import { useEffect, useMemo } from 'react';
import { observable, reaction, runInAction } from 'mobx';
import { toast } from 'sonner';
import { getErrorMessage } from '@/lib/api/error-messages';
import type {
  CanvasEditLockAction,
  ReceiveCanvasEditLock,
} from '@/features/collaboration/api';
import { collaborationStore as collaboration } from '@/store/collaboration.store';
import type { Point } from '../types';
import type { CanvasDrag, CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { useChangeTableExtra } from './useTableMutations';
import { useUpdateAffectedTables } from './useErdCache';

const TARGET = 'TABLE_POSITION';
const RELEASE_TIMEOUT_MS = 1_000;
const ACQUIRE_TIMEOUT_MS = 1_000;
const RENEW_INTERVAL_MS = 4_000;
const PREVIEW_INTERVAL_MS = 50;

type TableDrag = CanvasDrag & {
  schemaId: string;
  tableId: string;
  lastDrop?: Point;
  position: Point;
  dragging: boolean;
  ownerSessionId?: string;
  timeout?: number;
  renewal?: number;
  lastPreview?: number;
};

export const useTableDrag = (
  schemaId: string,
  moveQueue: CanvasMoveQueue,
  restorePosition: (schemaId: string, tableId: string) => void,
) => {
  const { mutateAsync: save } = useChangeTableExtra();
  const updateAffectedTables = useUpdateAffectedTables();

  const controller = useMemo(
    () =>
      createTableDragController(
        moveQueue,
        ({ schemaId, tableId }, position) =>
          save({ schemaId, tableId, data: { extra: { position } } }),
        ({ schemaId, tableId }) => {
          restorePosition(schemaId, tableId);
          return updateAffectedTables(schemaId, [tableId], {
            mode: 'recovery',
          });
        },
      ),
    [moveQueue, save, restorePosition, updateAffectedTables],
  );

  useEffect(() => controller.subscribe(), [controller]);
  useEffect(() => {
    controller.cancelUnfinishedDrags(schemaId);
  }, [controller, schemaId]);

  return useMemo(
    () => ({
      ...controller.handlers,
      start: (tableId: string, position: Point) =>
        controller.start(schemaId, tableId, position),
    }),
    [controller, schemaId],
  );
};

function createTableDragController(
  moveQueue: CanvasMoveQueue,
  save: (drag: TableDrag, position: Point) => Promise<unknown>,
  recover: (drag: TableDrag) => Promise<void>,
) {
  const active = observable.map<string, TableDrag>(undefined, { deep: false });
  const recovering = observable.set<TableDrag>([], { deep: false });
  const pendingReleases = new Map<string, number>();

  function sendLock(
    action: CanvasEditLockAction,
    { schemaId, tableId }: TableDrag,
  ) {
    return collaboration.sendCanvasEditLock(action, TARGET, schemaId, tableId);
  }

  function start(schemaId: string, tableId: string, position: Point) {
    const current = active.get(tableId);
    if (current) {
      current.dragging = true;
      current.position = position;
      return;
    }
    const drag: TableDrag = {
      schemaId,
      tableId,
      position,
      dragging: true,
      lock: 'pending',
    };
    runInAction(() => active.set(tableId, drag));
    if (!pendingReleases.has(tableId)) acquire(drag);
  }

  function acquire(drag: TableDrag) {
    if (!sendLock('ACQUIRE', drag)) {
      fallback(drag);
      return;
    }
    drag.timeout = window.setTimeout(() => fallback(drag), ACQUIRE_TIMEOUT_MS);
  }

  function move(tableId: string, position: Point) {
    const drag = active.get(tableId);
    if (!drag?.dragging) return;
    drag.position = position;
    if (
      drag.lastPreview === undefined ||
      Date.now() - drag.lastPreview >= PREVIEW_INTERVAL_MS
    ) {
      preview(drag);
    }
  }

  function stop(tableId: string, position: Point) {
    const drag = active.get(tableId);
    if (!drag?.dragging) return;
    const finalPosition = { ...position };
    drag.lastDrop = finalPosition;
    drag.position = finalPosition;
    drag.dragging = false;
    preview(drag);
    moveQueue.enqueue(drag, () => saveMove(drag, finalPosition));
  }

  function preview(drag: TableDrag) {
    if (drag.lock !== 'held') return;
    drag.lastPreview = Date.now();
    collaboration.sendTablePositionPreview(
      drag.schemaId,
      drag.tableId,
      drag.position,
    );
  }

  async function saveMove(drag: TableDrag, position: Point) {
    try {
      await save(drag, position);
    } catch {
      if (active.get(drag.tableId) === drag) cancel(drag);
      return;
    }
    if (active.get(drag.tableId) !== drag) return;
    if (!hasMoreMoves(drag)) release(drag);
  }

  function hasMoreMoves(drag: TableDrag) {
    return drag.dragging || moveQueue.hasPending(drag);
  }

  function cancel(drag: TableDrag) {
    release(drag);
    void recoverPosition(drag);
    void moveQueue.flush();
  }

  async function recoverPosition(drag: TableDrag) {
    runInAction(() => recovering.add(drag));
    try {
      await recover(drag);
    } finally {
      runInAction(() => recovering.delete(drag));
    }
  }

  function release(drag: TableDrag) {
    clearTimers(drag);
    moveQueue.discard(drag);
    runInAction(() => active.delete(drag.tableId));
    if (drag.ownerSessionId !== collaboration.sessionId) return;
    if (drag.lastPreview !== undefined) {
      collaboration.sendTablePositionPreview(drag.schemaId, drag.tableId, null);
    }
    requestRelease(drag.tableId, drag.schemaId);
  }

  function requestRelease(tableId: string, lockSchemaId: string) {
    if (pendingReleases.has(tableId)) return;
    const sent = collaboration.sendCanvasEditLock(
      'RELEASE',
      TARGET,
      lockSchemaId,
      tableId,
    );
    if (!sent) return;

    const timer = window.setTimeout(
      () => finishRelease(tableId),
      RELEASE_TIMEOUT_MS,
    );
    pendingReleases.set(tableId, timer);
  }

  function finishRelease(tableId: string) {
    window.clearTimeout(pendingReleases.get(tableId));
    pendingReleases.delete(tableId);
    const drag = active.get(tableId);
    if (drag) acquire(drag);
  }

  function clearPendingReleases() {
    pendingReleases.forEach((timer) => window.clearTimeout(timer));
    pendingReleases.clear();
  }

  function clearTimers(drag: TableDrag) {
    window.clearTimeout(drag.timeout);
    window.clearInterval(drag.renewal);
  }

  function fallback(drag: TableDrag) {
    clearTimers(drag);
    drag.lock = 'fallback';
    void moveQueue.flush();
  }

  function approve(drag: TableDrag, ownerSessionId: string) {
    drag.ownerSessionId = ownerSessionId;
    if (drag.lock !== 'pending') return;
    window.clearTimeout(drag.timeout);
    drag.lock = 'held';
    drag.renewal = window.setInterval(() => {
      if (!sendLock('RENEW', drag)) fallback(drag);
    }, RENEW_INTERVAL_MS);
    preview(drag);
    void moveQueue.flush();
  }

  function handleLockResult(message: ReceiveCanvasEditLock) {
    if (message.target !== TARGET) return;
    const { resourceId, state, ownerSessionId } = message;
    if (pendingReleases.has(resourceId)) {
      if (
        state === 'RELEASED' ||
        state === 'REJECTED' ||
        state === 'UNAVAILABLE'
      ) {
        finishRelease(resourceId);
      }
      return;
    }
    const drag = active.get(resourceId);
    if (state === 'ACQUIRED' || state === 'RENEWED') {
      if (!ownerSessionId || ownerSessionId !== collaboration.sessionId) return;
      if (drag) return approve(drag, ownerSessionId);
      requestRelease(resourceId, message.schemaId);
      return;
    }
    if (!drag) return;
    if (state === 'UNAVAILABLE') return fallback(drag);
    if (state !== 'REJECTED') return;

    drag.ownerSessionId = undefined;
    if (moveQueue.isSaving(drag) && !hasMoreMoves(drag)) return fallback(drag);
    cancel(drag);
    const code = ownerSessionId
      ? 'CANVAS_EDIT_LOCK_REJECTED'
      : 'CANVAS_EDIT_LOCK_NOT_OWNER';
    toast.error(getErrorMessage(code).message);
  }

  function cancelUnfinishedDrags(selectedSchemaId: string) {
    active.forEach((drag) => {
      if (!drag.dragging || drag.schemaId === selectedSchemaId) return;
      const saving = moveQueue.isSaving(drag) || moveQueue.hasPending(drag);
      if (!saving || !drag.lastDrop) {
        release(drag);
        return;
      }
      drag.dragging = false;
      drag.position = drag.lastDrop;
      preview(drag);
    });
  }

  function subscribe() {
    const unsubscribe = collaboration.onCanvasEditLockResult(handleLockResult);
    const stopWatching = reaction(
      () => collaboration.sessionId,
      (sessionId) => {
        clearPendingReleases();
        if (!sessionId && collaboration.projectId) active.forEach(fallback);
      },
    );
    return () => {
      unsubscribe();
      stopWatching();
      active.forEach(release);
      clearPendingReleases();
    };
  }

  return {
    subscribe,
    cancelUnfinishedDrags,
    start,
    handlers: {
      move,
      stop,
      hasActiveMoves: () => active.size > 0 || recovering.size > 0,
      position: (id: string) => active.get(id)?.position,
      isDragging: (id: string) => active.get(id)?.dragging ?? false,
    },
  };
}
