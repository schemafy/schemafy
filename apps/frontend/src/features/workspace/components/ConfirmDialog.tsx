import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components';
import { reportUnexpectedError } from '@/lib';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
}

export const ConfirmDialog = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: ConfirmDialogProps) => {
  const [isConfirming, setIsConfirming] = useState(false);

  const handleConfirm = async () => {
    if (isConfirming) return;

    setIsConfirming(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (error) {
      reportUnexpectedError(error, {
        context: 'Unexpected error while confirming the dialog action.',
        userMessage: 'Something went wrong. Please try again.',
      });
    } finally {
      setIsConfirming(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isConfirming) onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="font-body-sm text-schemafy-dark-gray py-2">
          {description}
        </p>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            disabled={isConfirming}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="none"
            size="sm"
            className="bg-schemafy-destructive text-white"
            disabled={isConfirming}
            onClick={() => void handleConfirm()}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
