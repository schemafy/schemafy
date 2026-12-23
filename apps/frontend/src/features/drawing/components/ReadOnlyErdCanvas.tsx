import { useMemo } from 'react';
import { ConnectionMode, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { SchemaSnapshotsResponse } from '../api';
import { convertSnapshotsToEdges } from '../utils/relationshipHelpers';
import { transformSnapshotToNode } from '../utils/tableHelpers';
import { CanvasNavigation } from './CanvasNavigation';
import { CustomSmoothStepEdge } from './CustomSmoothStepEdge';
import { RelationshipMarker } from './RelationshipMarker';
import { ReadOnlyTableNode } from './TableNode/ReadOnlyTableNode';

const nodeTypes = { table: ReadOnlyTableNode };
const edgeTypes = { customSmoothStep: CustomSmoothStepEdge };
const proOptions = { hideAttribution: true };

type ReadOnlyErdCanvasProps = {
  schemaId: string;
  snapshots: SchemaSnapshotsResponse['snapshots'];
};

export const ReadOnlyErdCanvas = ({
  schemaId,
  snapshots,
}: ReadOnlyErdCanvasProps) => {
  const nodes = useMemo(
    () =>
      Object.values(snapshots).map((snapshot) =>
        transformSnapshotToNode(snapshot, schemaId),
      ),
    [schemaId, snapshots],
  );
  const edges = useMemo(() => convertSnapshotsToEdges(snapshots), [snapshots]);

  return (
    <div className="relative h-full w-full bg-schemafy-canvas">
      <RelationshipMarker />
      <ReactFlow
        key={schemaId}
        defaultNodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesReconnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        panOnDrag
        fitView
        minZoom={0.1}
        maxZoom={4}
        proOptions={proOptions}
      >
        <CanvasNavigation />
      </ReactFlow>
    </div>
  );
};
