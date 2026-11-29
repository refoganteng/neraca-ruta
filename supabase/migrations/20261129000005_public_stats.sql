-- Public aggregate stats for the login page (no PII exposed)
CREATE OR REPLACE FUNCTION public.get_public_household_count()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INTEGER FROM public.households;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_household_count() TO anon, authenticated;
