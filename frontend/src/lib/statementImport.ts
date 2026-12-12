import { Category, TransactionType } from '../types';

/**
 * Parser de extrato bancário (OFX e CSV, incluindo formatos do Nubank).
 * Roda no navegador: o arquivo não sai do dispositivo, só as linhas
 * confirmadas pelo usuário são enviadas para a API.
 */

/** Teto de tamanho do extrato: acima disso a aba trava lendo/parseando. */
export const MAX_STATEMENT_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Valida nome e tamanho antes de ler o arquivo. O atributo `accept` do
 * input é só uma dica do navegador e pode ser contornado renomeando o
 * arquivo, então a extensão é conferida aqui também. Retorna a mensagem
 * de erro para o usuário, ou null se o arquivo pode ser lido.
 */
export const validateStatementFile = (fileName: string, sizeBytes: number): string | null => {
  if (!/\.(ofx|csv)$/i.test(fileName.trim())) {
    return 'Formato não aceito. Envie um extrato OFX ou CSV do seu banco.';
  }
  if (sizeBytes === 0) {
    return 'O arquivo está vazio. Exporte o extrato de novo e tente outra vez.';
  }
  if (sizeBytes > MAX_STATEMENT_FILE_BYTES) {
    return 'Arquivo muito grande (limite de 5 MB). Exporte um período menor do extrato e tente de novo.';
  }
  return null;
};

export interface ImportedTransaction {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // centavos, sempre positivo
  type: TransactionType;
  externalId?: string;
}

const normalize = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

export const duplicateKey = (tx: {
  date: string;
  amount: number;
  type: TransactionType;
  description?: string | null;
}): string =>
  `${tx.date.slice(0, 10)}|${tx.type}|${tx.amount}|${normalize(tx.description ?? '')}`;

/** Converte valor monetário (BR ou US, com sinal) para centavos com sinal. */
export const parseSignedAmountToCentavos = (raw: string): number => {
  let value = String(raw).trim().replace(/[R$\s]/g, '');
  if (!value) return 0;
  const negative = value.startsWith('-') || value.startsWith('(');
  value = value.replace(/[()+-]/g, '');
  if (value.includes('.') && value.includes(',')) {
    value =
      value.indexOf('.') < value.indexOf(',')
        ? value.replace(/\./g, '').replace(',', '.')
        : value.replace(/,/g, '');
  } else if (value.includes(',')) {
    value = value.replace(',', '.');
  }
  const parsed = parseFloat(value);
  if (Number.isNaN(parsed)) return 0;
  return Math.round(parsed * 100) * (negative ? -1 : 1);
};

const toImported = (
  date: string,
  description: string,
  signedCentavos: number,
  externalId?: string,
): ImportedTransaction | null => {
  if (!date || signedCentavos === 0) return null;
  return {
    date,
    description: description.trim() || 'Sem descrição',
    amount: Math.abs(signedCentavos),
    type: signedCentavos > 0 ? 'INCOME' : 'EXPENSE',
    externalId,
  };
};

/** OFX (SGML ou XML): blocos STMTTRN com DTPOSTED, TRNAMT, MEMO/NAME, FITID. */
export const parseOFX = (content: string): ImportedTransaction[] => {
  const blocks = content.split(/<STMTTRN>/i).slice(1);
  const result: ImportedTransaction[] = [];
  const field = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
    return match ? match[1].trim() : '';
  };
  for (const block of blocks) {
    const rawDate = field(block, 'DTPOSTED').replace(/\D/g, '');
    if (rawDate.length < 8) continue;
    const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
    const description = field(block, 'MEMO') || field(block, 'NAME');
    const tx = toImported(
      date,
      description,
      parseSignedAmountToCentavos(field(block, 'TRNAMT')),
      field(block, 'FITID') || undefined,
    );
    if (tx) result.push(tx);
  }
  return result;
};

/** Divide uma linha CSV respeitando aspas. */
const splitCsvLine = (line: string, delimiter: string): string[] => {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
};

const parseDateCell = (raw: string): string => {
  const value = raw.trim();
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return '';
};

/**
 * CSV comum (Nubank conta: Data,Valor,Identificador,Descrição;
 * Nubank cartão: date,title,amount — no cartão, valor positivo é despesa).
 */
export const parseCSV = (content: string): ImportedTransaction[] => {
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const header = splitCsvLine(lines[0], delimiter).map(normalize);
  const find = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const dateIdx = find('data', 'date');
  const amountIdx = find('valor', 'amount', 'value');
  const descIdx = find('descricao', 'description', 'title', 'historico', 'memo');
  const idIdx = find('identificador', 'id', 'fitid');
  if (dateIdx < 0 || amountIdx < 0) return [];
  const isCardStatement = header.includes('title') && header.includes('amount');

  const result: ImportedTransaction[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line, delimiter);
    const date = parseDateCell(cells[dateIdx] ?? '');
    let signed = parseSignedAmountToCentavos(cells[amountIdx] ?? '');
    if (isCardStatement) signed = -signed;
    const tx = toImported(
      date,
      descIdx >= 0 ? cells[descIdx] ?? '' : '',
      signed,
      idIdx >= 0 ? cells[idIdx] || undefined : undefined,
    );
    if (tx) result.push(tx);
  }
  return result;
};

export const parseStatement = (fileName: string, content: string): ImportedTransaction[] => {
  if (/\.ofx$/i.test(fileName) || /<OFX>/i.test(content) || /<STMTTRN>/i.test(content)) {
    return parseOFX(content);
  }
  return parseCSV(content);
};

/** Regras simples de categorização por palavra-chave -> nome de categoria. */
const CATEGORY_RULES: Array<{ keywords: string[]; categoryNames: string[] }> = [
  { keywords: ['ifood', 'restaurante', 'hamburgueria', 'lanchonete', 'mercado', 'supermercado', 'distribuidora', 'padaria'], categoryNames: ['alimentacao'] },
  { keywords: ['iasd', 'dizimo', 'oferta', 'igreja'], categoryNames: ['dizimo e oferta', 'dizimo'] },
  { keywords: ['salario', 'pagamento de salario'], categoryNames: ['salario'] },
  { keywords: ['fatura', 'cartao de credito'], categoryNames: ['cartao de credito'] },
  { keywords: ['boleto', 'telecom', 'internet', 'energia', 'agua', 'aluguel'], categoryNames: ['contas fixas', 'moradia'] },
  { keywords: ['uber', '99', 'combustivel', 'posto'], categoryNames: ['transporte'] },
  { keywords: ['farmacia', 'hospital', 'clinica'], categoryNames: ['saude'] },
];

const isCompatible = (category: Category, type: TransactionType): boolean =>
  !category.type || category.type === 'BOTH' || category.type === type;

/** Sugere a categoria de uma movimentação usando as categorias do usuário. */
export const suggestCategory = (
  tx: ImportedTransaction,
  categories: Category[],
): Category | undefined => {
  const description = normalize(tx.description);
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((keyword) => description.includes(keyword))) {
      const match = categories.find(
        (c) => rule.categoryNames.includes(normalize(c.name)) && isCompatible(c, tx.type),
      );
      if (match) return match;
    }
  }
  return (
    categories.find((c) => normalize(c.name) === 'outros' && isCompatible(c, tx.type)) ??
    categories.find((c) => isCompatible(c, tx.type))
  );
};
