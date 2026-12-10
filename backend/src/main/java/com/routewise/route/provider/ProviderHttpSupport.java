package com.routewise.route.provider;

import com.routewise.route.dto.LocationSuggestionDto;
import java.net.SocketTimeoutException;
import java.util.Comparator;
import java.util.List;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

/**
 * Shared provider HTTP error translation and Karnataka-first suggestion ordering helpers.
 */
final class ProviderHttpSupport {

    private ProviderHttpSupport() {
    }

    static ProviderRoutingException mapException(String providerName, RuntimeException ex) {
        if (ex instanceof ProviderRoutingException pre) {
            return pre;
        }
        if (ex instanceof HttpClientErrorException.TooManyRequests) {
            return ProviderRoutingException.rateLimited(providerName);
        }
        if (ex instanceof HttpClientErrorException clientEx) {
            return ProviderRoutingException.unavailable(
                    providerName,
                    "HTTP " + clientEx.getStatusCode().value()
            );
        }
        if (ex instanceof HttpServerErrorException serverEx) {
            return ProviderRoutingException.unavailable(
                    providerName,
                    "Upstream HTTP " + serverEx.getStatusCode().value()
            );
        }
        if (ex instanceof ResourceAccessException accessEx) {
            if (hasTimeoutCause(accessEx)) {
                return ProviderRoutingException.timeout(providerName, "connection or read timed out");
            }
            return ProviderRoutingException.unavailable(providerName, "network connection failed");
        }
        return ProviderRoutingException.unavailable(providerName, "unexpected provider response");
    }

    private static boolean hasTimeoutCause(Throwable throwable) {
        Throwable cursor = throwable;
        while (cursor != null) {
            if (cursor instanceof SocketTimeoutException
                    || (cursor.getMessage() != null && cursor.getMessage().toLowerCase().contains("timed out"))) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    static List<LocationSuggestionDto> sortKarnatakaFirst(List<LocationSuggestionDto> items, int limit) {
        return items.stream()
                .sorted(Comparator.comparing(LocationSuggestionDto::inKarnataka).reversed())
                .limit(limit)
                .toList();
    }

    static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (candidate != null && !candidate.isBlank()) {
                return candidate.trim();
            }
        }
        return "";
    }
}
