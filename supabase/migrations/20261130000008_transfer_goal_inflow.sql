-- Include 'transfer' in target_goal_id inflows so moving between saving goals/accounts
-- accurately credits the destination goal (and keeps same-goal account transfers net-zero on the goal)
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
      AND type IN ('opening_balance', 'saving_deposit', 'reallocate', 'investment_return', 'transfer')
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
      AND type IN ('opening_balance', 'saving_deposit', 'investment_return', 'reallocate', 'transfer')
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
