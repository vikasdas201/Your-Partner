package com.yourpartner.backend.controller;

import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.dto.PartnerDtos.BillResultDto;
import com.yourpartner.backend.dto.PartnerDtos.BillSummaryDto;
import com.yourpartner.backend.dto.PartnerDtos.CreateBillRequest;
import com.yourpartner.backend.dto.PartnerDtos.CreateStoreRequest;
import com.yourpartner.backend.dto.PartnerDtos.InventoryDto;
import com.yourpartner.backend.dto.PartnerDtos.StoreDto;
import com.yourpartner.backend.dto.PartnerDtos.UpdateStoreAddressRequest;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.service.PartnerService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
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

    @PutMapping("/stores/{storeId}/address")
    public StoreDto updateStoreAddress(
            @PathVariable UUID storeId,
            @Valid @RequestBody UpdateStoreAddressRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return partnerService.updateStoreAddress(storeId, request, principal.userId());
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
}
