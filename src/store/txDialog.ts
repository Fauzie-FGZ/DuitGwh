import { create } from 'zustand';
import type { TransactionRow } from '@/types';

type State = {
  open: boolean;
  editing: TransactionRow | null;
  openNew: () => void;
  openEdit: (tx: TransactionRow) => void;
  close: () => void;
};

export const useTxDialog = create<State>((set) => ({
  open: false,
  editing: null,
  openNew: () => set({ open: true, editing: null }),
  openEdit: (tx) => set({ open: true, editing: tx }),
  close: () => set({ open: false, editing: null }),
}));
