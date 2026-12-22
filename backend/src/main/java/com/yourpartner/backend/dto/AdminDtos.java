package com.yourpartner.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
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

    public record AdminReportsDto(
            List<DailyReportRow> daily,
            List<MonthlyGstRow> monthly) {
    }

    public record AdminInventoryItemDto(
            UUID id,
            String sku,
            String name,
            String unit,
            @JsonProperty("hsn_code") String hsnCode,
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
            @NotNull @DecimalMin("0.0") @JsonProperty("gst_rate") BigDecimal gstRate,
            @NotNull @DecimalMin("0.0") @JsonProperty("cost_price") BigDecimal costPrice,
            @NotNull @DecimalMin("0.0") @JsonProperty("selling_price") BigDecimal sellingPrice,
            @Min(0) @JsonProperty("stock_qty") int stockQty,
            @Min(0) @JsonProperty("reorder_level") int reorderLevel) {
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
            @NotEmpty @Valid List<PurchaseLineInput> items) {
    }

    public record PurchaseResultDto(
            UUID id,
            @JsonProperty("invoice_number") String invoiceNumber,
            @JsonProperty("grand_total") BigDecimal grandTotal,
            @JsonProperty("lines_added") int linesAdded) {
    }

    public record StaffMemberDto(
            UUID id,
            @JsonProperty("full_name") String fullName,
            String phone,
            String role,
            @JsonProperty("is_active") boolean isActive) {
    }

    public record UpdateStaffRequest(
            String role,
            @JsonProperty("is_active") Boolean isActive) {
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
}
