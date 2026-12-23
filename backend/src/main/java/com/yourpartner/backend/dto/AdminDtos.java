package com.yourpartner.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record DaySalesPoint(
            String date,
            @JsonProperty("gross_sales") BigDecimal grossSales,
            @JsonProperty("bill_count") int billCount) {
    }

    public record WorkerCashRow(
            @JsonProperty("worker_id") UUID workerId,
            @JsonProperty("full_name") String fullName,
            String role,
            @JsonProperty("cash_total") BigDecimal cashTotal,
            @JsonProperty("upi_total") BigDecimal upiTotal,
            @JsonProperty("payment_count") int paymentCount) {
    }

    public record AdminOverviewDto(
            String date,
            @JsonProperty("today_sales") BigDecimal todaySales,
            @JsonProperty("today_collected") BigDecimal todayCollected,
            @JsonProperty("pending_dues") BigDecimal pendingDues,
            @JsonProperty("open_bills_count") int openBillsCount,
            @JsonProperty("gst_output") BigDecimal gstOutput,
            @JsonProperty("low_stock_count") int lowStockCount,
            @JsonProperty("last_7_days") List<DaySalesPoint> last7Days,
            @JsonProperty("worker_collections") List<WorkerCashRow> workerCollections) {
    }

    public record DailyReportRow(
            @JsonProperty("sale_date") String saleDate,
            @JsonProperty("bill_count") int billCount,
            @JsonProperty("taxable_sales") BigDecimal taxableSales,
            @JsonProperty("cgst_total") BigDecimal cgstTotal,
            @JsonProperty("sgst_total") BigDecimal sgstTotal,
            @JsonProperty("gross_sales") BigDecimal grossSales,
            @JsonProperty("collected_amount") BigDecimal collectedAmount,
            @JsonProperty("pending_amount") BigDecimal pendingAmount) {
    }

    public record MonthlyGstRow(
            @JsonProperty("month_start") String monthStart,
            @JsonProperty("bill_count") int billCount,
            @JsonProperty("taxable_turnover") BigDecimal taxableTurnover,
            @JsonProperty("total_cgst") BigDecimal totalCgst,
            @JsonProperty("total_sgst") BigDecimal totalSgst,
            @JsonProperty("total_invoice_value") BigDecimal totalInvoiceValue) {
    }

    public record HsnGstRow(
            @JsonProperty("hsn_code") String hsnCode,
            @JsonProperty("gst_rate") BigDecimal gstRate,
            @JsonProperty("total_qty") long totalQty,
            @JsonProperty("taxable_value") BigDecimal taxableValue,
            @JsonProperty("cgst_amount") BigDecimal cgstAmount,
            @JsonProperty("sgst_amount") BigDecimal sgstAmount,
            @JsonProperty("total_value") BigDecimal totalValue) {
    }

    public record B2bB2cRow(
            @JsonProperty("month_start") String monthStart,
            @JsonProperty("supply_type") String supplyType,
            @JsonProperty("bill_count") int billCount,
            @JsonProperty("taxable_value") BigDecimal taxableValue,
            @JsonProperty("cgst_total") BigDecimal cgstTotal,
            @JsonProperty("sgst_total") BigDecimal sgstTotal,
            @JsonProperty("invoice_value") BigDecimal invoiceValue) {
    }

    public record AdminReportsDto(
            List<DailyReportRow> daily,
            List<MonthlyGstRow> monthly,
            @JsonProperty("hsn_summary") List<HsnGstRow> hsnSummary,
            @JsonProperty("b2b_b2c") List<B2bB2cRow> b2bB2c) {
    }

    public record AdminInventoryItemDto(
            UUID id,
            String sku,
            String name,
            String unit,
            @JsonProperty("hsn_code") String hsnCode,
            String category,
            String brand,
            String barcode,
            @JsonProperty("gst_rate") BigDecimal gstRate,
            @JsonProperty("cost_price") BigDecimal costPrice,
            @JsonProperty("selling_price") BigDecimal sellingPrice,
            @JsonProperty("stock_qty") int stockQty,
            @JsonProperty("reorder_level") int reorderLevel) {
    }

    public record SaveInventoryRequest(
            @NotBlank(message = "SKU is required") String sku,
            @NotBlank(message = "Name is required") String name,
            String unit,
            @JsonProperty("hsn_code") String hsnCode,
            String category,
            String brand,
            String barcode,
            @NotNull @DecimalMin("0.0") @JsonProperty("gst_rate") BigDecimal gstRate,
            @NotNull @DecimalMin("0.0") @JsonProperty("cost_price") BigDecimal costPrice,
            @NotNull @DecimalMin("0.0") @JsonProperty("selling_price") BigDecimal sellingPrice,
            @Min(0) @JsonProperty("stock_qty") int stockQty,
            @Min(0) @JsonProperty("reorder_level") int reorderLevel) {
    }

    public record StockTransactionDto(
            UUID id,
            @JsonProperty("inventory_id") UUID inventoryId,
            @JsonProperty("txn_type") String txnType,
            @JsonProperty("qty_change") int qtyChange,
            @JsonProperty("balance_after") int balanceAfter,
            @JsonProperty("reference_type") String referenceType,
            @JsonProperty("reference_id") UUID referenceId,
            @JsonProperty("created_by_name") String createdByName,
            @JsonProperty("created_at") OffsetDateTime createdAt) {
    }

    public record ReorderItemDto(
            UUID id,
            String sku,
            String name,
            String unit,
            String brand,
            String category,
            @JsonProperty("stock_qty") int stockQty,
            @JsonProperty("reorder_level") int reorderLevel,
            @JsonProperty("suggested_qty") int suggestedQty,
            @JsonProperty("cost_price") BigDecimal costPrice,
            @JsonProperty("estimated_cost") BigDecimal estimatedCost) {
    }

    public record PurchaseLineInput(
            @NotNull @JsonProperty("inventory_id") UUID inventoryId,
            @Min(1) int qty,
            @NotNull @DecimalMin("0.0") @JsonProperty("unit_cost") BigDecimal unitCost) {
    }

    public record CreatePurchaseRequest(
            @NotBlank(message = "Invoice number is required")
            @JsonProperty("invoice_number") String invoiceNumber,
            @NotBlank(message = "Supplier name is required")
            @JsonProperty("supplier_name") String supplierName,
            @JsonProperty("ocr_image_path") String ocrImagePath,
            @JsonProperty("ocr_raw_text") String ocrRawText,
            @NotEmpty @Valid List<PurchaseLineInput> items) {
    }

    public record PurchaseResultDto(
            UUID id,
            @JsonProperty("invoice_number") String invoiceNumber,
            @JsonProperty("grand_total") BigDecimal grandTotal,
            @JsonProperty("lines_added") int linesAdded) {
    }

    public record OcrParseRequest(
            @JsonProperty("raw_text") String rawText,
            @JsonProperty("image_base64") String imageBase64) {
    }

    public record OcrParsedLineDto(
            @JsonProperty("matched_inventory_id") UUID matchedInventoryId,
            @JsonProperty("matched_sku") String matchedSku,
            @JsonProperty("matched_name") String matchedName,
            @JsonProperty("raw_line") String rawLine,
            int qty,
            @JsonProperty("unit_cost") BigDecimal unitCost) {
    }

    public record OcrParseResultDto(
            @JsonProperty("invoice_number") String invoiceNumber,
            @JsonProperty("supplier_name") String supplierName,
            @JsonProperty("raw_text") String rawText,
            String source,
            List<OcrParsedLineDto> items) {
    }

    public record StaffMemberDto(
            UUID id,
            @JsonProperty("full_name") String fullName,
            String email,
            String phone,
            String role,
            @JsonProperty("is_active") boolean isActive) {
    }

    public record CreateStaffRequest(
            @NotBlank(message = "Full name is required")
            @JsonProperty("full_name") String fullName,
            @NotBlank(message = "Email is required") @Email(message = "Invalid email") String email,
            @NotBlank(message = "Password is required")
            @Size(min = 6, message = "Password must be at least 6 characters") String password,
            String phone,
            @NotBlank(message = "Role is required") String role) {
    }

    public record UpdateStaffRequest(
            String role,
            @JsonProperty("is_active") Boolean isActive) {
    }

    public record ResetPasswordRequest(
            @NotBlank(message = "New password is required")
            @Size(min = 6, message = "Password must be at least 6 characters")
            @JsonProperty("new_password") String newPassword) {
    }

    public record CreateRouteRequest(
            @NotBlank(message = "Route code is required")
            @JsonProperty("route_code") String routeCode,
            @NotBlank(message = "Route name is required") String name,
            @JsonProperty("assigned_order_boy") UUID assignedOrderBoy,
            @JsonProperty("assigned_delivery_boy") UUID assignedDeliveryBoy) {
    }

    public record AssignRouteRequest(
            String name,
            @JsonProperty("assigned_order_boy") UUID assignedOrderBoy,
            @JsonProperty("assigned_delivery_boy") UUID assignedDeliveryBoy) {
    }

    public record HandoverWorkerRowDto(
            @JsonProperty("worker_id") UUID workerId,
            @JsonProperty("full_name") String fullName,
            String role,
            @JsonProperty("cash_collected") BigDecimal cashCollected,
            @JsonProperty("upi_collected") BigDecimal upiCollected,
            @JsonProperty("cheque_collected") BigDecimal chequeCollected,
            @JsonProperty("expenses_total") BigDecimal expensesTotal,
            @JsonProperty("net_expected_cash") BigDecimal netExpectedCash,
            @JsonProperty("received_cash") BigDecimal receivedCash,
            @JsonProperty("difference_amount") BigDecimal differenceAmount,
            String status,
            String notes,
            @JsonProperty("confirmed_at") OffsetDateTime confirmedAt) {
    }

    public record ConfirmHandoverRequest(
            @NotNull(message = "worker_id is required")
            @JsonProperty("worker_id") UUID workerId,
            @JsonProperty("settlement_date") String settlementDate,
            @NotNull @DecimalMin("0.0")
            @JsonProperty("received_cash") BigDecimal receivedCash,
            String notes) {
    }

    public record SaveBusinessSettingsRequest(
            @NotBlank(message = "Company name is required")
            @JsonProperty("company_name") String companyName,
            String tagline,
            String gstin,
            String phone,
            String email,
            String address,
            @JsonProperty("state_name") String stateName,
            @JsonProperty("state_code") String stateCode,
            @JsonProperty("upi_id") String upiId,
            @JsonProperty("upi_payee_name") String upiPayeeName,
            @JsonProperty("bank_details") String bankDetails,
            @JsonProperty("invoice_footer") String invoiceFooter) {
    }
}
