import { useCallback } from 'react';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { getTableSnapshots } from '../api';
import type { SchemaSnapshotsResponse } from '../api';
import type { CommittedMutationResult } from '../api/mutation-request';
import { syncCommittedRevision } from '../api/mutation-request';
import { erdKeys } from './query-keys';
import { collaborationStore } from '@/store/collaboration.store';
import { reportUnexpectedError } from '@/lib';

type RefreshOptions = { mode?: 'default' | 'move' | 'recovery' };

function patchSchemaSnapshots(
  queryClient: QueryClient,
  schemaId: string,
  patch: (current: SchemaSnapshotsResponse) => SchemaSnapshotsResponse,
) {
  const queryKey = erdKeys.schemaSnapshots(schemaId);
  const state = queryClient.getQueryState<SchemaSnapshotsResponse>(queryKey);

  if (!state?.data) return;

  queryClient.setQueryData(queryKey, patch(state.data));
  if (state.isInvalidated) {
    void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
  }
}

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
      const existingOnly = isRecovery || options?.mode === 'move';
      const queryKey = erdKeys.schemaSnapshots(schemaId);

      async function refresh(tableIds: string[]) {
        const beforeRefresh =
          queryClient.getQueryData<SchemaSnapshotsResponse>(
            queryKey,
          )?.snapshots;
        const conflicts: string[] = [];
        const snapshots = await getTableSnapshots(tableIds, {
          errorPolicy: isRecovery ? 'suppress-toast' : 'default',
        });

        patchSchemaSnapshots(queryClient, schemaId, (old) => {
          const knownRevision = collaborationStore.getSchemaRevision(schemaId);

          const updated = { ...old.snapshots };
          for (const id of tableIds) {
            if (existingOnly && !old.snapshots[id]) continue;
            if (old.snapshots[id] !== beforeRefresh?.[id]) {
              if (!isRecovery) conflicts.push(id);
              continue;
            }
            if (snapshots[id]) updated[id] = snapshots[id];
            else delete updated[id];
          }

          return {
            currentRevision:
              knownRevision === null
                ? old.currentRevision
                : Math.max(old.currentRevision, knownRevision),
            snapshots: updated,
          };
        });
        return conflicts;
      }

      try {
        const conflicts = await refresh(affectedTableIds);
        if (conflicts.length) await refresh(conflicts);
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
      patchSchemaSnapshots(queryClient, schemaId, (old) => {
        const { [removedTableId]: _, ...rest } = old.snapshots;

        return {
          ...old,
          snapshots: rest,
        };
      });
      await updateAffectedTables(affectedTableIds);
    },
    [schemaId, queryClient, updateAffectedTables],
  );

  const resyncSchemaSnapshots = useCallback(async () => {
    const queryKey = erdKeys.schemaSnapshots(schemaId);

    await queryClient.invalidateQueries(
      { queryKey, refetchType: 'all' },
      { cancelRefetch: false },
    );

    const state = queryClient.getQueryState<SchemaSnapshotsResponse>(queryKey);

    if (!state?.data || state.status === 'error') return null;

    return state.data.currentRevision;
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
