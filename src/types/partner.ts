export type UserRole = 'admin' | 'order_boy' | 'delivery_boy';

export interface Profile {
    id: string;
    full_name: string;
    phone: string | null;
    role: UserRole;
    is_active: boolean;
}

export interface BusinessSettings {
    company_name: string;
    tagline: string | null;
    gstin: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    state_name: string | null;
    state_code: string | null;
    upi_id: string | null;
    upi_payee_name: string | null;
    bank_details: string | null;
    invoice_footer: string | null;
}

export interface Route {
    id: string;
    route_code: string;
    name: string;
    assigned_order_boy: string | null;
    assigned_delivery_boy: string | null;
}

export interface Store {
    id: string;
    route_id: string;
    name: string;
    gstin: string | null;
    phone: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    credit_balance: number;
    credit_limit: number;
    address_verified: boolean;
    address_captured_by: string | null;
    address_captured_at: string | null;
}

export interface BillLineInput {
    inventory_id: string;
    qty: number;
    discount?: number;
}

export interface InventoryItem {
    id: string;
    sku: string;
    name: string;
    unit: string;
    hsn_code: string | null;
    category: string | null;
    brand: string | null;
    barcode: string | null;
    gst_rate: number;
    selling_price: number;
    stock_qty: number;
    reorder_level: number;
}

export interface BillResult {
    bill_id: string;
    bill_number: string;
    grand_total: number;
    status: string;
}

export interface BillSummary {
    id: string;
    bill_number: string;
    route_id: string;
    store_id: string;
    store_name: string;
    store_phone: string | null;
    store_address: string | null;
    store_latitude: number | null;
    store_longitude: number | null;
    status: string;
    subtotal: number;
    cgst_total: number;
    sgst_total: number;
    discount_total: number;
    grand_total: number;
    paid_amount: number;
    pod_verified: boolean;
    billed_at: string;
    delivered_at: string | null;
}

export interface CreateStoreInput {
    route_id: string;
    name: string;
    gstin?: string;
    phone?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
    credit_limit?: number;
}

export interface UpdateStoreInput {
    name?: string;
    gstin?: string;
    phone?: string;
    credit_limit?: number;
}

export interface UpdateStoreAddressInput {
    address: string;
    latitude: number;
    longitude: number;
}

export type PaymentMode = 'cash' | 'upi' | 'cheque' | 'credit';

export interface BillItemDetail {
    id: string;
    inventory_id: string;
    sku: string;
    name: string;
    unit: string;
    hsn_code: string | null;
    qty: number;
    unit_price: number;
    gst_rate: number;
    tax_amount: number;
    line_total: number;
}

export interface PaymentRecord {
    id: string;
    bill_id: string;
    store_id: string;
    collected_by: string;
    mode: PaymentMode;
    amount: number;
    reference_no: string | null;
    collected_at: string;
}

export interface BillDetail {
    id: string;
    bill_number: string;
    route_id: string;
    route_code: string;
    route_name: string;
    store_id: string;
    store_name: string;
    store_phone: string | null;
    store_gstin: string | null;
    store_address: string | null;
    store_latitude: number | null;
    store_longitude: number | null;
    status: string;
    subtotal: number;
    cgst_total: number;
    sgst_total: number;
    discount_total: number;
    grand_total: number;
    paid_amount: number;
    cancel_reason: string | null;
    cancelled_at: string | null;
    pod_receiver_name: string | null;
    pod_photo_uri: string | null;
    pod_signature_svg: string | null;
    pod_latitude: number | null;
    pod_longitude: number | null;
    pod_distance_m: number | null;
    pod_verified: boolean;
    pod_captured_at: string | null;
    billed_at: string;
    delivered_at: string | null;
    items: BillItemDetail[];
    payments: PaymentRecord[];
}

export interface StoreAging {
    days_0_7: number;
    days_8_30: number;
    days_over_30: number;
    total_due: number;
}

export interface StoreLedger {
    store: Store;
    aging: StoreAging;
    bills: BillSummary[];
    payments: PaymentRecord[];
}

export interface CollectStoreDuesResult {
    allocated_amount: number;
    bills_updated: number;
    remaining_store_due: number;
}

export interface LastOrder {
    bill_number: string | null;
    billed_at: string | null;
    items: { inventory_id: string; qty: number }[];
}

export interface FieldExpense {
    id: string;
    worker_id: string;
    expense_date: string;
    category: string;
    amount: number;
    notes: string | null;
    created_at: string;
}

export interface SettlementPaymentRow {
    id: string;
    bill_number: string;
    store_name: string;
    mode: PaymentMode;
    amount: number;
    reference_no: string | null;
    collected_at: string;
}

export interface SettlementSummary {
    date: string;
    delivered_count: number;
    pending_bills_count: number;
    cash_collected: number;
    upi_collected: number;
    cheque_collected: number;
    credit_logged: number;
    total_collected: number;
    expenses_total: number;
    net_cash_to_handover: number;
    handover_status: 'pending' | 'confirmed' | 'discrepancy';
    handover_received_cash: number | null;
    pending_due_total: number;
    returns_qty: number;
    payments: SettlementPaymentRow[];
    expenses: FieldExpense[];
}

export interface QueueMeta {
    attempts?: number;
    lastError?: string | null;
    failed?: boolean;
}

export type QueuedAction = QueueMeta &
    (
        | {
              id: string;
              type: 'CREATE_BILL';
              createdAt: string;
              payload: {
                  bill_number: string;
                  route_id: string;
                  store_id: string;
                  items: BillLineInput[];
              };
          }
        | {
              id: string;
              type: 'CREATE_STORE';
              createdAt: string;
              payload: CreateStoreInput;
          }
        | {
              id: string;
              type: 'CAPTURE_STORE_ADDRESS';
              createdAt: string;
              payload: {
                  store_id: string;
                  address: string;
                  latitude: number;
                  longitude: number;
                  captured_by: string;
              };
          }
        | {
              id: string;
              type: 'RECORD_PAYMENT';
              createdAt: string;
              payload: {
                  bill_id: string;
                  mode: PaymentMode;
                  amount: number;
                  reference_no?: string;
              };
          }
        | {
              id: string;
              type: 'RECORD_RETURN';
              createdAt: string;
              payload: {
                  bill_id: string;
                  inventory_id: string;
                  qty: number;
              };
          }
        | {
              id: string;
              type: 'UPDATE_BILL_STATUS';
              createdAt: string;
              payload: {
                  bill_id: string;
                  status: 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';
              };
          }
        | {
              id: string;
              type: 'CANCEL_BILL';
              createdAt: string;
              payload: {
                  bill_id: string;
                  reason: string;
              };
          }
        | {
              id: string;
              type: 'SUBMIT_POD';
              createdAt: string;
              payload: {
                  bill_id: string;
                  receiver_name: string;
                  photo_uri?: string;
                  signature_svg?: string;
                  latitude?: number;
                  longitude?: number;
              };
          }
        | {
              id: string;
              type: 'LOG_EXPENSE';
              createdAt: string;
              payload: {
                  category: string;
                  amount: number;
                  notes?: string;
              };
          }
    );
