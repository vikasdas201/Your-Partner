package com.yourpartner.backend.controller;

import com.yourpartner.backend.dto.AdminDtos;
import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.service.AdminService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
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

    @GetMapping("/inventory")
    public List<AdminDtos.AdminInventoryItemDto> inventory() {
        return admin.listInventory();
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

    @PatchMapping("/staff/{id}")
    public AdminDtos.StaffMemberDto editStaff(
            @PathVariable UUID id,
            @Valid @RequestBody AdminDtos.UpdateStaffRequest body) {
        return admin.updateStaff(id, body);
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
}
