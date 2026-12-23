import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  createContext,
  useContext,
  Suspense,
  type ReactNode,
} from 'react';
import { TriangleAlert, RotateCcw } from 'lucide-react';
import {
  QueryErrorResetBoundary,
  useIsMutating,
  useQueryClient,
} from '@tanstack/react-query';
import { ErrorBoundary, LoadingState } from '@/components';
import { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { SelectedSchemaContext } from './useSelectedSchema';
import { useSchemas } from '../hooks/useSchemas';
import { useCreateSchema } from '../hooks/useSchemaMutations';
import { erdKeys } from '../hooks/query-keys';
import { reportUnexpectedError } from '@/lib';

const getStorageKey = (projectId: string) => `selectedSchemaId_${projectId}`;

const SchemaLoading = () => (
  <LoadingState label="Loading schema..." spinnerClassName="h-8 w-8" />
);

const SchemaError = ({ onRetry }: { onRetry: () => void }) => (
  <div className="flex flex-1 w-full items-center justify-center bg-schemafy-bg">
    <div className="flex flex-col items-center gap-3">
      <TriangleAlert className="h-8 w-8 text-red-500" />
      <span className="text-sm text-schemafy-text">
        Failed to load schema data.
      </span>
      <button
        onClick={onRetry}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md bg-schemafy-secondary text-schemafy-text hover:opacity-80 transition-opacity"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Retry
      </button>
    </div>
  </div>
);

interface SelectedSchemaProviderProps {
  children: ReactNode;
  projectId: string;
  dbVendorId: number | undefined;
}

interface SchemaReadiness {
  isReady: boolean;
  hasError: boolean;
  onRetry: () => void;
}

const SchemaReadinessContext = createContext<SchemaReadiness | undefined>(
  undefined,
);

export const SelectedSchemaProvider = ({
  children,
  projectId,
  dbVendorId,
}: SelectedSchemaProviderProps) => {
  const [moveQueue] = useState(() => new CanvasMoveQueue());
  const storageKey = getStorageKey(projectId);
  const queryClient = useQueryClient();

  const [selectedSchemaId, setSelectedSchemaIdState] = useState<string | null>(
    () => {
      try {
        const stored = localStorage.getItem(storageKey);
        return stored;
      } catch (error) {
        reportUnexpectedError(error, {
          context: `Failed to read localStorage key "${storageKey}".`,
        });
        return null;
      }
    },
  );

  const {
    data: schemas,
    isLoading: isSchemasLoading,
    isError: isSchemasError,
    refetch: refetchSchemas,
  } = useSchemas(projectId, dbVendorId !== undefined);
  const {
    mutate: createSchema,
    isError: isCreateSchemaError,
    isIdle: isCreateSchemaIdle,
    isPending: isCreateSchemaPending,
    reset: resetCreateSchema,
  } = useCreateSchema(projectId);
  // A previous provider instance may still own an in-flight create; subscribe
  // so the empty list is re-evaluated once it settles.
  const creatingSchemaCount = useIsMutating({
    mutationKey: erdKeys.createSchemaMutation(projectId),
  });

  const setSelectedSchemaId = useCallback(
    (schemaId: string | null) => {
      setSelectedSchemaIdState(schemaId);
      try {
        if (schemaId) {
          localStorage.setItem(storageKey, schemaId);
        } else {
          localStorage.removeItem(storageKey);
        }
      } catch (error) {
        reportUnexpectedError(error, {
          context: `Failed to write localStorage key "${storageKey}".`,
        });
      }
    },
    [storageKey],
  );

  const createInitialSchema = useCallback(() => {
    const isAlreadyCreating = queryClient.isMutating({
      mutationKey: erdKeys.createSchemaMutation(projectId),
    });
    if (isAlreadyCreating) return;

    createSchema({ projectId, name: 'schema1' });
  }, [queryClient, createSchema, projectId]);

  const activeSchemaId = useMemo(() => {
    if (!schemas || schemas.length === 0) return null;

    const selectedSchema = schemas.find(
      (schema) => schema.id === selectedSchemaId,
    );
    return selectedSchema?.id ?? schemas[0].id;
  }, [schemas, selectedSchemaId]);

  const activeSchema = useMemo(
    () => schemas?.find((schema) => schema.id === activeSchemaId) ?? null,
    [activeSchemaId, schemas],
  );

  useEffect(() => {
    if (dbVendorId === undefined || isSchemasLoading || !schemas) return;
    if (selectedSchemaId !== activeSchemaId) {
      setSelectedSchemaId(activeSchemaId);
    }
  }, [
    dbVendorId,
    isSchemasLoading,
    schemas,
    selectedSchemaId,
    activeSchemaId,
    setSelectedSchemaId,
  ]);

  const needsInitialSchema =
    dbVendorId !== undefined && !isSchemasLoading && schemas?.length === 0;

  useEffect(() => {
    if (!needsInitialSchema) {
      if (!isCreateSchemaIdle && !isCreateSchemaPending) {
        resetCreateSchema();
      }
      return;
    }

    if (isCreateSchemaIdle && creatingSchemaCount === 0) {
      createInitialSchema();
    }
  }, [
    needsInitialSchema,
    isCreateSchemaIdle,
    isCreateSchemaPending,
    creatingSchemaCount,
    resetCreateSchema,
    createInitialSchema,
  ]);

  const contextValue = useMemo(
    () =>
      activeSchemaId && dbVendorId !== undefined
        ? {
            projectId,
            moveQueue,
            dbVendorId,
            selectedSchemaId: activeSchemaId,
            selectedSchemaName: activeSchema?.name ?? '',
            setSelectedSchemaId,
          }
        : undefined,
    [
      projectId,
      moveQueue,
      dbVendorId,
      activeSchemaId,
      activeSchema,
      setSelectedSchemaId,
    ],
  );

  return (
    <SchemaReadinessContext.Provider
      value={{
        isReady: Boolean(contextValue) && !isSchemasLoading,
        hasError: !activeSchemaId && (isSchemasError || isCreateSchemaError),
        onRetry: isSchemasError
          ? () => {
              void refetchSchemas();
            }
          : createInitialSchema,
      }}
    >
      <SelectedSchemaContext.Provider value={contextValue}>
        {children}
      </SelectedSchemaContext.Provider>
    </SchemaReadinessContext.Provider>
  );
};

export const SelectedSchemaBoundary = ({
  children,
}: {
  children: ReactNode;
}) => {
  const readiness = useContext(SchemaReadinessContext);
  if (!readiness)
    throw new Error(
      'SelectedSchemaBoundary must be used within a SelectedSchemaProvider',
    );
  if (readiness.hasError) return <SchemaError onRetry={readiness.onRetry} />;
  if (!readiness.isReady) return <SchemaLoading />;
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallback={({ resetErrorBoundary }) => (
            <SchemaError onRetry={resetErrorBoundary} />
          )}
        >
          <Suspense fallback={<SchemaLoading />}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
};
