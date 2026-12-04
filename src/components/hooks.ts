import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/fetcher';
import type { Account, Category } from '@/types';

export function useAccounts(includeArchived = false) {
  return useQuery({
    queryKey: ['accounts', { includeArchived }],
    queryFn: () => api<{ data: Account[] }>(`/api/v1/accounts${includeArchived ? '?include_archived=1' : ''}`).then((r) => r.data),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    staleTime: 5 * 60_000,
    queryFn: () => api<{ data: Category[] }>('/api/v1/categories').then((r) => r.data),
  });
}
