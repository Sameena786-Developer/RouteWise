package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationSuggestionDto;
import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Keyless development/demo fallback geocoding adapter backed by Komoot Photon (OpenStreetMap).
 * Strictly filters responses to India and prioritizes Karnataka locations.
 */
@Component
public class PhotonGeocodingProvider implements GeocodingProvider {

    private static final String PROVIDER_NAME = "photon-fallback";
    private static final String INDIA_BBOX = String.format(
            "%.1f,%.1f,%.1f,%.1f",
            IndiaGeoBounds.INDIA_MIN_LON,
            IndiaGeoBounds.INDIA_MIN_LAT,
            IndiaGeoBounds.INDIA_MAX_LON,
            IndiaGeoBounds.INDIA_MAX_LAT
    );

    private final RestClient restClient;
    private final AppProperties appProperties;

    public PhotonGeocodingProvider(RestClient providerRestClient, AppProperties appProperties) {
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

    @Override
    public List<LocationSuggestionDto> autocomplete(String query, int limit) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/api")
                .queryParam("q", query)
                .queryParam("lat", IndiaGeoBounds.KARNATAKA_CENTER_LAT)
                .queryParam("lon", IndiaGeoBounds.KARNATAKA_CENTER_LON)
                .queryParam("zoom", 7)
                .queryParam("location_bias_scale", 0.35)
                .queryParam("bbox", INDIA_BBOX)
                .queryParam("limit", Math.min(Math.max(limit * 3, limit), 18))
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseFeatures(root, limit);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public Optional<LocationSuggestionDto> reverseGeocode(double latitude, double longitude) {
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/reverse")
                .queryParam("lat", latitude)
                .queryParam("lon", longitude)
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseFeatures(root, 1).stream().findFirst();
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    List<LocationSuggestionDto> parseFeatures(JsonNode root, int limit) {
        if (root == null || !root.path("features").isArray()) {
            return List.of();
        }
        List<LocationSuggestionDto> results = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();

        for (JsonNode feature : root.path("features")) {
            JsonNode props = feature.path("properties");
            String countryCode = props.path("countrycode").asText("");
            String country = props.path("country").asText("");
            if (!IndiaGeoBounds.isIndiaCountryCode(countryCode) && !"India".equalsIgnoreCase(country.trim())) {
                continue;
            }

            JsonNode coords = feature.path("geometry").path("coordinates");
            if (!coords.isArray() || coords.size() < 2) {
                continue;
            }
            double lon = coords.get(0).asDouble(Double.NaN);
            double lat = coords.get(1).asDouble(Double.NaN);
            if (Double.isNaN(lat) || Double.isNaN(lon) || !IndiaGeoBounds.isWithinIndia(lat, lon)) {
                continue;
            }

            String name = props.path("name").asText("").trim();
            String city = ProviderHttpSupport.firstNonBlank(
                    props.path("city").asText(""),
                    props.path("town").asText(""),
                    props.path("village").asText(""),
                    props.path("locality").asText("")
            );
            String district = ProviderHttpSupport.firstNonBlank(
                    props.path("district").asText(""),
                    props.path("county").asText("")
            );
            String state = props.path("state").asText("").trim();
            String label = ProviderHttpSupport.firstNonBlank(name, city, district, state);
            String formatted = buildFormattedAddress(name, city, district, state);
            String placeId = "photon:" + props.path("osm_type").asText("N") + ":" + props.path("osm_id").asText("0");

            String dedupeKey = (formatted + "|" + Math.round(lat * 1000.0) + "|" + Math.round(lon * 1000.0))
                    .toLowerCase();
            if (!seen.add(dedupeKey)) {
                continue;
            }

            results.add(new LocationSuggestionDto(
                    placeId,
                    label,
                    formatted,
                    city,
                    district,
                    state,
                    "IN",
                    lat,
                    lon,
                    IndiaGeoBounds.isLikelyKarnataka(state, lat, lon),
                    PROVIDER_NAME,
                    true
            ));
        }

        return ProviderHttpSupport.sortKarnatakaFirst(results, limit);
    }

    private static String buildFormattedAddress(String name, String city, String district, String state) {
        Set<String> parts = new LinkedHashSet<>();
        if (!name.isBlank()) parts.add(name);
        if (!city.isBlank()) parts.add(city);
        if (!district.isBlank()) parts.add(district);
        if (!state.isBlank()) parts.add(state);
        parts.add("India");
        return String.join(", ", parts);
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null ? appProperties.providers().photonBaseUrl() : null;
        return configured != null && !configured.isBlank() ? configured : "https://photon.komoot.io";
    }
}
