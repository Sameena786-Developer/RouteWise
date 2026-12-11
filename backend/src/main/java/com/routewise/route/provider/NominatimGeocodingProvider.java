package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationSuggestionDto;
import java.net.URI;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * OpenStreetMap Nominatim geocoding adapter.
 * India-restricted, biased toward the Davanagere/Ranebennur/Haveri belt and Karnataka.
 * Respects the public usage policy with an identifying User-Agent, a 1 request/second
 * throttle, and response caching in {@code LocationSearchService}.
 */
@Component
public class NominatimGeocodingProvider implements GeocodingProvider {

    private static final String PROVIDER_NAME = "nominatim";
    private static final long MIN_INTERVAL_MS = 1100L;

    /** Davanagere / Ranebennur / Harihar / Honnali / Byadgi / Hirekerur / Harapanahalli belt. */
    private static final String REGION_VIEWBOX = String.format(
            "%.3f,%.3f,%.3f,%.3f",
            IndiaGeoBounds.KARNATAKA_MIN_LON,
            IndiaGeoBounds.KARNATAKA_MAX_LAT,
            IndiaGeoBounds.KARNATAKA_MAX_LON,
            IndiaGeoBounds.KARNATAKA_MIN_LAT
    );

    private final RestClient restClient;
    private final AppProperties appProperties;
    private final AtomicLong lastRequestAt = new AtomicLong(0L);

    public NominatimGeocodingProvider(RestClient providerRestClient, AppProperties appProperties) {
        this.restClient = providerRestClient;
        this.appProperties = appProperties;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isAvailable() {
        return !baseUrl().isBlank();
    }

    private record ScoredSuggestion(
            LocationSuggestionDto dto,
            boolean exactNameMatch,
            int localityRank,
            int placeRank,
            double importance
    ) {
    }

    /** Prefer a usable city, town, road or landmark over an administrative boundary centroid. */
    private static int localityRank(JsonNode item) {
        String addresstype = item.path("addresstype").asText("").toLowerCase(Locale.ROOT);
        return switch (addresstype) {
            case "city", "town", "village", "hamlet", "suburb", "neighbourhood", "quarter",
                 "road", "amenity", "shop", "building", "house", "locality" -> 0;
            case "administrative", "boundary", "state", "state_district", "district",
                 "county", "region", "postcode" -> 2;
            default -> 1;
        };
    }

    @Override
    public List<LocationSuggestionDto> autocomplete(String query, int limit) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/search")
                .queryParam("q", query)
                .queryParam("format", "jsonv2")
                .queryParam("addressdetails", 1)
                .queryParam("countrycodes", "in")
                .queryParam("limit", Math.min(Math.max(limit * 2, limit), 16))
                .queryParam("viewbox", REGION_VIEWBOX)
                .queryParam("bounded", 0)
                .queryParam("accept-language", "en")
                .build()
                .encode()
                .toUri();

        throttle();
        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseResults(root, limit, query);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public Optional<LocationSuggestionDto> reverseGeocode(double latitude, double longitude) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/reverse")
                .queryParam("lat", latitude)
                .queryParam("lon", longitude)
                .queryParam("format", "jsonv2")
                .queryParam("addressdetails", 1)
                .queryParam("accept-language", "en")
                .build()
                .encode()
                .toUri();

        throttle();
        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseResults(root, 1).stream().findFirst();
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    List<LocationSuggestionDto> parseResults(JsonNode root, int limit) {
        return parseResults(root, limit, null);
    }

    List<LocationSuggestionDto> parseResults(JsonNode root, int limit, String query) {
        if (root == null || (!root.isArray() && !root.isObject())) {
            return List.of();
        }
        List<ScoredSuggestion> results = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        String normalizedQuery = normalize(query);
        List<JsonNode> items = new ArrayList<>();
        if (root.isArray()) {
            root.forEach(items::add);
        } else {
            items.add(root);
        }

        for (JsonNode item : items) {
            String countryCode = item.path("address").path("country_code").asText("");
            if (!IndiaGeoBounds.isIndiaCountryCode(countryCode)) {
                continue;
            }

            double lat = item.hasNonNull("lat") ? item.path("lat").asDouble(Double.NaN) : Double.NaN;
            double lon = item.hasNonNull("lon") ? item.path("lon").asDouble(Double.NaN) : Double.NaN;
            if (Double.isNaN(lat) || Double.isNaN(lon) || !IndiaGeoBounds.isWithinIndia(lat, lon)) {
                continue;
            }

            JsonNode address = item.path("address");
            String city = ProviderHttpSupport.firstNonBlank(
                    address.path("city").asText(""),
                    address.path("town").asText(""),
                    address.path("village").asText(""),
                    address.path("hamlet").asText(""),
                    address.path("suburb").asText(""),
                    address.path("municipality").asText(""),
                    address.path("locality").asText("")
            );
            String district = ProviderHttpSupport.firstNonBlank(
                    address.path("state_district").asText(""),
                    address.path("county").asText("")
            );
            String state = address.path("state").asText("").trim();
            String displayName = item.path("display_name").asText("").trim();
            String label = ProviderHttpSupport.firstNonBlank(
                    item.path("name").asText(""),
                    address.path("road").asText(""),
                    address.path("suburb").asText(""),
                    city,
                    displayName
            );
            String placeId = "nominatim:" + item.path("place_id").asText("0");

            String dedupeKey = (label + "|" + Math.round(lat * 1000.0) + "|" + Math.round(lon * 1000.0))
                    .toLowerCase();
            if (!seen.add(dedupeKey)) {
                continue;
            }

            LocationSuggestionDto dto = new LocationSuggestionDto(
                    placeId,
                    label,
                    displayName,
                    city,
                    district,
                    state,
                    "IN",
                    lat,
                    lon,
                    IndiaGeoBounds.isLikelyKarnataka(state, lat, lon),
                    PROVIDER_NAME,
                    false
            );
            boolean exactNameMatch = !normalizedQuery.isEmpty()
                    && (normalizedQuery.equals(normalize(label)) || normalizedQuery.equals(normalize(city)));
            results.add(new ScoredSuggestion(
                    dto,
                    exactNameMatch,
                    localityRank(item),
                    item.path("place_rank").asInt(30),
                    item.path("importance").asDouble(0.0)
            ));
        }

        return results.stream()
                .sorted(Comparator
                        .comparing((ScoredSuggestion s) -> s.dto().inKarnataka()).reversed()
                        .thenComparing(s -> !s.exactNameMatch())
                        .thenComparingInt(ScoredSuggestion::localityRank)
                        .thenComparingInt(ScoredSuggestion::placeRank)
                        .thenComparing(Comparator.comparingDouble(ScoredSuggestion::importance).reversed()))
                .limit(limit)
                .map(ScoredSuggestion::dto)
                .toList();
    }

    static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private void throttle() {
        long now = System.currentTimeMillis();
        while (true) {
            long last = lastRequestAt.get();
            if (now - last >= MIN_INTERVAL_MS) {
                if (lastRequestAt.compareAndSet(last, now)) {
                    return;
                }
            } else {
                try {
                    Thread.sleep(Math.max(20L, MIN_INTERVAL_MS - (now - last)));
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    return;
                }
                now = System.currentTimeMillis();
            }
        }
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null
                ? appProperties.providers().nominatimBaseUrl()
                : null;
        return configured != null && !configured.isBlank()
                ? configured
                : "https://nominatim.openstreetmap.org";
    }
}
