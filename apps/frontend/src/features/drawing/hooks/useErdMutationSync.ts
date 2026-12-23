import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { collaborationStore } from '@/store/collaboration.store';
import { previewStore } from '@/store/preview.store';
import type { TablePositionPreviewEntry } from '@/store/preview.types';
import { useErdCache } from './useErdCache';
import { erdKeys } from './query-keys';

const DEBOUNCE_MS = 300;

export const useErdMutationSync = (schemaId: string, projectId: string) => {
  const { updateAffectedTables } = useErdCache(schemaId);
  const queryClient = useQueryClient();
  const pendingTableIds = useRef<Set<string>>(new Set());
  const pendingSchemaChange = useRef(false);
  const timerRef = useRef<number | null>(null);

  const [pendingPositions, setPendingPositions] = useState<
    TablePositionPreviewEntry[]
  >([]);

  useEffect(() => {
    let positions = new Set<TablePositionPreviewEntry>();
    const flush = async () => {
      const batch = positions;
      positions = new Set();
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
        setPendingPositions((current) =>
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
      if (event.schemaId !== schemaId) return;
      if (syncStatus === 'stale') return;

      if (event.affectedTableIds.length > 0) {
        for (const entry of previewStore.previews.values()) {
          if (
            entry.kind === 'TABLE_POSITION' &&
            entry.schemaId === schemaId &&
            entry.sessionId === event.sessionId &&
            event.affectedTableIds.includes(entry.tableId)
          ) {
            positions.add(entry);
            setPendingPositions((current) => [
              ...current.filter((p) => p.tableId !== entry.tableId),
              entry,
            ]);
          }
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

  return pendingPositions;
};
