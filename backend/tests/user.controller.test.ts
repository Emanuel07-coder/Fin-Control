import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getMe, exportTransactions } from '../src/controllers/user.controller';
import { AppError } from '../src/utils/AppError';
import prisma from '../src/config/database';

// Mock prisma
vi.mock('../src/config/database', () => {
  const mock = {
    user: { findUnique: vi.fn() },
    transaction: { findMany: vi.fn(), groupBy: vi.fn() },
    category: { findMany: vi.fn() },
    budget: { findMany: vi.fn() },
  };
  return { default: mock, prisma: mock };
});

const mockPrisma = prisma as unknown as {
  user: { findUnique: ReturnType<typeof vi.fn> };
  transaction: { findMany: ReturnType<typeof vi.fn>; groupBy: ReturnType<typeof vi.fn> };
};

// Reautenticação da exportação: senha sempre válida nestes testes
vi.mock('../src/utils/password', () => ({
  comparePassword: vi.fn(async () => true),
  hashPassword: vi.fn(async () => 'hash'),
  DUMMY_PASSWORD_HASH: 'dummy',
}));

// Mock pdfkit for PDF export
let pdfkitMockInstance;
vi.mock('pdfkit', () => {
  return {
    default: class {
      constructor() {
        pdfkitMockInstance = {
          pipe: vi.fn(),
          fontSize: vi.fn().mockReturnThis(),
          text: vi.fn().mockReturnThis(),
          end: vi.fn(),
          moveDown: vi.fn().mockReturnThis(),
          moveTo: vi.fn().mockReturnThis(),
          lineTo: vi.fn().mockReturnThis(),
          stroke: vi.fn().mockReturnThis(),
        };
        return pdfkitMockInstance;
      }
    },
  };
});

describe('User Controller', () => {
  const mockReq = {
    user: { userId: 'user-123' },
  } as any;
  const mockRes = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    header: vi.fn().mockReturnThis(),
    attachment: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
    write: vi.fn().mockReturnThis(),
    end: vi.fn().mockReturnThis(),
    setHeader: vi.fn().mockReturnThis(),
  } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({ passwordHash: 'hash' });
  });

  describe('getMe', () => {
    it('should return user data when authenticated', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-123',
        name: 'John Doe',
        email: 'john@example.com',
        currency: 'BRL',
        darkMode: false,
        createdAt: new Date(),
      });

      await getMe(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Perfil carregado',
        data: {
          id: 'user-123',
          name: 'John Doe',
          email: 'john@example.com',
          currency: 'BRL',
          darkMode: false,
          createdAt: expect.any(Date),
        },
      });
    });

    it('should return error when user not authenticated', async () => {
      const reqNoUser = { user: undefined } as any;
      await expect(getMe(reqNoUser, mockRes)).rejects.toEqual(new AppError('Usuário não autenticado', 401));
    });

    it('should return error when user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      await expect(getMe(mockReq, mockRes)).rejects.toEqual(new AppError('Usuário não encontrado', 404));
    });

    it('should return 500 on unexpected error', async () => {
      mockPrisma.user.findUnique.mockRejectedValue(new Error('DB error'));
      await expect(getMe(mockReq, mockRes)).rejects.toThrow('DB error');
    });
  });

  describe('exportTransactions', () => {
    it('should throw AppError when user not authenticated', async () => {
      const reqNoUser = { user: undefined } as any;
      await expect(exportTransactions(reqNoUser, mockRes)).rejects.toEqual(
        new AppError('Usuário não autenticado', 401)
      );
    });

    it('should return CSV when format=csv', async () => {
      mockPrisma.transaction.findMany.mockResolvedValue([
        {
          id: 'tx1',
          date: new Date('2024-01-01'),
          type: 'INCOME',
          amount: 1000,
          description: 'Salary',
          category: { name: 'Salário' },
          recurrence: 'NONE',
        },
      ]);

      const mockReqWithQuery = {
        ...mockReq,
        body: { password: 'senha-atual', format: 'csv' },
      } as any;

      await exportTransactions(mockReqWithQuery, mockRes);

      expect(mockRes.header).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
      expect(mockRes.attachment).toHaveBeenCalledWith(expect.stringContaining('.csv'));
      expect(mockRes.write).toHaveBeenCalled();
      expect(mockRes.end).toHaveBeenCalled();
    });

    it('should return PDF when format=pdf', async () => {
      mockPrisma.transaction.groupBy.mockResolvedValue([]);
      mockPrisma.transaction.findMany.mockResolvedValue([]);

      const mockReqWithQuery = {
        ...mockReq,
        body: { password: 'senha-atual', format: 'pdf' },
      } as any;

      await exportTransactions(mockReqWithQuery, mockRes);

      expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
      expect(mockRes.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringContaining('.pdf')
      );
    });

    it('should throw AppError on invalid format', async () => {
      const mockReqWithQuery = {
        ...mockReq,
        body: { password: 'senha-atual', format: 'xml' },
      } as any;
      await expect(
        exportTransactions(mockReqWithQuery, mockRes)
      ).rejects.toThrow();
    });

    it('should filter transactions by date range when startDate and endDate are provided', async () => {
      const mockTransactions = [
        { id: 'tx1', date: new Date('2024-01-01'), amount: 1000, type: 'INCOME', description: 'Test', category: { name: 'Test' } },
      ];
      mockPrisma.transaction.findMany.mockResolvedValue(mockTransactions);

      const mockReqWithQuery = {
        ...mockReq,
        body: {
          password: 'senha-atual',
          format: 'csv',
          startDate: '2024-01-01',
          endDate: '2024-01-31',
        },
      } as any;

      await exportTransactions(mockReqWithQuery, mockRes);

      expect(mockPrisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            date: {
              gte: expect.any(Date),
              lte: expect.any(Date),
            },
          }),
        })
      );
    });

    it('should generate correct CSV content', async () => {
      const mockTransactions = [
        {
          id: 'tx1',
          date: new Date('2024-01-01'),
          type: 'INCOME',
          amount: 1000,
          description: 'Salary',
          category: { name: 'Salary' },
        },
        {
          id: 'tx2',
          date: new Date('2024-01-02'),
          type: 'EXPENSE',
          amount: 500,
          description: 'Lunch',
          category: { name: 'Food' },
        },
      ];
      mockPrisma.transaction.findMany.mockResolvedValue(mockTransactions);

      const mockReqWithQuery = {
        ...mockReq,
        body: { password: 'senha-atual', format: 'csv' },
      } as any;

      await exportTransactions(mockReqWithQuery, mockRes);

      const written = mockRes.write.mock.calls.map((c: any[]) => c[0]).join('');
      expect(written).toContain('ID,Data,Tipo,Categoria,Valor,Descricao');
      expect(written).toContain('"tx1","2024-01-01","INCOME","Salary","10.00","Salary"');
      expect(written).toContain('"tx2","2024-01-02","EXPENSE","Food","5.00","Lunch"');
    });

    it('should generate PDF with transaction data', async () => {
      const mockTransactions = [
        {
          id: 'tx1',
          date: new Date('2024-01-01'),
          type: 'INCOME',
          amount: 1000,
          description: 'Salary',
          category: { name: 'Salary' },
        },
      ];
      mockPrisma.transaction.groupBy.mockResolvedValue([{ type: 'INCOME', _sum: { amount: 1000 } }]);
      mockPrisma.transaction.findMany.mockResolvedValue(mockTransactions);

      const mockReqWithQuery = {
        ...mockReq,
        body: { password: 'senha-atual', format: 'pdf' },
      } as any;

      await exportTransactions(mockReqWithQuery, mockRes);

      // Expect that the text method was called with the date string at x=50 for the first transaction
      // The first 12 calls are for headers and summary, so the 13th call is the first transaction's date
      expect(pdfkitMockInstance.text).toHaveBeenCalledWith(
        '01/01/2024', 50, expect.any(Number), { width: 80 }
      );
    });
  });
});