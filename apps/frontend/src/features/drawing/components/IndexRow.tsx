import type {
  IndexRowProps,
  ViewModeIndexProps,
  EditModeIndexProps,
  IndexType,
  IndexSortDir,
} from '../types';
import {
  getDefaultIndexType,
  getCapabilitiesUnavailableMessage,
  canSelectIndexType,
  canEditSortDirection,
  canDisplaySortDirection,
} from '../utils/indexUtils';
import {
  Select,
  SelectGroup,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components';
import {
  EditableRowBase,
  EditableNameInput,
  DeleteButton,
  ColumnItem,
  AddColumnSelector,
} from './EditableRowBase';
import { getColumnName } from '../utils/columnUtils';

export const IndexRow = ({
  index,
  tableColumns,
  isEditMode,
  indexCapabilities,
  onDeleteIndex,
  onUpdateIndexName,
  onUpdateIndexType,
  onAddColumnToIndex,
  onRemoveColumnFromIndex,
  onUpdateSortDir,
}: IndexRowProps) => {
  return (
    <EditableRowBase
      item={index}
      tableColumns={tableColumns}
      isEditMode={isEditMode}
      renderViewMode={(item, cols) => (
        <ViewModeIndex
          index={item}
          tableColumns={cols}
          indexCapabilities={indexCapabilities}
        />
      )}
      renderEditMode={(item, cols) => (
        <EditModeIndex
          index={item}
          tableColumns={cols}
          indexCapabilities={indexCapabilities}
          onDeleteIndex={onDeleteIndex}
          onUpdateIndexName={onUpdateIndexName}
          onUpdateIndexType={onUpdateIndexType}
          onAddColumnToIndex={onAddColumnToIndex}
          onRemoveColumnFromIndex={onRemoveColumnFromIndex}
          onUpdateSortDir={onUpdateSortDir}
        />
      )}
    />
  );
};

export const ViewModeIndex = ({
  index,
  tableColumns,
  indexCapabilities,
}: ViewModeIndexProps) => {
  const showSortDirection = indexCapabilities
    ? canDisplaySortDirection(indexCapabilities, index.type)
    : index.type === 'BTREE';
  const columnsStr = [...index.columns]
    .sort((a, b) => a.seqNo - b.seqNo)
    .map((col) =>
      showSortDirection
        ? `${getColumnName(tableColumns, col.columnId)} ${col.sortDir}`
        : getColumnName(tableColumns, col.columnId),
    )
    .join(', ');
  const defaultType =
    indexCapabilities && getDefaultIndexType(indexCapabilities);

  return (
    <div className="px-3 py-2.5">
      <div className="font-mono text-xs text-schemafy-dark-gray">
        <span className="font-medium text-schemafy-text">{index.name}</span>
        {columnsStr && (
          <>
            {' '}
            (<span className="text-schemafy-dark-gray">{columnsStr}</span>)
          </>
        )}
        {index.type !== defaultType && (
          <>
            {' '}
            <span className="text-schemafy-dark-gray">USING {index.type}</span>
          </>
        )}
      </div>
      {index.comment && (
        <div className="ml-4 mt-1 text-xs text-schemafy-dark-gray">
          /* {index.comment} */
        </div>
      )}
    </div>
  );
};

export const EditModeIndex = ({
  index,
  tableColumns,
  indexCapabilities,
  onDeleteIndex,
  onUpdateIndexName,
  onUpdateIndexType,
  onAddColumnToIndex,
  onRemoveColumnFromIndex,
  onUpdateSortDir,
}: EditModeIndexProps) => {
  const canChangeType = canSelectIndexType(indexCapabilities);
  const isCapabilitiesReady = indexCapabilities.status === 'ready';
  const sortDirectionSupported = canEditSortDirection(
    indexCapabilities,
    index.type,
  );
  const availableColumns = tableColumns.filter(
    (col) => !index.columns.some((idxCol) => idxCol.columnId === col.id),
  );

  return (
    <div className="space-y-2.5 bg-schemafy-bg px-3.5 py-3 text-schemafy-text">
      <div className="flex items-center gap-2">
        <EditableNameInput
          name={index.name}
          placeholder="Index name"
          onNameChange={(newName) => onUpdateIndexName(index.id, newName)}
        />
        <span
          title={
            canChangeType
              ? undefined
              : getCapabilitiesUnavailableMessage(indexCapabilities)
          }
        >
          <Select
            onValueChange={(value) =>
              onUpdateIndexType(index.id, value as IndexType)
            }
            value={index.type}
            disabled={!canChangeType}
          >
            <SelectTrigger className="schemafy-focus-ring w-[6.5rem] rounded-lg border border-schemafy-glass-border bg-schemafy-secondary/60 px-2 py-1.5 font-mono text-xs disabled:pointer-events-none">
              <SelectValue placeholder={index.type} />
            </SelectTrigger>
            <SelectContent popover="auto">
              <SelectGroup>
                {indexCapabilities.supportedTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </span>

        <DeleteButton
          onDelete={() => onDeleteIndex(index.id)}
          title="Remove Index"
        />
      </div>

      <div className="ml-4 space-y-2">
        {index.columns
          .sort((a, b) => a.seqNo - b.seqNo)
          .map((indexColumn) => (
            <ColumnItem
              key={indexColumn.id}
              columnName={getColumnName(tableColumns, indexColumn.columnId)}
              onRemove={() => onRemoveColumnFromIndex(indexColumn.id)}
              additionalControls={
                !isCapabilitiesReady || sortDirectionSupported ? (
                  <span
                    title={
                      isCapabilitiesReady
                        ? undefined
                        : getCapabilitiesUnavailableMessage(indexCapabilities)
                    }
                  >
                    <Select
                      onValueChange={(value) =>
                        onUpdateSortDir(indexColumn.id, value as IndexSortDir)
                      }
                      value={indexColumn.sortDir}
                      disabled={!isCapabilitiesReady}
                    >
                      <SelectTrigger className="schemafy-focus-ring w-[6.5rem] rounded-lg border border-schemafy-glass-border bg-schemafy-secondary/60 px-2 py-1.5 font-mono text-xs disabled:pointer-events-none">
                        <SelectValue placeholder={indexColumn.sortDir} />
                      </SelectTrigger>
                      <SelectContent popover="auto">
                        <SelectGroup>
                          <SelectItem value="ASC">ASC</SelectItem>
                          <SelectItem value="DESC">DESC</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </span>
                ) : undefined
              }
            />
          ))}

        <AddColumnSelector
          availableColumns={availableColumns}
          onAddColumn={(columnId) => onAddColumnToIndex(index.id, columnId)}
        />
      </div>
    </div>
  );
};
