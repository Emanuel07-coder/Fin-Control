import React from 'react';
import { Modal } from './modal';
import { Button } from './button';
import { Alert } from './alert';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  isLoading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Excluir',
  isLoading,
  error,
  onConfirm,
  onCancel,
}) => (
  <Modal isOpen={isOpen} onClose={onCancel} title={title}>
    {error && (
      <div className="mb-4">
        <Alert variant="danger" title="Erro">{error}</Alert>
      </div>
    )}
    <p className="text-paper-dark/80 mb-6">{message}</p>
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={onCancel} disabled={isLoading}>
        Cancelar
      </Button>
      <Button onClick={onConfirm} disabled={isLoading} className="!bg-red-600 hover:!bg-red-500 text-white">
        {isLoading ? 'Excluindo...' : confirmLabel}
      </Button>
    </div>
  </Modal>
);
