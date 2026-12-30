import type {
  ConstraintRowProps,
  ViewModeConstraintProps,
  EditModeConstraintProps,
} from '../types';
import {
  EditableRowBase,
  EditableNameInput,
  DeleteButton,
  ColumnItem,
  AddColumnSelector,
} from './EditableRowBase';
import { getColumnName } from '../utils/columnUtils';

export const ConstraintRow = ({
  constraint,
  tableColumns,
  isEditMode,
  onDeleteConstraint,
  onUpdateConstraintName,
  onAddColumnToConstraint,
  onRemoveColumnFromConstraint,
}: ConstraintRowProps) => {
  return (
    <EditableRowBase
      item={constraint}
      tableColumns={tableColumns}
      isEditMode={isEditMode}
      renderViewMode={(item, cols) => (
        <ViewModeConstraint constraint={item} tableColumns={cols} />
      )}
      renderEditMode={(item, cols) => (
        <EditModeConstraint
          constraint={item}
          tableColumns={cols}
          onDeleteConstraint={onDeleteConstraint}
          onUpdateConstraintName={onUpdateConstraintName}
          onAddColumnToConstraint={onAddColumnToConstraint}
          onRemoveColumnFromConstraint={onRemoveColumnFromConstraint}
        />
      )}
    />
  );
};

export const ViewModeConstraint = ({
  constraint,
  tableColumns,
}: ViewModeConstraintProps) => {
  const columnsStr = [...constraint.columns]
    .sort((a, b) => a.seqNo - b.seqNo)
    .map((col) => getColumnName(tableColumns, col.columnId))
    .join(', ');

  const kindLabel = constraint.kind === 'PRIMARY_KEY' ? 'PK' : 'UNIQUE';

  return (
    <div className="px-3 py-2.5">
      <div className="font-mono text-xs text-schemafy-dark-gray">
        <span className="font-medium text-schemafy-text">
          {constraint.name}
        </span>{' '}
        <span className="schemafy-badge px-1.5 py-0.5 text-[10px]">
          {kindLabel}
        </span>
        {columnsStr && (
          <>
            {' '}
            (<span className="text-schemafy-dark-gray">{columnsStr}</span>)
          </>
        )}
      </div>
    </div>
  );
};

export const EditModeConstraint = ({
  constraint,
  tableColumns,
  onDeleteConstraint,
  onUpdateConstraintName,
  onAddColumnToConstraint,
  onRemoveColumnFromConstraint,
}: EditModeConstraintProps) => {
  const availableColumns = tableColumns.filter(
    (col) => !constraint.columns.some((cCol) => cCol.columnId === col.id),
  );

  const kindLabel = constraint.kind === 'PRIMARY_KEY' ? 'PK' : 'UNIQUE';

  return (
    <div className="space-y-2.5 bg-schemafy-bg px-3.5 py-3 text-schemafy-text">
      <div className="flex items-center gap-2">
        <EditableNameInput
          name={constraint.name}
          placeholder="Constraint name"
          onNameChange={(newName) =>
            onUpdateConstraintName(constraint.id, newName)
          }
        />
        <span className="schemafy-badge px-2 py-1 font-mono text-xs">
          {kindLabel}
        </span>

        <DeleteButton
          onDelete={() => onDeleteConstraint(constraint.id)}
          title="Remove Constraint"
        />
      </div>

      <div className="ml-4 space-y-2">
        {constraint.columns
          .sort((a, b) => a.seqNo - b.seqNo)
          .map((constraintColumn) => (
            <ColumnItem
              key={constraintColumn.id}
              columnName={getColumnName(
                tableColumns,
                constraintColumn.columnId,
              )}
              onRemove={() => onRemoveColumnFromConstraint(constraintColumn.id)}
            />
          ))}

        <AddColumnSelector
          availableColumns={availableColumns}
          onAddColumn={(columnId) =>
            onAddColumnToConstraint(constraint.id, columnId)
          }
        />
      </div>
    </div>
  );
};
