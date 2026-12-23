package com.yourpartner.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class PushNotificationService {

    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);
    private static final URI EXPO_PUSH_URI = URI.create("https://exp.host/--/api/v2/push/send");

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public PushNotificationService(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public void notifyUser(UUID userId, String title, String body, Map<String, Object> data) {
        if (userId == null) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                List<String> tokens = jdbc.queryForList(
                        "SELECT expo_push_token FROM public.push_tokens WHERE user_id = ?",
                        String.class,
                        userId);
                sendToTokens(tokens, title, body, data);
            } catch (Exception ex) {
                log.debug("Skipping push notification for user {}: {}", userId, ex.getMessage());
            }
        });
    }

    public void notifyAdmins(String title, String body, Map<String, Object> data) {
        CompletableFuture.runAsync(() -> {
            try {
                List<String> tokens = jdbc.queryForList(
                        """
                        SELECT pt.expo_push_token
                        FROM public.push_tokens pt
                        JOIN public.profiles pr ON pr.id = pt.user_id
                        WHERE pr.role = 'admin'::user_role AND pr.is_active = TRUE
                        """,
                        String.class);
                sendToTokens(tokens, title, body, data);
            } catch (Exception ex) {
                log.debug("Skipping admin push notification: {}", ex.getMessage());
            }
        });
    }

    private void sendToTokens(
            List<String> tokens, String title, String body, Map<String, Object> data) {
        if (tokens == null || tokens.isEmpty()) {
            return;
        }
        List<Map<String, Object>> messages = tokens.stream()
                .filter(t -> t != null && !t.isBlank())
                .map(token -> Map.<String, Object>of(
                        "to", token,
                        "sound", "default",
                        "title", title,
                        "body", body,
                        "data", data == null ? Map.of() : data))
                .toList();

        if (messages.isEmpty()) {
            return;
        }
        try {
            String payload = objectMapper.writeValueAsString(messages);
            HttpRequest request = HttpRequest.newBuilder(EXPO_PUSH_URI)
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 400) {
                log.debug("Expo push API returned {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception ex) {
            log.debug("Failed sending Expo push messages: {}", ex.getMessage());
        }
    }
}
