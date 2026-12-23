-- =====================================================================
-- YOUR PARTNER - MIGRATION 003: FULL FEATURE SUITE
-- Additive migration (safe to run on existing PostgreSQL / Supabase DB)
-- =====================================================================

-- 1. Business Profile / Invoice Settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.business_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'YOUR PARTNER',
  tagline TEXT DEFAULT 'B2B Wholesale Order & Tax Invoice',
  gstin TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  state_name TEXT,
  state_code TEXT,
  upi_id TEXT,
  upi_payee_name TEXT,
  bank_details TEXT,
  invoice_footer TEXT DEFAULT 'Thank you for your business.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.business_settings (id, company_name)
VALUES (1, 'YOUR PARTNER')
ON CONFLICT (id) DO NOTHING;

-- 2. Stores: Credit limit
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0;

-- 3. Inventory: Category, Brand, Barcode
ALTER TABLE public.inventory
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS barcode TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_barcode_unique
  ON public.inventory (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '';

-- 4. Bills: Cancellation audit & Proof of Delivery (POD)
ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pod_receiver_name TEXT,
  ADD COLUMN IF NOT EXISTS pod_photo_uri TEXT,
  ADD COLUMN IF NOT EXISTS pod_signature_svg TEXT,
  ADD COLUMN IF NOT EXISTS pod_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pod_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pod_distance_m INTEGER,
  ADD COLUMN IF NOT EXISTS pod_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pod_captured_at TIMESTAMPTZ;

-- 5. Purchase Invoices: line items table for richer history & OCR audit
CREATE TABLE IF NOT EXISTS public.purchase_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_invoice_id UUID NOT NULL REFERENCES public.purchase_invoices(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.inventory(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_cost NUMERIC(12,2) NOT NULL,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_invoice_id
  ON public.purchase_invoice_items(purchase_invoice_id);

-- 6. Field Expenses (fuel, loading, tolls, misc)
CREATE TABLE IF NOT EXISTS public.field_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expense_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE,
  category TEXT NOT NULL DEFAULT 'fuel',
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_field_expenses_worker_date
  ON public.field_expenses(worker_id, expense_date DESC);

-- 7. Day-End Cash Handover Approvals
CREATE TABLE IF NOT EXISTS public.settlement_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  settlement_date DATE NOT NULL,
  expected_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  expenses_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_expected_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  received_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  difference_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'discrepancy')),
  notes TEXT,
  confirmed_by UUID REFERENCES public.profiles(id),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (worker_id, settlement_date)
);

CREATE INDEX IF NOT EXISTS idx_settlement_handovers_date
  ON public.settlement_handovers(settlement_date DESC);

-- 8. Push Notification Tokens
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'android',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id ON public.push_tokens(user_id);

-- 9. GSTR-1 Reporting Views: HSN Summary & B2B / B2C Split
CREATE OR REPLACE VIEW public.hsn_gst_summary AS
SELECT
  COALESCE(NULLIF(TRIM(i.hsn_code), ''), 'UNASSIGNED') AS hsn_code,
  bi.gst_rate,
  SUM(bi.qty)::BIGINT AS total_qty,
  COALESCE(SUM(bi.line_total - bi.tax_amount), 0) AS taxable_value,
  COALESCE(SUM(ROUND(bi.tax_amount / 2.0, 2)), 0) AS cgst_amount,
  COALESCE(SUM(bi.tax_amount - ROUND(bi.tax_amount / 2.0, 2)), 0) AS sgst_amount,
  COALESCE(SUM(bi.line_total), 0) AS total_value
FROM public.bill_items bi
JOIN public.bills b ON b.id = bi.bill_id
JOIN public.inventory i ON i.id = bi.inventory_id
WHERE b.status <> 'cancelled'
GROUP BY COALESCE(NULLIF(TRIM(i.hsn_code), ''), 'UNASSIGNED'), bi.gst_rate
ORDER BY hsn_code ASC, bi.gst_rate ASC;

CREATE OR REPLACE VIEW public.b2b_b2c_gst_report AS
SELECT
  DATE_TRUNC('month', b.billed_at AT TIME ZONE 'Asia/Kolkata')::DATE AS month_start,
  CASE WHEN NULLIF(TRIM(COALESCE(s.gstin, '')), '') IS NOT NULL THEN 'B2B' ELSE 'B2C' END AS supply_type,
  COUNT(*)::INT AS bill_count,
  COALESCE(SUM(b.subtotal), 0) AS taxable_value,
  COALESCE(SUM(b.cgst_total), 0) AS cgst_total,
  COALESCE(SUM(b.sgst_total), 0) AS sgst_total,
  COALESCE(SUM(b.grand_total), 0) AS invoice_value
FROM public.bills b
JOIN public.stores s ON s.id = b.store_id
WHERE b.status <> 'cancelled'
GROUP BY 1, 2
ORDER BY month_start DESC, supply_type ASC;

-- 10. Row Level Security on new tables
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_read_business_settings" ON public.business_settings;
CREATE POLICY "staff_read_business_settings" ON public.business_settings
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "admin_manage_business_settings" ON public.business_settings;
CREATE POLICY "admin_manage_business_settings" ON public.business_settings
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_read_purchase_items" ON public.purchase_invoice_items;
CREATE POLICY "admin_read_purchase_items" ON public.purchase_invoice_items
  FOR SELECT TO authenticated
  USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "worker_read_own_expenses" ON public.field_expenses;
CREATE POLICY "worker_read_own_expenses" ON public.field_expenses
  FOR SELECT TO authenticated
  USING (worker_id = (SELECT auth.uid()) OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "worker_insert_own_expenses" ON public.field_expenses;
CREATE POLICY "worker_insert_own_expenses" ON public.field_expenses
  FOR INSERT TO authenticated
  WITH CHECK (worker_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "worker_read_own_handovers" ON public.settlement_handovers;
CREATE POLICY "worker_read_own_handovers" ON public.settlement_handovers
  FOR SELECT TO authenticated
  USING (worker_id = (SELECT auth.uid()) OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_manage_handovers" ON public.settlement_handovers;
CREATE POLICY "admin_manage_handovers" ON public.settlement_handovers
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "users_manage_own_push_tokens" ON public.push_tokens;
CREATE POLICY "users_manage_own_push_tokens" ON public.push_tokens
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
