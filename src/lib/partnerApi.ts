import { Alert, Linking } from 'react-native';
import type {
    BillDetail,
    BillLineInput,
    BillResult,
    BillSummary,
    BusinessSettings,
    CollectStoreDuesResult,
    CreateStoreInput,
    FieldExpense,
    InventoryItem,
    LastOrder,
    PaymentMode,
    Route,
    SettlementSummary,
    Store,
    StoreLedger,
    UpdateStoreAddressInput,
    UpdateStoreInput,
} from '../types/partner';
import { apiRequest } from './api';

export function fetchBusinessSettings(): Promise<BusinessSettings> {
    return apiRequest<BusinessSettings>('/api/settings/business');
}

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

export function updateStore(storeId: string, input: UpdateStoreInput): Promise<Store> {
    return apiRequest<Store>(`/api/stores/${storeId}`, {
        method: 'PATCH',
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

export function fetchStoreLedger(storeId: string): Promise<StoreLedger> {
    return apiRequest<StoreLedger>(`/api/stores/${storeId}/ledger`);
}

export function collectStoreDues(
    storeId: string,
    input: { mode: PaymentMode; amount: number; reference_no?: string }
): Promise<CollectStoreDuesResult> {
    return apiRequest<CollectStoreDuesResult>(`/api/stores/${storeId}/collect`, {
        method: 'POST',
        body: input,
    });
}

export function fetchLastOrder(storeId: string): Promise<LastOrder> {
    return apiRequest<LastOrder>(`/api/stores/${storeId}/last-order`);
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

export function cancelBill(billId: string, reason: string): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}/cancel`, {
        method: 'POST',
        body: { reason },
    });
}

export function submitBillPod(
    billId: string,
    input: {
        receiver_name: string;
        photo_uri?: string;
        signature_svg?: string;
        latitude?: number;
        longitude?: number;
    }
): Promise<BillDetail> {
    return apiRequest<BillDetail>(`/api/bills/${billId}/pod`, {
        method: 'POST',
        body: input,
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

export function fetchTodayExpenses(): Promise<FieldExpense[]> {
    return apiRequest<FieldExpense[]>('/api/delivery/expenses');
}

export function createFieldExpense(input: {
    category: string;
    amount: number;
    notes?: string;
}): Promise<FieldExpense> {
    return apiRequest<FieldExpense>('/api/delivery/expenses', {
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

export function buildUpiUri(params: {
    upiId: string;
    payeeName: string;
    amount: number;
    note?: string;
}): string {
    const query = [
        `pa=${encodeURIComponent(params.upiId.trim())}`,
        `pn=${encodeURIComponent((params.payeeName || 'Your Partner').trim())}`,
        `am=${params.amount.toFixed(2)}`,
        'cu=INR',
        params.note ? `tn=${encodeURIComponent(params.note)}` : null,
    ]
        .filter(Boolean)
        .join('&');
    return `upi://pay?${query}`;
}

export async function openWhatsAppMessage(phone: string | null | undefined, message: string) {
    const digits = (phone ?? '').replace(/[^\d]/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    const encoded = encodeURIComponent(message);
    const url = normalized
        ? `https://wa.me/${normalized}?text=${encoded}`
        : `https://wa.me/?text=${encoded}`;
    try {
        await Linking.openURL(url);
    } catch {
        Alert.alert('WhatsApp Unavailable', 'Could not open WhatsApp on this device.');
    }
}

export function haversineMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
            Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
