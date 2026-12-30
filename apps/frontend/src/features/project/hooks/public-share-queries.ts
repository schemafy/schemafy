import { queryOptions } from '@tanstack/react-query';
import {
  getPublicSchemaSnapshots,
  getPublicShareErd,
  getShareLinkAccess,
} from '../api';

const publicShareOptions = {
  staleTime: 0,
  gcTime: 0,
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
};

export const publicShareQueries = {
  access: (code: string) =>
    queryOptions({
      ...publicShareOptions,
      queryKey: ['publicShare', code, 'access'],
      queryFn: ({ signal }) => getShareLinkAccess(code, signal),
    }),
  erd: (code: string) =>
    queryOptions({
      ...publicShareOptions,
      queryKey: ['publicShare', code, 'erd'],
      queryFn: ({ signal }) => getPublicShareErd(code, signal),
    }),
  snapshots: (code: string, schemaId: string) =>
    queryOptions({
      ...publicShareOptions,
      queryKey: ['publicShare', code, 'snapshots', schemaId],
      queryFn: ({ signal }) => getPublicSchemaSnapshots(code, schemaId, signal),
    }),
};
