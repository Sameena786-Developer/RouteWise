package com.routewise.route.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Primary routing adapter backed by Geoapify Route Matrix and Routing APIs.
 */
@Component
public class GeoapifyRoutingProvider implements RoutingProvider {

    private static final String PROVIDER_NAME = "geoapify";
    private static final int MAX_SYNC_MATRIX_ELEMENTS = 1000;

    private final RestClient restClient;
    private final AppProperties appProperties;

    public GeoapifyRoutingProvider(RestClient providerRestClient, AppProperties appProperties) {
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
    public RouteMatrixResult computeMatrix(List<LocationPointDto> locations, VehicleType vehicleType) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Geoapify API key is not configured");
        }
        int n = locations.size();
        if (n * n > MAX_SYNC_MATRIX_ELEMENTS) {
            throw ProviderRoutingException.unroutable(
                    "Location count exceeds synchronous Geoapify matrix limit of " + MAX_SYNC_MATRIX_ELEMENTS + " elements"
            );
        }

        List<Map<String, Object>> coordsPayload = locations.stream()
                .map(loc -> Map.<String, Object>of("location", List.of(loc.longitude(), loc.latitude())))
                .toList();

        Map<String, Object> requestBody = Map.of(
                "mode", vehicleType.getGeoapifyMode(),
                "sources", coordsPayload,
                "targets", coordsPayload
        );

        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/v1/routematrix")
                .queryParam("apiKey", apiKey())
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.post()
                    .uri(uri)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(JsonNode.class);
            return parseMatrixResponse(root, n);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    @Override
    public RouteDirectionsResult computeRoute(List<LocationPointDto> orderedLocations, VehicleType vehicleType) {
        if (!isAvailable()) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Geoapify API key is not configured");
        }
        if (orderedLocations.size() < 2) {
            throw ProviderRoutingException.unroutable("At least two locations are required for routing");
        }

        String waypoints = orderedLocations.stream()
                .map(loc -> loc.latitude() + "," + loc.longitude())
                .collect(Collectors.joining("|"));

        URI uri = UriComponentsBuilder.fromUriString(baseUrl() + "/v1/routing")
                .queryParam("waypoints", waypoints)
                .queryParam("mode", vehicleType.getGeoapifyMode())
                .queryParam("apiKey", apiKey())
                .build()
                .encode()
                .toUri();

        try {
            JsonNode root = restClient.get().uri(uri).retrieve().body(JsonNode.class);
            return parseDirectionsResponse(root, orderedLocations.size() - 1);
        } catch (RuntimeException ex) {
            throw ProviderHttpSupport.mapException(PROVIDER_NAME, ex);
        }
    }

    RouteMatrixResult parseMatrixResponse(JsonNode root, int n) {
        JsonNode matrixNode = root != null ? root.path("sources_to_targets") : null;
        if (matrixNode == null || !matrixNode.isArray() || matrixNode.size() != n) {
            throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Invalid matrix response structure");
        }

        double[][] distances = new double[n][n];
        double[][] durations = new double[n][n];

        for (int i = 0; i < n; i++) {
            JsonNode row = matrixNode.path(i);
            if (!row.isArray() || row.size() != n) {
                throw ProviderRoutingException.unavailable(PROVIDER_NAME, "Incomplete matrix row " + i);
            }
            for (int j = 0; j < n; j++) {
                if (i == j) {
                    distances[i][j] = 0.0;
                    durations[i][j] = 0.0;
                    continue;
                }
                JsonNode cell = row.path(j);
                if (cell.path("distance").isMissingNode() || cell.path("distance").isNull()
                        || cell.path("time").isMissingNode() || cell.path("time").isNull()) {
                    throw ProviderRoutingException.unroutable(
                            "No drivable/walkable road connection found between stop index " + i + " and " + j
                    );
                }
                distances[i][j] = cell.path("distance").asDouble();
                durations[i][j] = cell.path("time").asDouble();
            }
        }
        return new RouteMatrixResult(distances, durations, PROVIDER_NAME, false, List.of());
    }

    RouteDirectionsResult parseDirectionsResponse(JsonNode root, int expectedLegs) {
        JsonNode feature = root != null ? root.path("features").path(0) : null;
        if (feature == null || feature.isMissingNode()) {
            throw ProviderRoutingException.unroutable("Routing provider returned no route geometry");
        }

        JsonNode props = feature.path("properties");
        double totalDistance = props.path("distance").asDouble(0.0);
        double totalDuration = props.path("time").asDouble(0.0);

        JsonNode geometry = feature.path("geometry");
        String geomType = geometry.path("type").asText("");
        JsonNode coordsNode = geometry.path("coordinates");

        List<List<double[]>> legPolylines = new ArrayList<>();
        if ("MultiLineString".equalsIgnoreCase(geomType) && coordsNode.isArray()) {
            for (JsonNode lineNode : coordsNode) {
                legPolylines.add(extractLatLonList(lineNode));
            }
        } else if ("LineString".equalsIgnoreCase(geomType) && coordsNode.isArray()) {
            legPolylines.add(extractLatLonList(coordsNode));
        }

        List<RouteDirectionsResult.LegGeometry> legs = new ArrayList<>();
        JsonNode legsNode = props.path("legs");
        if (legsNode.isArray()) {
            for (int i = 0; i < legsNode.size(); i++) {
                JsonNode leg = legsNode.path(i);
                List<double[]> legCoords = i < legPolylines.size() ? legPolylines.get(i) : List.of();
                List<RouteDirectionsResult.RouteStep> steps = new ArrayList<>();
                for (JsonNode step : leg.path("steps")) {
                    String instruction = step.path("instruction").path("text").asText("");
                    if (instruction.isBlank()) {
                        instruction = step.path("instruction").path("instruction").asText("");
                    }
                    if (instruction.isBlank()) {
                        instruction = step.path("instruction").asText("");
                    }
                    String name = step.path("name").asText("");
                    steps.add(new RouteDirectionsResult.RouteStep(
                            instruction,
                            name,
                            step.path("type").asText(""),
                            step.path("distance").asDouble(0.0),
                            step.path("time").asDouble(0.0)
                    ));
                }
                legs.add(new RouteDirectionsResult.LegGeometry(
                        leg.path("distance").asDouble(0.0),
                        leg.path("time").asDouble(0.0),
                        legCoords,
                        steps
                ));
            }
        }

        if (legs.size() != expectedLegs) {
            throw ProviderRoutingException.unavailable(
                    PROVIDER_NAME,
                    "Expected " + expectedLegs + " route legs but received " + legs.size()
            );
        }

        List<double[]> fullPolyline = new ArrayList<>();
        for (List<double[]> line : legPolylines) {
            for (double[] pt : line) {
                if (fullPolyline.isEmpty()
                        || fullPolyline.get(fullPolyline.size() - 1)[0] != pt[0]
                        || fullPolyline.get(fullPolyline.size() - 1)[1] != pt[1]) {
                    fullPolyline.add(pt);
                }
            }
        }

        return new RouteDirectionsResult(
                totalDistance,
                totalDuration,
                legs,
                fullPolyline,
                PROVIDER_NAME,
                false,
                List.of()
        );
    }

    private static List<double[]> extractLatLonList(JsonNode lineNode) {
        List<double[]> points = new ArrayList<>();
        if (!lineNode.isArray()) {
            return points;
        }
        for (JsonNode pair : lineNode) {
            if (pair.isArray() && pair.size() >= 2) {
                double lon = pair.get(0).asDouble();
                double lat = pair.get(1).asDouble();
                points.add(new double[]{lat, lon});
            }
        }
        return points;
    }

    private String baseUrl() {
        String configured = appProperties.providers() != null ? appProperties.providers().geoapifyBaseUrl() : null;
        return configured != null && !configured.isBlank() ? configured : "https://api.geoapify.com";
    }

    private String apiKey() {
        return appProperties.providers() != null ? appProperties.providers().geoapifyApiKey() : null;
    }
}
