export type FamilyRole = "kepala_ruta" | "suami" | "istri" | "anak" | "lainnya";
export type AccessRole = "admin" | "member";
export type MemberStatus = "invited" | "active" | "revoked";
export type AccountType = "freespace" | "saving";
export type InstitutionType = "bank" | "cash" | "ewallet" | "investment" | "gold";
export type CategoryType = "income" | "expense";

export type TransactionType =
  | "opening_balance"
  | "income"
  | "expense"
  | "expense_from_saving"
  | "saving_deposit"
  | "transfer"
  | "reallocate"
  | "balance_adjustment"
  | "investment_return";

export type SavingUsageStatus = "habis_pakai" | "pinjam_sementara" | "sudah_kembali";

export interface Household {
  id: string;
  name: string;
  currency: string;
  created_by: string;
  onboarding_completed: boolean;
  created_at: string;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string | null;
  email: string;
  display_name: string;
  family_role: FamilyRole;
  access_role: AccessRole;
  status: MemberStatus;
  created_at: string;
}

export interface AccountWithBalance {
  id: string;
  name: string;
  type: AccountType;
  institution_type: InstitutionType;
  color: string;
  is_archived: boolean;
  balance: number;
}

export interface GoalWithBalance {
  id: string;
  name: string;
  target_amount: number;
  monthly_target: number;
  current_amount: number;
  saved_this_month: number;
  is_saved_this_month: boolean;
}

export interface CategoryItem {
  id: string;
  name: string;
  type: CategoryType;
  monthly_budget: number;
  is_system: boolean;
  spent?: number;
}

export interface MonthlySeriesPoint {
  year: number;
  month: number;
  label: string;
  income: number;
  expense: number;
  saving: number;
}

export interface TopCategoryItem {
  category_id: string | null;
  name: string;
  amount: number;
  budget: number;
}

export interface RecentTransactionItem {
  id: string;
  date: string;
  type: TransactionType;
  amount: number;
  description: string;
  actor: string;
  category_name: string | null;
  source_account_name: string | null;
  target_account_name: string | null;
  source_goal_name: string | null;
  target_goal_name: string | null;
  saving_usage_status: SavingUsageStatus | null;
}

export interface DashboardSummary {
  total_balance: number;
  total_freespace: number;
  total_saving: number;
  total_monthly_budget: number;
  month_income: number;
  prev_month_income: number;
  month_expense: number;
  month_expense_freespace: number;
  month_expense_saving: number;
  prev_month_expense: number;
  month_saving: number;
  prev_month_saving: number;
  accounts: AccountWithBalance[];
  goals: GoalWithBalance[];
  monthly_series: MonthlySeriesPoint[];
  top_categories: TopCategoryItem[];
  recent_transactions: RecentTransactionItem[];
  last_reconciliation: {
    checked_at: string;
    difference: number;
    account_name: string;
  } | null;
}

export interface TransactionRow {
  id: string;
  date: string;
  type: TransactionType;
  amount: number;
  amount_enc?: string | null;
  category_id: string | null;
  source_account_id: string | null;
  target_account_id: string | null;
  source_goal_id: string | null;
  target_goal_id: string | null;
  saving_usage_status: SavingUsageStatus | null;
  actor_member_id: string | null;
  actor: string | null;
  description: string;
  notes: string | null;
  category?: { name: string } | null;
  source_account?: { name: string } | null;
  target_account?: { name: string } | null;
  source_goal?: { name: string } | null;
  target_goal?: { name: string } | null;
  actor_member?: { display_name: string; family_role: FamilyRole } | null;
}

export interface ReminderItem {
  id: string;
  household_id: string;
  title: string;
  description: string;
  days: number[];
  action_path: string;
  action_label: string;
  is_enabled: boolean;
  is_default: boolean;
  created_at?: string;
}

export type ScheduleFrequency = "once" | "weekly" | "monthly";

export type ScheduledTxType =
  | "income"
  | "expense"
  | "expense_from_saving"
  | "saving_deposit"
  | "transfer"
  | "reallocate";

export interface ScheduledTransactionItem {
  id: string;
  household_id: string;
  tx_type: ScheduledTxType;
  amount: number;
  amount_enc?: string | null;
  category_id: string | null;
  source_account_id: string | null;
  target_account_id: string | null;
  source_goal_id: string | null;
  target_goal_id: string | null;
  saving_usage_status: SavingUsageStatus | null;
  actor_member_id: string | null;
  actor: string;
  description: string;
  notes: string | null;
  frequency: ScheduleFrequency;
  start_date: string;
  end_date: string | null;
  next_run_date: string;
  last_run_date: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface ExecutedScheduleNotice {
  id: string;
  description: string;
  amount: number;
  tx_type: ScheduledTxType;
  run_date: string;
}

export type AccessRequestStatus = "pending" | "approved" | "rejected";

export interface AppAccessRequest {
  id: string;
  user_id: string | null;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  status: AccessRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface SuperAdminUserOverview extends AppAccessRequest {
  has_household: boolean;
  household_name: string | null;
  household_member_count: number;
  transaction_count: number;
  last_tx_date: string | null;
}
