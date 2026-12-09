import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { Budget, BudgetFormData, Pagination } from '../types';

export const useBudgets = (page = 1, limit = 20) => {
  return useQuery<{ budgets: Budget[]; pagination: Pagination }>({
    queryKey: ['budgets', page, limit],
    queryFn: async () => {
      const response = await api.get('/budgets', { params: { page, limit } });
      return { budgets: response.data.data, pagination: response.data.pagination };
    },
    staleTime: 1000 * 60 * 5,
  });
};

export const useUpsertBudget = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: BudgetFormData) => {
      const response = await api.post('/budgets', data);
      return response.data.data as Budget;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};

export const useDeleteBudget = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/budgets/${id}`); },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
};
