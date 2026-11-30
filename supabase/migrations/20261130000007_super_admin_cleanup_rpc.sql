-- Super Admin helper: delete an access request AND any non-super-admin household created by that user
CREATE OR REPLACE FUNCTION public.super_admin_delete_access_and_household(p_request_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Hanya Super Admin yang dapat melakukan tindakan ini.';
  END IF;

  SELECT user_id, email
  INTO v_user_id, v_email
  FROM public.app_access_requests
  WHERE id = p_request_id;

  IF v_email IS NULL THEN
    RETURN;
  END IF;

  -- Delete any households created by this user (safety: never delete a super admin household)
  IF v_user_id IS NOT NULL THEN
    DELETE FROM public.households h
    WHERE h.created_by = v_user_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.household_members hm
        JOIN public.app_super_admins sa
          ON LOWER(hm.email) = LOWER(sa.email)
        WHERE hm.household_id = h.id
      );
  END IF;

  -- Delete the access request record itself
  DELETE FROM public.app_access_requests
  WHERE id = p_request_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.super_admin_delete_access_and_household(UUID) TO authenticated;
