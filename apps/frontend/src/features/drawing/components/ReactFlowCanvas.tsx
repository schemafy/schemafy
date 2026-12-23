import { memo, useState, useEffect, useCallback, useMemo } from 'react';
import {
  ReactFlow,
  MiniMap,
  Background,
  BackgroundVariant,
  ConnectionMode,
  applyNodeChanges,
  type Node,
  type NodeChange,
  type OnNodeDrag,
  type Edge,
  type EdgeChange,
  type Connection,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useSelectedSchema } from '../contexts';
import type { useTableDrag } from '../hooks/useTableDrag';
import type { TableData } from '../types';
import type { MemoData } from '@/features/memo/hooks/memo.helper';
import { TableNode } from './TableNode/index';
import { Memo } from '@/features/memo/components';
import { RelationshipMarker } from './RelationshipMarker';
import { CustomControls } from './CustomControls';
import { CustomSmoothStepEdge } from './CustomSmoothStepEdge';
import { CustomConnectionLine } from './CustomConnectionLine';
import { TablePreview } from './TablePreview';
import { MemoPreview } from '@/features/memo/components';

const NODE_TYPES = {
  table: TableNode,
  memo: Memo,
};

const EDGE_TYPES = {
  customSmoothStep: CustomSmoothStepEdge,
};

const MINIMAP_NODE_COLOR = () => 'var(--color-schemafy-soft-blue)';

// React Flow uses style width/height for SVG viewBox math, so these must be numeric CSS pixels.
const MINIMAP_WIDTH = 176;
const MINIMAP_HEIGHT = 112;

const MINIMAP_STYLE = {
  backgroundColor: 'hsl(var(--schemafy-panel))',
  border: '1px solid hsl(var(--schemafy-glass-border))',
  boxShadow: 'none',
  borderRadius: '14px',
  overflow: 'hidden' as const,
  position: 'absolute' as const,
  bottom: '1.5rem',
  right: '1.5rem',
  margin: '0',
  backdropFilter: 'none',
  width: MINIMAP_WIDTH,
  height: MINIMAP_HEIGHT,
};

const PRO_OPTIONS = { hideAttribution: true };

const areSameNodes = (prev: Node[], next: Node[]) =>
  prev.length === next.length &&
  prev.every((node, index) => node === next[index]);

interface ReactFlowCanvasProps {
  tables: Node<TableData>[];
  memos: Node<MemoData>[];
  relationships: Edge[];
  activeTool: string;
  tableDrag: ReturnType<typeof useTableDrag>;
  onTablesDelete: (nodes: Node<TableData>[]) => void;
  onMemosChange: (changes: NodeChange[]) => void;
  onRelationshipsChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  onRelationshipClick: (event: React.MouseEvent, edge: Edge) => void;
  handleMoveEnd: (
    ...args: Parameters<
      NonNullable<React.ComponentProps<typeof ReactFlow>['onMoveEnd']>
    >
  ) => void;
  handlePaneClick: (event: React.MouseEvent) => void;
  handleMouseMove: (event: React.MouseEvent) => void;
  canEditProject: boolean;
}

const ReactFlowCanvasComponent = ({
  tables,
  memos,
  relationships,
  activeTool,
  tableDrag,
  onTablesDelete,
  onMemosChange,
  onRelationshipsChange,
  onConnect,
  onRelationshipClick,
  handleMoveEnd,
  handlePaneClick,
  handleMouseMove,
  canEditProject,
}: ReactFlowCanvasProps) => {
  const { selectedSchemaId } = useSelectedSchema();
  const tableIds = useMemo(() => new Set(tables.map((t) => t.id)), [tables]);
  const memoIds = useMemo(() => new Set(memos.map((m) => m.id)), [memos]);

  const [localNodes, setLocalNodes] = useState<Node[]>(() => [
    ...tables,
    ...memos,
  ]);

  useEffect(() => {
    setLocalNodes((previousNodes) => {
      const previousNodeMap = new Map(previousNodes.map((n) => [n.id, n]));

      const nextNodes = [...tables, ...memos].map((node) => {
        const prev = previousNodeMap.get(node.id);
        const draft = tableDrag.position(node.id);
        if (draft)
          return { ...node, position: draft, measured: prev?.measured };
        if (!prev || prev === node) return prev ?? node;

        if (
          prev.position.x === node.position.x &&
          prev.position.y === node.position.y &&
          prev.data === node.data
        ) {
          return prev;
        }

        if (node.type === 'table' && prev.measured)
          return { ...node, measured: prev.measured };
        return node;
      });

      return areSameNodes(previousNodes, nextNodes) ? previousNodes : nextNodes;
    });
  }, [tables, memos, tableDrag]);

  const handleNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const positions = changes.filter((change) => change.type === 'position');
      const isTableGroup =
        positions.length > 1 && positions.some(({ id }) => tableIds.has(id));
      const accepted = changes.filter((change) => {
        if (change.type !== 'position') return true;
        if (isTableGroup) return false;
        return (
          change.dragging === undefined ||
          !tableIds.has(change.id) ||
          tableDrag.isDragging(change.id)
        );
      });
      setLocalNodes((nds) => applyNodeChanges(accepted, nds));

      if (!canEditProject) return;

      const memoChanges: NodeChange[] = [];

      accepted.forEach((change) => {
        if (!('id' in change)) return;
        if (change.type === 'position' && change.dragging) return;

        if (memoIds.has(change.id)) {
          memoChanges.push(change);
        }
      });

      if (memoChanges.length > 0) onMemosChange(memoChanges);
    },
    [canEditProject, memoIds, onMemosChange, tableDrag, tableIds],
  );

  const handleNodeDragStart = useCallback<OnNodeDrag>(
    (_, node, draggedNodes) => {
      if (!canEditProject || !tableIds.has(node.id)) return;
      if (draggedNodes.length > 1) return;
      tableDrag.start(node.id, node.position);
    },
    [canEditProject, tableDrag, tableIds],
  );

  const handleNodeDrag = useCallback<OnNodeDrag>(
    (_, node) => {
      if (!tableIds.has(node.id)) return;
      tableDrag.move(node.id, node.position);
    },
    [tableDrag, tableIds],
  );

  const handleNodeDragStop = useCallback<OnNodeDrag>(
    (_, node) => {
      if (!tableIds.has(node.id)) return;
      tableDrag.stop(node.id, node.position);
    },
    [tableDrag, tableIds],
  );

  const handleNodesDelete = useCallback(
    (deletedNodes: Node[]) => {
      if (!canEditProject) return;

      const tableNodes: Node<TableData>[] = [];

      deletedNodes.forEach((node) => {
        if (tableIds.has(node.id)) {
          tableNodes.push(node as Node<TableData>);
        }
      });

      if (tableNodes.length > 0) onTablesDelete(tableNodes);
    },
    [canEditProject, tableIds, onTablesDelete],
  );

  return (
    <div
      onTouchMoveCapture={(event) => {
        // React Flow aborts a multi-touch drag without firing onNodeDragStop.
        if (event.touches.length < 2) return;
        for (const table of tables) {
          if (!tableDrag.isDragging(table.id)) continue;
          tableDrag.cancelDrag(table.id);
          const position = tableDrag.position(table.id) ?? table.position;
          setLocalNodes((nodes) =>
            nodes.map((node) =>
              node.id === table.id
                ? { ...node, position, dragging: false }
                : node,
            ),
          );
        }
      }}
      style={{ cursor: activeTool === 'hand' ? 'grab' : 'default' }}
      className="h-full w-full bg-schemafy-canvas"
    >
      <RelationshipMarker />
      {/* Rebuild handle bounds after a schema load suspends the canvas. */}
      <ReactFlow
        key={selectedSchemaId}
        nodes={localNodes}
        edges={relationships}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onNodesDelete={handleNodesDelete}
        onEdgesChange={onRelationshipsChange}
        onPaneClick={handlePaneClick}
        onPaneMouseMove={handleMouseMove}
        onMoveEnd={handleMoveEnd}
        nodesDraggable={canEditProject && activeTool !== 'hand'}
        nodesConnectable={canEditProject}
        elementsSelectable={canEditProject && activeTool !== 'hand'}
        panOnDrag={activeTool === 'hand'}
        onConnect={canEditProject ? onConnect : undefined}
        onEdgeClick={onRelationshipClick}
        edgesReconnectable={false}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        connectionLineComponent={CustomConnectionLine}
        proOptions={PRO_OPTIONS}
        connectionMode={ConnectionMode.Loose}
        fitView={false}
        minZoom={0.1}
        maxZoom={4}
        className="schemafy-scrollbar"
      >
        <MiniMap
          nodeColor={MINIMAP_NODE_COLOR}
          maskColor="hsl(var(--schemafy-bg) / 0.16)"
          style={MINIMAP_STYLE}
          zoomable
          pannable
        />
        <CustomControls />
        <Background
          variant={BackgroundVariant.Dots}
          color="var(--color-schemafy-canvas-dot)"
          gap={20}
          size={1}
        />
        {canEditProject && activeTool === 'table' && <TablePreview />}
        {canEditProject && activeTool === 'memo' && <MemoPreview />}
      </ReactFlow>
    </div>
  );
};

export const ReactFlowCanvas = memo(ReactFlowCanvasComponent);
