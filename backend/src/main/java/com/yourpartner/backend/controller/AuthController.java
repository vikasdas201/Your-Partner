package com.yourpartner.backend.controller;

import com.yourpartner.backend.dto.AuthDtos.AuthResponse;
import com.yourpartner.backend.dto.AuthDtos.ChangePasswordRequest;
import com.yourpartner.backend.dto.AuthDtos.LoginRequest;
import com.yourpartner.backend.dto.AuthDtos.MeResponse;
import com.yourpartner.backend.dto.AuthDtos.PushTokenRequest;
import com.yourpartner.backend.dto.AuthDtos.RefreshRequest;
import com.yourpartner.backend.dto.AuthDtos.UpdateProfileRequest;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.service.AuthService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request.email(), request.password());
    }

    @PostMapping("/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.refreshToken());
    }

    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal AuthPrincipal principal) {
        return authService.me(principal.userId());
    }

    @PatchMapping("/me")
    public MeResponse updateMe(
            @Valid @RequestBody UpdateProfileRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        return authService.updateProfile(principal.userId(), request.fullName(), request.phone());
    }

    @PostMapping("/change-password")
    public Map<String, Object> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        authService.changePassword(
                principal.userId(), request.currentPassword(), request.newPassword());
        return Map.of("status", "ok", "message", "Password updated successfully");
    }

    @PostMapping("/push-token")
    public Map<String, Object> registerPushToken(
            @Valid @RequestBody PushTokenRequest request,
            @AuthenticationPrincipal AuthPrincipal principal) {
        authService.registerPushToken(
                principal.userId(), request.expoPushToken(), request.platform());
        return Map.of("status", "ok");
    }
}
