package com.routewise.route.service;

import com.routewise.common.exception.ApiException;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationSuggestionDto;
import com.routewise.route.provider.GeoapifyGeocodingProvider;
import com.routewise.route.provider.InMemoryTtlCache;
import com.routewise.route.provider.IndiaGeoBounds;
import com.routewise.route.provider.PhotonGeocodingProvider;
import com.routewise.route.provider.ProviderRoutingException;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Coordinates India-restricted, Karnataka-prioritized geocoding with caching and safe fallback.
 */
@Service
public class LocationSearchService {

    private static final Logger log = LoggerFactory.getLogger(LocationSearchService.class);

    private final GeoapifyGeocodingProvider primaryProvider;
    private final PhotonGeocodingProvider fallbackProvider;
    private final InMemoryTtlCache<List<LocationSuggestionDto>> autocompleteCache;
    private final InMemoryTtlCache<LocationSuggestionDto> reverseCache;

    public LocationSearchService(
            GeoapifyGeocodingProvider primaryProvider,
            PhotonGeocodingProvider fallbackProvider,
            AppProperties appProperties
    ) {
        this.primaryProvider = primaryProvider;
        this.fallbackProvider = fallbackProvider;
        long ttl = appProperties.providers() != null && appProperties.providers().cacheTtlSeconds() > 0
                ? appProperties.providers().cacheTtlSeconds()
                : 900L;
        this.autocompleteCache = new InMemoryTtlCache<>(500, ttl);
        this.reverseCache = new InMemoryTtlCache<>(300, ttl);
    }

    public List<LocationSuggestionDto> autocomplete(String rawQuery, int limit) {
        String query = rawQuery == null ? "" : rawQuery.trim();
        if (query.length() < 2 || query.length() > 120) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "VALIDATION_ERROR",
                    "Search query must be between 2 and 120 characters"
            );
        }
        int boundedLimit = Math.min(Math.max(limit, 1), 8);
        String cacheKey = query.toLowerCase(Locale.ROOT) + "|" + boundedLimit;

        Optional<List<LocationSuggestionDto>> cached = autocompleteCache.get(cacheKey);
        if (cached.isPresent()) {
            return cached.get();
        }

        List<LocationSuggestionDto> results = fetchAutocompleteWithFallback(query, boundedLimit);
        if (!results.isEmpty()) {
            autocompleteCache.put(cacheKey, results);
        }
        return results;
    }

    public LocationSuggestionDto reverseGeocode(double latitude, double longitude) {
        if (!IndiaGeoBounds.isWithinIndia(latitude, longitude)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "VALIDATION_ERROR",
                    "Coordinates must lie within India (latitude 6.0-37.5, longitude 68.0-97.5)"
            );
        }
        String cacheKey = String.format(Locale.ROOT, "%.5f,%.5f", latitude, longitude);
        Optional<LocationSuggestionDto> cached = reverseCache.get(cacheKey);
        if (cached.isPresent()) {
            return cached.get();
        }

        LocationSuggestionDto resolved = fetchReverseWithFallback(latitude, longitude)
                .orElseThrow(() -> ProviderRoutingException.unroutable(
                        "No recognizable Indian address found at those coordinates"
                ));
        reverseCache.put(cacheKey, resolved);
        return resolved;
    }

    private List<LocationSuggestionDto> fetchAutocompleteWithFallback(String query, int limit) {
        if (primaryProvider.isAvailable()) {
            try {
                return primaryProvider.autocomplete(query, limit);
            } catch (ProviderRoutingException ex) {
                log.warn("Primary geocoding failed ({}), trying Photon fallback: {}", ex.getCode(), ex.getMessage());
            }
        }
        return fallbackProvider.autocomplete(query, limit);
    }

    private Optional<LocationSuggestionDto> fetchReverseWithFallback(double latitude, double longitude) {
        if (primaryProvider.isAvailable()) {
            try {
                return primaryProvider.reverseGeocode(latitude, longitude);
            } catch (ProviderRoutingException ex) {
                log.warn("Primary reverse geocoding failed ({}), trying Photon fallback: {}", ex.getCode(), ex.getMessage());
            }
        }
        return fallbackProvider.reverseGeocode(latitude, longitude);
    }
}
