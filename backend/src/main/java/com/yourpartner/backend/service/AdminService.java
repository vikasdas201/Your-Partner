package com.yourpartner.backend.service;

import com.yourpartner.backend.dto.AdminDtos.AdminInventoryItemDto;
import com.yourpartner.backend.dto.AdminDtos.AdminOverviewDto;
import com.yourpartner.backend.dto.AdminDtos.AdminReportsDto;
import com.yourpartner.backend.dto.AdminDtos.AssignRouteRequest;
import com.yourpartner.backend.dto.AdminDtos.CreatePurchaseRequest;
import com.yourpartner.backend.dto.AdminDtos.CreateRouteRequest;
import com.yourpartner.backend.dto.AdminDtos.DailyReportRow;
import com.yourpartner.backend.dto.AdminDtos.DaySalesPoint;
import com.yourpartner.backend.dto.AdminDtos.MonthlyGstRow;
import com.yourpartner.backend.dto.AdminDtos.PurchaseLineInput;
import com.yourpartner.backend.dto.AdminDtos.PurchaseResultDto;
import com.yourpartner.backend.dto.AdminDtos.SaveInventoryRequest;
import com.yourpartner.backend.dto.AdminDtos.StaffMemberDto;
import com.yourpartner.backend.dto.AdminDtos.UpdateStaffRequest;
import com.yourpartner.backend.dto.AdminDtos.WorkerCashRow;
import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.exception.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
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
public class AdminService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final Set<String> VALID_ROLES = Set.of("admin", "order_boy", "delivery_boy");

    private final JdbcTemplate jdbc;

    public AdminService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public AdminOverviewDto getOverview() {
        String today = LocalDate.now(IST).toString();

        BigDecimal todaySales = queryDecimal(
                """
                SELECT COALESCE(SUM(grand_total), 0)
                FROM public.bills
                WHERE status <> 'cancelled'::bill_status
                  AND DATE(billed_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                """);

        BigDecimal todayCollected = queryDecimal(
                """
                SELECT COALESCE(SUM(amount), 0)
                FROM public.payments
                WHERE mode <> 'credit'::payment_mode
                  AND DATE(collected_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                """);

        BigDecimal gstOutput = queryDecimal(
                """
                SELECT COALESCE(SUM(cgst_total + sgst_total), 0)
                FROM public.bills
                WHERE status <> 'cancelled'::bill_status
                  AND DATE(billed_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                """);

        record DuePair(BigDecimal dues, int count) {
        }
        DuePair open = jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(grand_total - paid_amount), 0) AS dues,
                       COUNT(*)::int AS cnt
                FROM public.bills
                WHERE status <> 'cancelled'::bill_status
                  AND grand_total > paid_amount
                """,
                (rs, i) -> new DuePair(rs.getBigDecimal("dues"), rs.getInt("cnt")));

        Integer lowStock = jdbc.queryForObject(
                "SELECT COUNT(*)::int FROM public.inventory WHERE stock_qty <= reorder_level",
                Integer.class);

        List<DaySalesPoint> last7 = jdbc.query(
                """
                SELECT d.day::date::text AS sale_date,
                       COALESCE(SUM(b.grand_total), 0) AS gross,
                       COUNT(b.id)::int AS cnt
                FROM generate_series(
                  DATE(NOW() AT TIME ZONE 'Asia/Kolkata') - INTERVAL '6 days',
                  DATE(NOW() AT TIME ZONE 'Asia/Kolkata'),
                  INTERVAL '1 day'
                ) AS d(day)
                LEFT JOIN public.bills b
                  ON b.status <> 'cancelled'::bill_status
                 AND DATE(b.billed_at AT TIME ZONE 'Asia/Kolkata') = d.day::date
                GROUP BY d.day
                ORDER BY d.day ASC
                """,
                (rs, i) -> new DaySalesPoint(
                        rs.getString("sale_date"),
                        rs.getBigDecimal("gross"),
                        rs.getInt("cnt")));

        List<WorkerCashRow> workers = jdbc.query(
                """
                SELECT pr.id AS worker_id,
                       pr.full_name,
                       pr.role::text AS role,
                       COALESCE(SUM(CASE WHEN p.mode = 'cash'::payment_mode THEN p.amount ELSE 0 END), 0) AS cash_total,
                       COALESCE(SUM(CASE WHEN p.mode = 'upi'::payment_mode THEN p.amount ELSE 0 END), 0) AS upi_total,
                       COUNT(p.id)::int AS cnt
                FROM public.payments p
                JOIN public.profiles pr ON pr.id = p.collected_by
                WHERE DATE(p.collected_at AT TIME ZONE 'Asia/Kolkata') = DATE(NOW() AT TIME ZONE 'Asia/Kolkata')
                GROUP BY pr.id, pr.full_name, pr.role
                ORDER BY cash_total DESC, pr.full_name ASC
                """,
                (rs, i) -> new WorkerCashRow(
                        rs.getObject("worker_id", UUID.class),
                        rs.getString("full_name"),
                        rs.getString("role"),
                        rs.getBigDecimal("cash_total"),
                        rs.getBigDecimal("upi_total"),
                        rs.getInt("cnt")));

        return new AdminOverviewDto(
                today,
                todaySales,
                todayCollected,
                open == null ? BigDecimal.ZERO : open.dues(),
                open == null ? 0 : open.count(),
                gstOutput,
                lowStock == null ? 0 : lowStock,
                last7,
                workers);
    }

    public AdminReportsDto getReports() {
        List<DailyReportRow> daily = jdbc.query(
                """
                SELECT sale_date::text, bill_count::int, taxable_sales, cgst_total,
                       sgst_total, gross_sales, collected_amount, pending_amount
                FROM public.daily_sales_tax_report
                LIMIT 30
                """,
                (rs, i) -> new DailyReportRow(
                        rs.getString("sale_date"),
                        rs.getInt("bill_count"),
                        rs.getBigDecimal("taxable_sales"),
                        rs.getBigDecimal("cgst_total"),
                        rs.getBigDecimal("sgst_total"),
                        rs.getBigDecimal("gross_sales"),
                        rs.getBigDecimal("collected_amount"),
                        rs.getBigDecimal("pending_amount")));

        List<MonthlyGstRow> monthly = jdbc.query(
                """
                SELECT month_start::text, bill_count::int, taxable_turnover,
                       total_cgst, total_sgst, total_invoice_value
                FROM public.monthly_gst_summary
                LIMIT 12
                """,
                (rs, i) -> new MonthlyGstRow(
                        rs.getString("month_start"),
                        rs.getInt("bill_count"),
                        rs.getBigDecimal("taxable_turnover"),
                        rs.getBigDecimal("total_cgst"),
                        rs.getBigDecimal("total_sgst"),
                        rs.getBigDecimal("total_invoice_value")));

        return new AdminReportsDto(daily, monthly);
    }

    public List<AdminInventoryItemDto> listInventory() {
        return jdbc.query(
                """
                SELECT id, sku, name, unit, hsn_code, gst_rate, cost_price,
                       selling_price, stock_qty, reorder_level
                FROM public.inventory
                ORDER BY stock_qty <= reorder_level DESC, name ASC
                """,
                this::mapInventory);
    }

    @Transactional
    public AdminInventoryItemDto createInventory(SaveInventoryRequest req, UUID callerId) {
        AdminInventoryItemDto created = jdbc.queryForObject(
                """
                INSERT INTO public.inventory
                  (sku, name, unit, hsn_code, gst_rate, cost_price, selling_price, stock_qty, reorder_level)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id, sku, name, unit, hsn_code, gst_rate, cost_price,
                          selling_price, stock_qty, reorder_level
                """,
                this::mapInventory,
                req.sku().trim().toUpperCase(),
                req.name().trim(),
                defaultUnit(req.unit()),
                blankToNull(req.hsnCode()),
                req.gstRate(),
                req.costPrice(),
                req.sellingPrice(),
                req.stockQty(),
                req.reorderLevel());

        if (created != null && req.stockQty() > 0) {
            jdbc.update(
                    """
                    INSERT INTO public.stock_transactions
                      (inventory_id, txn_type, qty_change, balance_after, reference_type, created_by)
                    VALUES (?, 'adjustment'::stock_txn_type, ?, ?, 'opening', ?)
                    """,
                    created.id(), req.stockQty(), req.stockQty(), callerId);
        }
        return created;
    }

    @Transactional
    public AdminInventoryItemDto updateInventory(UUID id, SaveInventoryRequest req, UUID callerId) {
        Integer oldQty;
        try {
            oldQty = jdbc.queryForObject(
                    "SELECT stock_qty FROM public.inventory WHERE id = ? FOR UPDATE",
                    Integer.class,
                    id);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Inventory item not found");
        }

        AdminInventoryItemDto updated = jdbc.queryForObject(
                """
                UPDATE public.inventory
                SET sku = ?, name = ?, unit = ?, hsn_code = ?, gst_rate = ?,
                    cost_price = ?, selling_price = ?, stock_qty = ?, reorder_level = ?, updated_at = NOW()
                WHERE id = ?
                RETURNING id, sku, name, unit, hsn_code, gst_rate, cost_price,
                          selling_price, stock_qty, reorder_level
                """,
                this::mapInventory,
                req.sku().trim().toUpperCase(),
                req.name().trim(),
                defaultUnit(req.unit()),
                blankToNull(req.hsnCode()),
                req.gstRate(),
                req.costPrice(),
                req.sellingPrice(),
                req.stockQty(),
                req.reorderLevel(),
                id);

        int delta = req.stockQty() - (oldQty == null ? 0 : oldQty);
        if (delta != 0) {
            jdbc.update(
                    """
                    INSERT INTO public.stock_transactions
                      (inventory_id, txn_type, qty_change, balance_after, reference_type, created_by)
                    VALUES (?, 'adjustment'::stock_txn_type, ?, ?, 'manual', ?)
                    """,
                    id, delta, req.stockQty(), callerId);
        }
        return updated;
    }

    @Transactional
    public PurchaseResultDto recordPurchase(CreatePurchaseRequest req, UUID callerId) {
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;

        UUID invoiceId = jdbc.queryForObject(
                """
                INSERT INTO public.purchase_invoices (invoice_number, supplier_name, created_by)
                VALUES (?, ?, ?)
                RETURNING id
                """,
                UUID.class,
                req.invoiceNumber().trim(),
                req.supplierName().trim(),
                callerId);

        record LockedStock(int stockQty, BigDecimal gstRate) {
        }

        for (PurchaseLineInput line : req.items()) {
            LockedStock current;
            try {
                current = jdbc.queryForObject(
                        "SELECT stock_qty, gst_rate FROM public.inventory WHERE id = ? FOR UPDATE",
                        (rs, i) -> new LockedStock(rs.getInt("stock_qty"), rs.getBigDecimal("gst_rate")),
                        line.inventoryId());
            } catch (EmptyResultDataAccessException ex) {
                throw new ApiException(HttpStatus.NOT_FOUND, "Inventory item not found: " + line.inventoryId());
            }

            BigDecimal lineSub = line.unitCost().multiply(BigDecimal.valueOf(line.qty()));
            BigDecimal lineTax = lineSub.multiply(current == null ? BigDecimal.ZERO : current.gstRate())
                    .divide(HUNDRED, 2, RoundingMode.HALF_UP);
            int nextStock = (current == null ? 0 : current.stockQty()) + line.qty();

            jdbc.update(
                    "UPDATE public.inventory SET stock_qty = ?, cost_price = ?, updated_at = NOW() WHERE id = ?",
                    nextStock, line.unitCost(), line.inventoryId());

            jdbc.update(
                    """
                    INSERT INTO public.stock_transactions
                      (inventory_id, txn_type, qty_change, balance_after, reference_type, reference_id, created_by)
                    VALUES (?, 'purchase_in'::stock_txn_type, ?, ?, 'purchase_invoice', ?, ?)
                    """,
                    line.inventoryId(), line.qty(), nextStock, invoiceId, callerId);

            subtotal = subtotal.add(lineSub);
            taxTotal = taxTotal.add(lineTax);
        }

        BigDecimal grandTotal = subtotal.add(taxTotal);
        jdbc.update(
                """
                UPDATE public.purchase_invoices
                SET subtotal = ?, tax_total = ?, grand_total = ?
                WHERE id = ?
                """,
                subtotal, taxTotal, grandTotal, invoiceId);

        return new PurchaseResultDto(invoiceId, req.invoiceNumber().trim(), grandTotal, req.items().size());
    }

    public List<StaffMemberDto> listStaff() {
        return jdbc.query(
                """
                SELECT id, full_name, phone, role::text AS role, is_active
                FROM public.profiles
                ORDER BY role ASC, full_name ASC
                """,
                (rs, i) -> new StaffMemberDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("full_name"),
                        rs.getString("phone"),
                        rs.getString("role"),
                        rs.getBoolean("is_active")));
    }

    @Transactional
    public StaffMemberDto updateStaff(UUID id, UpdateStaffRequest req) {
        if (req.role() != null && !req.role().isBlank()) {
            String role = req.role().trim().toLowerCase();
            if (!VALID_ROLES.contains(role)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role: " + role);
            }
            jdbc.update(
                    "UPDATE public.profiles SET role = ?::user_role WHERE id = ?",
                    role, id);
        }
        if (req.isActive() != null) {
            jdbc.update(
                    "UPDATE public.profiles SET is_active = ? WHERE id = ?",
                    req.isActive(), id);
        }
        try {
            return jdbc.queryForObject(
                    """
                    SELECT id, full_name, phone, role::text AS role, is_active
                    FROM public.profiles
                    WHERE id = ?
                    """,
                    (rs, i) -> new StaffMemberDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("full_name"),
                            rs.getString("phone"),
                            rs.getString("role"),
                            rs.getBoolean("is_active")),
                    id);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Staff member not found");
        }
    }

    @Transactional
    public RouteDto createRoute(CreateRouteRequest req) {
        return jdbc.queryForObject(
                """
                INSERT INTO public.routes (route_code, name, assigned_order_boy, assigned_delivery_boy)
                VALUES (?, ?, ?, ?)
                RETURNING id, route_code, name, assigned_order_boy, assigned_delivery_boy
                """,
                (rs, i) -> new RouteDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("route_code"),
                        rs.getString("name"),
                        rs.getObject("assigned_order_boy", UUID.class),
                        rs.getObject("assigned_delivery_boy", UUID.class)),
                req.routeCode().trim().toUpperCase(),
                req.name().trim(),
                req.assignedOrderBoy(),
                req.assignedDeliveryBoy());
    }

    @Transactional
    public RouteDto assignRoute(UUID routeId, AssignRouteRequest req) {
        try {
            return jdbc.queryForObject(
                    """
                    UPDATE public.routes
                    SET name = COALESCE(NULLIF(?, ''), name),
                        assigned_order_boy = ?,
                        assigned_delivery_boy = ?
                    WHERE id = ?
                    RETURNING id, route_code, name, assigned_order_boy, assigned_delivery_boy
                    """,
                    (rs, i) -> new RouteDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("route_code"),
                            rs.getString("name"),
                            rs.getObject("assigned_order_boy", UUID.class),
                            rs.getObject("assigned_delivery_boy", UUID.class)),
                    req.name() == null ? "" : req.name().trim(),
                    req.assignedOrderBoy(),
                    req.assignedDeliveryBoy(),
                    routeId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Route not found");
        }
    }

    private BigDecimal queryDecimal(String sql) {
        BigDecimal value = jdbc.queryForObject(sql, BigDecimal.class);
        return value == null ? BigDecimal.ZERO : value;
    }

    private AdminInventoryItemDto mapInventory(java.sql.ResultSet rs, int rowNum)
            throws java.sql.SQLException {
        return new AdminInventoryItemDto(
                rs.getObject("id", UUID.class),
                rs.getString("sku"),
                rs.getString("name"),
                rs.getString("unit"),
                rs.getString("hsn_code"),
                rs.getBigDecimal("gst_rate"),
                rs.getBigDecimal("cost_price"),
                rs.getBigDecimal("selling_price"),
                rs.getInt("stock_qty"),
                rs.getInt("reorder_level"));
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private static String defaultUnit(String value) {
        return (value == null || value.isBlank()) ? "unit" : value.trim();
    }
}
