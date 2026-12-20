import { useCallback } from 'react';
import { collaborationStore } from '@/store/collaboration.store';
import type { Point } from '../types';
import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { useCanvasDrag } from './useCanvasDrag';
import { useChangeTableExtra } from './useTableMutations';
import { useUpdateAffectedTables } from './useErdCache';

const sendPreview = (schemaId: string, id: string, position: Point | null) =>
  collaborationStore.sendTablePositionPreview(schemaId, id, position);

export const useTableDrag = (
  schemaId: string,
  moveQueue: CanvasMoveQueue,
  restorePosition: (schemaId: string, tableId: string) => void,
) => {
  const { mutateAsync: save } = useChangeTableExtra(moveQueue);
  const updateAffectedTables = useUpdateAffectedTables();

  return useCanvasDrag<Point>(schemaId, moveQueue, {
    target: 'TABLE_POSITION',
    sendPreview,
    save: useCallback(
      ({ schemaId, id }, position) =>
        save({ schemaId, tableId: id, data: { extra: { position } } }),
      [save],
    ),
    recover: useCallback(
      ({ schemaId, id }) => {
        restorePosition(schemaId, id);
        return updateAffectedTables(schemaId, [id], { mode: 'recovery' });
      },
      [restorePosition, updateAffectedTables],
    ),
  });
};
