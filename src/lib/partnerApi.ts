import type {
    BillDetail,
    BillLineInput,
    BillResult,
    BillSummary,
    CreateStoreInput,
    InventoryItem,
    PaymentMode,
    Route,
    SettlementSummary,
    Store,
    UpdateStoreAddressInput,
} from '../types/partner';
import { apiRequest } from './api';

export function fetchRoutes(): Promise<Route[]> {
    return apiRequest<Route[]>('/api/routes');
}

export function fetchStoresByRoute(routeId: string): Promise<Store[]> {
    return apiRequest<Store[]>(`/api/routes/${routeId}/stores`);
}

export function createStore(input: CreateStoreInput): Promise<Store> {
    return apiRequest<Store>('/api/stores', {
        method: 'POST',
        body: input,
    });
}

export function updateStoreAddress(
    storeId: string,
    input: UpdateStoreAddressInput
): Promise<Store> {
    return apiRequest<Store>(`/api/stores/${storeId}/address`, {
        method: 'PUT',
        body: input,
    });
}

export function fetchInventory(): Promise<InventoryItem[]> {
    return apiRequest<InventoryItem[]>('/api/inventory');
}

export function fetchBillsByRoute(routeId: string): Promise<BillSummary[]> {
    return apiRequest<BillSummary[]>(`/api/routes/${routeId}/bills`);
}

export interface CreateBillInput {
    bill_number: string;
    route_id: string;
    store_id: string;
    client_sync_id: string;
    items: BillLineInput[];
}

export function createBill(input: CreateBillInput): Promise<BillResult> {
    return apiRequest<BillResult>('/api/bills', {
        method: 'POST',
        body: input,
    });
}

export function fetchBillDetail(billId: string): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}`);
}

export function updateBillStatus(
    billId: string,
    status: 'confirmed' | 'dispatched' | 'delivered' | 'cancelled'
): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}/status`, {
        method: 'PATCH',
        body: { status },
    });
}

export function recordPayment(
    billId: string,
    input: { mode: PaymentMode; amount: number; reference_no?: string }
): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}/payments`, {
        method: 'POST',
        body: input,
    });
}

export function recordBillReturn(
    billId: string,
    input: { inventory_id: string; qty: number }
): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}/returns`, {
        method: 'POST',
        body: input,
    });
}

export function fetchDailySettlement(): Promise<SettlementSummary> {
    return apiRequest<SettlementSummary>('/api/delivery/settlement');
}

export function generateBillNumber(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `YP-${y}${m}${d}-${suffix}`;
}

export function generateClientSyncId(prefix = 'sync'): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatCurrency(value: number | string | null | undefined): string {
    const num = Number(value ?? 0);
    return `₹${num.toFixed(2)}`;
}
