import { createContext, useContext } from 'react';

import type { CanvasMoveQueue } from '../utils/canvasMoveQueue';

interface SelectedSchemaContextType {
  moveQueue: CanvasMoveQueue;
  projectId: string;
  dbVendorId: number;
  selectedSchemaId: string;
  selectedSchemaName: string;
  setSelectedSchemaId: (schemaId: string | null) => void;
}

export const SelectedSchemaContext = createContext<
  SelectedSchemaContextType | undefined
>(undefined);

export const useSelectedSchema = () => {
  const context = useContext(SelectedSchemaContext);
  if (context === undefined) {
    throw new Error(
      'useSelectedSchema must be used within a SelectedSchemaProvider',
    );
  }
  return context;
};
