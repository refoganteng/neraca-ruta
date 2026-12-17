ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS amount_enc text;

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_amount_check;

ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_amount_check
  CHECK ((amount_enc IS NOT NULL AND amount = 0) OR (amount_enc IS NULL AND amount > 0));

ALTER TABLE public.scheduled_transactions
  ADD COLUMN IF NOT EXISTS amount_enc text;

ALTER TABLE public.scheduled_transactions
  DROP CONSTRAINT IF EXISTS scheduled_transactions_amount_check;

ALTER TABLE public.scheduled_transactions
  ADD CONSTRAINT scheduled_transactions_amount_check
  CHECK ((amount_enc IS NOT NULL AND amount = 0) OR (amount_enc IS NULL AND amount > 0));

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
      AND amount_enc IS NULL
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
        household_id,
        date,
        type,
        amount,
        category_id,
        source_account_id,
        target_account_id,
        source_goal_id,
        target_goal_id,
        saving_usage_status,
        actor_member_id,
        actor,
        created_by,
        description,
        notes
      )
      VALUES (
        v_sched.household_id,
        v_run_date,
        v_sched.tx_type,
        v_sched.amount,
        v_sched.category_id,
        v_sched.source_account_id,
        v_sched.target_account_id,
        v_sched.source_goal_id,
        v_sched.target_goal_id,
        v_sched.saving_usage_status,
        v_sched.actor_member_id,
        v_sched.actor,
        v_sched.created_by,
        v_sched.description,
        COALESCE(NULLIF(trim(v_sched.notes), ''), 'Transaksi terjadwal otomatis')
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

NOTIFY pgrst, 'reload schema';
