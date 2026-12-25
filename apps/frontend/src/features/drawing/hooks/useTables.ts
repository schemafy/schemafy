import { useCallback, useEffect, useRef, useState } from 'react';
import { type Node } from '@xyflow/react';
import type { TableData, Point } from '../types';
import {
  parseTableExtra,
  transformSnapshotToNode,
} from '../utils/tableHelpers';
import { generateUniqueName } from '../utils/nameGenerator';
import { useSelectedSchema } from '../contexts';
import { useSchemaSnapshots } from './useSchemaSnapshots';
import { useCreateTableWithExtra, useDeleteTable } from './useTableMutations';
import type { TableSnapshotResponse } from '../api';
import { useLatest } from './useLatest';
import { useTableDrag } from './useTableDrag';
import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';
import { previewStore } from '@/store/preview.store';
import type { PreviewEntry, TablePositionPreviewEntry } from '@/store';

const buildTableNodes = (
  snapshotsData: Record<string, TableSnapshotResponse>,
  schemaId: string,
) =>
  Object.values(snapshotsData).map((snapshot) =>
    transformSnapshotToNode(snapshot, schemaId),
  );

const applyTablePositionPreviews = (
  nodes: Node<TableData>[],
  previewPositions: Map<string, Point>,
) => {
  if (previewPositions.size === 0) return nodes;

  return nodes.map((node) => {
    const position = previewPositions.get(node.id);
    if (!position) return node;

    if (node.position.x === position.x && node.position.y === position.y) {
      return node;
    }

    return {
      ...node,
      position,
    };
  });
};

const isTablePositionPreview = (
  entry: PreviewEntry,
): entry is TablePositionPreviewEntry => entry.kind === 'TABLE_POSITION';

const getTablePositionPreviewMap = (schemaId: string) => {
  const previewPositions = new Map<string, Point>();

  for (const entry of previewStore.previews.values()) {
    if (isTablePositionPreview(entry) && entry.schemaId === schemaId) {
      previewPositions.set(entry.tableId, entry.position);
    }
  }

  return previewPositions;
};

export const useTables = (
  canEditProject: boolean,
  moveQueue: CanvasMoveQueue,
  pendingPositions: TablePositionPreviewEntry[],
) => {
  const { selectedSchemaId } = useSelectedSchema();
  const { data: schemaSnapshots } = useSchemaSnapshots(selectedSchemaId);
  const snapshotsData = schemaSnapshots.snapshots;
  const tablePositionPreviewEntries = [
    ...previewStore.previews.values(),
  ].filter(
    (entry): entry is TablePositionPreviewEntry =>
      isTablePositionPreview(entry) && entry.schemaId === selectedSchemaId,
  );
  const tablePositionPreviewKey = tablePositionPreviewEntries
    .map((entry) => `${entry.tableId}:${entry.position.x}:${entry.position.y}`)
    .sort()
    .join('|');

  const snapshotsRef = useLatest(snapshotsData);
  const previousSnapshotsRef = useRef<Record<
    string,
    TableSnapshotResponse
  > | null>(null);
  const previousSchemaIdRef = useRef(selectedSchemaId);
  const previousPreviews = useRef(new Map<string, Point>());
  const { mutate: createTableWithExtra } =
    useCreateTableWithExtra(selectedSchemaId);
  const { mutate: deleteTable } = useDeleteTable(selectedSchemaId);

  const [tables, setTables] = useState<Node<TableData>[]>(() =>
    applyTablePositionPreviews(
      buildTableNodes(snapshotsData, selectedSchemaId),
      getTablePositionPreviewMap(selectedSchemaId),
    ),
  );

  const restorePosition = useCallback(
    (schemaId: string, tableId: string) => {
      if (schemaId !== previousSchemaIdRef.current) return;
      const snapshot = snapshotsRef.current[tableId];
      if (!snapshot) return;

      const previewPosition = getTablePositionPreviewMap(schemaId).get(tableId);
      const savedPosition = parseTableExtra(snapshot.table.extra).position;
      const defaultPosition = { x: 0, y: 0 };

      const position = previewPosition ?? savedPosition ?? defaultPosition;
      setTables((nodes) =>
        nodes.map((node) =>
          node.id === tableId ? { ...node, position } : node,
        ),
      );
    },
    [snapshotsRef],
  );
  const tableDrag = useTableDrag(selectedSchemaId, moveQueue, restorePosition);

  useEffect(() => {
    const previousSnapshots = previousSnapshotsRef.current;
    const schemaChanged = previousSchemaIdRef.current !== selectedSchemaId;

    if (
      !schemaChanged &&
      previousSnapshots &&
      previousSnapshots !== snapshotsData
    ) {
      for (const id of Object.keys(previousSnapshots)) {
        if (!snapshotsData[id]) tableDrag.cancelDrag(id);
      }
    }
    previousSnapshotsRef.current = snapshotsData;
    previousSchemaIdRef.current = selectedSchemaId;
    const tablePositionPreviewMap =
      getTablePositionPreviewMap(selectedSchemaId);

    for (const entry of pendingPositions) {
      if (
        entry.schemaId === selectedSchemaId &&
        !tablePositionPreviewMap.has(entry.tableId)
      ) {
        tablePositionPreviewMap.set(entry.tableId, entry.position);
      }
    }

    const oldPreviews = previousPreviews.current;
    previousPreviews.current = tablePositionPreviewMap;

    setTables((previousTables) => {
      if (!previousSnapshots || schemaChanged) {
        return applyTablePositionPreviews(
          buildTableNodes(snapshotsData, selectedSchemaId),
          tablePositionPreviewMap,
        );
      }

      const previousNodesById = new Map(
        previousTables.map((table) => [table.id, table]),
      );

      Object.values(snapshotsData).forEach((snapshot) => {
        const tableId = snapshot.table.id;
        const previousSnapshot = previousSnapshots[tableId];

        const previewCleared =
          oldPreviews.has(tableId) && !tablePositionPreviewMap.has(tableId);
        if (previousSnapshot !== snapshot || previewCleared) {
          previousNodesById.set(
            tableId,
            transformSnapshotToNode(snapshot, selectedSchemaId),
          );
        }
      });

      return applyTablePositionPreviews(
        Object.values(snapshotsData).map(
          (snapshot) => previousNodesById.get(snapshot.table.id)!,
        ),
        tablePositionPreviewMap,
      );
    });
  }, [
    selectedSchemaId,
    snapshotsData,
    tablePositionPreviewKey,
    tableDrag,
    pendingPositions,
  ]);

  const addTable = useCallback(
    (position: Point) => {
      if (!canEditProject) return;

      const existingTableNames = Object.values(snapshotsRef.current).map(
        (snapshot) => snapshot.table.name,
      );

      const newTableName = generateUniqueName(existingTableNames, 'Table');
      createTableWithExtra({
        request: {
          schemaId: selectedSchemaId,
          name: newTableName,
          charset: '',
          collation: '',
        },
        extra: { position },
      });
    },
    [canEditProject, createTableWithExtra, selectedSchemaId, snapshotsRef],
  );

  const onNodesDelete = useCallback(
    (deletedNodes: Node<TableData>[]) => {
      if (!canEditProject) return;

      deletedNodes.forEach((node) => {
        deleteTable(node.id);
      });
    },
    [canEditProject, deleteTable],
  );

  return {
    tables,
    addTable,
    tableDrag,
    onNodesDelete,
  };
};
