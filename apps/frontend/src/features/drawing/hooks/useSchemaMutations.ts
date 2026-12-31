import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createSchema, changeSchemaName, deleteSchema } from '../api';
import type {
  CreateSchemaRequest,
  ChangeSchemaNameRequest,
  SchemaResponse,
} from '../api';
import { collaborationStore } from '@/store/collaboration.store';
import { operationHistoryStore } from '@/store/operation-history.store';
import { erdKeys } from './query-keys';
import { syncCommittedRevision } from '../api/mutation-request';

export const useCreateSchema = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: erdKeys.createSchemaMutation(projectId),
    mutationFn: (data: CreateSchemaRequest) => createSchema(data),
    onSuccess: (result) => {
      syncCommittedRevision(result.data.id, result);

      // Always sync the list even when stale: a new schema is never the
      // selected one, so no websocket listener will refresh it, and an empty
      // list would leave SelectedSchemaProvider stuck on loading.
      queryClient.setQueryData<SchemaResponse[]>(
        erdKeys.schemas(projectId),
        (schemas) => {
          if (!schemas) return [result.data];
          if (schemas.some((schema) => schema.id === result.data.id)) {
            return schemas;
          }
          return [...schemas, result.data];
        },
      );

      queryClient.invalidateQueries({
        queryKey: erdKeys.schemas(projectId),
      });
    },
  });
};

export const useChangeSchemaName = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      schemaId,
      data,
    }: {
      schemaId: string;
      data: ChangeSchemaNameRequest;
    }) => changeSchemaName(schemaId, data),
    onSuccess: (result, { schemaId }) => {
      const syncStatus = syncCommittedRevision(schemaId, result);

      if (syncStatus === 'stale') return;

      queryClient.invalidateQueries({
        queryKey: erdKeys.schemas(projectId),
      });
    },
  });
};

export const useDeleteSchema = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (schemaId: string) => deleteSchema(schemaId),
    onSuccess: (result, deletedSchemaId) => {
      const syncStatus = syncCommittedRevision(deletedSchemaId, result);

      if (syncStatus === 'stale') return;

      queryClient.removeQueries({
        queryKey: erdKeys.schemaSnapshots(deletedSchemaId),
      });
      queryClient.invalidateQueries({
        queryKey: erdKeys.schemas(projectId),
      });
      collaborationStore.clearSchemaRevision(deletedSchemaId);
      operationHistoryStore.clearSchemaHistory(deletedSchemaId);
    },
  });
};
