package com.routewise.route.service;

import com.routewise.common.exception.ApiException;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationSuggestionDto;
import com.routewise.route.provider.GeoapifyGeocodingProvider;
import com.routewise.route.provider.InMemoryTtlCache;
import com.routewise.route.provider.IndiaGeoBounds;
import com.routewise.route.provider.NominatimGeocodingProvider;
import com.routewise.route.provider.OverpassPoiProvider;
import com.routewise.route.provider.PhotonGeocodingProvider;
import com.routewise.route.provider.ProviderRoutingException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Coordinates India-restricted, Karnataka-prioritized geocoding with caching and safe fallback.
 * Chain: Geoapify (when configured) -> OpenStreetMap Nominatim -> Photon.
 * When a query names a place or point of interest and the geocoder returns few matches,
 * Overpass adds named OpenStreetMap features (streets, shops, hospitals, colleges, markets).
 */
@Service
public class LocationSearchService {

    private static final Logger log = LoggerFactory.getLogger(LocationSearchService.class);

    private static final Pattern POI_QUERY = Pattern.compile(
            "(?i)\\b(hospital|college|school|university|market|bus\\s*stand|railway|station|temple|mosque|church|hotel|bank|atm|mall|shop|store|street|road|nagar|layout|colony|circle|park|ground|landmark|lodge|restaurant)\\b"
    );

    private final GeoapifyGeocodingProvider primaryProvider;
    private final NominatimGeocodingProvider nominatimProvider;
    private final OverpassPoiProvider overpassProvider;
    private final PhotonGeocodingProvider fallbackProvider;
    private final InMemoryTtlCache<List<LocationSuggestionDto>> autocompleteCache;
    private final InMemoryTtlCache<LocationSuggestionDto> reverseCache;

    public LocationSearchService(
            GeoapifyGeocodingProvider primaryProvider,
            NominatimGeocodingProvider nominatimProvider,
            OverpassPoiProvider overpassProvider,
            PhotonGeocodingProvider fallbackProvider,
            AppProperties appProperties
    ) {
        this.primaryProvider = primaryProvider;
        this.nominatimProvider = nominatimProvider;
        this.overpassProvider = overpassProvider;
        this.fallbackProvider = fallbackProvider;
        long ttl = appProperties.providers() != null && appProperties.providers().cacheTtlSeconds() > 0
                ? appProperties.providers().cacheTtlSeconds()
                : 900L;
        this.autocompleteCache = new InMemoryTtlCache<>(500, ttl);
        this.reverseCache = new InMemoryTtlCache<>(300, ttl);
    }

    public boolean isNominatimAvailable() {
        return nominatimProvider.isAvailable();
    }

    public boolean isGeoapifyAvailable() {
        return primaryProvider.isAvailable();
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
        if (results.size() < boundedLimit) {
            List<LocationSuggestionDto> poiResults = searchPointsOfInterest(query, boundedLimit);
            if (!poiResults.isEmpty()) {
                results = mergeResults(results, poiResults, boundedLimit);
            }
        }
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
                List<LocationSuggestionDto> primaryResults = primaryProvider.autocomplete(query, limit);
                if (!primaryResults.isEmpty()) {
                    return primaryResults;
                }
            } catch (ProviderRoutingException ex) {
                log.warn("Primary geocoding failed ({}), trying Nominatim: {}", ex.getCode(), ex.getMessage());
            }
        }
        if (nominatimProvider.isAvailable()) {
            try {
                List<LocationSuggestionDto> nominatimResults = nominatimProvider.autocomplete(query, limit);
                if (!nominatimResults.isEmpty()) {
                    return nominatimResults;
                }
            } catch (ProviderRoutingException ex) {
                log.warn("Nominatim geocoding failed ({}), trying Photon fallback: {}", ex.getCode(), ex.getMessage());
            }
        }
        return fallbackProvider.autocomplete(query, limit);
    }

    private List<LocationSuggestionDto> searchPointsOfInterest(String query, int limit) {
        if (!overpassProvider.isAvailable()) {
            return List.of();
        }
        boolean looksLikePoi = POI_QUERY.matcher(query).find() || query.trim().contains(" ");
        if (!looksLikePoi) {
            return List.of();
        }
        try {
            return overpassProvider.search(query, limit);
        } catch (RuntimeException ex) {
            log.debug("Overpass enrichment skipped: {}", ex.getMessage());
            return List.of();
        }
    }

    private static List<LocationSuggestionDto> mergeResults(
            List<LocationSuggestionDto> base,
            List<LocationSuggestionDto> extra,
            int limit
    ) {
        List<LocationSuggestionDto> merged = new ArrayList<>(base);
        Set<String> seen = new LinkedHashSet<>();
        for (LocationSuggestionDto item : base) {
            seen.add(dedupeKey(item));
        }
        for (LocationSuggestionDto item : extra) {
            if (seen.add(dedupeKey(item))) {
                merged.add(item);
            }
        }
        merged.sort((a, b) -> Boolean.compare(b.inKarnataka(), a.inKarnataka()));
        return merged.stream().limit(limit).toList();
    }

    private static String dedupeKey(LocationSuggestionDto item) {
        return (item.label() + "|" + Math.round(item.latitude() * 1000.0)
                + "|" + Math.round(item.longitude() * 1000.0)).toLowerCase(Locale.ROOT);
    }

    private Optional<LocationSuggestionDto> fetchReverseWithFallback(double latitude, double longitude) {
        if (primaryProvider.isAvailable()) {
            try {
                Optional<LocationSuggestionDto> primaryResult =
                        primaryProvider.reverseGeocode(latitude, longitude);
                if (primaryResult.isPresent()) {
                    return primaryResult;
                }
            } catch (ProviderRoutingException ex) {
                log.warn("Primary reverse geocoding failed ({}), trying Nominatim: {}", ex.getCode(), ex.getMessage());
            }
        }
        if (nominatimProvider.isAvailable()) {
            try {
                Optional<LocationSuggestionDto> nominatimResult =
                        nominatimProvider.reverseGeocode(latitude, longitude);
                if (nominatimResult.isPresent()) {
                    return nominatimResult;
                }
            } catch (ProviderRoutingException ex) {
                log.warn("Nominatim reverse geocoding failed ({}), trying Photon fallback: {}", ex.getCode(), ex.getMessage());
            }
        }
        return fallbackProvider.reverseGeocode(latitude, longitude);
    }
}
