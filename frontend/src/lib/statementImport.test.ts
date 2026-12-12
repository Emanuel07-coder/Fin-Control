import { describe, expect, it } from 'vitest';
import {
  MAX_STATEMENT_FILE_BYTES,
  parseCSV,
  parseOFX,
  parseSignedAmountToCentavos,
  suggestCategory,
  validateStatementFile,
} from './statementImport';
import { Category } from '../types';

describe('parseSignedAmountToCentavos', () => {
  it('parses Brazilian and US formats with sign', () => {
    expect(parseSignedAmountToCentavos('-1.234,56')).toBe(-123456);
    expect(parseSignedAmountToCentavos('48,19')).toBe(4819);
    expect(parseSignedAmountToCentavos('-48.19')).toBe(-4819);
    expect(parseSignedAmountToCentavos('1,300.00')).toBe(130000);
  });
});

describe('parseOFX', () => {
  it('extracts transactions from STMTTRN blocks', () => {
    const ofx = `<OFX><BANKTRANLIST>
      <STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201120000<TRNAMT>-48.19<FITID>abc<MEMO>iFood</STMTTRN>
      <STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261201<TRNAMT>1300.00<NAME>Salário</STMTTRN>
    </BANKTRANLIST></OFX>`;
    const result = parseOFX(ofx);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ date: '2026-12-01', amount: 4819, type: 'EXPENSE', description: 'iFood' });
    expect(result[1]).toMatchObject({ amount: 130000, type: 'INCOME' });
  });
});

describe('parseCSV', () => {
  it('parses Nubank account CSV', () => {
    const csv = 'Data,Valor,Identificador,Descrição\n01/12/2026,-48.19,xyz,Compra no débito via NuPay - iFood\n01/12/2026,1300.00,abc,Transferência recebida';
    const result = parseCSV(csv);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ date: '2026-12-01', amount: 4819, type: 'EXPENSE' });
    expect(result[1]).toMatchObject({ amount: 130000, type: 'INCOME' });
  });

  it('parses Nubank card CSV inverting the sign', () => {
    const csv = 'date,title,amount\n2026-12-02,iFood,48.19\n2026-12-03,Pagamento recebido,-430.78';
    const result = parseCSV(csv);
    expect(result[0]).toMatchObject({ type: 'EXPENSE', amount: 4819 });
    expect(result[1]).toMatchObject({ type: 'INCOME', amount: 43078 });
  });

  it('parses semicolon CSV with quoted fields', () => {
    const csv = 'Data;Valor;Descrição\n02/12/2026;-110,00;"Boleto; telecom"';
    const result = parseCSV(csv);
    expect(result[0]).toMatchObject({ amount: 11000, type: 'EXPENSE', description: 'Boleto; telecom' });
  });
});

describe('suggestCategory', () => {
  const categories: Category[] = [
    { id: '1', userId: 'u', name: 'Alimentação', color: '#000', icon: 'utensils', isDefault: false, type: 'EXPENSE' },
    { id: '2', userId: 'u', name: 'Dízimo e Oferta', color: '#000', icon: 'heart', isDefault: false, type: 'EXPENSE' },
    { id: '3', userId: 'u', name: 'Outros', color: '#000', icon: 'tag', isDefault: false, type: 'BOTH' },
    { id: '4', userId: 'u', name: 'Salário', color: '#000', icon: 'wallet', isDefault: false, type: 'INCOME' },
  ];

  it('matches keywords to existing categories', () => {
    expect(
      suggestCategory({ date: '2026-12-01', description: 'iFood', amount: 100, type: 'EXPENSE' }, categories)?.id,
    ).toBe('1');
    expect(
      suggestCategory(
        { date: '2026-12-01', description: 'ASSOCIACAO AMAZONIA OCIDENTAL DA IASD', amount: 100, type: 'EXPENSE' },
        categories,
      )?.id,
    ).toBe('2');
  });

  it('falls back to Outros and respects category type', () => {
    expect(
      suggestCategory({ date: '2026-12-01', description: 'Pix recebido', amount: 100, type: 'INCOME' }, categories)?.id,
    ).toBe('3');
  });
});

describe('validateStatementFile', () => {
  it('accepts OFX and CSV up to the size limit', () => {
    expect(validateStatementFile('extrato.ofx', 1024)).toBeNull();
    expect(validateStatementFile('extrato.CSV', MAX_STATEMENT_FILE_BYTES)).toBeNull();
  });

  it('rejects other extensions, even renamed files', () => {
    expect(validateStatementFile('foto.svg', 1024)).toMatch(/OFX ou CSV/);
    expect(validateStatementFile('extrato.zip', 1024)).toMatch(/OFX ou CSV/);
    expect(validateStatementFile('extrato', 1024)).toMatch(/OFX ou CSV/);
  });

  it('rejects empty and oversized files before reading', () => {
    expect(validateStatementFile('extrato.csv', 0)).toMatch(/vazio/);
    expect(validateStatementFile('extrato.ofx', MAX_STATEMENT_FILE_BYTES + 1)).toMatch(/5 MB/);
  });
});
