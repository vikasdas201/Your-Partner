-- =====================================================================
-- YOUR PARTNER - SUPABASE POSTGRESQL SCHEMA, RLS, RPC & TAX REPORTS
-- =====================================================================

-- 1. Extensions & Enums
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'order_boy', 'delivery_boy');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE bill_status AS ENUM ('draft', 'confirmed', 'dispatched', 'delivered', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_mode AS ENUM ('cash', 'upi', 'cheque', 'credit');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE stock_txn_type AS ENUM ('purchase_in', 'sale_out', 'return_in', 'adjustment');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 2. Profiles (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'order_boy',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Routes (shared between Order Boy and Delivery Boy via route code/ID)
CREATE TABLE IF NOT EXISTS public.routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  assigned_order_boy UUID REFERENCES public.profiles(id),
  assigned_delivery_boy UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Stores / Shops (with GPS coordinates for store tracking)
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  gstin TEXT,
  phone TEXT,
  address TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  credit_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Inventory / Catalog (supports 100+ items, HSN & GST rates)
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'unit',
  hsn_code TEXT,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Purchase Invoices (truck bill OCR / manual inbound stock)
CREATE TABLE IF NOT EXISTS public.purchase_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  ocr_image_path TEXT,
  ocr_raw_text TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Bills / Orders (supports 10,000+ bills & 10+ year history)
CREATE TABLE IF NOT EXISTS public.bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number TEXT NOT NULL UNIQUE,
  route_id UUID NOT NULL REFERENCES public.routes(id),
  store_id UUID NOT NULL REFERENCES public.stores(id),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  delivered_by UUID REFERENCES public.profiles(id),
  status bill_status NOT NULL DEFAULT 'draft',
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  client_sync_id TEXT UNIQUE, -- Idempotency key for offline-first sync
  billed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Bill Line Items
CREATE TABLE IF NOT EXISTS public.bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.inventory(id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price NUMERIC(12,2) NOT NULL,
  gst_rate NUMERIC(5,2) NOT NULL,
  tax_amount NUMERIC(12,2) NOT NULL,
  line_total NUMERIC(14,2) NOT NULL
);

-- 9. Payments / Cash Collection
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES public.bills(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id),
  collected_by UUID NOT NULL REFERENCES public.profiles(id),
  mode payment_mode NOT NULL DEFAULT 'cash',
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  reference_no TEXT,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Stock Transactions Audit Log
CREATE TABLE IF NOT EXISTS public.stock_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id UUID NOT NULL REFERENCES public.inventory(id),
  txn_type stock_txn_type NOT NULL,
  qty_change INTEGER NOT NULL, -- negative for deduction, positive for addition
  balance_after INTEGER NOT NULL,
  reference_type TEXT, -- 'bill', 'purchase_invoice', 'adjustment'
  reference_id UUID,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Indexes for 10+ year history & fast lookups
CREATE INDEX IF NOT EXISTS idx_stores_route_id ON public.stores(route_id);
CREATE INDEX IF NOT EXISTS idx_bills_billed_at ON public.bills(billed_at DESC);
CREATE INDEX IF NOT EXISTS idx_bills_route_status ON public.bills(route_id, status);
CREATE INDEX IF NOT EXISTS idx_bills_store_id ON public.bills(store_id);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill_id ON public.bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_payments_bill_id ON public.payments(bill_id);
CREATE INDEX IF NOT EXISTS idx_stock_txns_inv_date ON public.stock_transactions(inventory_id, created_at DESC);

-- 12. Helper function for RLS role checks
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

-- 13. Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transactions ENABLE ROW LEVEL SECURITY;

-- Basic authenticated policies (tighten further per branch/team as needed)
DROP POLICY IF EXISTS "profiles_read_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_read_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "staff_read_routes" ON public.routes;
CREATE POLICY "staff_read_routes" ON public.routes
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "admin_manage_routes" ON public.routes;
CREATE POLICY "admin_manage_routes" ON public.routes
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "staff_read_stores" ON public.stores;
CREATE POLICY "staff_read_stores" ON public.stores
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "staff_write_stores" ON public.stores;
CREATE POLICY "staff_write_stores" ON public.stores
  FOR INSERT TO authenticated WITH CHECK (TRUE);

DROP POLICY IF EXISTS "staff_read_inventory" ON public.inventory;
CREATE POLICY "staff_read_inventory" ON public.inventory
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "admin_manage_inventory" ON public.inventory;
CREATE POLICY "admin_manage_inventory" ON public.inventory
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "staff_read_bills" ON public.bills;
CREATE POLICY "staff_read_bills" ON public.bills
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "staff_insert_bills" ON public.bills;
CREATE POLICY "staff_insert_bills" ON public.bills
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS "staff_read_bill_items" ON public.bill_items;
CREATE POLICY "staff_read_bill_items" ON public.bill_items
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "staff_read_payments" ON public.payments;
CREATE POLICY "staff_read_payments" ON public.payments
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "staff_insert_payments" ON public.payments;
CREATE POLICY "staff_insert_payments" ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (collected_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS "staff_read_stock_txns" ON public.stock_transactions;
CREATE POLICY "staff_read_stock_txns" ON public.stock_transactions
  FOR SELECT TO authenticated USING (TRUE);

DROP POLICY IF EXISTS "admin_read_purchases" ON public.purchase_invoices;
CREATE POLICY "admin_read_purchases" ON public.purchase_invoices
  FOR SELECT TO authenticated
  USING (public.current_user_role() = 'admin');

-- 14. ATOMIC RPC: Create Bill & Deduct Warehouse Stock Safely
-- Expects items JSONB array: [{"inventory_id":"uuid","qty":30,"discount":0}]
CREATE OR REPLACE FUNCTION public.create_bill_and_deduct_stock(
  p_bill_number TEXT,
  p_route_id UUID,
  p_store_id UUID,
  p_items JSONB,
  p_client_sync_id TEXT DEFAULT NULL
)
RETURNS TABLE (
  bill_id UUID,
  bill_number TEXT,
  grand_total NUMERIC,
  status bill_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_existing_bill public.bills%ROWTYPE;
  v_bill_id UUID;
  v_item JSONB;
  v_inv_id UUID;
  v_qty INTEGER;
  v_discount NUMERIC(12,2);
  v_inv public.inventory%ROWTYPE;
  v_line_sub NUMERIC(14,2);
  v_line_tax NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_subtotal NUMERIC(14,2) := 0;
  v_tax_total NUMERIC(14,2) := 0;
  v_discount_total NUMERIC(14,2) := 0;
  v_grand_total NUMERIC(14,2) := 0;
  v_new_stock INTEGER;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Idempotency check for offline sync retries
  IF p_client_sync_id IS NOT NULL THEN
    SELECT * INTO v_existing_bill
    FROM public.bills
    WHERE client_sync_id = p_client_sync_id;

    IF FOUND THEN
      RETURN QUERY
      SELECT v_existing_bill.id, v_existing_bill.bill_number, v_existing_bill.grand_total, v_existing_bill.status;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.bills (
    bill_number, route_id, store_id, created_by, status, client_sync_id
  ) VALUES (
    p_bill_number, p_route_id, p_store_id, v_caller, 'confirmed', p_client_sync_id
  )
  RETURNING id INTO v_bill_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_inv_id := (v_item->>'inventory_id')::UUID;
    v_qty := (v_item->>'qty')::INTEGER;
    v_discount := COALESCE((v_item->>'discount')::NUMERIC, 0);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid quantity for item %', v_inv_id;
    END IF;

    -- Lock inventory row to prevent race conditions during concurrent billing
    SELECT * INTO v_inv
    FROM public.inventory
    WHERE id = v_inv_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Inventory item % not found', v_inv_id;
    END IF;

    IF v_inv.stock_qty < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: %, requested: %)',
        v_inv.name, v_inv.stock_qty, v_qty;
    END IF;

    v_new_stock := v_inv.stock_qty - v_qty;
    v_line_sub := GREATEST((v_inv.selling_price * v_qty) - v_discount, 0);
    v_line_tax := ROUND((v_line_sub * v_inv.gst_rate / 100.0), 2);
    v_line_total := v_line_sub + v_line_tax;

    UPDATE public.inventory
    SET stock_qty = v_new_stock, updated_at = NOW()
    WHERE id = v_inv_id;

    INSERT INTO public.bill_items (
      bill_id, inventory_id, qty, unit_price, gst_rate, tax_amount, line_total
    ) VALUES (
      v_bill_id, v_inv_id, v_qty, v_inv.selling_price, v_inv.gst_rate, v_line_tax, v_line_total
    );

    INSERT INTO public.stock_transactions (
      inventory_id, txn_type, qty_change, balance_after, reference_type, reference_id, created_by
    ) VALUES (
      v_inv_id, 'sale_out', -v_qty, v_new_stock, 'bill', v_bill_id, v_caller
    );

    v_subtotal := v_subtotal + v_line_sub;
    v_tax_total := v_tax_total + v_line_tax;
    v_discount_total := v_discount_total + v_discount;
    v_grand_total := v_grand_total + v_line_total;
  END LOOP;

  UPDATE public.bills
  SET
    subtotal = v_subtotal,
    cgst_total = ROUND(v_tax_total / 2.0, 2),
    sgst_total = v_tax_total - ROUND(v_tax_total / 2.0, 2),
    discount_total = v_discount_total,
    grand_total = v_grand_total
  WHERE id = v_bill_id;

  UPDATE public.stores
  SET credit_balance = credit_balance + v_grand_total
  WHERE id = p_store_id;

  RETURN QUERY
  SELECT v_bill_id, p_bill_number, v_grand_total, 'confirmed'::bill_status;
END;
$$;

-- Lock down RPC execution to authenticated users only
REVOKE ALL ON FUNCTION public.create_bill_and_deduct_stock(TEXT, UUID, UUID, JSONB, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_bill_and_deduct_stock(TEXT, UUID, UUID, JSONB, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_bill_and_deduct_stock(TEXT, UUID, UUID, JSONB, TEXT) TO authenticated;

-- 15. Sales & Tax Reporting Views (CGST/SGST & Pending Collections)
CREATE OR REPLACE VIEW public.daily_sales_tax_report AS
SELECT
  DATE(billed_at AT TIME ZONE 'Asia/Kolkata') AS sale_date,
  COUNT(*) AS bill_count,
  COALESCE(SUM(subtotal), 0) AS taxable_sales,
  COALESCE(SUM(cgst_total), 0) AS cgst_total,
  COALESCE(SUM(sgst_total), 0) AS sgst_total,
  COALESCE(SUM(grand_total), 0) AS gross_sales,
  COALESCE(SUM(paid_amount), 0) AS collected_amount,
  COALESCE(SUM(grand_total - paid_amount), 0) AS pending_amount
FROM public.bills
WHERE status <> 'cancelled'
GROUP BY DATE(billed_at AT TIME ZONE 'Asia/Kolkata')
ORDER BY sale_date DESC;

CREATE OR REPLACE VIEW public.monthly_gst_summary AS
SELECT
  DATE_TRUNC('month', billed_at AT TIME ZONE 'Asia/Kolkata')::DATE AS month_start,
  COUNT(*) AS bill_count,
  COALESCE(SUM(subtotal), 0) AS taxable_turnover,
  COALESCE(SUM(cgst_total), 0) AS total_cgst,
  COALESCE(SUM(sgst_total), 0) AS total_sgst,
  COALESCE(SUM(grand_total), 0) AS total_invoice_value
FROM public.bills
WHERE status <> 'cancelled'
GROUP BY DATE_TRUNC('month', billed_at AT TIME ZONE 'Asia/Kolkata')
ORDER BY month_start DESC;