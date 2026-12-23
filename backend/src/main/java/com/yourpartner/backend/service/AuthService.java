package com.yourpartner.backend.service;

import com.yourpartner.backend.dto.AuthDtos.AuthResponse;
import com.yourpartner.backend.dto.AuthDtos.MeResponse;
import com.yourpartner.backend.dto.AuthDtos.ProfileDto;
import com.yourpartner.backend.dto.AuthDtos.RouteDto;
import com.yourpartner.backend.exception.ApiException;
import com.yourpartner.backend.security.AuthPrincipal;
import com.yourpartner.backend.security.JwtService;
import io.jsonwebtoken.JwtException;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(JdbcTemplate jdbc, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public AuthResponse login(String rawEmail, String password) {
        String email = rawEmail.trim().toLowerCase();

        record CredentialRow(UUID userId, String email, String passwordHash, ProfileDto profile) {
        }

        CredentialRow row;
        try {
            row = jdbc.queryForObject(
                    """
                    SELECT c.user_id, c.email, c.password_hash,
                           p.full_name, p.phone, p.role::text AS role, p.is_active
                    FROM public.auth_credentials c
                    JOIN public.profiles p ON p.id = c.user_id
                    WHERE LOWER(c.email) = ?
                    """,
                    (rs, i) -> new CredentialRow(
                            rs.getObject("user_id", UUID.class),
                            rs.getString("email"),
                            rs.getString("password_hash"),
                            new ProfileDto(
                                    rs.getObject("user_id", UUID.class),
                                    rs.getString("full_name"),
                                    rs.getString("phone"),
                                    rs.getString("role"),
                                    rs.getBoolean("is_active"))),
                    email);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        if (row == null || !passwordEncoder.matches(password, row.passwordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        if (!row.profile().isActive()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN, "Your account is disabled. Contact the admin.");
        }

        List<RouteDto> routes = fetchRoutesForProfile(row.profile());
        String accessToken =
                jwtService.generateAccessToken(row.userId(), row.email(), row.profile().role());
        String refreshToken =
                jwtService.generateRefreshToken(row.userId(), row.email(), row.profile().role());

        return new AuthResponse(
                accessToken,
                refreshToken,
                jwtService.getAccessExpirationSeconds(),
                row.profile(),
                routes);
    }

    public AuthResponse refresh(String refreshToken) {
        AuthPrincipal principal;
        try {
            principal = jwtService.parseToken(refreshToken, "refresh");
        } catch (JwtException | IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token");
        }

        ProfileDto profile = fetchActiveProfile(principal.userId());
        List<RouteDto> routes = fetchRoutesForProfile(profile);

        String newAccess =
                jwtService.generateAccessToken(profile.id(), principal.email(), profile.role());
        String newRefresh =
                jwtService.generateRefreshToken(profile.id(), principal.email(), profile.role());

        return new AuthResponse(
                newAccess, newRefresh, jwtService.getAccessExpirationSeconds(), profile, routes);
    }

    public MeResponse me(UUID userId) {
        ProfileDto profile = fetchActiveProfile(userId);
        List<RouteDto> routes = fetchRoutesForProfile(profile);
        return new MeResponse(profile, routes);
    }

    public MeResponse updateProfile(UUID userId, String fullName, String phone) {
        String cleanPhone = (phone == null || phone.isBlank()) ? null : phone.trim();
        int updated = jdbc.update(
                "UPDATE public.profiles SET full_name = ?, phone = ? WHERE id = ?",
                fullName.trim(), cleanPhone, userId);
        if (updated == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Profile not found");
        }
        return me(userId);
    }

    public void changePassword(UUID userId, String currentPassword, String newPassword) {
        String storedHash;
        try {
            storedHash = jdbc.queryForObject(
                    "SELECT password_hash FROM public.auth_credentials WHERE user_id = ?",
                    String.class,
                    userId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Credentials not found");
        }

        if (storedHash == null || !passwordEncoder.matches(currentPassword, storedHash)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Current password is incorrect");
        }

        String nextHash = passwordEncoder.encode(newPassword);
        jdbc.update(
                "UPDATE public.auth_credentials SET password_hash = ? WHERE user_id = ?",
                nextHash, userId);
    }

    public void registerPushToken(UUID userId, String token, String platform) {
        String cleanPlatform = (platform == null || platform.isBlank()) ? "android" : platform.trim().toLowerCase();
        jdbc.update(
                """
                INSERT INTO public.push_tokens (user_id, expo_push_token, platform, updated_at)
                VALUES (?, ?, ?, NOW())
                ON CONFLICT (expo_push_token) DO UPDATE SET
                  user_id = EXCLUDED.user_id,
                  platform = EXCLUDED.platform,
                  updated_at = NOW()
                """,
                userId, token.trim(), cleanPlatform);
    }

    public ProfileDto fetchActiveProfile(UUID userId) {
        ProfileDto profile;
        try {
            profile = jdbc.queryForObject(
                    """
                    SELECT id, full_name, phone, role::text AS role, is_active
                    FROM public.profiles
                    WHERE id = ?
                    """,
                    (rs, i) -> new ProfileDto(
                            rs.getObject("id", UUID.class),
                            rs.getString("full_name"),
                            rs.getString("phone"),
                            rs.getString("role"),
                            rs.getBoolean("is_active")),
                    userId);
        } catch (EmptyResultDataAccessException ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Profile not found");
        }

        if (profile == null || !profile.isActive()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN, "Your account is disabled. Contact the admin.");
        }
        return profile;
    }

    public List<RouteDto> fetchRoutesForProfile(ProfileDto profile) {
        String baseSelect =
                """
                SELECT id, route_code, name, assigned_order_boy, assigned_delivery_boy
                FROM public.routes
                """;

        if ("order_boy".equals(profile.role())) {
            return jdbc.query(
                    baseSelect + " WHERE assigned_order_boy = ? ORDER BY route_code ASC",
                    this::mapRoute,
                    profile.id());
        }
        if ("delivery_boy".equals(profile.role())) {
            return jdbc.query(
                    baseSelect + " WHERE assigned_delivery_boy = ? ORDER BY route_code ASC",
                    this::mapRoute,
                    profile.id());
        }
        return jdbc.query(baseSelect + " ORDER BY route_code ASC", this::mapRoute);
    }

    private RouteDto mapRoute(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        return new RouteDto(
                rs.getObject("id", UUID.class),
                rs.getString("route_code"),
                rs.getString("name"),
                rs.getObject("assigned_order_boy", UUID.class),
                rs.getObject("assigned_delivery_boy", UUID.class));
    }
}
