-- Exempt entire household of any Super Admin from E2EE (including spouse/children)
CREATE OR REPLACE FUNCTION public.is_super_admin_household(p_household_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    JOIN public.app_super_admins sa
      ON LOWER(hm.email) = LOWER(sa.email)
    WHERE hm.household_id = p_household_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin_household(UUID) TO authenticated;
