package com.routewise.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * Strongly typed application configuration properties for RouteWise.
 */
@ConfigurationProperties(prefix = "routewise")
public record AppProperties(
        String version,
        Cors cors,
        Database database,
        Security security,
        Providers providers,
        Fuel fuel,
        Llm llm
) {
    @ConstructorBinding
    public AppProperties {
    }

    public AppProperties(String version, Cors cors, Database database, Security security) {
        this(version, cors, database, security, null, null, null);
    }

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

    public record Providers(
            String geocodingProvider,
            String routingProvider,
            String geoapifyApiKey,
            String geoapifyBaseUrl,
            String tomtomApiKey,
            String tomtomBaseUrl,
            String photonBaseUrl,
            String nominatimBaseUrl,
            String overpassBaseUrl,
            String osrmBaseUrl,
            int connectTimeoutMs,
            int readTimeoutMs,
            long cacheTtlSeconds
    ) {
    }

    public record Fuel(
            double defaultPriceInrPerLiter,
            double carKmPerLiter,
            double motorcycleKmPerLiter,
            double vanKmPerLiter
    ) {
    }

    public record Llm(
            String provider,
            String geminiApiKey,
            String geminiModel,
            int timeoutMs
    ) {
    }
}
