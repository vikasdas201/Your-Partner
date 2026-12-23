package com.yourpartner.backend.controller;

import com.yourpartner.backend.dto.AdminDtos;
import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BusinessSettingsDto;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.service.AdminService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService admin;

    public AdminController(AdminService admin) {
        this.admin = admin;
    }

    @GetMapping("/overview")
    public AdminDtos.AdminOverviewDto overview() {
        return admin.getOverview();
    }

    @GetMapping("/reports")
    public AdminDtos.AdminReportsDto reports() {
        return admin.getReports();
    }

    @GetMapping("/reports/export")
    public ResponseEntity<String> exportCsv(@RequestParam(defaultValue = "monthly") String type) {
        String csv = admin.exportReportsCsv(type);
        String filename = "your-partner-" + type.replaceAll("[^a-zA-Z0-9_-]", "") + "-report.csv";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/inventory")
    public List<AdminDtos.AdminInventoryItemDto> inventory() {
        return admin.listInventory();
    }

    @GetMapping("/inventory/reorder")
    public List<AdminDtos.ReorderItemDto> reorder() {
        return admin.listReorderItems();
    }

    @GetMapping("/inventory/{id}/transactions")
    public List<AdminDtos.StockTransactionDto> transactions(@PathVariable UUID id) {
        return admin.listStockTransactions(id);
    }

    @PostMapping("/inventory")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminDtos.AdminInventoryItemDto addItem(
            @Valid @RequestBody AdminDtos.SaveInventoryRequest body,
            @AuthenticationPrincipal AuthPrincipal user) {
        return admin.createInventory(body, user.userId());
    }

    @PutMapping("/inventory/{id}")
    public AdminDtos.AdminInventoryItemDto editItem(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.SaveInventoryRequest body,
            @AuthenticationPrincipal AuthPrincipal user) {
        return admin.updateInventory(id, body, user.userId());
    }

    @PostMapping("/purchases/ocr-parse")
    public AdminDtos.OcrParseResultDto parseOcr(@RequestBody AdminDtos.OcrParseRequest body) {
        return admin.parsePurchaseOcr(body);
    }

    @PostMapping("/purchases")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminDtos.PurchaseResultDto purchase(
            @Valid @RequestBody AdminDtos.CreatePurchaseRequest body,
            @AuthenticationPrincipal AuthPrincipal user) {
        return admin.recordPurchase(body, user.userId());
    }

    @GetMapping("/staff")
    public List<AdminDtos.StaffMemberDto> staff() {
        return admin.listStaff();
    }

    @PostMapping("/staff")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminDtos.StaffMemberDto createStaff(@Valid @RequestBody AdminDtos.CreateStaffRequest body) {
        return admin.createStaff(body);
    }

    @PatchMapping("/staff/{id}")
    public AdminDtos.StaffMemberDto editStaff(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.UpdateStaffRequest body) {
        return admin.updateStaff(id, body);
    }

    @PostMapping("/staff/{id}/reset-password")
    public Map<String, Object> resetPassword(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.ResetPasswordRequest body) {
        admin.resetStaffPassword(id, body);
        return Map.of("status", "ok", "message", "Password reset successfully");
    }

    @PostMapping("/routes")
    @ResponseStatus(HttpStatus.CREATED)
    public RouteDto addRoute(@Valid @RequestBody AdminDtos.CreateRouteRequest body) {
        return admin.createRoute(body);
    }

    @PatchMapping("/routes/{id}")
    public RouteDto editRoute(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.AssignRouteRequest body) {
        return admin.assignRoute(id, body);
    }

    @GetMapping("/handovers")
    public List<AdminDtos.HandoverWorkerRowDto> handovers(
            @RequestParam(required = false) String date) {
        return admin.listHandovers(date);
    }

    @PostMapping("/handovers/confirm")
    public AdminDtos.HandoverWorkerRowDto confirmHandover(
            @Valid @RequestBody AdminDtos.ConfirmHandoverRequest body,
            @AuthenticationPrincipal AuthPrincipal user) {
        return admin.confirmHandover(body, user.userId());
    }

    @PutMapping("/settings/business")
    public BusinessSettingsDto saveBusinessSettings(
            @Valid @RequestBody AdminDtos.SaveBusinessSettingsRequest body) {
        return admin.saveBusinessSettings(body);
    }
}
