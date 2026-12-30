import { useEffect, useMemo, useState } from 'react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import type { ReceiveErdMutated } from '@/features/collaboration/api';
import { collaborationStore } from '@/store/collaboration.store';
import { previewStore } from '@/store/preview.store';
import type {
  PreviewEntry,
  TablePositionPreviewEntry,
  RelationshipExtraPreviewEntry,
} from '@/store/preview.types';
import type { SchemaResponse, SchemaSnapshotsResponse } from '../api';
import { useErdCache } from './useErdCache';
import { erdKeys } from './query-keys';

type MovePreview = TablePositionPreviewEntry | RelationshipExtraPreviewEntry;

const DEBOUNCE_MS = 300;

function isSameMoveTarget(a: MovePreview, b: MovePreview) {
  if (a.schemaId !== b.schemaId) return false;
  if (a.kind === 'TABLE_POSITION' && b.kind === 'TABLE_POSITION') {
    return a.tableId === b.tableId;
  }
  if (a.kind === 'RELATIONSHIP_EXTRA' && b.kind === 'RELATIONSHIP_EXTRA') {
    return a.relationshipId === b.relationshipId;
  }
  return false;
}

function getAffectedMovePreviews(
  event: ReceiveErdMutated,
  snapshots: SchemaSnapshotsResponse['snapshots'] | undefined,
  entries: Iterable<PreviewEntry>,
) {
  const { schemaId, sessionId, affectedTableIds } = event;

  return [...entries].filter((entry): entry is MovePreview => {
    if (entry.schemaId !== schemaId || entry.sessionId !== sessionId)
      return false;

    if (entry.kind === 'TABLE_POSITION') {
      return affectedTableIds.includes(entry.tableId);
    }

    if (entry.kind === 'RELATIONSHIP_EXTRA') {
      return affectedTableIds.some((id) =>
        snapshots?.[id]?.relationships.some(
          ({ relationship }) => relationship.id === entry.relationshipId,
        ),
      );
    }

    return false;
  });
}

function invalidateInactiveSchema(queryClient: QueryClient, schemaId: string) {
  void queryClient.invalidateQueries({
    queryKey: erdKeys.schemaSnapshots(schemaId),
    refetchType: 'none',
  });
}

export const useErdMutationSync = (schemaId: string, projectId: string) => {
  const { updateAffectedTables, resyncSchemaSnapshots } = useErdCache(schemaId);
  const queryClient = useQueryClient();
  const [pendingPreviews, setPendingPreviews] = useState<MovePreview[]>([]);

  useEffect(() => {
    if (!schemaId) return;

    return collaborationStore.registerSchemaResync(schemaId, {
      resync: resyncSchemaSnapshots,
      onReconnect: () => {
        const schemas = queryClient.getQueryData<SchemaResponse[]>(
          erdKeys.schemas(projectId),
        );
        for (const { id } of schemas ?? []) {
          if (id !== schemaId) invalidateInactiveSchema(queryClient, id);
        }
      },
    });
  }, [schemaId, projectId, queryClient, resyncSchemaSnapshots]);

  useEffect(() => {
    const pendingTableIds = new Set<string>();
    let pendingSchemaChange = false;
    let timer: number | undefined;
    let previews = new Set<MovePreview>();
    const flush = async () => {
      const batch = previews;
      previews = new Set();
      const tableIds = [...pendingTableIds];
      const hasSchemaChange = pendingSchemaChange;

      pendingTableIds.clear();
      pendingSchemaChange = false;
      timer = undefined;

      if (hasSchemaChange) {
        queryClient.invalidateQueries({
          queryKey: erdKeys.schemas(projectId),
        });
        await queryClient.invalidateQueries({
          queryKey: erdKeys.schemaSnapshots(schemaId),
        });
      } else if (tableIds.length > 0) {
        await updateAffectedTables(tableIds);
      }
      if (batch.size) {
        setPendingPreviews((current) =>
          current.filter((entry) => !batch.has(entry)),
        );
      }
    };

    const scheduleFlush = () => {
      clearTimeout(timer);
      timer = window.setTimeout(flush, DEBOUNCE_MS);
    };

    const unsubscribe = collaborationStore.onErdMutated((event, syncStatus) => {
      if (syncStatus === 'stale') return;
      if (event.schemaId !== schemaId) {
        invalidateInactiveSchema(queryClient, event.schemaId);
        return;
      }

      if (event.affectedTableIds.length > 0) {
        const snapshots = queryClient.getQueryData<SchemaSnapshotsResponse>(
          erdKeys.schemaSnapshots(schemaId),
        )?.snapshots;
        const affectedPreviews = getAffectedMovePreviews(
          event,
          snapshots,
          previewStore.previews.values(),
        );

        for (const entry of affectedPreviews) {
          previews.add(entry);
          setPendingPreviews((current) => [
            ...current.filter((preview) => !isSameMoveTarget(preview, entry)),
            entry,
          ]);
        }
        event.affectedTableIds.forEach((id) => pendingTableIds.add(id));
      } else {
        pendingSchemaChange = true;
      }

      scheduleFlush();
    });

    return () => {
      unsubscribe();
      if (timer !== undefined) {
        clearTimeout(timer);
        void flush();
      }
    };
  }, [schemaId, projectId, updateAffectedTables, queryClient]);

  return useMemo(
    () => ({
      pendingPositions: pendingPreviews.filter(
        (entry) => entry.kind === 'TABLE_POSITION',
      ),
      pendingRelationships: pendingPreviews.filter(
        (entry) => entry.kind === 'RELATIONSHIP_EXTRA',
      ),
    }),
    [pendingPreviews],
  );
};
