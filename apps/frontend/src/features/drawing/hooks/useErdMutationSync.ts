import { useEffect, useMemo, useRef, useState } from 'react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { collaborationStore } from '@/store/collaboration.store';
import { previewStore } from '@/store/preview.store';
import type {
  TablePositionPreviewEntry,
  RelationshipExtraPreviewEntry,
} from '@/store/preview.types';
import type { SchemaResponse, SchemaSnapshotsResponse } from '../api';
import { useErdCache } from './useErdCache';
import { erdKeys } from './query-keys';

type MovePreview = TablePositionPreviewEntry | RelationshipExtraPreviewEntry;

const DEBOUNCE_MS = 300;

function invalidateInactiveSchema(queryClient: QueryClient, schemaId: string) {
  void queryClient.invalidateQueries({
    queryKey: erdKeys.schemaSnapshots(schemaId),
    refetchType: 'none',
  });
}

export const useErdMutationSync = (schemaId: string, projectId: string) => {
  const { updateAffectedTables, resyncSchemaSnapshots } = useErdCache(schemaId);
  const queryClient = useQueryClient();
  const pendingTableIds = useRef<Set<string>>(new Set());
  const pendingSchemaChange = useRef(false);
  const timerRef = useRef<number | null>(null);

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
    let previews = new Set<MovePreview>();
    const flush = async () => {
      const batch = previews;
      previews = new Set();
      const tableIds = [...pendingTableIds.current];
      const hasSchemaChange = pendingSchemaChange.current;

      pendingTableIds.current.clear();
      pendingSchemaChange.current = false;
      timerRef.current = null;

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
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(flush, DEBOUNCE_MS);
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
        for (const entry of previewStore.previews.values()) {
          if (
            entry.schemaId !== schemaId ||
            entry.sessionId !== event.sessionId
          )
            continue;
          if (entry.kind === 'TABLE_POSITION') {
            if (!event.affectedTableIds.includes(entry.tableId)) continue;
          } else if (entry.kind === 'RELATIONSHIP_EXTRA') {
            if (
              !event.affectedTableIds.some((id) =>
                snapshots?.[id]?.relationships.some(
                  ({ relationship }) =>
                    relationship.id === entry.relationshipId,
                ),
              )
            )
              continue;
          } else continue;

          previews.add(entry);
          setPendingPreviews((current) => [
            ...current.filter((p) => p.previewId !== entry.previewId),
            entry,
          ]);
        }
        event.affectedTableIds.forEach((id) => pendingTableIds.current.add(id));
      } else {
        pendingSchemaChange.current = true;
      }

      scheduleFlush();
    });

    return () => {
      unsubscribe();
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        flush();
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
