import type { ReactNode } from 'react';
import { Button } from './Button';
import { LoadingState } from './Loading';

interface QueryStateBoundaryProps<TData> {
  data: TData | undefined;
  isPending: boolean;
  isError?: boolean;
  isEmpty?: (data: TData) => boolean;
  loadingLabel?: string;
  errorMessage?: string;
  emptyFallback?: ReactNode;
  onRetry?: () => void;
  children: (data: TData) => ReactNode;
}

export const QueryErrorState = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) => {
  return (
    <div className="flex w-full min-h-full flex-col justify-center items-center gap-3">
      <p className="text-sm text-schemafy-dark-gray">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
};

export const QueryStateBoundary = <TData,>({
  data,
  isPending,
  isError = false,
  isEmpty,
  loadingLabel,
  errorMessage = 'Failed to load data.',
  emptyFallback,
  onRetry,
  children,
}: QueryStateBoundaryProps<TData>) => {
  if (isPending) {
    return <LoadingState className="min-h-full" label={loadingLabel} />;
  }

  if (isError || data === undefined) {
    return <QueryErrorState message={errorMessage} onRetry={onRetry} />;
  }

  if (isEmpty?.(data)) {
    return <>{emptyFallback}</>;
  }

  return <>{children(data)}</>;
};
