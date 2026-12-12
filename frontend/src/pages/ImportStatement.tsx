import React, { useMemo, useState } from 'react';
import { Upload, FileUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCategories } from '../hooks/useCategories';
import { useAccounts } from '../hooks/useAccounts';
import { useTransactions } from '../hooks/useTransactions';
import { Button } from '../components/ui/button';
import { Alert } from '../components/ui/alert';
import { formatCurrency, formatDate } from '../types';
import api from '../services/api';
import {
  ImportedTransaction,
  duplicateKey,
  parseStatement,
  suggestCategory,
  validateStatementFile,
} from '../lib/statementImport';
import { useQueryClient } from '@tanstack/react-query';
import { getApiErrorMessage } from '../lib/apiError';

interface PreviewRow extends ImportedTransaction {
  categoryId: string;
  selected: boolean;
  possibleDuplicate: boolean;
}

const ImportStatement: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: categories } = useCategories();
  const { data: accounts } = useAccounts();
  // Transações recentes para sinalizar possíveis duplicados na prévia;
  // a deduplicação definitiva é feita no servidor ao salvar.
  const { data: recent } = useTransactions({ page: 1, limit: 100 });

  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const existingKeys = useMemo(
    () =>
      new Set(
        (recent?.transactions ?? []).map((tx) =>
          duplicateKey({
            date: tx.date,
            amount: tx.amount,
            type: tx.type,
            description: tx.description,
          }),
        ),
      ),
    [recent],
  );

  const handleFile = async (file: File) => {
    setError('');
    setResult('');
    setFileName(file.name);
    const validationError = validateStatementFile(file.name, file.size);
    if (validationError) {
      setRows([]);
      setError(validationError);
      return;
    }
    try {
      const content = await file.text();
      const parsed = parseStatement(file.name, content);
      if (parsed.length === 0) {
        setRows([]);
        setError('Nenhuma movimentação encontrada. Confira se o arquivo é um extrato OFX ou CSV válido.');
        return;
      }
      const seen = new Set<string>();
      setRows(
        parsed.map((tx) => {
          const key = duplicateKey(tx);
          const possibleDuplicate = existingKeys.has(key) || seen.has(key);
          seen.add(key);
          return {
            ...tx,
            categoryId: suggestCategory(tx, categories ?? [])?.id ?? '',
            selected: !possibleDuplicate,
            possibleDuplicate,
          };
        }),
      );
    } catch {
      setError('Não foi possível ler o arquivo.');
    }
  };

  const selectedRows = rows.filter((row) => row.selected && row.categoryId);

  const handleSave = async () => {
    setIsSaving(true);
    setError('');
    try {
      let created = 0;
      let skipped = 0;
      // Lotes de até 200 (limite da API).
      for (let i = 0; i < selectedRows.length; i += 200) {
        const chunk = selectedRows.slice(i, i + 200);
        const response = await api.post('/transactions/batch', {
          accountId: accountId || null,
          transactions: chunk.map((row) => ({
            categoryId: row.categoryId,
            type: row.type,
            amount: row.amount,
            description: row.description,
            date: row.date,
          })),
        });
        created += response.data.data.created;
        skipped += response.data.data.skipped;
      }
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      setResult(
        `Importação concluída: ${created} transação(ões) criada(s)` +
          (skipped > 0 ? `, ${skipped} duplicada(s) ignorada(s).` : '.'),
      );
      setRows([]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Erro ao salvar a importação. Tente novamente.'));
    } finally {
      setIsSaving(false);
    }
  };

  const selectClass =
    'p-2 rounded-lg bg-charcoal-light border border-charcoal-lighter text-paper-dark text-sm';

  return (
    <div className="min-h-screen bg-rich-black p-6 md:p-8">
      <div className="max-w-7xl mx-auto mb-8">
        <h1 className="text-4xl md:text-5xl font-display font-bold text-paper-dark mb-1">
          Importar Extrato
        </h1>
        <p className="text-paper-dark/60">
          Envie um arquivo OFX ou CSV do seu banco, confira a prévia e confirme o lançamento.
        </p>
      </div>

      <div className="max-w-7xl mx-auto space-y-4">
        {error && (
          <Alert variant="danger" title="Erro">
            {error}
          </Alert>
        )}
        {result && (
          <Alert variant="success" title="Pronto">
            {result}{' '}
            <button className="underline" onClick={() => navigate('/transactions')}>
              Ver transações
            </button>
          </Alert>
        )}

        <div className="card-premium p-6 flex flex-col md:flex-row md:items-center gap-4">
          <label className="flex items-center gap-2 cursor-pointer" htmlFor="import-file">
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg btn-premium text-sm font-medium">
              <FileUp className="w-4 h-4" />
              Escolher arquivo OFX/CSV
            </span>
            <input
              id="import-file"
              type="file"
              accept=".ofx,.csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Limpa o input para o mesmo arquivo poder ser escolhido de novo após um erro.
                e.target.value = '';
                if (file) void handleFile(file);
              }}
            />
          </label>
          {fileName && <span className="text-sm text-paper-dark/60">{fileName}</span>}
          <div className="md:ml-auto flex items-center gap-2">
            <label className="text-sm text-paper-dark/60" htmlFor="import-account">Conta</label>
            <select id="import-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={selectClass}>
              <option value="">Sem conta</option>
              {accounts?.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rows.length > 0 && (
          <div className="card-premium">
            <div className="divide-y divide-charcoal-lighter">
              {rows.map((row, index) => (
                <div key={index} className="flex items-center gap-3 p-3 flex-wrap">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, selected: e.target.checked } : r)),
                      )
                    }
                    aria-label="Incluir na importação"
                  />
                  <div className="flex-1 min-w-[200px]">
                    <p className="text-paper-dark text-sm truncate">{row.description}</p>
                    <p className="text-xs text-paper-dark/60">
                      {formatDate(row.date)}
                      {row.possibleDuplicate && ' • possível duplicado'}
                    </p>
                  </div>
                  <select
                    value={row.categoryId}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, categoryId: e.target.value } : r)),
                      )
                    }
                    className={selectClass}
                    aria-label="Categoria"
                  >
                    <option value="">Selecione...</option>
                    {categories
                      ?.filter((c) => !c.type || c.type === 'BOTH' || c.type === row.type)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                  <div
                    className={`font-display font-bold text-sm w-28 text-right ${
                      row.type === 'INCOME' ? 'text-emerald-text' : 'text-burgundy-text'
                    }`}
                  >
                    {row.type === 'INCOME' ? '+' : '-'}
                    {formatCurrency(row.amount)}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 flex items-center justify-between">
              <span className="text-sm text-paper-dark/60">
                {selectedRows.length} de {rows.length} selecionada(s)
              </span>
              <Button onClick={handleSave} disabled={selectedRows.length === 0 || isSaving} className="gap-2">
                <Upload className="w-4 h-4" />
                {isSaving ? 'Importando...' : 'Confirmar importação'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImportStatement;
