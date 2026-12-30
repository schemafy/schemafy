import { memo, useCallback, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { toast } from 'sonner';
import { getRandomColor } from '@/features/collaboration/utils';
import { collaborationStore } from '@/store/collaboration.store';
import type { TableProps, IndexCapabilities } from '../../types';
import { ColumnRow } from '../Column';
import { TableHeader } from '../TableHeader';
import { IndexSection } from '../IndexSection';
import { ConstraintSection } from '../ConstraintSection';
import {
  useDragAndDrop,
  useColumn,
  useTable,
  useColumns,
  useIndexes,
  useConstraints,
  useChangeColumnPosition,
} from '../../hooks';
import { useVendor } from '@/features/vendor';
import { useSelectedSchema } from '../../contexts';
import { ConnectionHandles } from './ConnectionHandles';

const TablePositionLock = observer(({ tableId }: { tableId: string }) => {
  const owner = collaborationStore.getRemoteLockOwner(
    'TABLE_POSITION',
    tableId,
  );
  if (!owner) return null;

  const editor = collaborationStore.participants.get(owner);
  const color = editor
    ? getRandomColor(editor.userId)
    : 'var(--color-schemafy-soft-blue)';
  const name = editor?.userName || 'Another editor';

  return (
    <div
      className="pointer-events-none absolute inset-0 rounded-xl outline-2"
      style={{ outlineColor: color }}
    >
      <span
        className="absolute bottom-full left-0 mb-1.5 flex max-w-full items-center gap-1.5 rounded-md border bg-schemafy-panel-strong px-2 py-1 text-xs font-medium text-schemafy-text"
        style={{ borderColor: color }}
        role="img"
        aria-label={`Table position locked by ${name}`}
      >
        <LockKeyhole size={13} className="shrink-0" aria-hidden />
        <span className="truncate">{name}</span>
      </span>
    </div>
  );
});

const TableNodeComponent = ({ data, id }: TableProps) => {
  const [isColumnEditMode, setIsColumnEditMode] = useState(false);
  const [pendingTypeColumns, setPendingTypeColumns] = useState<Set<string>>(
    new Set(),
  );

  const handleColumnPendingChange = useCallback(
    (columnId: string, isPending: boolean) => {
      setPendingTypeColumns((prev) => {
        const next = new Set(prev);
        if (isPending) next.add(columnId);
        else next.delete(columnId);
        return next;
      });
    },
    [],
  );

  const { dbVendorId } = useSelectedSchema();
  const {
    data: vendorData,
    isPending: isVendorPending,
    isError: isVendorError,
  } = useVendor(dbVendorId);
  const vendorTypes = vendorData?.datatypeMappings?.types ?? [];
  const indexCapabilities: IndexCapabilities = {
    supportedTypes: vendorData?.capabilities?.indexes.supportedTypes ?? [],
    sortDirectionTypes:
      vendorData?.capabilities?.indexes.sortDirectionTypes ?? [],
    status: isVendorError ? 'error' : isVendorPending ? 'loading' : 'ready',
  };

  const { columns, indexes, constraints } = data;

  const { updateColumn, saveAllPendingChanges: saveColumnAllPendingChanges } =
    useColumn(data.schemaId, id, data.tableName, constraints);

  const changeColumnPositionMutation = useChangeColumnPosition(data.schemaId);

  const tableActions = useTable({
    schemaId: data.schemaId,
    tableId: id,
    tableName: data.tableName,
  });

  const columnActions = useColumns({
    schemaId: data.schemaId,
    tableId: id,
    columns,
  });

  const indexActions = useIndexes({
    schemaId: data.schemaId,
    tableId: id,
    tableName: data.tableName,
    indexes,
    indexCapabilities,
  });

  const constraintActions = useConstraints({
    schemaId: data.schemaId,
    tableId: id,
    tableName: data.tableName,
    constraints,
  });

  const dragAndDrop = useDragAndDrop({
    items: columns,
    onReorder: (_newColumns, draggedColumnId, newIndex) => {
      changeColumnPositionMutation.mutate({
        columnId: draggedColumnId,
        data: { seqNo: newIndex },
      });
    },
  });

  const handleAddColumn = () => {
    columnActions.addColumn();
    setIsColumnEditMode(true);
  };

  const handleSaveAllPendingChanges = () => {
    if (pendingTypeColumns.size > 0) {
      toast.error('Please fill in the required type parameters.', {
        action: {
          label: 'Discard',
          onClick: () => {
            setPendingTypeColumns(new Set());
            saveColumnAllPendingChanges();
            indexActions.saveAllPendingChanges();
            constraintActions.saveAllPendingChanges();
            setIsColumnEditMode(false);
          },
        },
      });
      return;
    }
    saveColumnAllPendingChanges();
    indexActions.saveAllPendingChanges();
    constraintActions.saveAllPendingChanges();
    setIsColumnEditMode(false);
  };

  return (
    <div className="group relative min-w-56 overflow-visible rounded-xl">
      <ConnectionHandles nodeId={id} />
      <TablePositionLock tableId={id} />
      <div className="schemafy-node-card overflow-hidden rounded-xl">
        <TableHeader
          tableName={data.tableName}
          isEditing={tableActions.isEditingTableName}
          editingName={tableActions.editingTableName}
          isColumnEditMode={isColumnEditMode}
          onStartEdit={() => tableActions.setIsEditingTableName(true)}
          onSaveEdit={tableActions.saveTableName}
          onCancelEdit={() => tableActions.setIsEditingTableName(false)}
          onEditingNameChange={tableActions.setEditingTableName}
          onToggleColumnEditMode={() => setIsColumnEditMode(!isColumnEditMode)}
          onSaveAllPendingChanges={handleSaveAllPendingChanges}
          isAddingColumn={columnActions.isAddingColumn}
          onAddColumn={handleAddColumn}
          onDeleteTable={tableActions.deleteTable}
        />
        <div className="schemafy-scrollbar max-h-96 overflow-y-auto">
          {columns.map((column) => (
            <ColumnRow
              key={column.id}
              column={column}
              isEditMode={isColumnEditMode}
              isLastColumn={columns.length === 1}
              vendorTypes={vendorTypes}
              draggedItem={dragAndDrop.draggedItem}
              dragOverItem={dragAndDrop.dragOverItem}
              onDragStart={dragAndDrop.handleDragStart}
              onDragOver={dragAndDrop.handleDragOver}
              onDragLeave={dragAndDrop.handleDragLeave}
              onDrop={dragAndDrop.handleDrop}
              onDragEnd={dragAndDrop.handleDragEnd}
              onUpdateColumn={updateColumn}
              onRemoveColumn={columnActions.removeColumn}
              onPendingChange={handleColumnPendingChange}
            />
          ))}
        </div>
        {columns.length === 0 && (
          <div className="border-t border-schemafy-glass-border/70 p-4 text-center text-sm text-schemafy-dark-gray">
            Click + to add a column.
          </div>
        )}
        <IndexSection
          schemaId={data.schemaId}
          tableId={id}
          indexes={indexes}
          tableColumns={columns.map((col) => ({ id: col.id, name: col.name }))}
          isEditMode={isColumnEditMode}
          indexCapabilities={indexCapabilities}
          onCreateIndex={indexActions.createIndex}
          onDeleteIndex={indexActions.deleteIndex}
          onUpdateIndexName={indexActions.updateIndexName}
          onUpdateIndexType={indexActions.updateIndexType}
          onAddColumnToIndex={indexActions.addColumnToIndex}
          onRemoveColumnFromIndex={indexActions.removeColumnFromIndex}
          onUpdateSortDir={indexActions.updateSortDir}
        />
        <ConstraintSection
          schemaId={data.schemaId}
          tableId={id}
          constraints={constraints}
          tableColumns={columns.map((col) => ({ id: col.id, name: col.name }))}
          isEditMode={isColumnEditMode}
          onCreateConstraint={constraintActions.createConstraint}
          onDeleteConstraint={constraintActions.deleteConstraint}
          onUpdateConstraintName={constraintActions.updateConstraintName}
          onAddColumnToConstraint={constraintActions.addColumnToConstraint}
          onRemoveColumnFromConstraint={
            constraintActions.removeColumnFromConstraint
          }
        />
      </div>
    </div>
  );
};

export const TableNode = memo(TableNodeComponent);
