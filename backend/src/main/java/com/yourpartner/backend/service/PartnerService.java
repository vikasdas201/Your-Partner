package com.yourpartner.backend.service;

import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BillLineInput;
import com.yourpartner.backend.dto.PartnerDtos.BillResultDto;
import com.yourpartner.backend.dto.PartnerDtos.BillSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.CreateBillRequest;
import com.yourpartner.backend.dto.PartnerDtos.CreateStoreRequest;
import com.yourpartner.backend.dto.PartnerDtos.InventoryDto;
import com.yourpartner.backend.dto.PartnerDtos.StoreDto;
import com.yourpartner.backend.dto.PartnerDtos.UpdateStoreAddressRequest;
import com.yourpartner.backend.exception.ApiException;
import com.yourpartner.backend.security.AuthPrincipal;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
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
