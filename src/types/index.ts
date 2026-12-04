export type AccountType = 'bank' | 'ewallet' | 'cash' | 'other';
export type TxType = 'income' | 'expense' | 'transfer';

export interface Account {
  account_id: string;
  name: string;
  type: AccountType;
  icon: string;
  color: string;
  is_archived: boolean;
  initial_balance: number;
  current_balance: number;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
  is_default: boolean;
}

export interface TransactionRow {
  id: string;
  type: TxType;
  amount: number;
  description: string | null;
  occurred_at: string;
  status: 'posted' | 'void';
  version: number;
  void_reason: string | null;
  category_id: string | null;
  category: { id: string; name: string; color: string; icon: string } | null;
  entries: { account_id: string; amount: number; account: { id: string; name: string; color: string } | null }[];
}

export interface DashboardData {
  total_balance: number;
  income: number;
  expense: number;
  net: number;
  transaction_count: number;
  daily: { date: string; income: number; expense: number }[];
  by_category: { id: string; name: string; color: string; total: number }[];
  recent: {
    id: string; type: TxType; amount: number; description: string | null;
    occurred_at: string; category_name: string | null; account_name: string | null;
  }[];
}
