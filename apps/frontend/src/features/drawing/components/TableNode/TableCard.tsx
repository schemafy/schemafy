import type { ReactNode } from 'react';
import { ConnectionHandles } from './ConnectionHandles';

type TableCardProps = {
  id: string;
  isConnectable: boolean;
  children: ReactNode;
};

export const TableCard = ({ id, isConnectable, children }: TableCardProps) => (
  <div
    className={`relative min-w-56 overflow-visible rounded-xl ${isConnectable ? 'group' : ''}`}
  >
    <ConnectionHandles nodeId={id} isConnectable={isConnectable} />
    <div className="schemafy-node-card overflow-hidden rounded-xl">
      {children}
    </div>
  </div>
);
