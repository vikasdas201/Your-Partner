package com.yourpartner.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record LoginRequest(
            @NotBlank(message = "Email is required") @Email(message = "Invalid email") String email,
            @NotBlank(message = "Password is required") String password) {
    }

    public record RefreshRequest(
            @NotBlank(message = "Refresh token is required")
            @JsonProperty("refresh_token") String refreshToken) {
    }

    public record ProfileDto(
            UUID id,
            @JsonProperty("full_name") String fullName,
            String phone,
            String role,
            @JsonProperty("is_active") boolean isActive) {
    }

    public record RouteDto(
            UUID id,
            @JsonProperty("route_code") String routeCode,
            String name,
            @JsonProperty("assigned_order_boy") UUID assignedOrderBoy,
            @JsonProperty("assigned_delivery_boy") UUID assignedDeliveryBoy) {
    }

    public record AuthResponse(
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("refresh_token") String refreshToken,
            @JsonProperty("expires_in") long expiresIn,
            ProfileDto profile,
            List<RouteDto> routes) {
    }

    public record MeResponse(
            ProfileDto profile,
            List<RouteDto> routes) {
    }

    public record UpdateProfileRequest(
            @NotBlank(message = "Full name is required")
            @JsonProperty("full_name") String fullName,
            String phone) {
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required")
            @JsonProperty("current_password") String currentPassword,
            @NotBlank(message = "New password is required")
            @jakarta.validation.constraints.Size(min = 6, message = "New password must be at least 6 characters")
            @JsonProperty("new_password") String newPassword) {
    }

    public record PushTokenRequest(
            @NotBlank(message = "expo_push_token is required")
            @JsonProperty("expo_push_token") String expoPushToken,
            String platform) {
    }
}
