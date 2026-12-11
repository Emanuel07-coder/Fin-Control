import React, { useState } from 'react';
import { Plus, Trash2, Edit, Wallet, ArrowRightLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  useAccounts,
  useCreateAccount,
  useUpdateAccount,
  useDeleteAccount,
  useCreateTransfer,
} from '../hooks/useAccounts';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Modal } from '../components/ui/modal';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { Alert } from '../components/ui/alert';
import { PageSkeleton } from '../components/ui/skeleton';
import { Account, formatCurrency, parseToCentavos } from '../types';
import { getApiErrorMessage } from '../lib/apiError';

const Accounts: React.FC = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'BRL';
  const { data: accounts, isLoading, error } = useAccounts();
  const createMutation = useCreateAccount();
  const updateMutation = useUpdateAccount();
  const deleteMutation = useDeleteAccount();
  const transferMutation = useCreateTransfer();

  const [editing, setEditing] = useState<Account | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setInitialBalance('');
    setIsModalOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setName(account.name);
    setInitialBalance((account.initialBalance / 100).toFixed(2).replace('.', ','));
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    setMutationError(null);
    const negative = initialBalance.trim().startsWith('-');
    const cents = parseToCentavos(initialBalance) * (negative ? -1 : 1);
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          data: { name, initialBalance: cents },
        });
      } else {
        await createMutation.mutateAsync({ name, initialBalance: cents });
      }
      setIsModalOpen(false);
    } catch (err) {
      setMutationError(getApiErrorMessage(err, 'Não foi possível salvar a conta.'));
    }
  };

  const handleTransfer = async () => {
    setMutationError(null);
    try {
      await transferMutation.mutateAsync({
        fromAccountId: fromId,
        toAccountId: toId,
        amount: parseToCentavos(transferAmount),
        date: transferDate,
      });
      setIsTransferOpen(false);
      setTransferAmount('');
    } catch (err) {
      setMutationError(getApiErrorMessage(err, 'Não foi possível realizar a transferência.'));
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-rich-black p-6 md:p-8">
        <PageSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-rich-black p-6 md:p-8">
        <Alert variant="danger" title="Erro">
          {error.message || 'Erro ao carregar contas'}
        </Alert>
      </div>
    );
  }

  const selectClass =
    'w-full p-3 rounded-lg bg-charcoal-light border border-charcoal-lighter text-paper-dark';

  return (
    <div className="min-h-screen bg-rich-black p-6 md:p-8">
      <div className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-paper-dark mb-1">Contas</h1>
          <p className="text-paper-dark/60">Saldo inicial e saldo atual de cada conta</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setIsTransferOpen(true)}
            disabled={!accounts || accounts.length < 2}
            className="gap-2"
          >
            <ArrowRightLeft className="w-4 h-4" />
            Transferir
          </Button>
          <Button onClick={openCreate} className="gap-2">
            <Plus className="w-4 h-4" />
            Nova Conta
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto">
        {accounts && accounts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="group relative p-5 rounded-xl bg-charcoal-light/50 border border-charcoal-lighter"
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2.5 rounded-full bg-gold-accent/15">
                    <Wallet className="w-4 h-4 text-gold-accent" />
                  </div>
                  <span className="text-paper-dark font-medium truncate">{account.name}</span>
                </div>
                <p className="text-xs text-paper-dark/60">
                  Saldo inicial: {formatCurrency(account.initialBalance, currency)}
                </p>
                <p
                  className={`font-display font-bold text-xl ${
                    account.balance >= 0 ? 'text-emerald-text' : 'text-burgundy-text'
                  }`}
                >
                  {formatCurrency(account.balance, currency)}
                </p>
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1 bg-near-black/80 rounded-lg p-0.5">
                  <button
                    onClick={() => openEdit(account)}
                    className="p-1.5 rounded hover:bg-charcoal-lighter"
                    title="Editar"
                  >
                    <Edit className="w-3.5 h-3.5 text-paper-dark/60 hover:text-gold-accent" />
                  </button>
                  <button
                    onClick={() => setPendingDeleteId(account.id)}
                    className="p-1.5 rounded hover:bg-red-900/20"
                    title="Excluir"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16">
            <Wallet className="w-8 h-8 text-paper-dark/40 mb-4" />
            <h3 className="text-xl font-display font-bold text-paper-dark mb-2">
              Nenhuma conta cadastrada
            </h3>
            <p className="text-paper-dark/60 text-center max-w-sm mb-6">
              Crie uma conta com o saldo que já existe nela para acompanhar o saldo real.
            </p>
            <Button onClick={openCreate} className="gap-2">
              <Plus className="w-4 h-4" />
              Nova Conta
            </Button>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Editar Conta' : 'Nova Conta'}
      >
        {mutationError && (
          <div className="mb-4"><Alert variant="danger" title="Erro">{mutationError}</Alert></div>
        )}
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="account-name">Nome</label>
            <Input id="account-name" placeholder="Ex: Nubank" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="account-initial-balance">Saldo inicial (R$)</label>
            <Input
              id="account-initial-balance"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
            />
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={!name.trim() || createMutation.isPending || updateMutation.isPending}
              className="flex-1"
            >
              Salvar
            </Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={isTransferOpen} onClose={() => setIsTransferOpen(false)} title="Transferir entre contas">
        {mutationError && (
          <div className="mb-4"><Alert variant="danger" title="Erro">{mutationError}</Alert></div>
        )}
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="transfer-from">De</label>
            <select id="transfer-from" value={fromId} onChange={(e) => setFromId(e.target.value)} className={selectClass}>
              <option value="">Selecione...</option>
              {accounts?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="transfer-to">Para</label>
            <select id="transfer-to" value={toId} onChange={(e) => setToId(e.target.value)} className={selectClass}>
              <option value="">Selecione...</option>
              {accounts?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="transfer-amount">Valor (R$)</label>
            <Input
              id="transfer-amount"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="transfer-date">Data</label>
            <Input id="transfer-date" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} />
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={() => setIsTransferOpen(false)} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={handleTransfer}
              disabled={!fromId || !toId || fromId === toId || transferMutation.isPending}
              className="flex-1"
            >
              Transferir
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={pendingDeleteId !== null}
        title="Excluir esta conta"
        message="Tem certeza que deseja excluir esta conta? As transações dela serão mantidas, apenas sem conta vinculada."
        isLoading={deleteMutation.isPending}
        error={mutationError}
        onConfirm={async () => {
          if (!pendingDeleteId) return;
          setMutationError(null);
          try {
            await deleteMutation.mutateAsync(pendingDeleteId);
            setPendingDeleteId(null);
          } catch (err) {
            setMutationError(getApiErrorMessage(err, 'Não foi possível excluir a conta.'));
          }
        }}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
};

export default Accounts;
