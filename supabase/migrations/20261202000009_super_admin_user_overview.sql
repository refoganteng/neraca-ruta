-- Super Admin overview RPC for Manajemen User page (metadata & counts only, zero financial content)
CREATE OR REPLACE FUNCTION public.super_admin_get_user_overview()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  email text,
  full_name text,
  avatar_url text,
  status text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz,
  has_household boolean,
  household_name text,
  household_member_count integer,
  transaction_count integer,
  last_tx_date date
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Hanya Super Admin yang dapat melihat daftar manajemen user.';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.user_id,
    r.email,
    r.full_name,
    r.avatar_url,
    r.status,
    r.reviewed_by,
    r.reviewed_at,
    r.created_at,
    (hh.household_id IS NOT NULL) AS has_household,
    hh.household_name,
    COALESCE(hh.member_count, 0)::integer AS household_member_count,
    COALESCE(tx.tx_count, 0)::integer AS transaction_count,
    tx.last_date AS last_tx_date
  FROM public.app_access_requests r
  LEFT JOIN LATERAL (
    SELECT
      h.id AS household_id,
      h.name AS household_name,
      (
        SELECT COUNT(*)::integer
        FROM public.household_members hm2
        WHERE hm2.household_id = h.id
          AND hm2.status <> 'revoked'
      ) AS member_count
    FROM public.household_members hm
    JOIN public.households h ON h.id = hm.household_id
    WHERE (
      (r.user_id IS NOT NULL AND hm.user_id = r.user_id)
      OR LOWER(hm.email) = LOWER(r.email)
    )
      AND hm.status <> 'revoked'
    ORDER BY hm.created_at ASC
    LIMIT 1
  ) hh ON true
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::integer AS tx_count,
      MAX(t.date) AS last_date
    FROM public.transactions t
    WHERE hh.household_id IS NOT NULL
      AND t.household_id = hh.household_id
  ) tx ON true
  ORDER BY
    CASE r.status
      WHEN 'pending' THEN 0
      WHEN 'approved' THEN 1
      ELSE 2
    END,
    r.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_get_user_overview() TO authenticated;
