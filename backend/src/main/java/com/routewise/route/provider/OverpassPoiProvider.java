package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationSuggestionDto;
import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * OpenStreetMap Overpass adapter that finds named points of interest
 * (streets, localities, shops, hospitals, colleges, markets, bus stands and landmarks).
 * It only enriches geocoding results and never replaces a missing address with an invented one.
 */
@Component
public class OverpassPoiProvider {

    private static final String PROVIDER_NAME = "overpass";
    private static final long MIN_INTERVAL_MS = 2000L;
    private static final String KARNATAKA_BBOX = String.format(
            Locale.ROOT,
            "%.2f,%.2f,%.2f,%.2f",
            IndiaGeoBounds.KARNATAKA_MIN_LAT,
            IndiaGeoBounds.KARNATAKA_MIN_LON,
            IndiaGeoBounds.KARNATAKA_MAX_LAT,
            IndiaGeoBounds.KARNATAKA_MAX_LON
    );

    private final RestClient restClient;
    private final AppProperties appProperties;
    private final AtomicLong lastRequestAt = new AtomicLong(0L);

    public OverpassPoiProvider(RestClient providerRestClient, AppProperties appProperties) {
        this.restClient = providerRestClient;
        this.appProperties = appProperties;
    }

    public String providerName() {
        return PROVIDER_NAME;
    }

    public boolean isAvailable() {
        return !baseUrl().isBlank();
    }

    /**
     * Searches named OSM elements matching the query inside the Karnataka bounding box.
     */
    public List<LocationSuggestionDto> search(String rawQuery, int limit) {
        String query = rawQuery == null ? "" : rawQuery.trim();
        if (query.length() < 3 || !isAvailable()) {
            return List.of();
        }
        int boundedLimit = Math.min(Math.max(limit, 1), 8);
        String escaped = escape(query);
        String data = "[out:json][timeout:8];nwr[\"name\"~\""
                + escaped
                + "\",i](" + KARNATAKA_BBOX + ");out center " + (boundedLimit * 3) + ";";

        URI uri = UriComponentsBuilder.fromUriString(baseUrl())
                .queryParam("data", data)
                .build()
                .encode()
                .toUri();
        throttle();
        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseElements(root, boundedLimit);
        } catch (RuntimeException ex) {
            return List.of();
        }
    }

    List<LocationSuggestionDto> parseElements(JsonNode root, int limit) {
        if (root == null || !root.path("elements").isArray()) {
            return List.of();
        }
        List<LocationSuggestionDto> results = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();

        for (JsonNode element : root.path("elements")) {
            JsonNode tags = element.path("tags");
            String name = tags.path("name").asText("").trim();
            if (name.isBlank()) {
                continue;
            }
            double lat = element.hasNonNull("lat")
                    ? element.path("lat").asDouble(Double.NaN)
                    : element.path("center").path("lat").asDouble(Double.NaN);
            double lon = element.hasNonNull("lon")
                    ? element.path("lon").asDouble(Double.NaN)
                    : element.path("center").path("lon").asDouble(Double.NaN);
            if (Double.isNaN(lat) || Double.isNaN(lon) || !IndiaGeoBounds.isWithinIndia(lat, lon)) {
                continue;
            }

            String city = ProviderHttpSupport.firstNonBlank(
                    tags.path("addr:city").asText(""),
                    tags.path("addr:town").asText(""),
                    tags.path("addr:village").asText(""),
                    tags.path("addr:suburb").asText("")
            );
            String district = tags.path("addr:district").asText("").trim();
            String state = tags.path("addr:state").asText("").trim();
            String kind = ProviderHttpSupport.firstNonBlank(
                    tags.path("amenity").asText(""),
                    tags.path("shop").asText(""),
                    tags.path("highway").asText(""),
                    tags.path("place").asText(""),
                    tags.path("leisure").asText(""),
                    tags.path("building").asText("")
            );
            String label = kind.isBlank() ? name : name;
            StringBuilder formatted = new StringBuilder(label);
            if (!city.isBlank()) {
                formatted.append(", ").append(city);
            }
            if (!district.isBlank()) {
                formatted.append(", ").append(district);
            }
            if (!state.isBlank()) {
                formatted.append(", ").append(state);
            }
            formatted.append(", India");

            String dedupeKey = (name + "|" + Math.round(lat * 1000.0) + "|" + Math.round(lon * 1000.0))
                    .toLowerCase(Locale.ROOT);
            if (!seen.add(dedupeKey)) {
                continue;
            }

            results.add(new LocationSuggestionDto(
                    "osm:" + element.path("type").asText("node") + ":" + element.path("id").asText("0"),
                    label,
                    formatted.toString(),
                    city,
                    district,
                    state,
                    "IN",
                    lat,
                    lon,
                    IndiaGeoBounds.isLikelyKarnataka(state, lat, lon),
                    PROVIDER_NAME,
                    false
            ));
        }
        return ProviderHttpSupport.sortKarnatakaFirst(results, limit);
    }

    private static String escape(String query) {
        return query
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replaceAll("[\\[\\](){}|;]", " ");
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
                ? appProperties.providers().overpassBaseUrl()
                : null;
        return configured != null && !configured.isBlank()
                ? configured
                : "https://overpass-api.de/api/interpreter";
    }
}
