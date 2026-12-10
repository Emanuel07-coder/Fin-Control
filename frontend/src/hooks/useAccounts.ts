import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Account, AccountFormData, TransferFormData } from '../types';

export const useAccounts = () => {
  return useQuery<Account[]>({
    queryKey: ['accounts'],
    queryFn: async () => {
      const response = await api.get('/accounts');
      return response.data.data;
    },
    staleTime: 1000 * 60 * 5,
  });
};

const useInvalidateAccounts = () => {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };
};

export const useCreateAccount = () => {
  const invalidate = useInvalidateAccounts();
  return useMutation({
    mutationFn: async (data: AccountFormData) => {
      const response = await api.post('/accounts', data);
      return response.data.data as Account;
    },
    onSuccess: invalidate,
  });
};

export const useUpdateAccount = () => {
  const invalidate = useInvalidateAccounts();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<AccountFormData> }) => {
      const response = await api.put(`/accounts/${id}`, data);
      return response.data.data as Account;
    },
    onSuccess: invalidate,
  });
};

export const useDeleteAccount = () => {
  const invalidate = useInvalidateAccounts();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/accounts/${id}`);
    },
    onSuccess: invalidate,
  });
};

export const useCreateTransfer = () => {
  const invalidate = useInvalidateAccounts();
  return useMutation({
    mutationFn: async (data: TransferFormData) => {
      const response = await api.post('/accounts/transfer', data);
      return response.data.data;
    },
    onSuccess: invalidate,
  });
};
