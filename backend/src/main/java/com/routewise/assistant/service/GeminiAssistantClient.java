package com.routewise.assistant.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.config.RestClientConfig;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

/**
 * Optional backend-only Gemini client for assistant tasks.
 * It is used only for intent labels and answer wording. Trip facts always come from the backend.
 * Any missing key, timeout, HTTP error or bad response returns an empty result so the rule-based path runs.
 */
@Component
public class GeminiAssistantClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiAssistantClient.class);
    private static final String DEFAULT_MODEL = "gemini-2.5-flash";
    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

    private final AppProperties appProperties;
    private final RestClient restClient;

    public GeminiAssistantClient(AppProperties appProperties) {
        this.appProperties = appProperties;
        int timeoutMs = appProperties.llm() != null && appProperties.llm().timeoutMs() > 0
                ? appProperties.llm().timeoutMs()
                : 5000;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(Math.min(timeoutMs, 3000)));
        requestFactory.setReadTimeout(Duration.ofMillis(timeoutMs));
        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", RestClientConfig.USER_AGENT)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    public boolean isAvailable() {
        AppProperties.Llm llm = appProperties.llm();
        if (llm == null || !"gemini".equalsIgnoreCase(llm.provider())) {
            return false;
        }
        String key = llm.geminiApiKey();
        return StringUtils.hasText(key) && !key.trim().startsWith("replace_");
    }

    /**
     * Sends one text prompt to Gemini and returns the first text part.
     * Never throws and never logs the API key.
     */
    public Optional<String> generate(String prompt) {
        if (!isAvailable() || !StringUtils.hasText(prompt)) {
            return Optional.empty();
        }
        AppProperties.Llm llm = appProperties.llm();
        String model = StringUtils.hasText(llm.geminiModel()) ? llm.geminiModel().trim() : DEFAULT_MODEL;
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0.1, "maxOutputTokens", 512)
        );
        try {
            JsonNode response = restClient.post()
                    .uri(BASE_URL + model + ":generateContent")
                    .header("x-goog-api-key", llm.geminiApiKey().trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            if (response == null) {
                return Optional.empty();
            }
            String text = response.path("candidates").path(0).path("content")
                    .path("parts").path(0).path("text").asText("");
            return StringUtils.hasText(text) ? Optional.of(text.trim()) : Optional.empty();
        } catch (RuntimeException ex) {
            log.warn("Gemini assistant call failed ({}); using rule-based answer", ex.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
