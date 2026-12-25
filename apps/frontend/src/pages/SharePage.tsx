import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Database, Eye } from 'lucide-react';
import {
  LoadingState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components';
import { Header } from '@/components/Header';
import { ReadOnlyErdCanvas } from '@/features/drawing/components/ReadOnlyErdCanvas';
import { publicShareQueries } from '@/features/project/hooks/public-share-queries';
import { isAxiosError } from 'axios';
import {
  getRouteApi,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { QueryErrorState } from '@/components/QueryStateBoundary';
import type { ApiError } from '@/lib/api';
import { NotFoundPage } from './NotFoundPage';

const route = getRouteApi('/share/$code');

const errorCode = (error: unknown) =>
  isAxiosError<ApiError>(error) ? error.response?.data?.code : undefined;

const ShareFrame = ({
  controls,
  children,
}: {
  controls?: ReactNode;
  children: ReactNode;
}) => (
  <>
    <Header>{controls}</Header>
    <main className="flex min-h-0 flex-1 bg-schemafy-canvas">{children}</main>
  </>
);

export const SharePending = () => (
  <ShareFrame>
    <LoadingState />
  </ShareFrame>
);

export const SharePage = () => {
  const { code } = route.useParams();
  return <SharedErd key={code} code={code} />;
};

const SharedErd = ({ code }: { code: string }) => {
  const { share } = route.useRouteContext();
  const { schemas, initialSchemaId, initialSnapshot } = route.useLoaderData();
  const router = useRouter();
  // Only the first display can reuse the snapshot bundled with the schema list.
  const [selection, setSelection] = useState<string | null>(null);
  const schemaId = selection ?? initialSchemaId;
  const query = useQuery({
    ...publicShareQueries.snapshots(code, selection ?? ''),
    enabled: selection !== null,
  });
  const snapshot = selection === null ? initialSnapshot : query.data;
  const failure = errorCode(query.error);

  if (
    failure === 'SHARE_LINK_NOT_FOUND' ||
    failure === 'PROJECT_NOT_FOUND' ||
    failure === 'SHARE_LINK_INVALID_LINK'
  ) {
    return <ShareFailure error={query.error} />;
  }

  const renderCanvas = () => {
    if (schemas.length === 0)
      return <EmptyState message="This project has no schemas." />;
    if (query.isFetching || query.isPaused)
      return <LoadingState label="Loading schema…" />;
    if (failure === 'SCHEMA_NOT_FOUND') {
      return (
        <QueryErrorState
          message="This schema is no longer available."
          onRetry={async () => {
            await router.invalidate();
            setSelection(null);
          }}
        />
      );
    }
    if (query.isError || !schemaId || !snapshot) {
      return (
        <QueryErrorState
          message="Could not load this schema."
          onRetry={() => (selection ? query.refetch() : router.invalidate())}
        />
      );
    }
    if (Object.keys(snapshot.snapshots).length === 0) {
      return <EmptyState message="This schema has no tables." />;
    }
    return (
      <ReadOnlyErdCanvas schemaId={schemaId} snapshots={snapshot.snapshots} />
    );
  };

  return (
    <ShareFrame
      controls={
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 sm:gap-4">
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <h1 className="truncate font-heading-xs" title={share.projectName}>
              {share.projectName}
            </h1>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-schemafy-secondary p-1 sm:px-2 font-caption-sm text-schemafy-dark-gray">
              <Eye size={14} aria-hidden />
              <span className="max-sm:sr-only">View only</span>
            </span>
          </div>
          {schemaId && (
            <Select value={schemaId} onValueChange={setSelection}>
              <SelectTrigger
                aria-label="Schema"
                className="h-10 w-[30vw] max-w-56 shrink-0 gap-1 px-2 font-body-xs sm:gap-2 sm:px-3"
              >
                <Database
                  size={15}
                  className="hidden shrink-0 sm:block"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-left">
                  <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent align="end" className="max-w-[calc(100vw-2rem)]">
                {schemas.map((schema) => (
                  <SelectItem
                    key={schema.id}
                    value={schema.id}
                    className="break-all"
                  >
                    {schema.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      }
    >
      {renderCanvas()}
    </ShareFrame>
  );
};

const EmptyState = ({ message }: { message: string }) => (
  <p role="status" className="m-auto text-sm text-schemafy-dark-gray">
    {message}
  </p>
);

export const ShareError = ({ error }: ErrorComponentProps) => (
  <ShareFailure error={error} />
);

const ShareFailure = ({ error }: { error: unknown }) => (
  <ShareFrame>
    <ShareFailureContent error={error} />
  </ShareFrame>
);

const ShareFailureContent = ({ error }: { error: unknown }) => {
  const router = useRouter();
  const code = errorCode(error);
  if (code === 'SHARE_LINK_NOT_FOUND' || code === 'PROJECT_NOT_FOUND') {
    return <NotFoundPage />;
  }
  if (code === 'SHARE_LINK_INVALID_LINK') {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-3">
        <h1 className="font-heading-sm">Link sharing is turned off</h1>
        <p className="font-body-sm">
          Ask the project admin to turn it back on.
        </p>
      </div>
    );
  }
  return (
    <QueryErrorState
      message="Could not verify access to this project."
      onRetry={() => void router.invalidate()}
    />
  );
};
