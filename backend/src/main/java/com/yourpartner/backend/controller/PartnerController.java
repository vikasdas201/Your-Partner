package com.yourpartner.backend.controller;

import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BillDetailDto;
import com.yourpartner.backend.dto.PartnerDtos.BillResultDto;
import com.yourpartner.backend.dto.PartnerDtos.BillSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.BusinessSettingsDto;
import com.yourpartner.backend.dto.PartnerDtos.CancelBillRequest;
import com.yourpartner.backend.dto.PartnerDtos.CollectStoreDuesRequest;
import com.yourpartner.backend.dto.PartnerDtos.CollectStoreDuesResultDto;
import com.yourpartner.backend.dto.PartnerDtos.CreateBillRequest;
import com.yourpartner.backend.dto.PartnerDtos.CreateExpenseRequest;
import com.yourpartner.backend.dto.PartnerDtos.CreateStoreRequest;
import com.yourpartner.backend.dto.PartnerDtos.FieldExpenseDto;
import com.yourpartner.backend.dto.PartnerDtos.InventoryDto;
import com.yourpartner.backend.dto.PartnerDtos.LastOrderDto;
import com.yourpartner.backend.dto.PartnerDtos.RecordPaymentRequest;
import com.yourpartner.backend.dto.PartnerDtos.ReturnItemRequest;
import com.yourpartner.backend.dto.PartnerDtos.SettlementSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.StoreDto;
import com.yourpartner.backend.dto.PartnerDtos.StoreLedgerDto;
import com.yourpartner.backend.dto.PartnerDtos.SubmitPodRequest;
import com.yourpartner.backend.dto.PartnerDtos.UpdateBillStatusRequest;
import com.yourpartner.backend.dto.PartnerDtos.UpdateStoreAddressRequest;
import com.yourpartner.backend.dto.PartnerDtos.UpdateStoreRequest;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.service.PartnerService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class PartnerController {

    private final PartnerService partnerService;

    public PartnerController(PartnerService partnerService) {
        this.partnerService = partnerService;
    }

    @GetMapping("/settings/business")
    public BusinessSettingsDto getBusinessSettings() {
        return partnerService.getBusinessSettings();
    }

    @GetMapping("/routes")
    public List<RouteDto> getRoutes(@AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.getRoutes(principal);
    }

    @GetMapping("/routes/{routeId}/stores")
    public List<StoreDto> getStoresByRoute(@PathVariable UUID routeId) {
        return partnerService.getStoresByRoute(routeId);
    }

    @PostMapping("/stores")
    @ResponseStatus(HttpStatus.CREATED)
    public StoreDto createStore(@Valid @RequestBody CreateStoreRequest request) {
        return partnerService.createStore(request);
    }

    @PatchMapping("/stores/{storeId}")
    public StoreDto updateStore(
            @PathVariable UUID storeId,
            @Valid @RequestBody UpdateStoreRequest request) {
        return partnerService.updateStore(storeId, request);
    }

    @PutMapping("/stores/{storeId}/address")
    public StoreDto updateStoreAddress(
            @PathVariable UUID storeId,
            @Valid @RequestBody UpdateStoreAddressRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.updateStoreAddress(storeId, request, principal.userId());
    }

    @GetMapping("/stores/{storeId}/ledger")
    public StoreLedgerDto getStoreLedger(@PathVariable UUID storeId) {
        return partnerService.getStoreLedger(storeId);
    }

    @PostMapping("/stores/{storeId}/collect")
    public CollectStoreDuesResultDto collectStoreDues(
            @PathVariable UUID storeId,
            @Valid @RequestBody CollectStoreDuesRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.collectStoreDues(storeId, request, principal.userId());
    }

    @GetMapping("/stores/{storeId}/last-order")
    public LastOrderDto getLastOrder(@PathVariable UUID storeId) {
        return partnerService.getLastOrderForStore(storeId);
    }

    @GetMapping("/inventory")
    public List<InventoryDto> getInventory() {
        return partnerService.getInventory();
    }

    @GetMapping("/routes/{routeId}/bills")
    public List<BillSummaryDto> getBillsByRoute(@PathVariable UUID routeId) {
        return partnerService.getBillsByRoute(routeId);
    }

    @PostMapping("/bills")
    @ResponseStatus(HttpStatus.CREATED)
    public BillResultDto createBill(
            @Valid @RequestBody CreateBillRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.createBillAndDeductStock(request, principal.userId());
    }

    @GetMapping("/bills/{billId}")
    public BillDetailDto getBillDetail(@PathVariable UUID billId) {
        return partnerService.getBillDetail(billId);
    }

    @PatchMapping("/bills/{billId}/status")
    public BillDetailDto updateBillStatus(
            @PathVariable UUID billId,
            @Valid @RequestBody UpdateBillStatusRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.updateBillStatus(billId, request, principal.userId());
    }

    @PostMapping("/bills/{billId}/cancel")
    public BillDetailDto cancelBill(
            @PathVariable UUID billId,
            @Valid @RequestBody CancelBillRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.cancelBill(billId, request, principal.userId());
    }

    @PostMapping("/bills/{billId}/pod")
    public BillDetailDto submitPod(
            @PathVariable UUID billId,
            @Valid @RequestBody SubmitPodRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.submitPod(billId, request, principal.userId());
    }

    @PostMapping("/bills/{billId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public BillDetailDto recordPayment(
            @PathVariable UUID billId,
            @Valid @RequestBody RecordPaymentRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.recordPayment(billId, request, principal.userId());
    }

    @PostMapping("/bills/{billId}/returns")
    public BillDetailDto recordReturn(
            @PathVariable UUID billId,
            @Valid @RequestBody ReturnItemRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.recordReturn(billId, request, principal.userId());
    }

    @GetMapping("/delivery/expenses")
    public List<FieldExpenseDto> listTodayExpenses(@AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.listTodayExpenses(principal.userId());
    }

    @PostMapping("/delivery/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    public FieldExpenseDto createExpense(
            @Valid @RequestBody CreateExpenseRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.createExpense(principal.userId(), request);
    }

    @GetMapping("/delivery/settlement")
    public SettlementSummaryDto getDailySettlement(@AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.getDailySettlement(principal.userId());
    }
}
