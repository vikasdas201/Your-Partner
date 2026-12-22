export type UserRole = 'admin' | 'order_boy' | 'delivery_boy';

export interface Profile {
    id: string;
    full_name: string;
    phone: string | null;
    role: UserRole;
    is_active: boolean;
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
    status: string;
    subtotal: number;
    cgst_total: number;
    sgst_total: number;
    discount_total: number;
    grand_total: number;
    paid_amount: number;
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
}

export interface UpdateStoreAddressInput {
    address: string;
    latitude: number;
    longitude: number;
}

export type QueuedAction =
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
        type: 'CAPTURE_STORE_ADDRESS';
        createdAt: string;
        payload: {
            store_id: string;
            address: string;
            latitude: number;
            longitude: number;
            captured_by: string;
        };
    };