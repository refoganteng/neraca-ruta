-- Per-household Gemini API Key storage for AI Bulk Transaction / Receipt Scanner
CREATE TABLE IF NOT EXISTS public.household_ai_settings (
  household_id uuid PRIMARY KEY REFERENCES public.households(id) ON DELETE CASCADE,
  gemini_api_key text NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.household_ai_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hai_select_member" ON public.household_ai_settings;
CREATE POLICY "hai_select_member" ON public.household_ai_settings
  FOR SELECT USING (public.is_household_member(household_id));

DROP POLICY IF EXISTS "hai_insert_admin" ON public.household_ai_settings;
CREATE POLICY "hai_insert_admin" ON public.household_ai_settings
  FOR INSERT WITH CHECK (public.is_household_admin(household_id));

DROP POLICY IF EXISTS "hai_update_admin" ON public.household_ai_settings;
CREATE POLICY "hai_update_admin" ON public.household_ai_settings
  FOR UPDATE USING (public.is_household_admin(household_id))
  WITH CHECK (public.is_household_admin(household_id));

DROP POLICY IF EXISTS "hai_delete_admin" ON public.household_ai_settings;
CREATE POLICY "hai_delete_admin" ON public.household_ai_settings
  FOR DELETE USING (public.is_household_admin(household_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.household_ai_settings TO authenticated;

NOTIFY pgrst, 'reload schema';
