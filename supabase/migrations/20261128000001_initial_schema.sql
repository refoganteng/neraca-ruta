-- Neraca Rumah Tangga: Initial Schema, RLS, Indexes, and Low-Egress RPCs
-- Supports Multi-Household with Multi-Google-Account members & roles

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.households (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Neraca Rumah Tangga',
  currency text NOT NULL DEFAULT 'IDR',
  created_by uuid NOT NULL REFERENCES auth.users(id),
  onboarding_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.household_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  display_name text NOT NULL,
  family_role text NOT NULL DEFAULT 'kepala_ruta'
    CHECK (family_role IN ('kepala_ruta', 'suami', 'istri', 'anak', 'lainnya')),
  access_role text NOT NULL DEFAULT 'member'
    CHECK (access_role IN ('admin', 'member')),
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'active', 'revoked')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_hm_household_email
  ON public.household_members (household_id, lower(email));
CREATE INDEX IF NOT EXISTS idx_hm_user_status
  ON public.household_members (user_id, status);
CREATE INDEX IF NOT EXISTS idx_hm_email_status
  ON public.household_members (lower(email), status);

CREATE TABLE IF NOT EXISTS public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('freespace', 'saving')),
  institution_type text NOT NULL DEFAULT 'bank'
    CHECK (institution_type IN ('bank', 'cash', 'ewallet', 'investment', 'gold')),
  color text NOT NULL DEFAULT '#3F6212',
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_accounts_household
  ON public.accounts (household_id, type, is_archived);

CREATE TABLE IF NOT EXISTS public.saving_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  name text NOT NULL,
  target_amount bigint NOT NULL DEFAULT 0 CHECK (target_amount >= 0),
  monthly_target bigint NOT NULL DEFAULT 0 CHECK (monthly_target >= 0),
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goals_household
  ON public.saving_goals (household_id, is_archived);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  monthly_budget bigint NOT NULL DEFAULT 0 CHECK (monthly_budget >= 0),
  is_system boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_categories_household
  ON public.categories (household_id, type, is_archived);

CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  date date NOT NULL,
  type text NOT NULL CHECK (type IN (
    'opening_balance',
    'income',
    'expense',
    'expense_from_saving',
    'saving_deposit',
    'transfer',
    'reallocate',
    'balance_adjustment',
    'investment_return'
  )),
  amount bigint NOT NULL CHECK (amount > 0),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  source_account_id uuid REFERENCES public.accounts(id) ON DELETE RESTRICT,
  target_account_id uuid REFERENCES public.accounts(id) ON DELETE RESTRICT,
  source_goal_id uuid REFERENCES public.saving_goals(id) ON DELETE SET NULL,
  target_goal_id uuid REFERENCES public.saving_goals(id) ON DELETE SET NULL,
  saving_usage_status text
    CHECK (saving_usage_status IS NULL OR saving_usage_status IN ('habis_pakai', 'pinjam_sementara', 'sudah_kembali')),
  actor_member_id uuid REFERENCES public.household_members(id) ON DELETE SET NULL,
  actor text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  description text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tx_household_date
  ON public.transactions (household_id, date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_household_type_date
  ON public.transactions (household_id, type, date);
CREATE INDEX IF NOT EXISTS idx_tx_source_account
  ON public.transactions (source_account_id) WHERE source_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_target_account
  ON public.transactions (target_account_id) WHERE target_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_source_goal
  ON public.transactions (source_goal_id) WHERE source_goal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_target_goal
  ON public.transactions (target_goal_id) WHERE target_goal_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  checked_at timestamptz NOT NULL DEFAULT now(),
  book_balance bigint NOT NULL,
  real_balance bigint NOT NULL,
  difference bigint NOT NULL,
  balancer_transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_recon_household_checked
  ON public.reconciliations (household_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  days smallint[] NOT NULL DEFAULT '{1,14,28}',
  action_path text NOT NULL DEFAULT '/wadah',
  action_label text NOT NULL DEFAULT 'Buka Wadah & Cek Saldo',
  is_enabled boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_household
  ON public.reminders (household_id, is_enabled);

CREATE TABLE IF NOT EXISTS public.scheduled_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  tx_type text NOT NULL CHECK (
    tx_type IN (
      'income',
      'expense',
      'expense_from_saving',
      'saving_deposit',
      'transfer',
      'reallocate'
    )
  ),
  amount bigint NOT NULL CHECK (amount > 0),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  source_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  target_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  source_goal_id uuid REFERENCES public.saving_goals(id) ON DELETE SET NULL,
  target_goal_id uuid REFERENCES public.saving_goals(id) ON DELETE SET NULL,
  saving_usage_status text CHECK (
    saving_usage_status IN ('habis_pakai', 'pinjam_sementara', 'sudah_kembali')
  ),
  actor_member_id uuid REFERENCES public.household_members(id) ON DELETE SET NULL,
  actor text NOT NULL DEFAULT 'Bersama',
  description text NOT NULL,
  notes text,
  frequency text NOT NULL CHECK (frequency IN ('once', 'weekly', 'monthly')),
  start_date date NOT NULL,
  end_date date,
  next_run_date date NOT NULL,
  last_run_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sched_tx_household_next
  ON public.scheduled_transactions (household_id, is_active, next_run_date);

-- ============================================================================
-- 2. HELPER FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_household_member(p_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    WHERE hm.household_id = p_household_id
      AND hm.user_id = auth.uid()
      AND hm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_household_admin(p_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    WHERE hm.household_id = p_household_id
      AND hm.user_id = auth.uid()
      AND hm.status = 'active'
      AND hm.access_role = 'admin'
  );
$$;

-- Automatically binds an invited Google account when the member logs in
CREATE OR REPLACE FUNCTION public.claim_household_invite()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_household_id uuid;
BEGIN
  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  IF v_email = '' OR auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  -- Check if already active in a household
  SELECT household_id INTO v_household_id
  FROM public.household_members
  WHERE user_id = auth.uid() AND status = 'active'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_household_id IS NOT NULL THEN
    RETURN v_household_id;
  END IF;

  -- Claim pending invite matching Google email
  UPDATE public.household_members
  SET user_id = auth.uid(),
      status = 'active'
  WHERE lower(email) = v_email
    AND status = 'invited'
  RETURNING household_id INTO v_household_id;

  RETURN v_household_id;
END;
$$;

-- Atomic household creation (creates household + active admin member in one call)
CREATE OR REPLACE FUNCTION public.create_household_with_admin(
  p_household_name text,
  p_display_name text,
  p_family_role text DEFAULT 'kepala_ruta'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_household_id uuid;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  INSERT INTO public.households (name, created_by, onboarding_completed)
  VALUES (coalesce(nullif(trim(p_household_name), ''), 'Neraca Rumah Tangga'), v_uid, false)
  RETURNING id INTO v_household_id;

  INSERT INTO public.household_members (
    household_id, user_id, email, display_name, family_role, access_role, status, invited_by
  )
  VALUES (
    v_household_id,
    v_uid,
    v_email,
    coalesce(nullif(trim(p_display_name), ''), split_part(v_email, '@', 1)),
    p_family_role,
    'admin',
    'active',
    v_uid
  );

  -- Create general default categories for new households
  INSERT INTO public.categories (household_id, name, type, monthly_budget, is_system)
  VALUES
    (v_household_id, 'Monthly Balancer', 'expense', 0, true),
    (v_household_id, 'Gaji', 'income', 0, false),
    (v_household_id, 'Bonus / Tunjangan', 'income', 0, false),
    (v_household_id, 'Pendapatan Lainnya', 'income', 0, false),
    (v_household_id, 'Makan & Minum', 'expense', 1500000, false),
    (v_household_id, 'Belanja Dapur', 'expense', 1000000, false),
    (v_household_id, 'Listrik, Air & Internet', 'expense', 500000, false),
    (v_household_id, 'Transportasi', 'expense', 500000, false),
    (v_household_id, 'Kebutuhan Rumah Tangga', 'expense', 600000, false),
    (v_household_id, 'Kesehatan', 'expense', 0, false),
    (v_household_id, 'Pengeluaran Lainnya', 'expense', 0, false);

  -- Create default monthly Freespace balancing reminder
  INSERT INTO public.reminders (
    household_id, title, description, days, action_path, action_label, is_enabled, is_default, created_by
  )
  VALUES (
    v_household_id,
    'Cek Balancing Freespace',
    'Cocokkan saldo nyata rekening & dompet Freespace dengan catatan NERUTA di akhir dan awal bulan agar neraca selalu seimbang.',
    ARRAY[1, 14, 28]::smallint[],
    '/wadah',
    'Buka Wadah & Cek Saldo',
    true,
    true,
    v_uid
  );

  RETURN v_household_id;
END;
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saving_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_transactions ENABLE ROW LEVEL SECURITY;

-- households
CREATE POLICY "households_select_member" ON public.households
  FOR SELECT USING (public.is_household_member(id));
CREATE POLICY "households_update_admin" ON public.households
  FOR UPDATE USING (public.is_household_admin(id));
CREATE POLICY "households_insert_auth" ON public.households
  FOR INSERT WITH CHECK (created_by = auth.uid());

-- household_members
CREATE POLICY "hm_select_member" ON public.household_members
  FOR SELECT USING (
    public.is_household_member(household_id)
    OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
CREATE POLICY "hm_insert_admin" ON public.household_members
  FOR INSERT WITH CHECK (public.is_household_admin(household_id));
CREATE POLICY "hm_update_admin" ON public.household_members
  FOR UPDATE USING (public.is_household_admin(household_id));
CREATE POLICY "hm_delete_admin" ON public.household_members
  FOR DELETE USING (public.is_household_admin(household_id));

-- accounts
CREATE POLICY "accounts_all_member" ON public.accounts
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- saving_goals
CREATE POLICY "goals_all_member" ON public.saving_goals
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- categories
CREATE POLICY "categories_all_member" ON public.categories
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- transactions
CREATE POLICY "transactions_all_member" ON public.transactions
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- reconciliations
CREATE POLICY "reconciliations_all_member" ON public.reconciliations
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- reminders
CREATE POLICY "reminders_all_member" ON public.reminders
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- scheduled_transactions
CREATE POLICY "sched_tx_all_member" ON public.scheduled_transactions
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

-- ============================================================================
-- 4. LOW-EGRESS AGGREGATION RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_account_balances(p_household_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  type text,
  institution_type text,
  color text,
  is_archived boolean,
  balance bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH inflows AS (
    SELECT target_account_id AS account_id, SUM(amount)::bigint AS total_in
    FROM public.transactions
    WHERE household_id = p_household_id
      AND target_account_id IS NOT NULL
      AND type IN ('opening_balance', 'income', 'saving_deposit', 'transfer', 'investment_return', 'balance_adjustment')
    GROUP BY target_account_id
  ),
  outflows AS (
    SELECT source_account_id AS account_id, SUM(amount)::bigint AS total_out
    FROM public.transactions
    WHERE household_id = p_household_id
      AND source_account_id IS NOT NULL
      AND type IN ('expense', 'expense_from_saving', 'saving_deposit', 'transfer', 'balance_adjustment')
    GROUP BY source_account_id
  )
  SELECT
    a.id,
    a.name,
    a.type,
    a.institution_type,
    a.color,
    a.is_archived,
    (COALESCE(i.total_in, 0) - COALESCE(o.total_out, 0))::bigint AS balance
  FROM public.accounts a
  LEFT JOIN inflows i ON i.account_id = a.id
  LEFT JOIN outflows o ON o.account_id = a.id
  WHERE a.household_id = p_household_id
    AND a.is_archived = false
  ORDER BY a.type ASC, a.name ASC;
$$;

CREATE OR REPLACE FUNCTION public.get_goal_balances(
  p_household_id uuid,
  p_year int DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::int,
  p_month int DEFAULT EXTRACT(MONTH FROM CURRENT_DATE)::int
)
RETURNS TABLE (
  id uuid,
  name text,
  target_amount bigint,
  monthly_target bigint,
  current_amount bigint,
  saved_this_month bigint,
  is_saved_this_month boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH goal_in AS (
    SELECT target_goal_id AS goal_id, SUM(amount)::bigint AS total_in
    FROM public.transactions
    WHERE household_id = p_household_id
      AND target_goal_id IS NOT NULL
      AND type IN ('opening_balance', 'saving_deposit', 'reallocate', 'investment_return')
    GROUP BY target_goal_id
  ),
  goal_out AS (
    SELECT source_goal_id AS goal_id, SUM(amount)::bigint AS total_out
    FROM public.transactions
    WHERE household_id = p_household_id
      AND source_goal_id IS NOT NULL
      AND type IN ('expense_from_saving', 'reallocate', 'transfer')
    GROUP BY source_goal_id
  ),
  month_in AS (
    SELECT target_goal_id AS goal_id, SUM(amount)::bigint AS m_in
    FROM public.transactions
    WHERE household_id = p_household_id
      AND target_goal_id IS NOT NULL
      AND type = 'saving_deposit'
      AND EXTRACT(YEAR FROM date)::int = p_year
      AND EXTRACT(MONTH FROM date)::int = p_month
    GROUP BY target_goal_id
  )
  SELECT
    g.id,
    g.name,
    g.target_amount,
    g.monthly_target,
    (COALESCE(gi.total_in, 0) - COALESCE(go.total_out, 0))::bigint AS current_amount,
    COALESCE(mi.m_in, 0)::bigint AS saved_this_month,
    (COALESCE(mi.m_in, 0) >= g.monthly_target AND g.monthly_target > 0) AS is_saved_this_month
  FROM public.saving_goals g
  LEFT JOIN goal_in gi ON gi.goal_id = g.id
  LEFT JOIN goal_out go ON go.goal_id = g.id
  LEFT JOIN month_in mi ON mi.goal_id = g.id
  WHERE g.household_id = p_household_id
    AND g.is_archived = false
  ORDER BY current_amount DESC, g.name ASC;
$$;

CREATE OR REPLACE FUNCTION public.get_category_budget_summary(
  p_household_id uuid,
  p_year int,
  p_month int
)
RETURNS TABLE (
  id uuid,
  name text,
  type text,
  monthly_budget bigint,
  is_system boolean,
  spent bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH monthly_tx AS (
    SELECT category_id, SUM(amount)::bigint AS total_amt
    FROM public.transactions
    WHERE household_id = p_household_id
      AND EXTRACT(YEAR FROM date)::int = p_year
      AND EXTRACT(MONTH FROM date)::int = p_month
      AND type IN ('income', 'expense', 'expense_from_saving')
    GROUP BY category_id
  )
  SELECT
    c.id,
    c.name,
    c.type,
    c.monthly_budget,
    c.is_system,
    COALESCE(mt.total_amt, 0)::bigint AS spent
  FROM public.categories c
  LEFT JOIN monthly_tx mt ON mt.category_id = c.id
  WHERE c.household_id = p_household_id
    AND c.is_archived = false
  ORDER BY c.type ASC, spent DESC, c.name ASC;
$$;

CREATE OR REPLACE FUNCTION public.get_goal_account_matrix(p_household_id uuid)
RETURNS TABLE (
  goal_id uuid,
  goal_name text,
  account_id uuid,
  account_name text,
  amount bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH flows AS (
    SELECT target_goal_id AS g_id, target_account_id AS a_id, amount AS delta
    FROM public.transactions
    WHERE household_id = p_household_id
      AND target_goal_id IS NOT NULL
      AND target_account_id IS NOT NULL
      AND type IN ('opening_balance', 'saving_deposit', 'investment_return', 'reallocate')
    UNION ALL
    SELECT source_goal_id AS g_id, source_account_id AS a_id, -amount AS delta
    FROM public.transactions
    WHERE household_id = p_household_id
      AND source_goal_id IS NOT NULL
      AND source_account_id IS NOT NULL
      AND type IN ('expense_from_saving', 'reallocate', 'transfer')
  ),
  agg AS (
    SELECT g_id, a_id, SUM(delta)::bigint AS total_amt
    FROM flows
    GROUP BY g_id, a_id
    HAVING SUM(delta) <> 0
  )
  SELECT
    g.id AS goal_id,
    g.name AS goal_name,
    a.id AS account_id,
    a.name AS account_name,
    agg.total_amt AS amount
  FROM agg
  JOIN public.saving_goals g ON g.id = agg.g_id
  JOIN public.accounts a ON a.id = agg.a_id
  ORDER BY g.name, agg.total_amt DESC;
$$;

-- Single low-egress RPC powering the entire Dashboard (~5-15 KB JSON)
CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
  p_household_id uuid,
  p_year int DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::int,
  p_month int DEFAULT EXTRACT(MONTH FROM CURRENT_DATE)::int,
  p_months_range int DEFAULT 6
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_start_date date := make_date(p_year, p_month, 1);
  v_end_date date := (make_date(p_year, p_month, 1) + interval '1 month' - interval '1 day')::date;
  v_prev_start date := (v_start_date - interval '1 month')::date;
  v_prev_end date := (v_start_date - interval '1 day')::date;
  v_series_start date := (v_start_date - ((GREATEST(p_months_range, 1) - 1) || ' months')::interval)::date;

  v_accounts jsonb;
  v_goals jsonb;
  v_monthly_series jsonb;
  v_top_categories jsonb;
  v_recent_tx jsonb;
  v_last_recon jsonb;

  v_total_freespace bigint := 0;
  v_total_saving bigint := 0;
  v_total_budget bigint := 0;

  v_month_income bigint := 0;
  v_prev_income bigint := 0;
  v_month_expense_fs bigint := 0;
  v_month_expense_sv bigint := 0;
  v_prev_expense bigint := 0;
  v_month_saving bigint := 0;
  v_prev_saving bigint := 0;
BEGIN
  -- 1. Account balances
  SELECT
    COALESCE(jsonb_agg(to_jsonb(ab)), '[]'::jsonb),
    COALESCE(SUM(CASE WHEN ab.type = 'freespace' THEN ab.balance ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN ab.type = 'saving' THEN ab.balance ELSE 0 END), 0)
  INTO v_accounts, v_total_freespace, v_total_saving
  FROM public.get_account_balances(p_household_id) ab;

  -- 2. Goal balances
  SELECT COALESCE(jsonb_agg(to_jsonb(gb)), '[]'::jsonb)
  INTO v_goals
  FROM public.get_goal_balances(p_household_id, p_year, p_month) gb;

  -- 3. Total monthly budget
  SELECT COALESCE(SUM(monthly_budget), 0)
  INTO v_total_budget
  FROM public.categories
  WHERE household_id = p_household_id
    AND type = 'expense'
    AND is_archived = false;

  -- 4. Current & previous month KPIs
  SELECT
    COALESCE(SUM(CASE WHEN date BETWEEN v_start_date AND v_end_date AND type = 'income' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_prev_start AND v_prev_end AND type = 'income' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_start_date AND v_end_date AND type = 'expense' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_start_date AND v_end_date AND type = 'expense_from_saving' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_prev_start AND v_prev_end AND type IN ('expense', 'expense_from_saving') THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_start_date AND v_end_date AND type = 'saving_deposit' THEN amount ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN date BETWEEN v_prev_start AND v_prev_end AND type = 'saving_deposit' THEN amount ELSE 0 END), 0)
  INTO
    v_month_income, v_prev_income,
    v_month_expense_fs, v_month_expense_sv, v_prev_expense,
    v_month_saving, v_prev_saving
  FROM public.transactions
  WHERE household_id = p_household_id
    AND date BETWEEN v_prev_start AND v_end_date;

  -- 5. Monthly series for Chart.js
  WITH months AS (
    SELECT generate_series(v_series_start, v_start_date, interval '1 month')::date AS m_start
  ),
  agg AS (
    SELECT
      date_trunc('month', date)::date AS m_start,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0)::bigint AS income,
      COALESCE(SUM(CASE WHEN type IN ('expense', 'expense_from_saving') THEN amount ELSE 0 END), 0)::bigint AS expense,
      COALESCE(SUM(CASE WHEN type = 'saving_deposit' THEN amount ELSE 0 END), 0)::bigint AS saving
    FROM public.transactions
    WHERE household_id = p_household_id
      AND date BETWEEN v_series_start AND v_end_date
    GROUP BY 1
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'year', EXTRACT(YEAR FROM m.m_start)::int,
    'month', EXTRACT(MONTH FROM m.m_start)::int,
    'label', to_char(m.m_start, 'Mon YY'),
    'income', COALESCE(a.income, 0),
    'expense', COALESCE(a.expense, 0),
    'saving', COALESCE(a.saving, 0)
  ) ORDER BY m.m_start ASC), '[]'::jsonb)
  INTO v_monthly_series
  FROM months m
  LEFT JOIN agg a ON a.m_start = m.m_start;

  -- 6. Top 6 expense categories for selected month
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_top_categories
  FROM (
    SELECT jsonb_build_object(
      'category_id', c.id,
      'name', COALESCE(c.name, 'Tanpa Kategori'),
      'amount', SUM(t.amount)::bigint,
      'budget', COALESCE(c.monthly_budget, 0)
    ) AS row_data
    FROM public.transactions t
    LEFT JOIN public.categories c ON c.id = t.category_id
    WHERE t.household_id = p_household_id
      AND t.date BETWEEN v_start_date AND v_end_date
      AND t.type IN ('expense', 'expense_from_saving')
    GROUP BY c.id, c.name, c.monthly_budget
    ORDER BY SUM(t.amount) DESC
    LIMIT 6
  ) sub;

  -- 7. 7 most recent transactions
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_recent_tx
  FROM (
    SELECT jsonb_build_object(
      'id', t.id,
      'date', t.date,
      'type', t.type,
      'amount', t.amount,
      'description', t.description,
      'actor', COALESCE(hm.display_name, t.actor, 'Anggota'),
      'category_name', c.name,
      'source_account_name', sa.name,
      'target_account_name', ta.name,
      'source_goal_name', sg.name,
      'target_goal_name', tg.name,
      'saving_usage_status', t.saving_usage_status
    ) AS row_data
    FROM public.transactions t
    LEFT JOIN public.categories c ON c.id = t.category_id
    LEFT JOIN public.accounts sa ON sa.id = t.source_account_id
    LEFT JOIN public.accounts ta ON ta.id = t.target_account_id
    LEFT JOIN public.saving_goals sg ON sg.id = t.source_goal_id
    LEFT JOIN public.saving_goals tg ON tg.id = t.target_goal_id
    LEFT JOIN public.household_members hm ON hm.id = t.actor_member_id
    WHERE t.household_id = p_household_id
    ORDER BY t.date DESC, t.created_at DESC
    LIMIT 7
  ) sub;

  -- 8. Last reconciliation
  SELECT jsonb_build_object(
    'checked_at', r.checked_at,
    'difference', r.difference,
    'account_name', a.name
  )
  INTO v_last_recon
  FROM public.reconciliations r
  JOIN public.accounts a ON a.id = r.account_id
  WHERE r.household_id = p_household_id
  ORDER BY r.checked_at DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'total_balance', v_total_freespace + v_total_saving,
    'total_freespace', v_total_freespace,
    'total_saving', v_total_saving,
    'total_monthly_budget', v_total_budget,
    'month_income', v_month_income,
    'prev_month_income', v_prev_income,
    'month_expense', v_month_expense_fs + v_month_expense_sv,
    'month_expense_freespace', v_month_expense_fs,
    'month_expense_saving', v_month_expense_sv,
    'prev_month_expense', v_prev_expense,
    'month_saving', v_month_saving,
    'prev_month_saving', v_prev_saving,
    'accounts', v_accounts,
    'goals', v_goals,
    'monthly_series', v_monthly_series,
    'top_categories', v_top_categories,
    'recent_transactions', v_recent_tx,
    'last_reconciliation', v_last_recon
  );
END;
$$;

-- ============================================================================
-- 5. SCHEDULED TRANSACTIONS AUTO-RUNNER RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.run_due_scheduled_transactions(
  p_household_id uuid,
  p_today date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sched record;
  v_run_date date;
  v_next_date date;
  v_still_active boolean;
  v_executed jsonb := '[]'::jsonb;
  v_guard int;
  v_ran_count int;
  v_avail_balance bigint;
BEGIN
  IF NOT public.is_household_member(p_household_id) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  FOR v_sched IN
    SELECT *
    FROM public.scheduled_transactions
    WHERE household_id = p_household_id
      AND is_active = true
      AND next_run_date <= p_today
    ORDER BY
      CASE WHEN tx_type = 'income' THEN 0 ELSE 1 END ASC,
      next_run_date ASC,
      created_at ASC
    FOR UPDATE SKIP LOCKED
  LOOP
    v_run_date := v_sched.next_run_date;
    v_still_active := true;
    v_guard := 0;
    v_ran_count := 0;

    WHILE v_still_active AND v_run_date <= p_today AND v_guard < 36 LOOP
      v_guard := v_guard + 1;

      IF v_sched.end_date IS NOT NULL AND v_run_date > v_sched.end_date THEN
        v_still_active := false;
        EXIT;
      END IF;

      -- Check source account balance for outflow transactions; keep pending if insufficient
      IF v_sched.source_account_id IS NOT NULL
         AND v_sched.tx_type IN ('expense', 'expense_from_saving', 'saving_deposit', 'transfer')
      THEN
        SELECT
          COALESCE(SUM(CASE
            WHEN target_account_id = v_sched.source_account_id
              AND type IN ('opening_balance', 'income', 'saving_deposit', 'transfer', 'investment_return', 'balance_adjustment')
            THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE
            WHEN source_account_id = v_sched.source_account_id
              AND type IN ('expense', 'expense_from_saving', 'saving_deposit', 'transfer', 'balance_adjustment')
            THEN amount ELSE 0 END), 0)
        INTO v_avail_balance
        FROM public.transactions
        WHERE household_id = p_household_id
          AND (target_account_id = v_sched.source_account_id OR source_account_id = v_sched.source_account_id);

        IF v_avail_balance < v_sched.amount THEN
          EXIT;
        END IF;
      END IF;

      INSERT INTO public.transactions (
        household_id, date, type, amount, category_id,
        source_account_id, target_account_id, source_goal_id, target_goal_id,
        saving_usage_status, actor_member_id, actor, created_by, description, notes
      )
      VALUES (
        v_sched.household_id, v_run_date, v_sched.tx_type, v_sched.amount, v_sched.category_id,
        v_sched.source_account_id, v_sched.target_account_id, v_sched.source_goal_id, v_sched.target_goal_id,
        v_sched.saving_usage_status, v_sched.actor_member_id, v_sched.actor, v_sched.created_by,
        v_sched.description, COALESCE(NULLIF(trim(v_sched.notes), ''), 'Transaksi terjadwal otomatis')
      );

      v_ran_count := v_ran_count + 1;

      v_executed := v_executed || jsonb_build_array(
        jsonb_build_object(
          'id', v_sched.id,
          'description', v_sched.description,
          'amount', v_sched.amount,
          'tx_type', v_sched.tx_type,
          'run_date', v_run_date
        )
      );

      IF v_sched.frequency = 'once' THEN
        v_still_active := false;
        v_next_date := v_run_date;
      ELSIF v_sched.frequency = 'weekly' THEN
        v_next_date := (v_run_date + INTERVAL '7 days')::date;
      ELSE
        v_next_date := (v_run_date + INTERVAL '1 month')::date;
      END IF;

      IF v_sched.end_date IS NOT NULL AND v_next_date > v_sched.end_date THEN
        v_still_active := false;
      END IF;

      v_run_date := v_next_date;
    END LOOP;

    IF v_ran_count > 0 OR NOT v_still_active THEN
      UPDATE public.scheduled_transactions
      SET
        last_run_date = CASE
          WHEN v_ran_count > 0 THEN
            CASE
              WHEN v_sched.frequency = 'once' THEN v_sched.next_run_date
              WHEN v_sched.frequency = 'weekly' THEN (v_run_date - INTERVAL '7 days')::date
              ELSE (v_run_date - INTERVAL '1 month')::date
            END
          ELSE last_run_date
        END,
        next_run_date = v_run_date,
        is_active = v_still_active
      WHERE id = v_sched.id;
    END IF;
  END LOOP;

  RETURN v_executed;
END;
$$;

-- ============================================================================
-- 6. GRANTS FOR SUPABASE ROLES (authenticated & service_role)
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

