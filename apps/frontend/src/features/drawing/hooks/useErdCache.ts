import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getTableSnapshots } from '../api';
import type { SchemaSnapshotsResponse } from '../api';
import type { CommittedMutationResult } from '../api/mutation-request';
import { syncCommittedRevision } from '../api/mutation-request';
import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { erdKeys } from './query-keys';
import { collaborationStore } from '@/store/collaboration.store';
import { reportUnexpectedError } from '@/lib';

type RefreshOptions = { mode?: 'default' | 'recovery' };

export const useUpdateAffectedTables = () => {
  const queryClient = useQueryClient();

  return useCallback(
    async (
      schemaId: string,
      affectedTableIds: string[],
      options?: RefreshOptions,
    ) => {
      if (affectedTableIds.length === 0) return;
      const isRecovery = options?.mode === 'recovery';
      try {
        const snapshots = await getTableSnapshots(affectedTableIds, {
          errorPolicy: isRecovery ? 'suppress-toast' : 'default',
        });

        const deletedTableIds = affectedTableIds.filter(
          (id) => !(id in snapshots),
        );

        queryClient.setQueryData<SchemaSnapshotsResponse>(
          erdKeys.schemaSnapshots(schemaId),
          (old) => {
            const knownRevision =
              collaborationStore.getSchemaRevision(schemaId);

            if (!old) {
              return {
                currentRevision: knownRevision ?? 0,
                snapshots,
              };
            }

            const updated = { ...old.snapshots, ...snapshots };
            deletedTableIds.forEach((id) => delete updated[id]);

            return {
              currentRevision:
                knownRevision === null
                  ? old.currentRevision
                  : Math.max(old.currentRevision, knownRevision),
              snapshots: updated,
            };
          },
        );
      } catch (error) {
        reportUnexpectedError(error, {
          context: 'Unexpected diagram cache refresh failure.',
        });
        await queryClient.invalidateQueries({
          queryKey: erdKeys.schemaSnapshots(schemaId),
          refetchType: isRecovery ? 'none' : 'active',
        });
      }
    },
    [queryClient],
  );
};

export const useCanvasMoveSuccess = (moveQueue: CanvasMoveQueue) => {
  const updateAffectedTables = useUpdateAffectedTables();

  return (
    result: CommittedMutationResult,
    { schemaId }: { schemaId: string },
  ) => {
    moveQueue.markSaved();
    syncCommittedRevision(schemaId, result);
    return updateAffectedTables(schemaId, result.affectedTableIds);
  };
};

export const useErdCache = (schemaId: string) => {
  const queryClient = useQueryClient();
  const updateTables = useUpdateAffectedTables();
  const updateAffectedTables = useCallback(
    (tableIds: string[], options?: RefreshOptions) =>
      updateTables(schemaId, tableIds, options),
    [schemaId, updateTables],
  );

  const removeAndUpdate = useCallback(
    async (removedTableId: string, affectedTableIds: string[]) => {
      queryClient.setQueryData<SchemaSnapshotsResponse>(
        erdKeys.schemaSnapshots(schemaId),
        (old) => {
          if (!old) return old;
          const { [removedTableId]: _, ...rest } = old.snapshots;

          return {
            ...old,
            snapshots: rest,
          };
        },
      );
      await updateAffectedTables(affectedTableIds);
    },
    [schemaId, queryClient, updateAffectedTables],
  );

  const resyncSchemaSnapshots = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: erdKeys.schemaSnapshots(schemaId),
    });
  }, [schemaId, queryClient]);

  const syncAffectedTables = useCallback(
    async (result: CommittedMutationResult) => {
      const syncStatus = syncCommittedRevision(schemaId, result);

      if (syncStatus === 'applied') {
        await updateAffectedTables(result.affectedTableIds);
      }

      return syncStatus;
    },
    [schemaId, updateAffectedTables],
  );

  const syncRemovedTable = useCallback(
    async (removedTableId: string, result: CommittedMutationResult) => {
      const syncStatus = syncCommittedRevision(schemaId, result);

      if (syncStatus === 'applied') {
        await removeAndUpdate(removedTableId, result.affectedTableIds);
      }

      return syncStatus;
    },
    [schemaId, removeAndUpdate],
  );

  return {
    updateAffectedTables,
    removeAndUpdate,
    syncAffectedTables,
    syncRemovedTable,
    resyncSchemaSnapshots,
  };
};
