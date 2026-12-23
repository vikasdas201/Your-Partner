import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { DEFAULT_BUSINESS_SETTINGS, useSettingsStore } from '../store/useSettingsStore';
import type { BusinessSettings } from '../types/partner';

export interface BillPdfLine {
    name: string;
    sku: string;
    hsnCode?: string | null;
    qty: number;
    unit: string;
    unitPrice: number;
    gstRate: number;
    discount: number;
    lineTax: number;
    lineTotal: number;
}

export interface BillPdfPayload {
    billNumber: string;
    billedAt: string;
    routeCode: string;
    routeName: string;
    storeName: string;
    storePhone?: string | null;
    storeGstin?: string | null;
    storeAddress?: string | null;
    salespersonName: string;
    status?: string;
    subtotal: number;
    discountTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    grandTotal: number;
    paidAmount?: number;
    podReceiverName?: string | null;
    cancelReason?: string | null;
    isOfflinePending?: boolean;
    business?: BusinessSettings | null;
    lines: BillPdfLine[];
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function numberToIndianWords(num: number): string {
    const rounded = Math.round(num);
    if (rounded === 0) return 'Zero Rupees Only';
    const ones = [
        '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
        'Seventeen', 'Eighteen', 'Nineteen',
    ];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const belowThousand = (n: number): string => {
        if (n < 20) return ones[n];
        if (n < 100) return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
        return `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${belowThousand(n % 100)}` : ''}`;
    };

    let n = rounded;
    const parts: string[] = [];
    const crore = Math.floor(n / 10000000);
    if (crore) { parts.push(`${belowThousand(crore)} Crore`); n %= 10000000; }
    const lakh = Math.floor(n / 100000);
    if (lakh) { parts.push(`${belowThousand(lakh)} Lakh`); n %= 100000; }
    const thousand = Math.floor(n / 1000);
    if (thousand) { parts.push(`${belowThousand(thousand)} Thousand`); n %= 1000; }
    if (n) parts.push(belowThousand(n));
    return `Rupees ${parts.join(' ')} Only`;
}

export function buildBillHtml(bill: BillPdfPayload): string {
    const biz =
        bill.business ??
        useSettingsStore.getState().businessSettings ??
        DEFAULT_BUSINESS_SETTINGS;

    const paid = Number(bill.paidAmount ?? 0);
    const balance = Math.max(Number(bill.grandTotal) - paid, 0);
    const isCancelled = bill.status === 'cancelled';

    const rows = bill.lines
        .map(
            (line, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>
            <strong>${escapeHtml(line.name)}</strong><br/>
            <span class="muted">${escapeHtml(line.sku)}${line.hsnCode ? ` · HSN ${escapeHtml(line.hsnCode)}` : ''}</span>
          </td>
          <td class="right">${line.qty} ${escapeHtml(line.unit)}</td>
          <td class="right">₹${line.unitPrice.toFixed(2)}</td>
          <td class="right">${line.discount > 0 ? `-₹${line.discount.toFixed(2)}` : '-'}</td>
          <td class="right">${line.gstRate.toFixed(0)}%<br/><span class="muted">₹${line.lineTax.toFixed(2)}</span></td>
          <td class="right"><strong>₹${line.lineTotal.toFixed(2)}</strong></td>
        </tr>`
        )
        .join('');

    const banners = [
        bill.isOfflinePending
            ? '<div class="banner warn">Saved offline — pending server upload</div>'
            : '',
        isCancelled
            ? `<div class="banner danger">CANCELLED INVOICE${bill.cancelReason ? ` — ${escapeHtml(bill.cancelReason)}` : ''}</div>`
            : '',
    ]
        .filter(Boolean)
        .join('');

    const paymentBadge = isCancelled
        ? '<span class="pill danger">CANCELLED</span>'
        : balance <= 0.01
          ? '<span class="pill paid">PAID IN FULL</span>'
          : paid > 0
            ? '<span class="pill part">PARTIALLY PAID</span>'
            : '<span class="pill due">PAYMENT DUE</span>';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 24px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 21px; font-weight: 800; margin: 0; }
    .muted { color: #64748b; font-size: 10px; line-height: 1.4; }
    .meta { text-align: right; line-height: 1.55; }
    .banner { padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; font-weight: 700; }
    .banner.warn { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
    .banner.danger { background: #fee2e2; color: #991b1b; border: 1px solid #ef4444; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; margin-top: 4px; }
    .pill.paid { background: #d1fae5; color: #065f46; }
    .pill.part { background: #fef3c7; color: #92400e; }
    .pill.due { background: #fee2e2; color: #991b1b; }
    .pill.danger { background: #e2e8f0; color: #334155; }
    .store-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 16px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th { background: #0f172a; color: #ffffff; text-align: left; padding: 8px; font-size: 11px; }
    td { border-bottom: 1px solid #e2e8f0; padding: 8px; vertical-align: top; }
    .right { text-align: right; }
    .summary-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .notes { flex: 1; font-size: 11px; color: #334155; line-height: 1.55; }
    .totals { width: 250px; border-collapse: collapse; }
    .totals td { border: none; padding: 4px 8px; }
    .grand td { border-top: 2px solid #0f172a; font-size: 15px; font-weight: 800; padding-top: 8px; }
    .balance td { border-top: 1px dashed #cbd5e1; font-weight: 700; color: ${balance > 0 ? '#b91c1c' : '#047857'}; }
    .footer { margin-top: 24px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand">${escapeHtml(biz.company_name)}</p>
      <div class="muted">${escapeHtml(biz.tagline || 'B2B Wholesale Order & Tax Invoice')}</div>
      ${biz.address ? `<div class="muted">${escapeHtml(biz.address)}</div>` : ''}
      ${biz.gstin ? `<div class="muted"><strong>GSTIN:</strong> ${escapeHtml(biz.gstin)}${biz.state_name ? ` · ${escapeHtml(biz.state_name)}` : ''}${biz.state_code ? ` (${escapeHtml(biz.state_code)})` : ''}</div>` : ''}
      ${biz.phone ? `<div class="muted">Phone: ${escapeHtml(biz.phone)}${biz.email ? ` · ${escapeHtml(biz.email)}` : ''}</div>` : ''}
    </div>
    <div class="meta">
      <div><strong>Bill #:</strong> ${escapeHtml(bill.billNumber)}</div>
      <div><strong>Date:</strong> ${escapeHtml(bill.billedAt)}</div>
      <div><strong>Route:</strong> ${escapeHtml(bill.routeCode)} — ${escapeHtml(bill.routeName)}</div>
      <div>${paymentBadge}</div>
    </div>
  </div>
  ${banners}
  <div class="store-box">
    <div><strong>Bill To:</strong> ${escapeHtml(bill.storeName)}</div>
    ${bill.storeAddress ? `<div>${escapeHtml(bill.storeAddress)}</div>` : ''}
    ${bill.storePhone ? `<div>Phone: ${escapeHtml(bill.storePhone)}</div>` : ''}
    ${bill.storeGstin ? `<div>GSTIN: ${escapeHtml(bill.storeGstin)}</div>` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item</th>
        <th class="right">Qty</th>
        <th class="right">Rate</th>
        <th class="right">Disc.</th>
        <th class="right">GST</th>
        <th class="right">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="summary-row">
    <div class="notes">
      <div><strong>Amount in Words:</strong><br/>${escapeHtml(numberToIndianWords(bill.grandTotal))}</div>
      ${biz.upi_id ? `<div style="margin-top:8px;"><strong>UPI ID:</strong> ${escapeHtml(biz.upi_id)}</div>` : ''}
      ${biz.bank_details ? `<div style="margin-top:6px;"><strong>Bank:</strong> ${escapeHtml(biz.bank_details)}</div>` : ''}
      ${bill.podReceiverName ? `<div style="margin-top:8px;"><strong>Received by:</strong> ${escapeHtml(bill.podReceiverName)}</div>` : ''}
    </div>
    <table class="totals">
      <tr><td>Taxable Subtotal</td><td class="right">₹${bill.subtotal.toFixed(2)}</td></tr>
      <tr><td>Discount</td><td class="right">-₹${bill.discountTotal.toFixed(2)}</td></tr>
      <tr><td>CGST</td><td class="right">₹${bill.cgstTotal.toFixed(2)}</td></tr>
      <tr><td>SGST</td><td class="right">₹${bill.sgstTotal.toFixed(2)}</td></tr>
      <tr class="grand"><td>Grand Total</td><td class="right">₹${bill.grandTotal.toFixed(2)}</td></tr>
      ${bill.paidAmount !== undefined ? `<tr><td>Paid</td><td class="right">₹${paid.toFixed(2)}</td></tr><tr class="balance"><td>Balance Due</td><td class="right">₹${balance.toFixed(2)}</td></tr>` : ''}
    </table>
  </div>
  <div class="footer">
    <span>Handled by: ${escapeHtml(bill.salespersonName)}</span>
    <span>${escapeHtml(biz.invoice_footer || 'Generated by Your Partner App')}</span>
  </div>
</body>
</html>`;
}

export async function exportAndShareBillPdf(bill: BillPdfPayload): Promise<string> {
    const html = buildBillHtml(bill);
    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
        await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Share Bill ${bill.billNumber}`,
            UTI: 'com.adobe.pdf',
        });
    }
    return uri;
}
