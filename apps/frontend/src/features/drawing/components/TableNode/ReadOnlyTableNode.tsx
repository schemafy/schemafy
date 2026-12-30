import { memo, type ReactNode } from 'react';
import type { TableProps } from '../../types';
import { ViewModeColumn } from '../Column/ViewModeColumn';
import { ViewModeConstraint } from '../ConstraintRow';
import { ViewModeIndex } from '../IndexRow';
import { TableName } from '../TableHeader';
import { TableCard } from './TableCard';

const TableSection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="border-t border-schemafy-glass-border/55">
    <div className="bg-schemafy-secondary/35 px-3 py-1.5 font-overline-xs text-schemafy-dark-gray">
      {title}
    </div>
    {children}
  </div>
);

export const ReadOnlyTableNode = memo(({ id, data }: TableProps) => {
  const { tableName, columns, indexes, constraints } = data;
  const uniqueConstraints = constraints.filter(({ kind }) => kind === 'UNIQUE');

  return (
    <TableCard id={id} isConnectable={false}>
      <div className="flex items-center gap-2.5 border-b border-schemafy-glass-border/65 bg-schemafy-table-header-bg px-3 py-2.5 text-schemafy-text">
        <TableName tableName={tableName} />
      </div>
      <div className="nowheel nopan pointer-events-auto schemafy-scrollbar max-h-96 divide-y divide-schemafy-glass-border/45 overflow-y-auto">
        {columns.map((column) => (
          <ViewModeColumn key={column.id} column={column} />
        ))}
        {!columns.length && (
          <p className="p-4 text-center text-sm text-schemafy-dark-gray">
            No columns
          </p>
        )}
      </div>
      {indexes.length > 0 && (
        <TableSection title="INDEXES">
          {indexes.map((index) => (
            <ViewModeIndex
              key={index.id}
              index={index}
              tableColumns={columns}
            />
          ))}
        </TableSection>
      )}
      {uniqueConstraints.length > 0 && (
        <TableSection title="CONSTRAINTS">
          {uniqueConstraints.map((constraint) => (
            <ViewModeConstraint
              key={constraint.id}
              constraint={constraint}
              tableColumns={columns}
            />
          ))}
        </TableSection>
      )}
    </TableCard>
  );
});
