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
 * Primary geocoding adapter backed by Geoapify with strict India filtering and Karnataka bias.
 */
@Component
public class GeoapifyGeocodingProvider implements GeocodingProvider {

    private static final String PROVIDER_NAME = "geoapify";
    private static final String KARNATAKA_BIAS = String.format(
            "rect:%.1f,%.1f,%.1f,%.1f|proximity:%.2f,%.2f",
            IndiaGeoBounds.KARNATAKA_MIN_LON,
            IndiaGeoBounds.KARNATAKA_MIN_LAT,
            IndiaGeoBounds.KARNATAKA_MAX_LON,
            IndiaGeoBounds.KARNATAKA_MAX_LAT,
            IndiaGeoBounds.KARNATAKA_CENTER_LON,
            IndiaGeoBounds.KARNATAKA_CENTER_LAT
    );

    private final RestClient restClient;
    private final AppProperties appProperties;

    public GeoapifyGeocodingProvider(RestClient providerRestClient, AppProperties appProperties) {
        this.restClient = providerRestClient;
        this.appProperties = appProperties;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isAvailable() {
        String key = apiKey();
        return key != null && !key.isBlank() && !key.startsWith("replace_");
    }

    @Override
    public List<LocationSuggestionDto> autocomplete(String query, int limit) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Geoapify API key is not configured");
        }
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/v1/geocode/autocomplete")
                .queryParam("text", query)
                .queryParam("filter", "countrycode:in")
                .queryParam("bias", KARNATAKA_BIAS)
                .queryParam("limit", Math.min(Math.max(limit * 2, limit), 12))
                .queryParam("apiKey", apiKey())
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseFeatureCollection(root, limit);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public Optional<LocationSuggestionDto> reverseGeocode(double latitude, double longitude) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Geoapify API key is not configured");
        }
        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/v1/geocode/reverse")
                .queryParam("lat", latitude)
                .queryParam("lon", longitude)
                .queryParam("apiKey", apiKey())
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            List<LocationSuggestionDto> items = parseFeatureCollection(root, 1);
            return items.stream().findFirst();
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    List<LocationSuggestionDto> parseFeatureCollection(JsonNode root, int limit) {
        if (root == null || !root.path("features").isArray()) {
            return List.of();
        }
        List<LocationSuggestionDto> results = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();

        for (JsonNode feature : root.path("features")) {
            JsonNode props = feature.path("properties");
            String countryCode = props.path("country_code").asText("");
            if (!IndiaGeoBounds.isIndiaCountryCode(countryCode)) {
                continue;
            }

            double lat = props.has("lat") ? props.path("lat").asDouble(Double.NaN)
                    : feature.path("geometry").path("coordinates").path(1).asDouble(Double.NaN);
            double lon = props.has("lon") ? props.path("lon").asDouble(Double.NaN)
                    : feature.path("geometry").path("coordinates").path(0).asDouble(Double.NaN);

            if (Double.isNaN(lat) || Double.isNaN(lon) || !IndiaGeoBounds.isWithinIndia(lat, lon)) {
                continue;
            }

            String city = ProviderHttpSupport.firstNonBlank(
                    props.path("city").asText(""),
                    props.path("town").asText(""),
                    props.path("village").asText(""),
                    props.path("suburb").asText("")
            );
            String district = ProviderHttpSupport.firstNonBlank(
                    props.path("state_district").asText(""),
                    props.path("county").asText("")
            );
            String state = props.path("state").asText("").trim();
            String formatted = ProviderHttpSupport.firstNonBlank(
                    props.path("formatted").asText(""),
                    props.path("address_line1").asText(""),
                    city
            );
            String label = ProviderHttpSupport.firstNonBlank(
                    props.path("name").asText(""),
                    props.path("address_line1").asText(""),
                    city,
                    formatted
            );
            String placeId = props.path("place_id").asText("");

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
                    false
            ));
        }
        return ProviderHttpSupport.sortKarnatakaFirst(results, limit);
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null ? appProperties.providers().geoapifyBaseUrl() : null;
        return configured != null && !configured.isBlank() ? configured : "https://api.geoapify.com";
    }

    private String apiKey() {
        return appProperties.providers() != null ? appProperties.providers().geoapifyApiKey() : null;
    }
}
