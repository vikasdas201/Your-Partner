package com.yourpartner.backend.service;

import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BillDetailDto;
import com.yourpartner.backend.dto.PartnerDtos.BillItemDetailDto;
import com.yourpartner.backend.dto.PartnerDtos.BillLineInput;
import com.yourpartner.backend.dto.PartnerDtos.BillResultDto;
import com.yourpartner.backend.dto.PartnerDtos.BillSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.CreateBillRequest;
import com.yourpartner.backend.dto.PartnerDtos.CreateStoreRequest;
import com.yourpartner.backend.dto.PartnerDtos.InventoryDto;
import com.yourpartner.backend.dto.PartnerDtos.PaymentDto;
import com.yourpartner.backend.dto.PartnerDtos.RecordPaymentRequest;
import com.yourpartner.backend.dto.PartnerDtos.ReturnItemRequest;
import com.yourpartner.backend.dto.PartnerDtos.SettlementPaymentRowDto;
import com.yourpartner.backend.dto.PartnerDtos.SettlementSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.StoreDto;
import com.yourpartner.backend.dto.PartnerDtos.UpdateBillStatusRequest;
import com.yourpartner.backend.dto.PartnerDtos.UpdateStoreAddressRequest;
import com.yourpartner.backend.exception.ApiException;
import com.yourpartner.backend.security.AuthPrincipal;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PartnerService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal TWO = new BigDecimal("2");
    private static final Set<String> VALID_BILL_STATUSES =
            Set.of("confirmed", "dispatched", "delivered", "cancelled");
    private static final Set<String> VALID_PAYMENT_MODES =
            Set.of("cash", "upi", "cheque", "credit");
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private final JdbcTemplate jdbc;
    private final AuthService authService;

    public PartnerService(JdbcTemplate jdbc, AuthService authService) {
        this.jdbc = jdbc;
        this.authService = authService;
    }

    public List<RouteDto> getRoutes(AuthPrincipal principal) {
        return authService.fetchRoutesForProfile(authService.fetchActiveProfile(principal.userId()));
    }

    public List<StoreDto> getStoresByRoute(UUID routeId) {
        return jdbc.query(
                """
                SELECT id, route_id, name, gstin, phone, address, latitude, longitude,
                       credit_balance, address_verified, address_captured_by, address_captured_at
                FROM public.stores
                WHERE route_id = ?
                ORDER BY name ASC
                """,
                this::mapStore,
                routeId);
    }

    @Transactional
    public StoreDto createStore(CreateStoreRequest req) {
        boolean hasAddress = req.address() != null && !req.address().isBlank()
                && req.latitude() != null && req.longitude() != null;

        return jdbc.queryForObject(
                """
                INSERT INTO public.stores (route_id, name, gstin, phone, address, latitude, longitude, address_verified)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id, route_id, name, gstin, phone, address, latitude, longitude,
                          credit_balance, address_verified, address_captured_by, address_captured_at
                """,
                this::mapStore,
                req.routeId(),
                req.name().trim(),
                blankToNull(req.gstin()),
                blankToNull(req.phone()),
                blankToNull(req.address()),
                req.latitude(),
                req.longitude(),
                hasAddress);
    }

    @Transactional
    public StoreDto updateStoreAddress(UUID storeId, UpdateStoreAddressRequest req, UUID capturedBy) {
        try {
            return jdbc.queryForObject(
                    """
                    UPDATE public.stores
                    SET address = ?, latitude = ?, longitude = ?,
                        address_verified = TRUE, address_captured_by = ?, address_captured_at = NOW()
                    WHERE id = ?
                    RETURNING id, route_id, name, gstin, phone, address, latitude, longitude,
                              credit_balance, address_verified, address_captured_by, address_captured_at
                    """,
                    this::mapStore,
                    req.address().trim(),
                    req.latitude(),
                    req.longitude(),
                    capturedBy,
                    storeId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Store not found");
        }
    }

    public List<InventoryDto> getInventory() {
        return jdbc.query(
                """
                SELECT id, sku, name, unit, hsn_code, gst_rate, selling_price, stock_qty, reorder_level
                FROM public.inventory
                ORDER BY name ASC
                """,
                (rs, i) -> new InventoryDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("sku"),
                        rs.getString("name"),
                        rs.getString("unit"),
                        rs.getString("hsn_code"),
                        rs.getBigDecimal("gst_rate"),
                        rs.getBigDecimal("selling_price"),
                        rs.getInt("stock_qty"),
                        rs.getInt("reorder_level")));
    }

    public List<BillSummaryDto> getBillsByRoute(UUID routeId) {
        return jdbc.query(
                """
                SELECT b.id, b.bill_number, b.route_id, b.store_id, s.name AS store_name,
                       b.status::text AS status, b.subtotal, b.cgst_total, b.sgst_total,
                       b.discount_total, b.grand_total, b.paid_amount, b.billed_at, b.delivered_at
                FROM public.bills b
                JOIN public.stores s ON s.id = b.store_id
                WHERE b.route_id = ?
                ORDER BY b.billed_at DESC
                """,
                (rs, i) -> new BillSummaryDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("bill_number"),
                        rs.getObject("route_id", UUID.class),
                        rs.getObject("store_id", UUID.class),
                        rs.getString("store_name"),
                        rs.getString("status"),
                        rs.getBigDecimal("subtotal"),
                        rs.getBigDecimal("cgst_total"),
                        rs.getBigDecimal("sgst_total"),
                        rs.getBigDecimal("discount_total"),
                        rs.getBigDecimal("grand_total"),
                        rs.getBigDecimal("paid_amount"),
                        rs.getObject("billed_at", OffsetDateTime.class),
                        rs.getObject("delivered_at", OffsetDateTime.class)),
                routeId);
    }

    @Transactional
    public BillResultDto createBillAndDeductStock(CreateBillRequest req, UUID callerId) {
        String syncId = blankToNull(req.clientSyncId());
        if (syncId != null) {
            List<BillResultDto> existing = jdbc.query(
                    """
                    SELECT id, bill_number, grand_total, status::text AS status
                    FROM public.bills
                    WHERE client_sync_id = ?
                    """,
                    (rs, i) -> new BillResultDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("bill_number"),
                            rs.getBigDecimal("grand_total"),
                            rs.getString("status")),
                    syncId);
            if (!existing.isEmpty()) {
                return existing.get(0);
            }
        }

        UUID billId = jdbc.queryForObject(
                """
                INSERT INTO public.bills (bill_number, route_id, store_id, created_by, status, client_sync_id)
                VALUES (?, ?, ?, ?, 'confirmed'::bill_status, ?)
                RETURNING id
                """,
                UUID.class,
                req.billNumber().trim(),
                req.routeId(),
                req.storeId(),
                callerId,
                syncId);

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;
        BigDecimal discountTotal = BigDecimal.ZERO;
        BigDecimal grandTotal = BigDecimal.ZERO;

        record LockedItem(String name, BigDecimal sellingPrice, BigDecimal gstRate, int stockQty) {
        }

        for (BillLineInput line : req.items()) {
            LockedItem inv;
            try {
                inv = jdbc.queryForObject(
                        """
                        SELECT name, selling_price, gst_rate, stock_qty
                        FROM public.inventory
                        WHERE id = ?
                        FOR UPDATE
                        """,
                        (rs, i) -> new LockedItem(
                                rs.getString("name"),
                                rs.getBigDecimal("selling_price"),
                                rs.getBigDecimal("gst_rate"),
                                rs.getInt("stock_qty")),
                        line.inventoryId());
            } catch (EmptyResultDataAccessException ex) {
                throw new ApiException(HttpStatus.NOT_FOUND, "Inventory item not found: " + line.inventoryId());
            }

            if (inv == null || inv.stockQty() < line.qty()) {
                int available = inv == null ? 0 : inv.stockQty();
                String itemName = inv == null ? line.inventoryId().toString() : inv.name();
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "Insufficient stock for " + itemName + " (available: " + available + ", requested: " + line.qty() + ")");
            }

            BigDecimal discount = line.discount() == null ? BigDecimal.ZERO : line.discount();
            BigDecimal lineSub = inv.sellingPrice()
                    .multiply(BigDecimal.valueOf(line.qty()))
                    .subtract(discount)
                    .max(BigDecimal.ZERO);
            BigDecimal lineTax = lineSub.multiply(inv.gstRate())
                    .divide(HUNDRED, 2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = lineSub.add(lineTax);
            int newStock = inv.stockQty() - line.qty();

            jdbc.update(
                    "UPDATE public.inventory SET stock_qty = ?, updated_at = NOW() WHERE id = ?",
                    newStock, line.inventoryId());

            jdbc.update(
                    """
                    INSERT INTO public.bill_items (bill_id, inventory_id, qty, unit_price, gst_rate, tax_amount, line_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    billId, line.inventoryId(), line.qty(), inv.sellingPrice(), inv.gstRate(), lineTax, lineTotal);

            jdbc.update(
                    """
                    INSERT INTO public.stock_transactions (inventory_id, txn_type, qty_change, balance_after, reference_type, reference_id, created_by)
                    VALUES (?, 'sale_out'::stock_txn_type, ?, ?, 'bill', ?, ?)
                    """,
                    line.inventoryId(), -line.qty(), newStock, billId, callerId);

            subtotal = subtotal.add(lineSub);
            taxTotal = taxTotal.add(lineTax);
            discountTotal = discountTotal.add(discount);
            grandTotal = grandTotal.add(lineTotal);
        }

        BigDecimal cgst = taxTotal.divide(TWO, 2, RoundingMode.HALF_UP);
        BigDecimal sgst = taxTotal.subtract(cgst);

        jdbc.update(
                """
                UPDATE public.bills
                SET subtotal = ?, cgst_total = ?, sgst_total = ?, discount_total = ?, grand_total = ?
                WHERE id = ?
                """,
                subtotal, cgst, sgst, discountTotal, grandTotal, billId);

        int updatedStores = jdbc.update(
                "UPDATE public.stores SET credit_balance = credit_balance + ? WHERE id = ?",
                grandTotal, req.storeId());
        if (updatedStores == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Store not found");
        }

        return new BillResultDto(billId, req.billNumber().trim(), grandTotal, "confirmed");
    }

    public BillDetailDto getBillDetail(UUID billId) {
        List<BillItemDetailDto> items = jdbc.query(
                """
                SELECT bi.id, bi.inventory_id, i.sku, i.name, i.unit, i.hsn_code,
                       bi.qty, bi.unit_price, bi.gst_rate, bi.tax_amount, bi.line_total
                FROM public.bill_items bi
                JOIN public.inventory i ON i.id = bi.inventory_id
                WHERE bi.bill_id = ?
                ORDER BY i.name ASC
                """,
                (rs, i) -> new BillItemDetailDto(
                        rs.getObject("id", UUID.class),
                        rs.getObject("inventory_id", UUID.class),
                        rs.getString("sku"),
                        rs.getString("name"),
                        rs.getString("unit"),
                        rs.getString("hsn_code"),
                        rs.getInt("qty"),
                        rs.getBigDecimal("unit_price"),
                        rs.getBigDecimal("gst_rate"),
                        rs.getBigDecimal("tax_amount"),
                        rs.getBigDecimal("line_total")),
                billId);

        List<PaymentDto> payments = jdbc.query(
                """
                SELECT id, bill_id, store_id, collected_by, mode::text AS mode,
                       amount, reference_no, collected_at
                FROM public.payments
                WHERE bill_id = ?
                ORDER BY collected_at DESC
                """,
                (rs, i) -> new PaymentDto(
                        rs.getObject("id", UUID.class),
                        rs.getObject("bill_id", UUID.class),
                        rs.getObject("store_id", UUID.class),
                        rs.getObject("collected_by", UUID.class),
                        rs.getString("mode"),
                        rs.getBigDecimal("amount"),
                        rs.getString("reference_no"),
                        rs.getObject("collected_at", OffsetDateTime.class)),
                billId);

        try {
            return jdbc.queryForObject(
                    """
                    SELECT b.id, b.bill_number, b.route_id, r.route_code, r.name AS route_name,
                           b.store_id, s.name AS store_name, s.phone AS store_phone,
                           s.gstin AS store_gstin, s.address AS store_address,
                           s.latitude AS store_latitude, s.longitude AS store_longitude,
                           b.status::text AS status, b.subtotal, b.cgst_total, b.sgst_total,
                           b.discount_total, b.grand_total, b.paid_amount,
                           b.billed_at, b.delivered_at
                    FROM public.bills b
                    JOIN public.routes r ON r.id = b.route_id
                    JOIN public.stores s ON s.id = b.store_id
                    WHERE b.id = ?
                    """,
                    (rs, i) -> new BillDetailDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("bill_number"),
                            rs.getObject("route_id", UUID.class),
                            rs.getString("route_code"),
                            rs.getString("route_name"),
                            rs.getObject("store_id", UUID.class),
                            rs.getString("store_name"),
                            rs.getString("store_phone"),
                            rs.getString("store_gstin"),
                            rs.getString("store_address"),
                            rs.getObject("store_latitude", Double.class),
                            rs.getObject("store_longitude", Double.class),
                            rs.getString("status"),
                            rs.getBigDecimal("subtotal"),
                            rs.getBigDecimal("cgst_total"),
                            rs.getBigDecimal("sgst_total"),
                            rs.getBigDecimal("discount_total"),
                            rs.getBigDecimal("grand_total"),
                            rs.getBigDecimal("paid_amount"),
                            rs.getObject("billed_at", OffsetDateTime.class),
                            rs.getObject("delivered_at", OffsetDateTime.class),
                            items,
                            payments),
                    billId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Bill not found");
        }
    }

    @Transactional
    public BillDetailDto updateBillStatus(
            UUID billId, UpdateBillStatusRequest req, UUID callerId) {
        String nextStatus = req.status().trim().toLowerCase();
        if (!VALID_BILL_STATUSES.contains(nextStatus)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unsupported bill status: " + nextStatus);
        }

        int updated;
        if ("delivered".equals(nextStatus)) {
            updated = jdbc.update(
                    """
                    UPDATE public.bills
                    SET status = 'delivered'::bill_status,
                        delivered_by = ?,
                        delivered_at = COALESCE(delivered_at, NOW())
                    WHERE id = ?
                    """,
                    callerId, billId);
        } else {
            updated = jdbc.update(
                    "UPDATE public.bills SET status = ?::bill_status WHERE id = ?",
                    nextStatus, billId);
        }

        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Bill not found");
        }
        return getBillDetail(billId);
    }

    @Transactional
    public BillDetailDto recordPayment(UUID billId, RecordPaymentRequest req, UUID callerId) {
        String mode = req.mode().trim().toLowerCase();
        if (!VALID_PAYMENT_MODES.contains(mode)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid payment mode: " + mode);
        }

        record LockedBill(UUID storeId, BigDecimal grandTotal, BigDecimal paidAmount, String status) {
        }

        LockedBill bill;
        try {
            bill = jdbc.queryForObject(
                    """
                    SELECT store_id, grand_total, paid_amount, status::text AS status
                    FROM public.bills
                    WHERE id = ?
                    FOR UPDATE
                    """,
                    (rs, i) -> new LockedBill(
                            rs.getObject("store_id", UUID.class),
                            rs.getBigDecimal("grand_total"),
                            rs.getBigDecimal("paid_amount"),
                            rs.getString("status")),
                    billId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Bill not found");
        }

        if (bill == null || "cancelled".equals(bill.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "Cannot collect payment on a cancelled bill");
        }

        BigDecimal remaining = bill.grandTotal().subtract(bill.paidAmount());
        if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "Bill is already fully settled");
        }
        if (req.amount().compareTo(remaining) > 0) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Amount exceeds remaining balance of ₹" + remaining.setScale(2, RoundingMode.HALF_UP));
        }

        jdbc.update(
                """
                INSERT INTO public.payments (bill_id, store_id, collected_by, mode, amount, reference_no)
                VALUES (?, ?, ?, ?::payment_mode, ?, ?)
                """,
                billId, bill.storeId(), callerId, mode, req.amount(), blankToNull(req.referenceNo()));

        BigDecimal nextPaid = bill.paidAmount().add(req.amount());
        boolean fullyPaid = nextPaid.compareTo(bill.grandTotal()) >= 0;

        jdbc.update(
                """
                UPDATE public.bills
                SET paid_amount = ?,
                    delivered_by = COALESCE(delivered_by, ?),
                    delivered_at = CASE WHEN ? THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
                    status = CASE
                        WHEN ? THEN 'delivered'::bill_status
                        WHEN status = 'confirmed'::bill_status THEN 'dispatched'::bill_status
                        ELSE status
                    END
                WHERE id = ?
                """,
                nextPaid, callerId, fullyPaid, fullyPaid, billId);

        // Reduce store credit balance only for actual money collected (cash/upi/cheque)
        if (!"credit".equals(mode)) {
            jdbc.update(
                    "UPDATE public.stores SET credit_balance = GREATEST(credit_balance - ?, 0) WHERE id = ?",
                    req.amount(), bill.storeId());
        }

        return getBillDetail(billId);
    }

    @Transactional
    public BillDetailDto recordReturn(UUID billId, ReturnItemRequest req, UUID callerId) {
        Integer billedQty = jdbc.query(
                """
                SELECT COALESCE(SUM(qty), 0)
                FROM public.bill_items
                WHERE bill_id = ? AND inventory_id = ?
                """,
                rs -> rs.next() ? rs.getInt(1) : 0,
                billId, req.inventoryId());

        if (billedQty == null || billedQty <= 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Item not found on this bill");
        }
        if (req.qty() > billedQty) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Return quantity exceeds billed quantity (" + billedQty + ")");
        }

        Integer currentStock;
        try {
            currentStock = jdbc.queryForObject(
                    "SELECT stock_qty FROM public.inventory WHERE id = ? FOR UPDATE",
                    Integer.class,
                    req.inventoryId());
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Inventory item not found");
        }

        int nextStock = (currentStock == null ? 0 : currentStock) + req.qty();
        jdbc.update(
                "UPDATE public.inventory SET stock_qty = ?, updated_at = NOW() WHERE id = ?",
                nextStock, req.inventoryId());

        jdbc.update(
                """
                INSERT INTO public.stock_transactions (inventory_id, txn_type, qty_change, balance_after, reference_type, reference_id, created_by)
                VALUES (?, 'return_in'::stock_txn_type, ?, ?, 'bill', ?, ?)
                """,
                req.inventoryId(), req.qty(), nextStock, billId, callerId);

        return getBillDetail(billId);
    }

    public SettlementSummaryDto getDailySettlement(UUID callerId) {
        String today = LocalDate.now(IST).toString();

        List<SettlementPaymentRowDto> payments = jdbc.query(
                """
                SELECT p.id, b.bill_number, s.name AS store_name, p.mode::text AS mode,
                       p.amount, p.reference_no, p.collected_at
                FROM public.payments p
                JOIN public.bills b ON b.id = p.bill_id
                JOIN public.stores s ON s.id = p.store_id
                WHERE p.collected_by = ?
                  AND DATE(p.collected_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                ORDER BY p.collected_at DESC
                """,
                (rs, i) -> new SettlementPaymentRowDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("bill_number"),
                        rs.getString("store_name"),
                        rs.getString("mode"),
                        rs.getBigDecimal("amount"),
                        rs.getString("reference_no"),
                        rs.getObject("collected_at", OffsetDateTime.class)),
                callerId);

        BigDecimal cash = BigDecimal.ZERO;
        BigDecimal upi = BigDecimal.ZERO;
        BigDecimal cheque = BigDecimal.ZERO;
        BigDecimal credit = BigDecimal.ZERO;
        for (SettlementPaymentRowDto row : payments) {
            switch (row.mode()) {
                case "cash" -> cash = cash.add(row.amount());
                case "upi" -> upi = upi.add(row.amount());
                case "cheque" -> cheque = cheque.add(row.amount());
                default -> credit = credit.add(row.amount());
            }
        }
        BigDecimal totalCollected = cash.add(upi).add(cheque);

        Integer deliveredCount = jdbc.queryForObject(
                """
                SELECT COUNT(*)::int
                FROM public.bills
                WHERE delivered_by = ?
                  AND status = 'delivered'::bill_status
                  AND DATE(delivered_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                """,
                Integer.class,
                callerId);

        record PendingTotals(int count, BigDecimal due) {
        }
        PendingTotals pending = jdbc.queryForObject(
                """
                SELECT COUNT(*)::int AS cnt,
                       COALESCE(SUM(grand_total - paid_amount), 0) AS due
                FROM public.bills b
                JOIN public.routes r ON r.id = b.route_id
                WHERE (r.assigned_delivery_boy = ? OR b.delivered_by = ?)
                  AND b.status <> 'cancelled'::bill_status
                  AND b.grand_total > b.paid_amount
                """,
                (rs, i) -> new PendingTotals(rs.getInt("cnt"), rs.getBigDecimal("due")),
                callerId, callerId);

        Integer returnsQty = jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(qty_change), 0)::int
                FROM public.stock_transactions
                WHERE created_by = ?
                  AND txn_type = 'return_in'::stock_txn_type
                  AND DATE(created_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                """,
                Integer.class,
                callerId);

        return new SettlementSummaryDto(
                today,
                deliveredCount == null ? 0 : deliveredCount,
                pending == null ? 0 : pending.count(),
                cash,
                upi,
                cheque,
                credit,
                totalCollected,
                pending == null ? BigDecimal.ZERO : pending.due(),
                returnsQty == null ? 0 : returnsQty,
                payments);
    }

    private StoreDto mapStore(ResultSet rs, int rowNum) throws SQLException {
        return new StoreDto(
                rs.getObject("id", UUID.class),
                rs.getObject("route_id", UUID.class),
                rs.getString("name"),
                rs.getString("gstin"),
                rs.getString("phone"),
                rs.getString("address"),
                rs.getObject("latitude", Double.class),
                rs.getObject("longitude", Double.class),
                rs.getBigDecimal("credit_balance"),
                rs.getBoolean("address_verified"),
                rs.getObject("address_captured_by", UUID.class),
                rs.getObject("address_captured_at", OffsetDateTime.class));
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
