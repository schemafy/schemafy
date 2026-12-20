export type CanvasDrag = {
  lock: 'pending' | 'held' | 'fallback';
};

type PendingMove = {
  drag: CanvasDrag;
  save: () => Promise<void>;
};

export class CanvasMoveQueue {
  private pending: PendingMove[] = [];
  private saving: CanvasDrag | null = null;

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
    if (this.saving) return;

    while (this.pending.length > 0) {
      const next = this.pending[0];
      if (next.drag.lock === 'pending') return;

      this.pending.shift();
      this.saving = next.drag;
      try {
        await next.save();
      } finally {
        this.saving = null;
      }
    }
  }
}
