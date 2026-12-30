import { Background, BackgroundVariant, MiniMap } from '@xyflow/react';
import { CustomControls } from './CustomControls';

const MINIMAP_NODE_COLOR = () => 'var(--color-schemafy-soft-blue)';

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

export const CanvasNavigation = () => (
  <>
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
  </>
);
