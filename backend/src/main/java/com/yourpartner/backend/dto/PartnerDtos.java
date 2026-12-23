package com.yourpartner.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class PartnerDtos {

    private PartnerDtos() {
    }

    public record BusinessSettingsDto(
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

    public record StoreDto(
            UUID id,
            @JsonProperty("route_id") UUID routeId,
            String name,
            String gstin,
            String phone,
            String address,
            Double latitude,
            Double longitude,
            @JsonProperty("credit_balance") BigDecimal creditBalance,
            @JsonProperty("credit_limit") BigDecimal creditLimit,
            @JsonProperty("address_verified") boolean addressVerified,
            @JsonProperty("address_captured_by") UUID addressCapturedBy,
            @JsonProperty("address_captured_at") OffsetDateTime addressCapturedAt) {
    }

    public record CreateStoreRequest(
            @NotNull(message = "route_id is required") @JsonProperty("route_id") UUID routeId,
            @NotBlank(message = "Store name is required") String name,
            String gstin,
            String phone,
            String address,
            Double latitude,
            Double longitude,
            @JsonProperty("credit_limit") BigDecimal creditLimit) {
    }

    public record UpdateStoreRequest(
            String name,
            String gstin,
            String phone,
            @DecimalMin(value = "0.0", message = "credit_limit cannot be negative")
            @JsonProperty("credit_limit") BigDecimal creditLimit) {
    }

    public record UpdateStoreAddressRequest(
            @NotBlank(message = "Address is required") String address,
            @NotNull(message = "Latitude is required") Double latitude,
            @NotNull(message = "Longitude is required") Double longitude) {
    }

    public record InventoryDto(
            UUID id,
            String sku,
            String name,
            String unit,
            @JsonProperty("hsn_code") String hsnCode,
            String category,
            String brand,
            String barcode,
            @JsonProperty("gst_rate") BigDecimal gstRate,
            @JsonProperty("selling_price") BigDecimal sellingPrice,
            @JsonProperty("stock_qty") int stockQty,
            @JsonProperty("reorder_level") int reorderLevel) {
    }

    public record BillLineInput(
            @NotNull(message = "inventory_id is required")
            @JsonProperty("inventory_id") UUID inventoryId,
            @Min(value = 1, message = "qty must be at least 1") int qty,
            @DecimalMin(value = "0.0", message = "discount cannot be negative") BigDecimal discount) {
    }

    public record CreateBillRequest(
            @NotBlank(message = "bill_number is required")
            @JsonProperty("bill_number") String billNumber,
            @NotNull(message = "route_id is required")
            @JsonProperty("route_id") UUID routeId,
            @NotNull(message = "store_id is required")
            @JsonProperty("store_id") UUID storeId,
            @JsonProperty("client_sync_id") String clientSyncId,
            @NotEmpty(message = "items cannot be empty")
            @Valid List<BillLineInput> items) {
    }

    public record BillResultDto(
            @JsonProperty("bill_id") UUID billId,
            @JsonProperty("bill_number") String billNumber,
            @JsonProperty("grand_total") BigDecimal grandTotal,
            String status) {
    }

    public record BillSummaryDto(
            UUID id,
            @JsonProperty("bill_number") String billNumber,
            @JsonProperty("route_id") UUID routeId,
            @JsonProperty("store_id") UUID storeId,
            @JsonProperty("store_name") String storeName,
            @JsonProperty("store_phone") String storePhone,
            @JsonProperty("store_address") String storeAddress,
            @JsonProperty("store_latitude") Double storeLatitude,
            @JsonProperty("store_longitude") Double storeLongitude,
            String status,
            BigDecimal subtotal,
            @JsonProperty("cgst_total") BigDecimal cgstTotal,
            @JsonProperty("sgst_total") BigDecimal sgstTotal,
            @JsonProperty("discount_total") BigDecimal discountTotal,
            @JsonProperty("grand_total") BigDecimal grandTotal,
            @JsonProperty("paid_amount") BigDecimal paidAmount,
            @JsonProperty("pod_verified") boolean podVerified,
            @JsonProperty("billed_at") OffsetDateTime billedAt,
            @JsonProperty("delivered_at") OffsetDateTime deliveredAt) {
    }

    public record BillItemDetailDto(
            UUID id,
            @JsonProperty("inventory_id") UUID inventoryId,
            String sku,
            String name,
            String unit,
            @JsonProperty("hsn_code") String hsnCode,
            int qty,
            @JsonProperty("unit_price") BigDecimal unitPrice,
            @JsonProperty("gst_rate") BigDecimal gstRate,
            @JsonProperty("tax_amount") BigDecimal taxAmount,
            @JsonProperty("line_total") BigDecimal lineTotal) {
    }

    public record PaymentDto(
            UUID id,
            @JsonProperty("bill_id") UUID billId,
            @JsonProperty("store_id") UUID storeId,
            @JsonProperty("collected_by") UUID collectedBy,
            String mode,
            BigDecimal amount,
            @JsonProperty("reference_no") String referenceNo,
            @JsonProperty("collected_at") OffsetDateTime collectedAt) {
    }

    public record BillDetailDto(
            UUID id,
            @JsonProperty("bill_number") String billNumber,
            @JsonProperty("route_id") UUID routeId,
            @JsonProperty("route_code") String routeCode,
            @JsonProperty("route_name") String routeName,
            @JsonProperty("store_id") UUID storeId,
            @JsonProperty("store_name") String storeName,
            @JsonProperty("store_phone") String storePhone,
            @JsonProperty("store_gstin") String storeGstin,
            @JsonProperty("store_address") String storeAddress,
            @JsonProperty("store_latitude") Double storeLatitude,
            @JsonProperty("store_longitude") Double storeLongitude,
            String status,
            BigDecimal subtotal,
            @JsonProperty("cgst_total") BigDecimal cgstTotal,
            @JsonProperty("sgst_total") BigDecimal sgstTotal,
            @JsonProperty("discount_total") BigDecimal discountTotal,
            @JsonProperty("grand_total") BigDecimal grandTotal,
            @JsonProperty("paid_amount") BigDecimal paidAmount,
            @JsonProperty("cancel_reason") String cancelReason,
            @JsonProperty("cancelled_at") OffsetDateTime cancelledAt,
            @JsonProperty("pod_receiver_name") String podReceiverName,
            @JsonProperty("pod_photo_uri") String podPhotoUri,
            @JsonProperty("pod_signature_svg") String podSignatureSvg,
            @JsonProperty("pod_latitude") Double podLatitude,
            @JsonProperty("pod_longitude") Double podLongitude,
            @JsonProperty("pod_distance_m") Integer podDistanceM,
            @JsonProperty("pod_verified") boolean podVerified,
            @JsonProperty("pod_captured_at") OffsetDateTime podCapturedAt,
            @JsonProperty("billed_at") OffsetDateTime billedAt,
            @JsonProperty("delivered_at") OffsetDateTime deliveredAt,
            List<BillItemDetailDto> items,
            List<PaymentDto> payments) {
    }

    public record UpdateBillStatusRequest(
            @NotBlank(message = "status is required") String status) {
    }

    public record CancelBillRequest(
            @NotBlank(message = "Cancellation reason is required") String reason) {
    }

    public record SubmitPodRequest(
            @NotBlank(message = "Receiver name is required")
            @JsonProperty("receiver_name") String receiverName,
            @JsonProperty("photo_uri") String photoUri,
            @JsonProperty("signature_svg") String signatureSvg,
            Double latitude,
            Double longitude) {
    }

    public record RecordPaymentRequest(
            @NotBlank(message = "mode is required") String mode,
            @NotNull(message = "amount is required")
            @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
            @JsonProperty("reference_no") String referenceNo) {
    }

    public record ReturnItemRequest(
            @NotNull(message = "inventory_id is required")
            @JsonProperty("inventory_id") UUID inventoryId,
            @Min(value = 1, message = "qty must be at least 1") int qty) {
    }

    public record StoreAgingDto(
            @JsonProperty("days_0_7") BigDecimal days0To7,
            @JsonProperty("days_8_30") BigDecimal days8To30,
            @JsonProperty("days_over_30") BigDecimal daysOver30,
            @JsonProperty("total_due") BigDecimal totalDue) {
    }

    public record StoreLedgerDto(
            StoreDto store,
            StoreAgingDto aging,
            List<BillSummaryDto> bills,
            List<PaymentDto> payments) {
    }

    public record CollectStoreDuesRequest(
            @NotBlank(message = "mode is required") String mode,
            @NotNull(message = "amount is required")
            @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
            @JsonProperty("reference_no") String referenceNo) {
    }

    public record CollectStoreDuesResultDto(
            @JsonProperty("allocated_amount") BigDecimal allocatedAmount,
            @JsonProperty("bills_updated") int billsUpdated,
            @JsonProperty("remaining_store_due") BigDecimal remainingStoreDue) {
    }

    public record LastOrderLineDto(
            @JsonProperty("inventory_id") UUID inventoryId,
            int qty) {
    }

    public record LastOrderDto(
            @JsonProperty("bill_number") String billNumber,
            @JsonProperty("billed_at") OffsetDateTime billedAt,
            List<LastOrderLineDto> items) {
    }

    public record FieldExpenseDto(
            UUID id,
            @JsonProperty("worker_id") UUID workerId,
            @JsonProperty("expense_date") String expenseDate,
            String category,
            BigDecimal amount,
            String notes,
            @JsonProperty("created_at") OffsetDateTime createdAt) {
    }

    public record CreateExpenseRequest(
            @NotBlank(message = "category is required") String category,
            @NotNull(message = "amount is required")
            @DecimalMin(value = "0.01", message = "amount must be positive") BigDecimal amount,
            String notes) {
    }

    public record SettlementPaymentRowDto(
            UUID id,
            @JsonProperty("bill_number") String billNumber,
            @JsonProperty("store_name") String storeName,
            String mode,
            BigDecimal amount,
            @JsonProperty("reference_no") String referenceNo,
            @JsonProperty("collected_at") OffsetDateTime collectedAt) {
    }

    public record SettlementSummaryDto(
            String date,
            @JsonProperty("delivered_count") int deliveredCount,
            @JsonProperty("pending_bills_count") int pendingBillsCount,
            @JsonProperty("cash_collected") BigDecimal cashCollected,
            @JsonProperty("upi_collected") BigDecimal upiCollected,
            @JsonProperty("cheque_collected") BigDecimal chequeCollected,
            @JsonProperty("credit_logged") BigDecimal creditLogged,
            @JsonProperty("total_collected") BigDecimal totalCollected,
            @JsonProperty("expenses_total") BigDecimal expensesTotal,
            @JsonProperty("net_cash_to_handover") BigDecimal netCashToHandover,
            @JsonProperty("handover_status") String handoverStatus,
            @JsonProperty("handover_received_cash") BigDecimal handoverReceivedCash,
            @JsonProperty("pending_due_total") BigDecimal pendingDueTotal,
            @JsonProperty("returns_qty") int returnsQty,
            List<SettlementPaymentRowDto> payments,
            List<FieldExpenseDto> expenses) {
    }
}
