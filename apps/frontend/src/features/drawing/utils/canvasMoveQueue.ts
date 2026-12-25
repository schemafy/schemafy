import { queryClient } from '@/lib/config/query-client';

export type CanvasDrag = {
  release: () => void;
  lock: 'pending' | 'held' | 'fallback';
};

type PendingMove = {
  drag: CanvasDrag;
  save: () => Promise<void>;
};

export class CanvasMoveQueue {
  private pending: PendingMove[] = [];
  private stopWaiting?: () => void;
  private saving: CanvasDrag | null = null;
  private awaitingResponse = false;

  hasUnsavedMoves = () => this.pending.length > 0 || this.awaitingResponse;

  markSaved() {
    this.awaitingResponse = false;
  }

  discardPending() {
    const discarded = new Set(this.pending.map(({ drag }) => drag));
    this.pending = [];
    discarded.forEach((drag) => drag.release());
  }

  enqueue(drag: CanvasDrag, save: PendingMove['save']) {
    this.pending.push({ drag, save });
    void this.flush();
  }

  isSaving(drag: CanvasDrag) {
    return this.saving === drag;
  }

  hasPending(drag: CanvasDrag) {
    return this.pending.some((move) => move.drag === drag);
  }

  discard(drag: CanvasDrag) {
    this.pending = this.pending.filter((move) => move.drag !== drag);
  }

  async flush() {
    if (this.saving || this.stopWaiting) return;

    while (this.pending.length > 0) {
      const next = this.pending[0];
      if (next.drag.lock === 'pending') return;

      // createErdMutationConfig rejects overlapping writes. Keep the move queued until the current write settles.
      if (queryClient.isMutating()) {
        this.stopWaiting = queryClient.getMutationCache().subscribe(() => {
          if (queryClient.isMutating()) return;
          this.stopWaiting?.();
          this.stopWaiting = undefined;
          void this.flush();
        });
        return;
      }

      this.pending.shift();
      this.saving = next.drag;
      this.awaitingResponse = true;
      try {
        await next.save();
      } finally {
        this.awaitingResponse = false;
        this.saving = null;
      }
    }
  }
}
