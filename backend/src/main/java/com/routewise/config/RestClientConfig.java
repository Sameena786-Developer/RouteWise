package com.routewise.config;

import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Configures outbound HTTP clients with bounded timeouts and explicit application identification.
 */
@Configuration
public class RestClientConfig {

    public static final String USER_AGENT = "RouteWise/0.1 (Multi-Destination Route Optimizer)";

    @Bean
    public RestClient providerRestClient(AppProperties appProperties) {
        AppProperties.Providers providers = appProperties.providers();
        int connectTimeoutMs = providers != null && providers.connectTimeoutMs() > 0
                ? providers.connectTimeoutMs()
                : 4000;
        int readTimeoutMs = providers != null && providers.readTimeoutMs() > 0
                ? providers.readTimeoutMs()
                : 8000;

        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));

        return RestClient.builder()
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", USER_AGENT)
                .defaultHeader("Accept", "application/json")
                .build();
    }
}
