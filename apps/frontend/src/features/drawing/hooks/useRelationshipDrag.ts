import { useCallback } from 'react';
import type { JsonObject } from '../api';
import { collaborationStore } from '@/store/collaboration.store';
import type { ControlPointMove } from '../types';
import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { useCanvasDrag } from './useCanvasDrag';
import { useUpdateAffectedTables } from './useErdCache';
import { useChangeRelationshipExtra } from './useRelationshipMutations';

function sendPreview(
  schemaId: string,
  id: string,
  move: ControlPointMove | null,
) {
  collaborationStore.sendRelationshipExtraPreview(
    schemaId,
    id,
    move?.points ?? null,
  );
}

function controlPointPatch({
  points,
  handleIndex,
  isCrossDirection,
}: ControlPointMove): JsonObject {
  const { controlPoint1, controlPoint2 } = points;
  if (!isCrossDirection) return { controlPoint1, controlPoint2: null };
  return handleIndex === 1 ? { controlPoint1 } : { controlPoint2 };
}

export function useRelationshipDrag(
  schemaId: string,
  moveQueue: CanvasMoveQueue,
) {
  const { mutateAsync: save } = useChangeRelationshipExtra(moveQueue);
  const updateAffectedTables = useUpdateAffectedTables();

  return useCanvasDrag<ControlPointMove>(schemaId, moveQueue, {
    target: 'RELATIONSHIP_CONTROL_POINTS',
    sendPreview,
    save: useCallback(
      ({ schemaId, id }, move) =>
        save({
          schemaId,
          relationshipId: id,
          data: { extra: controlPointPatch(move) },
        }),
      [save],
    ),
    recover: useCallback(
      ({ schemaId }, move) =>
        updateAffectedTables(schemaId, move.tableIds, { mode: 'recovery' }),
      [updateAffectedTables],
    ),
  });
}
