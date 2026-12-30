import { useEffect, useMemo } from 'react';
import {
  action,
  makeObservable,
  observable,
  reaction,
  runInAction,
} from 'mobx';
import { toast } from 'sonner';
import { getErrorMessage } from '@/lib/api/error-messages';
import type {
  CanvasEditLockAction,
  CanvasEditLockTarget,
  ReceiveCanvasEditLock,
} from '@/features/collaboration/api';
import { collaborationStore as collaboration } from '@/store/collaboration.store';
import type { CanvasDrag, CanvasMoveQueue } from '../utils/canvasMoveQueue';
import {
  syncCommittedRevision,
  type CommittedMutationResult,
} from '../api/mutation-request';
import { useUpdateAffectedTables } from './useErdCache';

const RELEASE_TIMEOUT_MS = 1_000;
const ACQUIRE_TIMEOUT_MS = 10_000;
const REACQUIRE_DELAY_MS = 500;
const RENEW_INTERVAL_MS = 4_000;
const PREVIEW_INTERVAL_MS = 50;

type DragTarget = { schemaId: string; id: string };

type Drag<T> = CanvasDrag &
  DragTarget & {
    lastDrop?: T;
    position: T;
    dragging: boolean;
    ownerSessionId?: string;
    timeout?: number;
    retry?: number;
    renewal?: number;
    lastPreview?: number;
  };

type DragOptions<T> = {
  target: CanvasEditLockTarget;
  save: (drag: DragTarget, position: T) => Promise<CommittedMutationResult>;
  recover: (drag: DragTarget, position: T) => Promise<void>;
  sendPreview: (schemaId: string, id: string, position: T | null) => void;
};

export function useCanvasDrag<T extends object>(
  schemaId: string,
  moveQueue: CanvasMoveQueue,
  { target, save, recover, sendPreview }: DragOptions<T>,
) {
  const refresh = useUpdateAffectedTables();
  const controller = useMemo(
    () =>
      createController(moveQueue, refresh, {
        target,
        save,
        recover,
        sendPreview,
      }),
    [moveQueue, refresh, target, save, recover, sendPreview],
  );
  useEffect(() => controller.subscribe(), [controller]);
  useEffect(() => {
    controller.cancelUnfinishedDrags(schemaId);
  }, [controller, schemaId]);

  return useMemo(
    () => ({
      ...controller.handlers,
      start: (id: string, position: T) =>
        controller.start(schemaId, id, position),
    }),
    [controller, schemaId],
  );
}

function createController<T extends object>(
  moveQueue: CanvasMoveQueue,
  refresh: ReturnType<typeof useUpdateAffectedTables>,
  { target, save, recover, sendPreview }: DragOptions<T>,
) {
  const active = observable.map<string, Drag<T>>(undefined, { deep: false });
  const recovering = observable.set<string>();
  const pendingReleases = new Map<string, number>();
  let hadSession = Boolean(collaboration.sessionId);

  const setPosition = action((drag: Drag<T>, position: T) => {
    drag.position = position;
  });

  function sendLock(action: CanvasEditLockAction, { schemaId, id }: Drag<T>) {
    return collaboration.sendCanvasEditLock(action, target, schemaId, id);
  }

  function start(schemaId: string, id: string, position: T) {
    if (recovering.has(id) || collaboration.getRemoteLockOwner(target, id))
      return;
    const current = active.get(id);
    if (current) {
      current.dragging = true;
      setPosition(current, position);
      return;
    }
    const drag: Drag<T> = {
      schemaId,
      id,
      position,
      dragging: true,
      lock: 'pending',
      release: () => release(drag),
    };
    makeObservable(drag, { position: observable.ref });
    runInAction(() => active.set(id, drag));
    if (!pendingReleases.has(id)) acquire(drag);
  }

  function acquire(drag: Drag<T>) {
    if (!collaboration.sessionId) {
      // Without Redis the socket closes before the first SESSION_READY.
      if (
        !collaboration.projectId ||
        (!hadSession && collaboration.connectionStatus === 'reconnecting')
      ) {
        fallback(drag);
      } else {
        startAcquireTimeout(drag);
      }
      return;
    }
    drag.lock = 'pending';
    sendLock('ACQUIRE', drag);
    startAcquireTimeout(drag);
  }

  function startAcquireTimeout(drag: Drag<T>) {
    if (drag.timeout !== undefined) return;
    drag.timeout = window.setTimeout(() => {
      cancel(drag);
      toast.error(getErrorMessage('BACKEND_TIMEOUT').message);
    }, ACQUIRE_TIMEOUT_MS);
  }

  function move(id: string, position: T) {
    const drag = active.get(id);
    if (!drag?.dragging) return;
    setPosition(drag, position);
    if (
      drag.lastPreview === undefined ||
      Date.now() - drag.lastPreview >= PREVIEW_INTERVAL_MS
    ) {
      preview(drag);
    }
  }

  function stop(id: string, position: T) {
    const drag = active.get(id);
    if (!drag?.dragging) return;
    const finalPosition = { ...position };
    drag.lastDrop = finalPosition;
    setPosition(drag, finalPosition);
    drag.dragging = false;
    preview(drag);
    moveQueue.enqueue(drag, () => saveMove(drag, finalPosition));
  }

  function preview(drag: Drag<T>) {
    if (drag.lock !== 'held') return;
    drag.lastPreview = Date.now();
    sendPreview(drag.schemaId, drag.id, drag.position);
  }

  async function saveMove(drag: Drag<T>, position: T) {
    try {
      const result = await save(drag, position);
      moveQueue.markSaved();
      syncCommittedRevision(drag.schemaId, result);
      await refresh(drag.schemaId, result.affectedTableIds, { mode: 'move' });
    } catch {
      if (active.get(drag.id) === drag) cancel(drag);
      return;
    }
    if (active.get(drag.id) !== drag) return;
    if (!hasMoreMoves(drag)) release(drag);
  }

  function hasMoreMoves(drag: Drag<T>) {
    return drag.dragging || moveQueue.hasPending(drag);
  }

  function cancel(drag: Drag<T>) {
    release(drag);
    void recoverPosition(drag);
    void moveQueue.flush();
  }

  async function recoverPosition(drag: Drag<T>) {
    runInAction(() => recovering.add(drag.id));
    try {
      await recover(drag, drag.position);
    } finally {
      runInAction(() => recovering.delete(drag.id));
    }
  }

  function release(drag: Drag<T>) {
    clearTimers(drag);
    moveQueue.discard(drag);
    runInAction(() => active.delete(drag.id));
    if (drag.ownerSessionId !== collaboration.sessionId) return;
    if (drag.lastPreview !== undefined) {
      sendPreview(drag.schemaId, drag.id, null);
    }
    requestRelease(drag.id, drag.schemaId);
  }

  function requestRelease(id: string, lockSchemaId: string) {
    if (pendingReleases.has(id)) return;
    const sent = collaboration.sendCanvasEditLock(
      'RELEASE',
      target,
      lockSchemaId,
      id,
    );
    if (!sent) return;

    const timer = window.setTimeout(
      () => finishRelease(id),
      RELEASE_TIMEOUT_MS,
    );
    pendingReleases.set(id, timer);
  }

  function finishRelease(id: string) {
    window.clearTimeout(pendingReleases.get(id));
    pendingReleases.delete(id);
    const drag = active.get(id);
    if (drag) acquire(drag);
  }

  function clearPendingReleases() {
    pendingReleases.forEach((timer) => window.clearTimeout(timer));
    pendingReleases.clear();
  }

  function clearTimers(drag: Drag<T>) {
    window.clearTimeout(drag.timeout);
    drag.timeout = undefined;
    window.clearTimeout(drag.retry);
    window.clearInterval(drag.renewal);
  }

  function fallback(drag: Drag<T>) {
    clearTimers(drag);
    drag.lock = 'fallback';
    void moveQueue.flush();
  }

  function waitForNewSession(drag: Drag<T>) {
    window.clearTimeout(drag.retry);
    window.clearInterval(drag.renewal);
    drag.lastPreview = undefined;
    drag.lock = 'pending';
    startAcquireTimeout(drag);
  }

  function approve(drag: Drag<T>, ownerSessionId: string) {
    drag.ownerSessionId = ownerSessionId;
    if (drag.lock === 'held') return;
    clearTimers(drag);
    drag.lock = 'held';
    drag.renewal = window.setInterval(() => {
      if (sendLock('RENEW', drag)) return;
      waitForNewSession(drag);
    }, RENEW_INTERVAL_MS);
    preview(drag);
    void moveQueue.flush();
  }

  function handleLockResult(message: ReceiveCanvasEditLock) {
    if (message.target !== target) return;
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
    if (
      drag?.lock === 'pending' &&
      drag.ownerSessionId === collaboration.sessionId
    )
      return;
    if (state === 'ACQUIRED' || state === 'RENEWED') {
      if (!ownerSessionId || ownerSessionId !== collaboration.sessionId) return;
      if (drag) return approve(drag, ownerSessionId);
      requestRelease(resourceId, message.schemaId);
      return;
    }
    if (!drag) return;
    if (state === 'UNAVAILABLE') return fallback(drag);
    if (state !== 'REJECTED') return;

    // The server may still hold our previous session's lease. Keep the original timeout.
    if (
      drag.lock === 'pending' &&
      ownerSessionId &&
      ownerSessionId === drag.ownerSessionId &&
      ownerSessionId !== collaboration.sessionId
    ) {
      window.clearTimeout(drag.retry);
      drag.retry = window.setTimeout(
        () => sendLock('ACQUIRE', drag),
        REACQUIRE_DELAY_MS,
      );
      return;
    }

    drag.ownerSessionId = undefined;
    if (moveQueue.isSaving(drag) && !hasMoreMoves(drag)) return fallback(drag);
    cancel(drag);
    const conflictCode =
      target === 'TABLE_POSITION'
        ? 'CANVAS_EDIT_LOCK_REJECTED'
        : 'RELATIONSHIP_EDIT_LOCK_REJECTED';
    const code = ownerSessionId ? conflictCode : 'CANVAS_EDIT_LOCK_NOT_OWNER';
    toast.error(getErrorMessage(code).message);
  }

  function cancelDrag(id: string) {
    const drag = active.get(id);
    if (!drag?.dragging) return;

    const lastDrop = drag.lastDrop;
    const saving = moveQueue.isSaving(drag) || moveQueue.hasPending(drag);
    if (!saving || !lastDrop) {
      release(drag);
      return;
    }
    drag.dragging = false;
    setPosition(drag, lastDrop);
    preview(drag);
  }

  function cancelUnfinishedDrags(selectedSchemaId: string) {
    active.forEach((drag) => {
      if (drag.schemaId !== selectedSchemaId) cancelDrag(drag.id);
    });
  }

  function subscribe() {
    const unsubscribe = collaboration.onCanvasEditLockResult(handleLockResult);
    const stopWatching = reaction(
      () => [collaboration.sessionId, collaboration.connectionStatus] as const,
      ([sessionId, status]) => {
        if (!collaboration.projectId) return;
        clearPendingReleases();
        if (sessionId) {
          hadSession = true;
          active.forEach(acquire);
          return;
        }
        if (!hadSession) {
          if (status === 'reconnecting') active.forEach(fallback);
          return;
        }
        if (status === 'disconnected') {
          active.forEach(cancel);
          return;
        }
        // Retain the last confirmed owner to distinguish our old lease from another editor's.
        active.forEach(waitForNewSession);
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
      cancelDrag,
      hasActiveMoves: () => active.size > 0 || recovering.size > 0,
      position: (id: string) => active.get(id)?.position,
      draft: (id: string): Readonly<{ position: T }> | undefined =>
        active.get(id),
      isDragging: (id: string) => active.get(id)?.dragging ?? false,
    },
  };
}
