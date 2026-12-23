import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { BusinessSettings, Route } from '../types/partner';
import { apiRequest } from './api';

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

export interface HsnGstRow {
    hsn_code: string;
    gst_rate: number;
    total_qty: number;
    taxable_value: number;
    cgst_amount: number;
    sgst_amount: number;
    total_value: number;
}

export interface B2bB2cRow {
    month_start: string;
    supply_type: 'B2B' | 'B2C';
    bill_count: number;
    taxable_value: number;
    cgst_total: number;
    sgst_total: number;
    invoice_value: number;
}

export interface AdminReports {
    daily: DailyReportRow[];
    monthly: MonthlyGstRow[];
    hsn_summary: HsnGstRow[];
    b2b_b2c: B2bB2cRow[];
}

export interface AdminInventoryItem {
    id: string;
    sku: string;
    name: string;
    unit: string;
    hsn_code: string | null;
    category: string | null;
    brand: string | null;
    barcode: string | null;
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
    category?: string;
    brand?: string;
    barcode?: string;
    gst_rate: number;
    cost_price: number;
    selling_price: number;
    stock_qty: number;
    reorder_level: number;
}

export interface StockTransaction {
    id: string;
    inventory_id: string;
    txn_type: string;
    qty_change: number;
    balance_after: number;
    reference_type: string | null;
    reference_id: string | null;
    created_by_name: string | null;
    created_at: string;
}

export interface ReorderItem {
    id: string;
    sku: string;
    name: string;
    unit: string;
    brand: string | null;
    category: string | null;
    stock_qty: number;
    reorder_level: number;
    suggested_qty: number;
    cost_price: number;
    estimated_cost: number;
}

export interface OcrParsedLine {
    matched_inventory_id: string | null;
    matched_sku: string | null;
    matched_name: string | null;
    raw_line: string;
    qty: number;
    unit_cost: number;
}

export interface OcrParseResult {
    invoice_number: string | null;
    supplier_name: string | null;
    raw_text: string;
    source: string;
    items: OcrParsedLine[];
}

export interface StaffMember {
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    role: 'admin' | 'order_boy' | 'delivery_boy';
    is_active: boolean;
}

export interface HandoverWorkerRow {
    worker_id: string;
    full_name: string;
    role: string;
    cash_collected: number;
    upi_collected: number;
    cheque_collected: number;
    expenses_total: number;
    net_expected_cash: number;
    received_cash: number | null;
    difference_amount: number | null;
    status: 'pending' | 'confirmed' | 'discrepancy';
    notes: string | null;
    confirmed_at: string | null;
}

export const getAdminOverview = () => apiRequest<AdminOverview>('/api/admin/overview');
export const getAdminReports = () => apiRequest<AdminReports>('/api/admin/reports');
export const getAdminInventory = () => apiRequest<AdminInventoryItem[]>('/api/admin/inventory');
export const getReorderItems = () => apiRequest<ReorderItem[]>('/api/admin/inventory/reorder');
export const getStockTransactions = (id: string) =>
    apiRequest<StockTransaction[]>(`/api/admin/inventory/${id}/transactions`);
export const getAdminStaff = () => apiRequest<StaffMember[]>('/api/admin/staff');

export const createInventoryItem = (body: SaveInventoryInput) =>
    apiRequest<AdminInventoryItem>('/api/admin/inventory', { method: 'POST', body });

export const updateInventoryItem = (id: string, body: SaveInventoryInput) =>
    apiRequest<AdminInventoryItem>(`/api/admin/inventory/${id}`, { method: 'PUT', body });

export const parsePurchaseOcr = (body: { raw_text?: string; image_base64?: string }) =>
    apiRequest<OcrParseResult>('/api/admin/purchases/ocr-parse', { method: 'POST', body });

export const recordInboundPurchase = (body: {
    invoice_number: string;
    supplier_name: string;
    ocr_image_path?: string;
    ocr_raw_text?: string;
    items: { inventory_id: string; qty: number; unit_cost: number }[];
}) =>
    apiRequest<{ id: string; invoice_number: string; grand_total: number; lines_added: number }>(
        '/api/admin/purchases',
        { method: 'POST', body }
    );

export const createStaffMember = (body: {
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    role: StaffMember['role'];
}) => apiRequest<StaffMember>('/api/admin/staff', { method: 'POST', body });

export const updateStaffMember = (
    id: string,
    body: { role?: StaffMember['role']; is_active?: boolean }
) => apiRequest<StaffMember>(`/api/admin/staff/${id}`, { method: 'PATCH', body });

export const resetStaffPassword = (id: string, new_password: string) =>
    apiRequest<{ status: string; message: string }>(`/api/admin/staff/${id}/reset-password`, {
        method: 'POST',
        body: { new_password },
    });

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

export const getAdminHandovers = (date?: string) =>
    apiRequest<HandoverWorkerRow[]>(
        date ? `/api/admin/handovers?date=${encodeURIComponent(date)}` : '/api/admin/handovers'
    );

export const confirmAdminHandover = (body: {
    worker_id: string;
    settlement_date?: string;
    received_cash: number;
    notes?: string;
}) =>
    apiRequest<HandoverWorkerRow>('/api/admin/handovers/confirm', {
        method: 'POST',
        body,
    });

export const saveBusinessSettings = (body: BusinessSettings) =>
    apiRequest<BusinessSettings>('/api/admin/settings/business', {
        method: 'PUT',
        body,
    });

function csvCell(value: string | number | null | undefined): string {
    const raw = String(value ?? '');
    const escaped = raw.replace(/"/g, '""');
    return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

export async function exportReportCsvFile(
    type: 'monthly' | 'daily' | 'hsn' | 'b2b',
    reports: AdminReports
): Promise<string> {
    let csv = '';
    if (type === 'daily') {
        csv = 'Date,Bills,Taxable Sales,CGST,SGST,Gross Sales,Collected,Pending\n';
        csv += reports.daily
            .map((r) =>
                [
                    r.sale_date,
                    r.bill_count,
                    r.taxable_sales,
                    r.cgst_total,
                    r.sgst_total,
                    r.gross_sales,
                    r.collected_amount,
                    r.pending_amount,
                ]
                    .map(csvCell)
                    .join(',')
            )
            .join('\n');
    } else if (type === 'hsn') {
        csv = 'HSN Code,GST Rate %,Total Qty,Taxable Value,CGST,SGST,Total Value\n';
        csv += (reports.hsn_summary ?? [])
            .map((r) =>
                [
                    r.hsn_code,
                    r.gst_rate,
                    r.total_qty,
                    r.taxable_value,
                    r.cgst_amount,
                    r.sgst_amount,
                    r.total_value,
                ]
                    .map(csvCell)
                    .join(',')
            )
            .join('\n');
    } else if (type === 'b2b') {
        csv = 'Month,Supply Type,Bills,Taxable Value,CGST,SGST,Invoice Value\n';
        csv += (reports.b2b_b2c ?? [])
            .map((r) =>
                [
                    r.month_start,
                    r.supply_type,
                    r.bill_count,
                    r.taxable_value,
                    r.cgst_total,
                    r.sgst_total,
                    r.invoice_value,
                ]
                    .map(csvCell)
                    .join(',')
            )
            .join('\n');
    } else {
        csv = 'Month,Bills,Taxable Turnover,CGST,SGST,Total Invoice Value\n';
        csv += reports.monthly
            .map((r) =>
                [
                    r.month_start,
                    r.bill_count,
                    r.taxable_turnover,
                    r.total_cgst,
                    r.total_sgst,
                    r.total_invoice_value,
                ]
                    .map(csvCell)
                    .join(',')
            )
            .join('\n');
    }

    const file = new File(Paths.cache, `your-partner-${type}-${Date.now()}.csv`);
    file.create({ overwrite: true });
    file.write(csv);
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
        await Sharing.shareAsync(file.uri, {
            mimeType: 'text/csv',
            dialogTitle: `Export ${type.toUpperCase()} Report CSV`,
            UTI: 'public.comma-separated-values-text',
        });
    }
    return file.uri;
}
