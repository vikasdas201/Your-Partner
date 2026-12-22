import { apiRequest } from './api';
import type { Route } from '../types/partner';

export interface DaySalesPoint {
    date: string;
    gross_sales: number;
    bill_count: number;
}

export interface WorkerCashRow {
    worker_id: string;
    full_name: string;
    role: string;
    cash_total: number;
    upi_total: number;
    payment_count: number;
}

export interface AdminOverview {
    date: string;
    today_sales: number;
    today_collected: number;
    pending_dues: number;
    open_bills_count: number;
    gst_output: number;
    low_stock_count: number;
    last_7_days: DaySalesPoint[];
    worker_collections: WorkerCashRow[];
}

export interface DailyReportRow {
    sale_date: string;
    bill_count: number;
    taxable_sales: number;
    cgst_total: number;
    sgst_total: number;
    gross_sales: number;
    collected_amount: number;
    pending_amount: number;
}

export interface MonthlyGstRow {
    month_start: string;
    bill_count: number;
    taxable_turnover: number;
    total_cgst: number;
    total_sgst: number;
    total_invoice_value: number;
}

export interface AdminReports {
    daily: DailyReportRow[];
    monthly: MonthlyGstRow[];
}

export interface AdminInventoryItem {
    id: string;
    sku: string;
    name: string;
    unit: string;
    hsn_code: string | null;
    gst_rate: number;
    cost_price: number;
    selling_price: number;
    stock_qty: number;
    reorder_level: number;
}

export interface SaveInventoryInput {
    sku: string;
    name: string;
    unit: string;
    hsn_code?: string;
    gst_rate: number;
    cost_price: number;
    selling_price: number;
    stock_qty: number;
    reorder_level: number;
}

export interface StaffMember {
    id: string;
    full_name: string;
    phone: string | null;
    role: 'admin' | 'order_boy' | 'delivery_boy';
    is_active: boolean;
}

export const getAdminOverview = () => apiRequest<AdminOverview>('/api/admin/overview');
export const getAdminReports = () => apiRequest<AdminReports>('/api/admin/reports');
export const getAdminInventory = () => apiRequest<AdminInventoryItem[]>('/api/admin/inventory');
export const getAdminStaff = () => apiRequest<StaffMember[]>('/api/admin/staff');

export const createInventoryItem = (body: SaveInventoryInput) =>
    apiRequest<AdminInventoryItem>('/api/admin/inventory', { method: 'POST', body });

export const updateInventoryItem = (id: string, body: SaveInventoryInput) =>
    apiRequest<AdminInventoryItem>(`/api/admin/inventory/${id}`, { method: 'PUT', body });

export const recordInboundPurchase = (body: {
    invoice_number: string;
    supplier_name: string;
    items: { inventory_id: string; qty: number; unit_cost: number }[];
}) =>
    apiRequest<{ id: string; invoice_number: string; grand_total: number; lines_added: number }>(
        '/api/admin/purchases',
        { method: 'POST', body }
    );

export const updateStaffMember = (
    id: string,
    body: { role?: StaffMember['role']; is_active?: boolean }
) => apiRequest<StaffMember>(`/api/admin/staff/${id}`, { method: 'PATCH', body });

export const createAdminRoute = (body: {
    route_code: string;
    name: string;
    assigned_order_boy?: string | null;
    assigned_delivery_boy?: string | null;
}) => apiRequest<Route>('/api/admin/routes', { method: 'POST', body });

export const assignAdminRoute = (
    id: string,
    body: {
        name?: string;
        assigned_order_boy?: string | null;
        assigned_delivery_boy?: string | null;
    }
) => apiRequest<Route>(`/api/admin/routes/${id}`, { method: 'PATCH', body });
