-- Shared household reminders (visible to all active members in the household)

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

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reminders_all_member" ON public.reminders;
CREATE POLICY "reminders_all_member" ON public.reminders
  FOR ALL USING (public.is_household_member(household_id))
  WITH CHECK (public.is_household_member(household_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminders TO authenticated, service_role;

-- Seed default "Cek Balancing Freespace" reminder for existing households that have none yet
INSERT INTO public.reminders (
  household_id, title, description, days, action_path, action_label, is_enabled, is_default, created_by
)
SELECT
  h.id,
  'Cek Balancing Freespace',
  'Cocokkan saldo nyata rekening & dompet Freespace dengan catatan NERUTA di akhir dan awal bulan agar neraca selalu seimbang.',
  ARRAY[1, 14, 28]::smallint[],
  '/wadah',
  'Buka Wadah & Cek Saldo',
  true,
  true,
  h.created_by
FROM public.households h
WHERE NOT EXISTS (
  SELECT 1 FROM public.reminders r WHERE r.household_id = h.id
);
