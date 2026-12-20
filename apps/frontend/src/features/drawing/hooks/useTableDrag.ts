import { useEffect, useMemo } from 'react';
import { reaction } from 'mobx';
import { toast } from 'sonner';
import { getErrorMessage } from '@/lib/api/error-messages';
import type {
  CanvasEditLockAction,
  ReceiveCanvasEditLock,
} from '@/features/collaboration/api';
import { collaborationStore as collaboration } from '@/store/collaboration.store';
import type { Point } from '../types';
import { useChangeTableExtra } from './useTableMutations';
import { useErdCache } from './useErdCache';

const TARGET = 'TABLE_POSITION';
const ACQUIRE_TIMEOUT_MS = 1_000;
const RENEW_INTERVAL_MS = 4_000;
const PREVIEW_INTERVAL_MS = 50;

type TableDrag = {
  tableId: string;
  position: Point;
  phase: 'dragging' | 'waiting' | 'saving';
  lock: 'pending' | 'held' | 'fallback';
  ownerSessionId?: string;
  timeout?: number;
  renewal?: number;
  lastPreview?: number;
};

export const useTableDrag = (
  schemaId: string,
  restorePosition: (tableId: string) => void,
) => {
  const { mutateAsync: save } = useChangeTableExtra(schemaId);
  const { updateAffectedTables } = useErdCache(schemaId);

  const controller = useMemo(
    () =>
      createTableDragController(
        schemaId,
        (tableId, position) => save({ tableId, data: { extra: { position } } }),
        (tableId) => {
          restorePosition(tableId);
          void updateAffectedTables([tableId], { mode: 'recovery' });
        },
      ),
    [schemaId, save, restorePosition, updateAffectedTables],
  );

  useEffect(() => controller.subscribe(), [controller]);
  return controller.handlers;
};

function createTableDragController(
  schemaId: string,
  save: (tableId: string, position: Point) => Promise<unknown>,
  recover: (tableId: string) => void,
) {
  const active = new Map<string, TableDrag>();

  function sendLock(action: CanvasEditLockAction, tableId: string) {
    return collaboration.sendCanvasEditLock(action, TARGET, schemaId, tableId);
  }

  function start(tableId: string, position: Point) {
    if (active.has(tableId)) return;
    const drag: TableDrag = {
      tableId,
      position,
      phase: 'dragging',
      lock: 'pending',
    };
    active.set(tableId, drag);
    if (!sendLock('ACQUIRE', tableId)) {
      fallback(drag);
      return;
    }
    drag.timeout = window.setTimeout(() => fallback(drag), ACQUIRE_TIMEOUT_MS);
  }

  function move(tableId: string, position: Point) {
    const drag = active.get(tableId);
    if (drag?.phase !== 'dragging') return;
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
    if (drag?.phase !== 'dragging') return;
    drag.position = { ...position };
    drag.phase = 'waiting';
    void saveIfReady(drag);
  }

  function preview(drag: TableDrag) {
    if (drag.lock !== 'held') return;
    drag.lastPreview = Date.now();
    collaboration.sendTablePositionPreview(
      schemaId,
      drag.tableId,
      drag.position,
    );
  }

  async function saveIfReady(drag: TableDrag) {
    if (drag.phase !== 'waiting' || drag.lock === 'pending') return;
    drag.phase = 'saving';
    preview(drag);
    try {
      await save(drag.tableId, drag.position);
    } catch {
      if (active.get(drag.tableId) === drag) cancel(drag);
      return;
    }
    if (active.get(drag.tableId) === drag) release(drag);
  }

  function cancel(drag: TableDrag) {
    release(drag);
    recover(drag.tableId);
  }

  function release(drag: TableDrag) {
    clearTimers(drag);
    active.delete(drag.tableId);
    if (drag.ownerSessionId !== collaboration.sessionId) return;
    if (drag.lastPreview !== undefined) {
      collaboration.sendTablePositionPreview(schemaId, drag.tableId, null);
    }
    sendLock('RELEASE', drag.tableId);
  }

  function clearTimers(drag: TableDrag) {
    window.clearTimeout(drag.timeout);
    window.clearInterval(drag.renewal);
  }

  function fallback(drag: TableDrag) {
    clearTimers(drag);
    drag.lock = 'fallback';
    void saveIfReady(drag);
  }

  function approve(drag: TableDrag, ownerSessionId: string) {
    drag.ownerSessionId = ownerSessionId;
    if (drag.lock !== 'pending') return;
    window.clearTimeout(drag.timeout);
    drag.lock = 'held';
    drag.renewal = window.setInterval(() => {
      if (!sendLock('RENEW', drag.tableId)) fallback(drag);
    }, RENEW_INTERVAL_MS);
    if (drag.phase === 'dragging') preview(drag);
    else void saveIfReady(drag);
  }

  function handleLockResult(message: ReceiveCanvasEditLock) {
    if (message.target !== TARGET) return;
    const { resourceId, state, ownerSessionId } = message;
    const drag = active.get(resourceId);
    if (state === 'ACQUIRED' || state === 'RENEWED') {
      if (!ownerSessionId || ownerSessionId !== collaboration.sessionId) return;
      if (drag) return approve(drag, ownerSessionId);
      collaboration.sendCanvasEditLock(
        'RELEASE',
        TARGET,
        message.schemaId,
        resourceId,
      );
      return;
    }
    if (!drag) return;
    if (state === 'UNAVAILABLE') return fallback(drag);
    if (state !== 'REJECTED') return;

    drag.ownerSessionId = undefined;
    if (drag.phase === 'saving') return fallback(drag);
    cancel(drag);
    const code = ownerSessionId
      ? 'CANVAS_EDIT_LOCK_REJECTED'
      : 'CANVAS_EDIT_LOCK_NOT_OWNER';
    toast.error(getErrorMessage(code).message);
  }

  function subscribe() {
    const unsubscribe = collaboration.onCanvasEditLockResult(handleLockResult);
    const stopWatching = reaction(
      () => collaboration.sessionId,
      (sessionId) => {
        if (!sessionId && collaboration.projectId) active.forEach(fallback);
      },
    );
    return () => {
      unsubscribe();
      stopWatching();
      active.forEach(release);
    };
  }

  return {
    subscribe,
    handlers: {
      start,
      move,
      stop,
      position: (id: string) => active.get(id)?.position,
      isDragging: (id: string) => active.get(id)?.phase === 'dragging',
    },
  };
}
