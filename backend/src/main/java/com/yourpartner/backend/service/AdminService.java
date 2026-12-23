package com.yourpartner.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yourpartner.backend.dto.AdminDtos.AdminInventoryItemDto;
import com.yourpartner.backend.dto.AdminDtos.AdminOverviewDto;
import com.yourpartner.backend.dto.AdminDtos.AdminReportsDto;
import com.yourpartner.backend.dto.AdminDtos.AssignRouteRequest;
import com.yourpartner.backend.dto.AdminDtos.B2bB2cRow;
import com.yourpartner.backend.dto.AdminDtos.ConfirmHandoverRequest;
import com.yourpartner.backend.dto.AdminDtos.CreatePurchaseRequest;
import com.yourpartner.backend.dto.AdminDtos.CreateRouteRequest;
import com.yourpartner.backend.dto.AdminDtos.CreateStaffRequest;
import com.yourpartner.backend.dto.AdminDtos.DailyReportRow;
import com.yourpartner.backend.dto.AdminDtos.DaySalesPoint;
import com.yourpartner.backend.dto.AdminDtos.HandoverWorkerRowDto;
import com.yourpartner.backend.dto.AdminDtos.HsnGstRow;
import com.yourpartner.backend.dto.AdminDtos.MonthlyGstRow;
import com.yourpartner.backend.dto.AdminDtos.OcrParseRequest;
import com.yourpartner.backend.dto.AdminDtos.OcrParseResultDto;
import com.yourpartner.backend.dto.AdminDtos.OcrParsedLineDto;
import com.yourpartner.backend.dto.AdminDtos.PurchaseLineInput;
import com.yourpartner.backend.dto.AdminDtos.PurchaseResultDto;
import com.yourpartner.backend.dto.AdminDtos.ReorderItemDto;
import com.yourpartner.backend.dto.AdminDtos.ResetPasswordRequest;
import com.yourpartner.backend.dto.AdminDtos.SaveBusinessSettingsRequest;
import com.yourpartner.backend.dto.AdminDtos.SaveInventoryRequest;
import com.yourpartner.backend.dto.AdminDtos.StaffMemberDto;
import com.yourpartner.backend.dto.AdminDtos.StockTransactionDto;
import com.yourpartner.backend.dto.AdminDtos.UpdateStaffRequest;
import com.yourpartner.backend.dto.AdminDtos.WorkerCashRow;
import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BusinessSettingsDto;
import com.yourpartner.backend.exception.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final Set<String> VALID_ROLES = Set.of("admin", "order_boy", "delivery_boy");
    private static final Pattern INV_NO_PATTERN =
            Pattern.compile("(?i)(?:inv(?:oice)?\\s*(?:no|#|:)?\\s*)([A-Z0-9\\-/]{3,})");
    private static final Pattern NUM_TOKEN = Pattern.compile("\\d+(?:\\.\\d{1,2})?");

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final PushNotificationService pushService;
    private final ObjectMapper objectMapper;
    private final String ocrApiKey;

    public AdminService(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder,
            PushNotificationService pushService,
            ObjectMapper objectMapper,
            @Value("${app.ocr.api-key:}") String ocrApiKey) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.pushService = pushService;
        this.objectMapper = objectMapper;
        this.ocrApiKey = ocrApiKey == null ? "" : ocrApiKey.trim();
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

        List<HsnGstRow> hsn = jdbc.query(
                """
                SELECT hsn_code, gst_rate, total_qty, taxable_value, cgst_amount, sgst_amount, total_value
                FROM public.hsn_gst_summary
                """,
                (rs, i) -> new HsnGstRow(
                        rs.getString("hsn_code"),
                        rs.getBigDecimal("gst_rate"),
                        rs.getLong("total_qty"),
                        rs.getBigDecimal("taxable_value"),
                        rs.getBigDecimal("cgst_amount"),
                        rs.getBigDecimal("sgst_amount"),
                        rs.getBigDecimal("total_value")));

        List<B2bB2cRow> b2b = jdbc.query(
                """
                SELECT month_start::text, supply_type, bill_count, taxable_value, cgst_total, sgst_total, invoice_value
                FROM public.b2b_b2c_gst_report
                LIMIT 48
                """,
                (rs, i) -> new B2bB2cRow(
                        rs.getString("month_start"),
                        rs.getString("supply_type"),
                        rs.getInt("bill_count"),
                        rs.getBigDecimal("taxable_value"),
                        rs.getBigDecimal("cgst_total"),
                        rs.getBigDecimal("sgst_total"),
                        rs.getBigDecimal("invoice_value")));

        return new AdminReportsDto(daily, monthly, hsn, b2b);
    }

    public String exportReportsCsv(String type) {
        AdminReportsDto reports = getReports();
        StringBuilder sb = new StringBuilder();
        String key = type == null ? "monthly" : type.trim().toLowerCase(Locale.ROOT);
        switch (key) {
            case "daily" -> {
                sb.append("Date,Bills,Taxable Sales,CGST,SGST,Gross Sales,Collected,Pending\n");
                for (DailyReportRow r : reports.daily()) {
                    sb.append(csv(r.saleDate())).append(',')
                            .append(r.billCount()).append(',')
                            .append(r.taxableSales()).append(',')
                            .append(r.cgstTotal()).append(',')
                            .append(r.sgstTotal()).append(',')
                            .append(r.grossSales()).append(',')
                            .append(r.collectedAmount()).append(',')
                            .append(r.pendingAmount()).append('\n');
                }
            }
            case "hsn" -> {
                sb.append("HSN Code,GST Rate %,Total Qty,Taxable Value,CGST,SGST,Total Value\n");
                for (HsnGstRow r : reports.hsnSummary()) {
                    sb.append(csv(r.hsnCode())).append(',')
                            .append(r.gstRate()).append(',')
                            .append(r.totalQty()).append(',')
                            .append(r.taxableValue()).append(',')
                            .append(r.cgstAmount()).append(',')
                            .append(r.sgstAmount()).append(',')
                            .append(r.totalValue()).append('\n');
                }
            }
            case "b2b" -> {
                sb.append("Month,Supply Type,Bills,Taxable Value,CGST,SGST,Invoice Value\n");
                for (B2bB2cRow r : reports.b2bB2c()) {
                    sb.append(csv(r.monthStart())).append(',')
                            .append(csv(r.supplyType())).append(',')
                            .append(r.billCount()).append(',')
                            .append(r.taxableValue()).append(',')
                            .append(r.cgstTotal()).append(',')
                            .append(r.sgstTotal()).append(',')
                            .append(r.invoiceValue()).append('\n');
                }
            }
            default -> {
                sb.append("Month,Bills,Taxable Turnover,CGST,SGST,Total Invoice Value\n");
                for (MonthlyGstRow r : reports.monthly()) {
                    sb.append(csv(r.monthStart())).append(',')
                            .append(r.billCount()).append(',')
                            .append(r.taxableTurnover()).append(',')
                            .append(r.totalCgst()).append(',')
                            .append(r.totalSgst()).append(',')
                            .append(r.totalInvoiceValue()).append('\n');
                }
            }
        }
        return sb.toString();
    }

    public List<AdminInventoryItemDto> listInventory() {
        return jdbc.query(
                """
                SELECT id, sku, name, unit, hsn_code, category, brand, barcode,
                       gst_rate, cost_price, selling_price, stock_qty, reorder_level
                FROM public.inventory
                ORDER BY stock_qty <= reorder_level DESC, name ASC
                """,
                this::mapInventory);
    }

    public List<ReorderItemDto> listReorderItems() {
        return jdbc.query(
                """
                SELECT id, sku, name, unit, brand, category, stock_qty, reorder_level, cost_price
                FROM public.inventory
                WHERE stock_qty <= reorder_level
                ORDER BY (reorder_level - stock_qty) DESC, name ASC
                """,
                (rs, i) -> {
                    int stock = rs.getInt("stock_qty");
                    int reorder = rs.getInt("reorder_level");
                    int suggested = Math.max(reorder * 2 - stock, reorder > 0 ? reorder : 10);
                    BigDecimal cost = rs.getBigDecimal("cost_price");
                    BigDecimal est = cost.multiply(BigDecimal.valueOf(suggested))
                            .setScale(2, RoundingMode.HALF_UP);
                    return new ReorderItemDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("sku"),
                            rs.getString("name"),
                            rs.getString("unit"),
                            rs.getString("brand"),
                            rs.getString("category"),
                            stock,
                            reorder,
                            suggested,
                            cost,
                            est);
                });
    }

    public List<StockTransactionDto> listStockTransactions(UUID inventoryId) {
        return jdbc.query(
                """
                SELECT st.id, st.inventory_id, st.txn_type::text AS txn_type,
                       st.qty_change, st.balance_after, st.reference_type, st.reference_id,
                       pr.full_name AS created_by_name, st.created_at
                FROM public.stock_transactions st
                LEFT JOIN public.profiles pr ON pr.id = st.created_by
                WHERE st.inventory_id = ?
                ORDER BY st.created_at DESC
                LIMIT 100
                """,
                (rs, i) -> new StockTransactionDto(
                        rs.getObject("id", UUID.class),
                        rs.getObject("inventory_id", UUID.class),
                        rs.getString("txn_type"),
                        rs.getInt("qty_change"),
                        rs.getInt("balance_after"),
                        rs.getString("reference_type"),
                        rs.getObject("reference_id", UUID.class),
                        rs.getString("created_by_name"),
                        rs.getObject("created_at", OffsetDateTime.class)),
                inventoryId);
    }

    @Transactional
    public AdminInventoryItemDto createInventory(SaveInventoryRequest req, UUID callerId) {
        AdminInventoryItemDto created = jdbc.queryForObject(
                """
                INSERT INTO public.inventory
                  (sku, name, unit, hsn_code, category, brand, barcode, gst_rate, cost_price, selling_price, stock_qty, reorder_level)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id, sku, name, unit, hsn_code, category, brand, barcode, gst_rate, cost_price,
                          selling_price, stock_qty, reorder_level
                """,
                this::mapInventory,
                req.sku().trim().toUpperCase(),
                req.name().trim(),
                defaultUnit(req.unit()),
                blankToNull(req.hsnCode()),
                blankToNull(req.category()),
                blankToNull(req.brand()),
                blankToNull(req.barcode()),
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
                SET sku = ?, name = ?, unit = ?, hsn_code = ?, category = ?, brand = ?, barcode = ?,
                    gst_rate = ?, cost_price = ?, selling_price = ?, stock_qty = ?, reorder_level = ?, updated_at = NOW()
                WHERE id = ?
                RETURNING id, sku, name, unit, hsn_code, category, brand, barcode, gst_rate, cost_price,
                          selling_price, stock_qty, reorder_level
                """,
                this::mapInventory,
                req.sku().trim().toUpperCase(),
                req.name().trim(),
                defaultUnit(req.unit()),
                blankToNull(req.hsnCode()),
                blankToNull(req.category()),
                blankToNull(req.brand()),
                blankToNull(req.barcode()),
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

    public OcrParseResultDto parsePurchaseOcr(OcrParseRequest req) {
        String text = req.rawText() == null ? "" : req.rawText().trim();
        String source = "text_parser";

        if (text.isBlank() && req.imageBase64() != null && !req.imageBase64().isBlank()) {
            if (!ocrApiKey.isBlank()) {
                String extracted = callOcrSpace(req.imageBase64());
                if (extracted != null && !extracted.isBlank()) {
                    text = extracted.trim();
                    source = "ocr_space";
                }
            }
            if (text.isBlank()) {
                return new OcrParseResultDto(
                        null,
                        null,
                        "",
                        "manual_required",
                        List.of());
            }
        }

        String invoiceNo = null;
        Matcher invMatcher = INV_NO_PATTERN.matcher(text);
        if (invMatcher.find()) {
            invoiceNo = invMatcher.group(1);
        }

        String supplierName = null;
        String[] lines = text.split("\\r?\\n");
        List<AdminInventoryItemDto> catalog = listInventory();
        List<OcrParsedLineDto> matched = new ArrayList<>();

        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isBlank()) continue;
            if (supplierName == null && line.length() > 3 && !line.matches(".*\\d{4,}.*")
                    && !line.toLowerCase(Locale.ROOT).startsWith("invoice")) {
                supplierName = line;
            }
            String lower = line.toLowerCase(Locale.ROOT);
            AdminInventoryItemDto best = null;
            for (AdminInventoryItemDto item : catalog) {
                if (lower.contains(item.sku().toLowerCase(Locale.ROOT))
                        || lower.contains(item.name().toLowerCase(Locale.ROOT))) {
                    best = item;
                    break;
                }
            }
            if (best != null) {
                List<String> nums = new ArrayList<>();
                Matcher m = NUM_TOKEN.matcher(line);
                while (m.find()) {
                    nums.add(m.group());
                }
                int qty = 1;
                BigDecimal unitCost = best.costPrice();
                if (!nums.isEmpty()) {
                    try {
                        qty = Math.max(1, (int) Double.parseDouble(nums.get(0)));
                    } catch (NumberFormatException ignored) {
                        qty = 1;
                    }
                }
                if (nums.size() >= 2) {
                    try {
                        unitCost = new BigDecimal(nums.get(nums.size() - 1));
                    } catch (NumberFormatException ignored) {
                        unitCost = best.costPrice();
                    }
                }
                matched.add(new OcrParsedLineDto(
                        best.id(), best.sku(), best.name(), line, qty, unitCost));
            }
        }

        return new OcrParseResultDto(invoiceNo, supplierName, text, source, matched);
    }

    private String callOcrSpace(String base64) {
        try {
            String payload = "apikey=" + URLEncoder.encode(ocrApiKey, StandardCharsets.UTF_8)
                    + "&base64Image=" + URLEncoder.encode(
                            base64.startsWith("data:") ? base64 : "data:image/jpeg;base64," + base64,
                            StandardCharsets.UTF_8);
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
            HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.ocr.space/parse/image"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                JsonNode root = objectMapper.readTree(response.body());
                JsonNode parsed = root.path("ParsedResults");
                if (parsed.isArray() && !parsed.isEmpty()) {
                    return parsed.get(0).path("ParsedText").asText("");
                }
            }
        } catch (Exception ignored) {
            return null;
        }
        return null;
    }

    @Transactional
    public PurchaseResultDto recordPurchase(CreatePurchaseRequest req, UUID callerId) {
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal taxTotal = BigDecimal.ZERO;

        UUID invoiceId = jdbc.queryForObject(
                """
                INSERT INTO public.purchase_invoices
                  (invoice_number, supplier_name, ocr_image_path, ocr_raw_text, created_by)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id
                """,
                UUID.class,
                req.invoiceNumber().trim(),
                req.supplierName().trim(),
                blankToNull(req.ocrImagePath()),
                blankToNull(req.ocrRawText()),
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

            BigDecimal gstRate = current == null ? BigDecimal.ZERO : current.gstRate();
            BigDecimal lineSub = line.unitCost().multiply(BigDecimal.valueOf(line.qty()));
            BigDecimal lineTax = lineSub.multiply(gstRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            BigDecimal lineTotal = lineSub.add(lineTax);
            int nextStock = (current == null ? 0 : current.stockQty()) + line.qty();

            jdbc.update(
                    "UPDATE public.inventory SET stock_qty = ?, cost_price = ?, updated_at = NOW() WHERE id = ?",
                    nextStock, line.unitCost(), line.inventoryId());

            jdbc.update(
                    """
                    INSERT INTO public.purchase_invoice_items
                      (purchase_invoice_id, inventory_id, qty, unit_cost, gst_rate, tax_amount, line_total)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    invoiceId, line.inventoryId(), line.qty(), line.unitCost(), gstRate, lineTax, lineTotal);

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
                SELECT p.id, p.full_name, c.email, p.phone, p.role::text AS role, p.is_active
                FROM public.profiles p
                LEFT JOIN public.auth_credentials c ON c.user_id = p.id
                ORDER BY p.role ASC, p.full_name ASC
                """,
                (rs, i) -> new StaffMemberDto(
                        rs.getObject("id", UUID.class),
                        rs.getString("full_name"),
                        rs.getString("email"),
                        rs.getString("phone"),
                        rs.getString("role"),
                        rs.getBoolean("is_active")));
    }

    @Transactional
    public StaffMemberDto createStaff(CreateStaffRequest req) {
        String role = req.role().trim().toLowerCase(Locale.ROOT);
        if (!VALID_ROLES.contains(role)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role: " + role);
        }
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*)::int FROM public.auth_credentials WHERE LOWER(email) = ?",
                Integer.class,
                email);
        if (existing != null && existing > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists");
        }

        UUID userId = UUID.randomUUID();
        try {
            jdbc.update(
                    """
                    INSERT INTO public.profiles (id, full_name, phone, role, is_active)
                    VALUES (?, ?, ?, ?::user_role, TRUE)
                    """,
                    userId, req.fullName().trim(), blankToNull(req.phone()), role);
            jdbc.update(
                    """
                    INSERT INTO public.auth_credentials (user_id, email, password_hash)
                    VALUES (?, ?, ?)
                    """,
                    userId, email, passwordEncoder.encode(req.password()));
        } catch (DuplicateKeyException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
        } catch (Exception ex) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Unable to create staff profile (if Supabase auth.users FK is enabled, drop the FK constraint on public.profiles.id): "
                            + ex.getMessage());
        }

        return new StaffMemberDto(userId, req.fullName().trim(), email, blankToNull(req.phone()), role, true);
    }

    @Transactional
    public StaffMemberDto updateStaff(UUID id, UpdateStaffRequest req) {
        if (req.role() != null && !req.role().isBlank()) {
            String role = req.role().trim().toLowerCase(Locale.ROOT);
            if (!VALID_ROLES.contains(role)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role: " + role);
            }
            jdbc.update("UPDATE public.profiles SET role = ?::user_role WHERE id = ?", role, id);
        }
        if (req.isActive() != null) {
            jdbc.update("UPDATE public.profiles SET is_active = ? WHERE id = ?", req.isActive(), id);
        }
        try {
            return jdbc.queryForObject(
                    """
                    SELECT p.id, p.full_name, c.email, p.phone, p.role::text AS role, p.is_active
                    FROM public.profiles p
                    LEFT JOIN public.auth_credentials c ON c.user_id = p.id
                    WHERE p.id = ?
                    """,
                    (rs, i) -> new StaffMemberDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("full_name"),
                            rs.getString("email"),
                            rs.getString("phone"),
                            rs.getString("role"),
                            rs.getBoolean("is_active")),
                    id);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Staff member not found");
        }
    }

    @Transactional
    public void resetStaffPassword(UUID id, ResetPasswordRequest req) {
        int updated = jdbc.update(
                "UPDATE public.auth_credentials SET password_hash = ? WHERE user_id = ?",
                passwordEncoder.encode(req.newPassword()), id);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Staff credentials not found");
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

    public List<HandoverWorkerRowDto> listHandovers(String dateParam) {
        LocalDate target = (dateParam == null || dateParam.isBlank())
                ? LocalDate.now(IST)
                : LocalDate.parse(dateParam.trim());
        return jdbc.query(
                """
                WITH pay AS (
                  SELECT collected_by AS worker_id,
                         COALESCE(SUM(CASE WHEN mode = 'cash'::payment_mode THEN amount ELSE 0 END), 0) AS cash_total,
                         COALESCE(SUM(CASE WHEN mode = 'upi'::payment_mode THEN amount ELSE 0 END), 0) AS upi_total,
                         COALESCE(SUM(CASE WHEN mode = 'cheque'::payment_mode THEN amount ELSE 0 END), 0) AS cheque_total
                  FROM public.payments
                  WHERE DATE(collected_at AT TIME ZONE 'Asia/Kolkata') = ?::DATE
                  GROUP BY collected_by
                ),
                exp AS (
                  SELECT worker_id, COALESCE(SUM(amount), 0) AS expenses_total
                  FROM public.field_expenses
                  WHERE expense_date = ?::DATE
                  GROUP BY worker_id
                )
                SELECT pr.id AS worker_id,
                       pr.full_name,
                       pr.role::text AS role,
                       COALESCE(pay.cash_total, 0) AS cash_collected,
                       COALESCE(pay.upi_total, 0) AS upi_collected,
                       COALESCE(pay.cheque_total, 0) AS cheque_collected,
                       COALESCE(exp.expenses_total, 0) AS expenses_total,
                       GREATEST(COALESCE(pay.cash_total, 0) - COALESCE(exp.expenses_total, 0), 0) AS net_expected_cash,
                       sh.received_cash,
                       sh.difference_amount,
                       COALESCE(sh.status, 'pending') AS status,
                       sh.notes,
                       sh.confirmed_at
                FROM public.profiles pr
                LEFT JOIN pay ON pay.worker_id = pr.id
                LEFT JOIN exp ON exp.worker_id = pr.id
                LEFT JOIN public.settlement_handovers sh
                  ON sh.worker_id = pr.id AND sh.settlement_date = ?::DATE
                WHERE pr.role IN ('delivery_boy'::user_role, 'order_boy'::user_role)
                ORDER BY cash_collected DESC, pr.full_name ASC
                """,
                (rs, i) -> new HandoverWorkerRowDto(
                        rs.getObject("worker_id", UUID.class),
                        rs.getString("full_name"),
                        rs.getString("role"),
                        rs.getBigDecimal("cash_collected"),
                        rs.getBigDecimal("upi_collected"),
                        rs.getBigDecimal("cheque_collected"),
                        rs.getBigDecimal("expenses_total"),
                        rs.getBigDecimal("net_expected_cash"),
                        rs.getBigDecimal("received_cash"),
                        rs.getBigDecimal("difference_amount"),
                        rs.getString("status"),
                        rs.getString("notes"),
                        rs.getObject("confirmed_at", OffsetDateTime.class)),
                target, target, target);
    }

    @Transactional
    public HandoverWorkerRowDto confirmHandover(ConfirmHandoverRequest req, UUID adminId) {
        LocalDate target = (req.settlementDate() == null || req.settlementDate().isBlank())
                ? LocalDate.now(IST)
                : LocalDate.parse(req.settlementDate().trim());

        BigDecimal cash = jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(amount), 0)
                FROM public.payments
                WHERE collected_by = ? AND mode = 'cash'::payment_mode
                  AND DATE(collected_at AT TIME ZONE 'Asia/Kolkata') = ?::DATE
                """,
                BigDecimal.class,
                req.workerId(), target);
        BigDecimal expenses = jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(amount), 0)
                FROM public.field_expenses
                WHERE worker_id = ? AND expense_date = ?::DATE
                """,
                BigDecimal.class,
                req.workerId(), target);
        BigDecimal safeCash = cash == null ? BigDecimal.ZERO : cash;
        BigDecimal safeExp = expenses == null ? BigDecimal.ZERO : expenses;
        BigDecimal netExpected = safeCash.subtract(safeExp).max(BigDecimal.ZERO);
        BigDecimal diff = req.receivedCash().subtract(netExpected);
        String status = diff.abs().compareTo(new BigDecimal("1.00")) <= 0 ? "confirmed" : "discrepancy";

        jdbc.update(
                """
                INSERT INTO public.settlement_handovers
                  (worker_id, settlement_date, expected_cash, expenses_total, net_expected_cash,
                   received_cash, difference_amount, status, notes, confirmed_by, confirmed_at)
                VALUES (?, ?::DATE, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (worker_id, settlement_date) DO UPDATE SET
                  expected_cash = EXCLUDED.expected_cash,
                  expenses_total = EXCLUDED.expenses_total,
                  net_expected_cash = EXCLUDED.net_expected_cash,
                  received_cash = EXCLUDED.received_cash,
                  difference_amount = EXCLUDED.difference_amount,
                  status = EXCLUDED.status,
                  notes = EXCLUDED.notes,
                  confirmed_by = EXCLUDED.confirmed_by,
                  confirmed_at = NOW()
                """,
                req.workerId(), target, safeCash, safeExp, netExpected,
                req.receivedCash(), diff, status, blankToNull(req.notes()), adminId);

        pushService.notifyUser(
                req.workerId(),
                "Cash Handover " + (status.equals("confirmed") ? "Confirmed" : "Flagged"),
                "Received ₹" + req.receivedCash().setScale(2, RoundingMode.HALF_UP)
                        + " for " + target,
                Map.of("type", "handover", "date", target.toString()));

        return listHandovers(target.toString()).stream()
                .filter(w -> w.workerId().equals(req.workerId()))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Worker not found"));
    }

    @Transactional
    public BusinessSettingsDto saveBusinessSettings(SaveBusinessSettingsRequest req) {
        return jdbc.queryForObject(
                """
                INSERT INTO public.business_settings
                  (id, company_name, tagline, gstin, phone, email, address,
                   state_name, state_code, upi_id, upi_payee_name, bank_details, invoice_footer, updated_at)
                VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (id) DO UPDATE SET
                  company_name = EXCLUDED.company_name,
                  tagline = EXCLUDED.tagline,
                  gstin = EXCLUDED.gstin,
                  phone = EXCLUDED.phone,
                  email = EXCLUDED.email,
                  address = EXCLUDED.address,
                  state_name = EXCLUDED.state_name,
                  state_code = EXCLUDED.state_code,
                  upi_id = EXCLUDED.upi_id,
                  upi_payee_name = EXCLUDED.upi_payee_name,
                  bank_details = EXCLUDED.bank_details,
                  invoice_footer = EXCLUDED.invoice_footer,
                  updated_at = NOW()
                RETURNING company_name, tagline, gstin, phone, email, address,
                          state_name, state_code, upi_id, upi_payee_name, bank_details, invoice_footer
                """,
                (rs, i) -> new BusinessSettingsDto(
                        rs.getString("company_name"),
                        rs.getString("tagline"),
                        rs.getString("gstin"),
                        rs.getString("phone"),
                        rs.getString("email"),
                        rs.getString("address"),
                        rs.getString("state_name"),
                        rs.getString("state_code"),
                        rs.getString("upi_id"),
                        rs.getString("upi_payee_name"),
                        rs.getString("bank_details"),
                        rs.getString("invoice_footer")),
                req.companyName().trim(),
                blankToNull(req.tagline()),
                blankToNull(req.gstin()),
                blankToNull(req.phone()),
                blankToNull(req.email()),
                blankToNull(req.address()),
                blankToNull(req.stateName()),
                blankToNull(req.stateCode()),
                blankToNull(req.upiId()),
                blankToNull(req.upiPayeeName()),
                blankToNull(req.bankDetails()),
                blankToNull(req.invoiceFooter()));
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
                rs.getString("category"),
                rs.getString("brand"),
                rs.getString("barcode"),
                rs.getBigDecimal("gst_rate"),
                rs.getBigDecimal("cost_price"),
                rs.getBigDecimal("selling_price"),
                rs.getInt("stock_qty"),
                rs.getInt("reorder_level"));
    }

    private static String csv(String value) {
        if (value == null) return "";
        String escaped = value.replace("\"", "\"\"");
        if (escaped.contains(",") || escaped.contains("\"") || escaped.contains("\n")) {
            return "\"" + escaped + "\"";
        }
        return escaped;
    }

    private static String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }

    private static String defaultUnit(String value) {
        return (value == null || value.isBlank()) ? "unit" : value.trim();
    }
}
