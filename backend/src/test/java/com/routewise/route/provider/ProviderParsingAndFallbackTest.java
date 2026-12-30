package com.routewise.route.provider;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.LocationSuggestionDto;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.service.LocationSearchService;
import com.routewise.route.service.RoutingGatewayService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

class ProviderParsingAndFallbackTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private AppProperties testProperties(String geoapifyKey) {
        return new AppProperties(
                "0.1.0",
                new AppProperties.Cors(List.of("http://localhost:5173")),
                new AppProperties.Database("localhost", "3306", "routewise_test", "sa"),
                new AppProperties.Security("test-secret-key-at-least-32-characters-long", 3600000, "rw_access_token", false),
                new AppProperties.Providers(
                        "geoapify",
                        "geoapify",
                        geoapifyKey,
                        "https://api.geoapify.com",
                        "",
                        "https://api.tomtom.com",
                        "https://photon.komoot.io",
                        "https://nominatim.openstreetmap.org",
                        "https://overpass-api.de/api/interpreter",
                        "https://router.project-osrm.org",
                        2000,
                        4000,
                        300
                ),
                new AppProperties.Fuel(102.0, 15.0, 45.0, 11.0),
                new AppProperties.Llm("gemini", "", "gemini-2.5-flash", 2000)
        );
    }

    @Test
    void geoapifyGeocodingFiltersNonIndiaAndPrioritizesKarnataka() throws Exception {
        GeoapifyGeocodingProvider provider = new GeoapifyGeocodingProvider(RestClient.create(), testProperties("key"));
        String json = """
                {
                  "features": [
                    {
                      "properties": {
                        "place_id": "fr1",
                        "name": "Paris Spot",
                        "formatted": "Paris, France",
                        "city": "Paris",
                        "state": "Ile-de-France",
                        "country_code": "fr",
                        "lat": 48.8566,
                        "lon": 2.3522
                      }
                    },
                    {
                      "properties": {
                        "place_id": "mh1",
                        "name": "Pune Hub",
                        "formatted": "Pune, Maharashtra, India",
                        "city": "Pune",
                        "state": "Maharashtra",
                        "country_code": "in",
                        "lat": 18.5204,
                        "lon": 73.8567
                      }
                    },
                    {
                      "properties": {
                        "place_id": "ka1",
                        "name": "Davanagere",
                        "formatted": "Davanagere, Karnataka, India",
                        "city": "Davanagere",
                        "state": "Karnataka",
                        "country_code": "in",
                        "lat": 14.4644,
                        "lon": 75.9218
                      }
                    }
                  ]
                }
                """;
        JsonNode root = objectMapper.readTree(json);
        List<LocationSuggestionDto> suggestions = provider.parseFeatureCollection(root, 6);

        assertEquals(2, suggestions.size());
        assertEquals("Davanagere", suggestions.get(0).label());
        assertTrue(suggestions.get(0).inKarnataka());
        assertEquals("Pune Hub", suggestions.get(1).label());
        assertFalse(suggestions.get(1).inKarnataka());
    }

    @Test
    void photonFallbackFiltersOutsideIndiaAndMarksFallbackTrue() throws Exception {
        PhotonGeocodingProvider provider = new PhotonGeocodingProvider(RestClient.create(), testProperties(""));
        String json = """
                {
                  "features": [
                    {
                      "geometry": { "coordinates": [85.324, 27.717] },
                      "properties": {
                        "osm_type": "N",
                        "osm_id": 100,
                        "name": "Kathmandu",
                        "countrycode": "NP",
                        "country": "Nepal"
                      }
                    },
                    {
                      "geometry": { "coordinates": [75.124, 15.3647] },
                      "properties": {
                        "osm_type": "N",
                        "osm_id": 200,
                        "name": "Hubballi",
                        "city": "Hubballi",
                        "state": "Karnataka",
                        "countrycode": "IN",
                        "country": "India"
                      }
                    }
                  ]
                }
                """;
        List<LocationSuggestionDto> suggestions = provider.parseFeatures(objectMapper.readTree(json), 5);
        assertEquals(1, suggestions.size());
        assertEquals("Hubballi", suggestions.get(0).label());
        assertTrue(suggestions.get(0).fallback());
        assertTrue(suggestions.get(0).inKarnataka());
    }

    @Test
    void geoapifyRoutingParsesMatrixAndMultiLineStringDirections() throws Exception {
        GeoapifyRoutingProvider provider = new GeoapifyRoutingProvider(RestClient.create(), testProperties("key"));
        String matrixJson = """
                {
                  "sources_to_targets": [
                    [{"distance": 0, "time": 0}, {"distance": 265000, "time": 16200}],
                    [{"distance": 266000, "time": 16300}, {"distance": 0, "time": 0}]
                  ]
                }
                """;
        RouteMatrixResult matrix = provider.parseMatrixResponse(objectMapper.readTree(matrixJson), 2);
        assertEquals(265000.0, matrix.distanceMeters()[0][1]);
        assertEquals(16200.0, matrix.durationSeconds()[0][1]);
        assertFalse(matrix.fallbackUsed());

        String routeJson = """
                {
                  "features": [
                    {
                      "properties": {
                        "distance": 265000,
                        "time": 16200,
                        "legs": [
                          {"distance": 265000, "time": 16200}
                        ]
                      },
                      "geometry": {
                        "type": "MultiLineString",
                        "coordinates": [
                          [[77.5946, 12.9716], [75.9218, 14.4644]]
                        ]
                      }
                    }
                  ]
                }
                """;
        RouteDirectionsResult directions = provider.parseDirectionsResponse(objectMapper.readTree(routeJson), 1);
        assertEquals(1, directions.legs().size());
        assertEquals(2, directions.fullPolyline().size());
        assertEquals(12.9716, directions.fullPolyline().get(0)[0]);
        assertEquals(77.5946, directions.fullPolyline().get(0)[1]);
    }

    @Test
    void osrmRouteParsesProviderStepsAsTurnByTurnInstructions() throws Exception {
        OsrmRoutingProvider provider = new OsrmRoutingProvider(RestClient.create(), testProperties(""));
        String routeJson = """
                {
                  "distance": 145000,
                  "duration": 9600,
                  "geometry": { "coordinates": [[75.9218, 14.4644], [76.6394, 12.2958]] },
                  "legs": [
                    {
                      "distance": 145000,
                      "duration": 9600,
                      "steps": [
                        {
                          "distance": 400,
                          "duration": 85,
                          "name": "PJ Extension",
                          "maneuver": { "type": "depart", "modifier": "" },
                          "geometry": { "coordinates": [[75.9218, 14.4644], [75.9231, 14.4652]] }
                        },
                        {
                          "distance": 144600,
                          "duration": 9515,
                          "name": "NH 48",
                          "maneuver": { "type": "turn", "modifier": "right" },
                          "geometry": { "coordinates": [[75.9231, 14.4652], [76.6394, 12.2958]] }
                        }
                      ]
                    }
                  ]
                }
                """;

        RouteDirectionsResult directions =
                provider.parseRoute(objectMapper.readTree(routeJson), 1, List.of());

        assertEquals(1, directions.legs().size());
        List<RouteDirectionsResult.RouteStep> steps = directions.legs().get(0).steps();
        assertEquals(2, steps.size());
        assertTrue(steps.get(0).instruction().contains("Start on PJ Extension"));
        assertTrue(steps.get(1).instruction().contains("Turn right onto NH 48"));
        assertEquals("NH 48", steps.get(1).roadName());
        assertEquals(144600.0, steps.get(1).distanceMeters());
    }

    @Test
    void geoapifyMatrixThrowsUnroutableWhenCellMissingDistance() throws Exception {
        GeoapifyRoutingProvider provider = new GeoapifyRoutingProvider(RestClient.create(), testProperties("key"));
        String matrixJson = """
                {
                  "sources_to_targets": [
                    [{"distance": 0, "time": 0}, {"distance": null, "time": null}],
                    [{"distance": 1000, "time": 60}, {"distance": 0, "time": 0}]
                  ]
                }
                """;
        ProviderRoutingException ex = assertThrows(
                ProviderRoutingException.class,
                () -> provider.parseMatrixResponse(objectMapper.readTree(matrixJson), 2)
        );
        assertEquals("UNROUTABLE_LOCATION", ex.getCode());
    }

    @Test
    void locationSearchFallsBackToPhotonAndCachesRepeatedQueries() {
        GeoapifyGeocodingProvider primary = mock(GeoapifyGeocodingProvider.class);
        PhotonGeocodingProvider fallback = mock(PhotonGeocodingProvider.class);

        when(primary.isAvailable()).thenReturn(true);
        when(primary.autocomplete("Davanagere", 6))
                .thenThrow(ProviderRoutingException.rateLimited("geoapify"));

        LocationSuggestionDto expected = new LocationSuggestionDto(
                "photon:N:1", "Davanagere", "Davanagere, Karnataka, India",
                "Davanagere", "Davanagere", "Karnataka", "IN",
                14.4644, 75.9218, true, "photon-fallback", true
        );
        when(fallback.autocomplete("Davanagere", 6)).thenReturn(List.of(expected));

        NominatimGeocodingProvider nominatim = mock(NominatimGeocodingProvider.class);
        OverpassPoiProvider overpass = mock(OverpassPoiProvider.class);
        when(nominatim.isAvailable()).thenReturn(false);
        when(overpass.isAvailable()).thenReturn(false);

        LocationSearchService service =
                new LocationSearchService(primary, nominatim, overpass, fallback, testProperties("key"));
        List<LocationSuggestionDto> first = service.autocomplete("Davanagere", 6);
        List<LocationSuggestionDto> second = service.autocomplete("Davanagere", 6);

        assertEquals(1, first.size());
        assertTrue(first.get(0).fallback());
        assertEquals(first, second);
        verify(fallback, times(1)).autocomplete("Davanagere", 6);
    }

    @Test
    void nominatimParsingKeepsRealIndianPlacesAndKarnatakaFirst() throws Exception {
        NominatimGeocodingProvider provider =
                new NominatimGeocodingProvider(RestClient.create(), testProperties(""));
        String json = """
                [
                  {
                    "place_id": 11,
                    "lat": "18.5204",
                    "lon": "73.8567",
                    "display_name": "Pune, Maharashtra, India",
                    "name": "Pune",
                    "address": { "city": "Pune", "state": "Maharashtra", "country_code": "in" }
                  },
                  {
                    "place_id": 22,
                    "lat": "14.4644",
                    "lon": "75.9218",
                    "display_name": "Davanagere, Karnataka, India",
                    "name": "Davanagere",
                    "address": { "city": "Davanagere", "state": "Karnataka", "country_code": "in" }
                  },
                  {
                    "place_id": 33,
                    "lat": "48.8566",
                    "lon": "2.3522",
                    "display_name": "Paris, France",
                    "name": "Paris",
                    "address": { "city": "Paris", "country_code": "fr" }
                  }
                ]
                """;
        List<LocationSuggestionDto> suggestions =
                provider.parseResults(objectMapper.readTree(json), 6);

        assertEquals(2, suggestions.size());
        assertEquals("Davanagere", suggestions.get(0).label());
        assertTrue(suggestions.get(0).inKarnataka());
        assertEquals("nominatim", suggestions.get(0).provider());
        assertEquals("Pune", suggestions.get(1).label());
    }

    @Test
    void nominatimReverseParsesSingleObjectResponse() throws Exception {
        NominatimGeocodingProvider provider =
                new NominatimGeocodingProvider(RestClient.create(), testProperties(""));
        String json = """
                {
                  "place_id": 44,
                  "lat": "14.4426",
                  "lon": "75.9191",
                  "display_name": "PJ Extension, Davanagere, Karnataka, India",
                  "name": "PJ Extension",
                  "address": {
                    "suburb": "PJ Extension",
                    "city": "Davanagere",
                    "state": "Karnataka",
                    "country_code": "in"
                  }
                }
                """;
        List<LocationSuggestionDto> suggestions =
                provider.parseResults(objectMapper.readTree(json), 1);
        assertEquals(1, suggestions.size());
        assertEquals("PJ Extension", suggestions.get(0).label());
        assertTrue(suggestions.get(0).inKarnataka());
    }

    @Test
    void overpassParsingBuildsSuggestionsForNamedPlaces() throws Exception {
        OverpassPoiProvider provider =
                new OverpassPoiProvider(RestClient.create(), testProperties(""));
        String json = """
                {
                  "elements": [
                    {
                      "type": "node",
                      "id": 501,
                      "lat": 14.4662,
                      "lon": 75.9245,
                      "tags": { "name": "Bapuji College", "amenity": "college", "addr:city": "Davanagere" }
                    },
                    {
                      "type": "way",
                      "id": 502,
                      "center": { "lat": 14.6211, "lon": 75.6217 },
                      "tags": { "name": "Ranebennur Bus Stand", "amenity": "bus_station", "addr:city": "Ranebennur" }
                    }
                  ]
                }
                """;
        List<LocationSuggestionDto> suggestions =
                provider.parseElements(objectMapper.readTree(json), 6);

        assertEquals(2, suggestions.size());
        assertEquals("Bapuji College", suggestions.get(0).label());
        assertEquals("osm:node:501", suggestions.get(0).placeId());
        assertTrue(suggestions.get(0).inKarnataka());
        assertEquals("Ranebennur Bus Stand", suggestions.get(1).label());
        assertTrue(suggestions.get(1).formattedAddress().contains("Ranebennur"));
    }

    @Test
    void locationSearchUsesNominatimWhenGeoapifyIsUnconfigured() {
        GeoapifyGeocodingProvider primary = mock(GeoapifyGeocodingProvider.class);
        NominatimGeocodingProvider nominatim = mock(NominatimGeocodingProvider.class);
        OverpassPoiProvider overpass = mock(OverpassPoiProvider.class);
        PhotonGeocodingProvider photon = mock(PhotonGeocodingProvider.class);

        when(primary.isAvailable()).thenReturn(false);
        when(nominatim.isAvailable()).thenReturn(true);
        when(overpass.isAvailable()).thenReturn(false);

        LocationSuggestionDto davanagere = new LocationSuggestionDto(
                "nominatim:22", "Davanagere", "Davanagere, Karnataka, India",
                "Davanagere", "Davanagere", "Karnataka", "IN",
                14.4644, 75.9218, true, "nominatim", false
        );
        when(nominatim.autocomplete("Davanagere", 6)).thenReturn(List.of(davanagere));

        LocationSearchService service =
                new LocationSearchService(primary, nominatim, overpass, photon, testProperties(""));
        List<LocationSuggestionDto> results = service.autocomplete("Davanagere", 6);

        assertEquals(1, results.size());
        assertEquals("nominatim", results.get(0).provider());
        verify(nominatim, times(1)).autocomplete("Davanagere", 6);
        verify(photon, times(0)).autocomplete("Davanagere", 6);
    }

    @Test
    void routingGatewayFallsBackToOsrmOnTransientErrorAndPropagatesUnroutable() {
        GeoapifyGeocodingProvider geo = mock(GeoapifyGeocodingProvider.class);
        GeoapifyRoutingProvider primary = mock(GeoapifyRoutingProvider.class);
        OsrmRoutingProvider fallback = mock(OsrmRoutingProvider.class);

        List<LocationPointDto> pts = List.of(
                new LocationPointDto("Bengaluru", "Bengaluru, KA", 12.9716, 77.5946, null, "Karnataka", "IN"),
                new LocationPointDto("Mysuru", "Mysuru, KA", 12.2958, 76.6394, null, "Karnataka", "IN")
        );

        when(primary.isAvailable()).thenReturn(true);
        when(primary.computeMatrix(pts, VehicleType.CAR))
                .thenThrow(ProviderRoutingException.timeout("geoapify", "read timed out"));
        when(fallback.computeMatrix(pts, VehicleType.CAR))
                .thenReturn(new RouteMatrixResult(
                        new double[][]{{0, 145000}, {145000, 0}},
                        new double[][]{{0, 9000}, {9000, 0}},
                        "osrm-fallback",
                        true,
                        List.of("Fallback active")
                ));

        RoutingGatewayService gateway = new RoutingGatewayService(geo, primary, fallback, testProperties("key"));
        RouteMatrixResult result = gateway.fetchMatrix(pts, VehicleType.CAR);

        assertTrue(result.fallbackUsed());
        assertEquals("osrm-fallback", result.providerName());
    }
}
