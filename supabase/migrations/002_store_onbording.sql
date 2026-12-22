-- 1. Track address & GPS completion separately from admin-entered store info
ALTER TABLE public.stores
ADD COLUMN IF NOT EXISTS address_verified BOOLEAN NOT NULL DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS address_captured_by UUID REFERENCES public.profiles(id),
ADD COLUMN IF NOT EXISTS address_captured_at TIMESTAMPTZ;

-- Keep backward compatibility if you already ran the earlier draft (optional)
ALTER TABLE public.stores
DROP COLUMN IF EXISTS profile_completed,
DROP COLUMN IF EXISTS onboarded_by,
DROP COLUMN IF EXISTS onboarded_at;

-- 2. Allow authenticated staff to update store address/GPS (tighten further in app/RPC as needed)
DROP POLICY IF EXISTS "staff_update_stores" ON public.stores;
CREATE POLICY "staff_update_stores" ON public.stores
  FOR UPDATE TO authenticated
  USING (TRUE)
  WITH CHECK (TRUE);