package com.routewise.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Strongly typed application configuration properties for RouteWise.
 */
@ConfigurationProperties(prefix = "routewise")
public record AppProperties(
        String version,
        Cors cors,
        Database database,
        Security security
) {
    public record Cors(List<String> allowedOrigins) {
    }

    public record Database(String host, String port, String name, String username) {
    }

    public record Security(
            String jwtSecret,
            long jwtExpirationMs,
            String cookieName,
            boolean cookieSecure
    ) {
    }
}
