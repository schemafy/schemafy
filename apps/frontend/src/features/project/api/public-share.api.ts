import { apiClient, publicClient, type RequestConfigWithMeta } from '@/lib/api';
import type { SchemaSnapshotsResponse } from '@/features/drawing/api';
import type { PublicShareErdResponse, ShareLinkAccessResponse } from './types';

const getPublicShare = async <T>(path: string, signal?: AbortSignal) => {
  const config: RequestConfigWithMeta = {
    baseURL: apiClient.defaults.baseURL,
    withCredentials: false,
    errorPolicy: 'bypass',
    signal,
  };
  const { data } = await publicClient.get<T>(path, config);
  return data;
};

export const getShareLinkAccess = (code: string, signal?: AbortSignal) =>
  getPublicShare<ShareLinkAccessResponse>(
    `/share/${encodeURIComponent(code)}`,
    signal,
  );

export const getPublicShareErd = (code: string, signal?: AbortSignal) =>
  getPublicShare<PublicShareErdResponse>(
    `/share/${encodeURIComponent(code)}/erd`,
    signal,
  );

export const getPublicSchemaSnapshots = (
  code: string,
  schemaId: string,
  signal?: AbortSignal,
) =>
  getPublicShare<SchemaSnapshotsResponse>(
    `/share/${encodeURIComponent(code)}/schemas/${encodeURIComponent(schemaId)}/snapshots`,
    signal,
  );
