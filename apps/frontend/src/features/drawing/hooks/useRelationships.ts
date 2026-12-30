import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Connection, Edge, EdgeChange } from '@xyflow/react';
import { toast } from 'sonner';
import type { RelationshipExtraPreviewEntry } from '@/store/preview.types';
import { previewStore } from '@/store/preview.store';
import { useSelectedSchema } from '../contexts';
import { useSchemaSnapshots } from './useSchemaSnapshots';
import {
  useChangeRelationshipCardinality,
  useChangeRelationshipKind,
  useChangeRelationshipName,
  useCreateRelationshipWithExtra,
  useDeleteRelationship,
} from './useRelationshipMutations';
import {
  createEdgeConverter,
  findRelationshipById,
  validateConnection,
} from '../utils/relationshipHelpers';
import type { RelationshipConfig, RelationshipExtra } from '../types';
import { RELATIONSHIP_TYPES } from '../types';
import { useLatest } from './useLatest';
import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { useRelationshipDrag } from './useRelationshipDrag';

export const useRelationships = (
  relationshipConfig: RelationshipConfig,
  moveQueue: CanvasMoveQueue,
  canEditProject: boolean,
  pendingRelationships: RelationshipExtraPreviewEntry[],
) => {
  const { selectedSchemaId } = useSelectedSchema();
  const { data: schemaSnapshots } = useSchemaSnapshots(selectedSchemaId);
  const snapshotsData = schemaSnapshots.snapshots;
  const controlPointDrag = useRelationshipDrag(selectedSchemaId, moveQueue);
  const snapshotsRef = useLatest(snapshotsData);
  const relationshipConfigRef = useLatest(relationshipConfig);
  const { mutate: createRelationshipWithExtra } =
    useCreateRelationshipWithExtra(selectedSchemaId);
  const { mutate: changeRelationshipName } =
    useChangeRelationshipName(selectedSchemaId);
  const { mutate: changeRelationshipKind } =
    useChangeRelationshipKind(selectedSchemaId);
  const { mutate: changeRelationshipCardinality } =
    useChangeRelationshipCardinality(selectedSchemaId);
  const { mutate: deleteRelationshipMutation } =
    useDeleteRelationship(selectedSchemaId);

  const [selectedRelationship, setSelectedRelationship] = useState<
    string | null
  >(null);
  const convertEdges = useMemo(
    () => createEdgeConverter(canEditProject ? controlPointDrag : undefined),
    [canEditProject, controlPointDrag],
  );
  const edges = useMemo(
    () => convertEdges(snapshotsData),
    [convertEdges, snapshotsData],
  );

  const previews = new Map<string, RelationshipExtra>();
  for (const entry of [
    ...pendingRelationships,
    ...previewStore.previews.values(),
  ]) {
    if (
      entry.kind === 'RELATIONSHIP_EXTRA' &&
      entry.schemaId === selectedSchemaId
    ) {
      previews.set(entry.relationshipId, entry.extra);
    }
  }

  // Bind the draft and the saved points in the same render to avoid flashing the old path.
  const relationships =
    controlPointDrag.hasActiveMoves() ||
    selectedRelationship ||
    previews.size > 0
      ? edges.map((edge) => {
          const draft = controlPointDrag.draft(edge.id);
          const selected = edge.id === selectedRelationship;
          const preview = previews.get(edge.id);
          if (!draft && !preview)
            return selected ? { ...edge, selected } : edge;
          return {
            ...edge,
            selected,
            data: { ...edge.data, ...preview, controlPointDraft: draft },
          };
        })
      : edges;

  useEffect(() => {
    if (
      selectedRelationship &&
      !edges.some((edge) => edge.id === selectedRelationship)
    ) {
      setSelectedRelationship(null);
    }
  }, [edges, selectedRelationship]);

  const createRelationshipFromValidation = useCallback(
    (
      validation: {
        fkTableId: string;
        pkTableId: string;
      },
      connection: Connection,
    ) => {
      const currentRelationshipConfig = relationshipConfigRef.current;
      const typeConfig = RELATIONSHIP_TYPES[currentRelationshipConfig.type];
      const kind = currentRelationshipConfig.isNonIdentifying
        ? 'NON_IDENTIFYING'
        : 'IDENTIFYING';

      const isSameDirection = connection.source === validation.fkTableId;
      const fkHandle =
        (isSameDirection ? connection.sourceHandle : connection.targetHandle) ??
        undefined;
      const pkHandle =
        (isSameDirection ? connection.targetHandle : connection.sourceHandle) ??
        undefined;
      const extra: RelationshipExtra = {
        fkHandle,
        pkHandle,
      };

      createRelationshipWithExtra({
        request: {
          fkTableId: validation.fkTableId,
          pkTableId: validation.pkTableId,
          kind,
          cardinality: typeConfig.cardinality,
        },
        extra,
      });
    },
    [createRelationshipWithExtra, relationshipConfigRef],
  );

  const onConnect = useCallback(
    (params: Connection) => {
      const validation = validateConnection({
        snapshots: snapshotsRef.current,
        connection: params,
      });

      if (!validation.isValid) {
        if (validation.error) {
          toast.error(validation.error);
        }
        return;
      }

      createRelationshipFromValidation(validation, params);
    },
    [createRelationshipFromValidation, snapshotsRef],
  );

  const onRelationshipsChange = useCallback(
    (changes: EdgeChange[]) => {
      changes
        .filter((change) => change.type === 'remove')
        .forEach((change) => {
          deleteRelationshipMutation(change.id);
        });
    },
    [deleteRelationshipMutation],
  );

  const onRelationshipClick = useCallback(
    (event: React.MouseEvent, relationship: Edge) => {
      event.stopPropagation();
      setSelectedRelationship(relationship.id);
    },
    [],
  );

  const updateRelationshipConfig = useCallback(
    (relationshipId: string, config: RelationshipConfig) => {
      const relationshipSnapshot = findRelationshipById(
        snapshotsRef.current,
        relationshipId,
      );

      if (!relationshipSnapshot) {
        toast.error('Relationship not found');
        return;
      }

      const { relationship } = relationshipSnapshot;
      const typeConfig = RELATIONSHIP_TYPES[config.type];
      const newKind = config.isNonIdentifying
        ? 'NON_IDENTIFYING'
        : 'IDENTIFYING';

      const needsKindUpdate = relationship.kind !== newKind;
      const needsCardinalityUpdate =
        relationship.cardinality !== typeConfig.cardinality;

      if (needsKindUpdate) {
        changeRelationshipKind(
          { relationshipId, data: { kind: newKind } },
          {
            onSuccess: () => {
              if (needsCardinalityUpdate) {
                changeRelationshipCardinality({
                  relationshipId,
                  data: { cardinality: typeConfig.cardinality },
                });
              }
            },
          },
        );
      } else if (needsCardinalityUpdate) {
        changeRelationshipCardinality({
          relationshipId,
          data: { cardinality: typeConfig.cardinality },
        });
      }
    },
    [changeRelationshipCardinality, changeRelationshipKind, snapshotsRef],
  );

  const deleteRelationship = useCallback(
    (relationshipId: string) => {
      deleteRelationshipMutation(relationshipId);
      setSelectedRelationship(null);
    },
    [deleteRelationshipMutation],
  );

  const updateRelationshipName = useCallback(
    (relationshipId: string, newName: string) => {
      changeRelationshipName({
        relationshipId,
        data: { newName },
      });
    },
    [changeRelationshipName],
  );

  return {
    hasActiveMoves: controlPointDrag.hasActiveMoves,
    relationships,
    selectedRelationship,
    onConnect,
    onRelationshipsChange,
    onRelationshipClick,
    updateRelationshipConfig,
    deleteRelationship,
    updateRelationshipName,
    setSelectedRelationship,
  };
};
