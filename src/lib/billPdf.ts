import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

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
    subtotal: number;
    discountTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    grandTotal: number;
    isOfflinePending?: boolean;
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

export function buildBillHtml(bill: BillPdfPayload): string {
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

    const statusNote = bill.isOfflinePending
        ? '<div class="banner">Saved offline — pending server upload</div>'
        : '';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 24px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 22px; font-weight: 800; margin: 0; }
    .muted { color: #64748b; font-size: 10px; }
    .meta { text-align: right; line-height: 1.5; }
    .banner { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; font-weight: 600; }
    .store-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 16px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #0f172a; color: #ffffff; text-align: left; padding: 8px; font-size: 11px; }
    td { border-bottom: 1px solid #e2e8f0; padding: 8px; vertical-align: top; }
    .right { text-align: right; }
    .totals { width: 260px; margin-left: auto; border-collapse: collapse; }
    .totals td { border: none; padding: 4px 8px; }
    .grand td { border-top: 2px solid #0f172a; font-size: 15px; font-weight: 800; padding-top: 8px; }
    .footer { margin-top: 28px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand">YOUR PARTNER</p>
      <div class="muted">B2B Wholesale Order &amp; Tax Invoice</div>
    </div>
    <div class="meta">
      <div><strong>Bill #:</strong> ${escapeHtml(bill.billNumber)}</div>
      <div><strong>Date:</strong> ${escapeHtml(bill.billedAt)}</div>
      <div><strong>Route:</strong> ${escapeHtml(bill.routeCode)} — ${escapeHtml(bill.routeName)}</div>
    </div>
  </div>
  ${statusNote}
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
  <table class="totals">
    <tr><td>Taxable Subtotal</td><td class="right">₹${bill.subtotal.toFixed(2)}</td></tr>
    <tr><td>Discount</td><td class="right">-₹${bill.discountTotal.toFixed(2)}</td></tr>
    <tr><td>CGST</td><td class="right">₹${bill.cgstTotal.toFixed(2)}</td></tr>
    <tr><td>SGST</td><td class="right">₹${bill.sgstTotal.toFixed(2)}</td></tr>
    <tr class="grand"><td>Grand Total</td><td class="right">₹${bill.grandTotal.toFixed(2)}</td></tr>
  </table>
  <div class="footer">
    <span>Order taken by: ${escapeHtml(bill.salespersonName)}</span>
    <span>Generated by Your Partner App</span>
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
