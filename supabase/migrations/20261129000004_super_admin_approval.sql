-- Super Admin & New OAuth User Approval Gate
-- Prevents unauthorized public Google accounts from creating households until approved.

CREATE TABLE IF NOT EXISTS public.app_super_admins (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  avatar_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_access_requests_status
  ON public.app_access_requests (status, created_at DESC);

ALTER TABLE public.app_super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_access_requests ENABLE ROW LEVEL SECURITY;

-- Helper: check if current JWT email is a super admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_super_admins
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- RLS policies
DROP POLICY IF EXISTS "super_admins_select_self" ON public.app_super_admins;
CREATE POLICY "super_admins_select_self" ON public.app_super_admins
  FOR SELECT USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "access_req_select_own_or_super" ON public.app_access_requests;
CREATE POLICY "access_req_select_own_or_super" ON public.app_access_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "access_req_update_super" ON public.app_access_requests;
CREATE POLICY "access_req_update_super" ON public.app_access_requests
  FOR UPDATE USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "access_req_delete_super" ON public.app_access_requests;
CREATE POLICY "access_req_delete_super" ON public.app_access_requests
  FOR DELETE USING (public.is_super_admin());

-- Check current user's app access status; if brand-new OAuth user, register a 'pending' request.
-- Returns: 'approved' | 'pending' | 'rejected'
CREATE OR REPLACE FUNCTION public.check_or_request_app_access()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_name text := coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', auth.jwt() -> 'user_metadata' ->> 'name', '');
  v_avatar text := coalesce(auth.jwt() -> 'user_metadata' ->> 'avatar_url', auth.jwt() -> 'user_metadata' ->> 'picture', '');
  v_status text;
  v_has_membership boolean;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RETURN 'rejected';
  END IF;

  -- 1. Super admin is always approved
  IF public.is_super_admin() THEN
    RETURN 'approved';
  END IF;

  -- 2. Existing active or invited household member is always approved
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    WHERE (hm.user_id = v_uid OR lower(hm.email) = v_email)
      AND hm.status IN ('active', 'invited')
  )
  INTO v_has_membership;

  IF v_has_membership THEN
    RETURN 'approved';
  END IF;

  -- 3. Check existing request
  SELECT status INTO v_status
  FROM public.app_access_requests
  WHERE user_id = v_uid OR lower(email) = v_email
  LIMIT 1;

  IF v_status IS NOT NULL THEN
    -- Ensure user_id / profile metadata are synced
    UPDATE public.app_access_requests
    SET user_id = coalesce(user_id, v_uid),
        full_name = coalesce(nullif(v_name, ''), full_name),
        avatar_url = coalesce(nullif(v_avatar, ''), avatar_url)
    WHERE lower(email) = v_email;
    RETURN v_status;
  END IF;

  -- 4. Brand-new OAuth account: create pending request
  INSERT INTO public.app_access_requests (user_id, email, full_name, avatar_url, status)
  VALUES (v_uid, v_email, nullif(v_name, ''), nullif(v_avatar, ''), 'pending')
  ON CONFLICT (email) DO NOTHING;

  RETURN 'pending';
END;
$$;

-- Enforce approval inside create_household_with_admin at the DB level as well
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
  v_is_approved boolean;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Require super admin or approved access request (unless no super admins configured at all)
  IF EXISTS (SELECT 1 FROM public.app_super_admins) THEN
    SELECT (
      public.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM public.app_access_requests
        WHERE (user_id = v_uid OR lower(email) = v_email)
          AND status = 'approved'
      )
    ) INTO v_is_approved;

    IF NOT v_is_approved THEN
      RAISE EXCEPTION 'Akses Anda masih menunggu persetujuan Admin.';
    END IF;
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

GRANT SELECT ON public.app_super_admins TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_access_requests TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_or_request_app_access() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_household_with_admin(text, text, text) TO authenticated, service_role;

-- Self-hosters: uncomment and insert your Google email as super admin:
-- INSERT INTO public.app_super_admins (email) VALUES ('your-admin-email@gmail.com') ON CONFLICT DO NOTHING;
