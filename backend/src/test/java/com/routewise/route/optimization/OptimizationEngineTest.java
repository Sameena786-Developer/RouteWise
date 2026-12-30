package com.routewise.route.optimization;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.routewise.config.AppProperties;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.OptimizationPriority;
import com.routewise.route.dto.ShortestPathAlgorithm;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.provider.GeoapifyGeocodingProvider;
import com.routewise.route.provider.GeoapifyRoutingProvider;
import com.routewise.route.provider.OsrmRoutingProvider;
import com.routewise.route.provider.RouteMatrixResult;
import com.routewise.route.service.RoutingGatewayService;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

class OptimizationEngineTest {

    private final HeldKarpOptimizer heldKarp = new HeldKarpOptimizer();
    private final NearestNeighbourTwoOptOptimizer nn2Opt = new NearestNeighbourTwoOptOptimizer();

    private RouteOptimizationEngine createEngine() {
        AppProperties props = new AppProperties(
                "0.1.0",
                new AppProperties.Cors(List.of("http://localhost:5173")),
                new AppProperties.Database("localhost", "3306", "routewise_test", "sa"),
                new AppProperties.Security("test-secret-key-at-least-32-characters-long", 3600000, "rw_access_token", false),
                new AppProperties.Providers("geoapify", "geoapify", "", "https://api.geoapify.com",
                        "", "https://api.tomtom.com",
                        "https://photon.komoot.io", "https://nominatim.openstreetmap.org",
                        "https://overpass-api.de/api/interpreter",
                        "https://router.project-osrm.org", 2000, 4000, 300),
                new AppProperties.Fuel(102.0, 15.0, 45.0, 11.0),
                new AppProperties.Llm("gemini", "", "gemini-2.5-flash", 2000)
        );
        RoutingGatewayService gateway = new RoutingGatewayService(
                new GeoapifyGeocodingProvider(RestClient.create(), props),
                new GeoapifyRoutingProvider(RestClient.create(), props),
                new OsrmRoutingProvider(RestClient.create(), props),
                props
        );
        FuelEstimator fuelEstimator = new FuelEstimator(gateway);
        CostMatrixBuilder costMatrixBuilder = new CostMatrixBuilder(fuelEstimator);
        return new RouteOptimizationEngine(
                costMatrixBuilder,
                heldKarp,
                nn2Opt,
                new DijkstraShortestPathSolver(),
                new AStarShortestPathSolver()
        );
    }

    @Test
    void heldKarpMatchesBruteForceExactOptimumOnAsymmetricOpenAndRoundTripMatrices() {
        // 5 nodes: 0 (origin) + 4 destinations with strongly asymmetric directed costs
        double[][] weights = {
                {0, 10, 50, 40, 25},
                {45, 0, 12, 60, 30},
                {35, 55, 0, 14, 48},
                {20, 42, 52, 0, 11},
                {8, 18, 44, 58, 0}
        };

        List<Integer> openOrder = heldKarp.optimize(weights, false);
        List<Integer> bruteOpen = bruteForceBest(weights, false);
        assertEquals(
                sequenceCost(bruteOpen, weights, false),
                sequenceCost(openOrder, weights, false),
                1e-9
        );

        List<Integer> roundOrder = heldKarp.optimize(weights, true);
        List<Integer> bruteRound = bruteForceBest(weights, true);
        assertEquals(
                sequenceCost(bruteRound, weights, true),
                sequenceCost(roundOrder, weights, true),
                1e-9
        );
    }

    @Test
    void twoOptImprovesAsymmetricPathWithoutSymmetryBug() {
        // Construct an asymmetric 5-destination case where NN picks a greedy trap:
        // 0 -> 1(1), 1 -> 2(10), 2 -> 3(10), 3 -> 4(10), 4 -> 5(10) = 41
        // Better order: 0 -> 2(3) -> 1(3) -> 3(3) -> 4(3) -> 5(3) = 15, while reverse 1->2 is 50!
        double[][] weights = {
                {0, 1, 3, 25, 30, 35},
                {40, 0, 50, 3, 40, 40},
                {40, 3, 0, 50, 40, 40},
                {40, 40, 50, 0, 3, 40},
                {40, 40, 40, 50, 0, 3},
                {40, 40, 40, 40, 50, 0}
        };

        int[] nnOnly = nn2Opt.nearestNeighbourInitialOrder(weights, 5);
        double nnCost = NearestNeighbourTwoOptOptimizer.computeSequenceCost(nnOnly, weights, false);
        List<Integer> improved = nn2Opt.optimize(weights, false);
        double improvedCost = sequenceCost(improved, weights, false);

        assertTrue(improvedCost < nnCost);
        assertEquals(15.0, improvedCost, 1e-6);
    }

    @Test
    void switchesToHeuristicForMoreThanTwelveDestinations() {
        int totalNodes = 15; // 1 origin + 14 destinations
        List<LocationPointDto> locations = new ArrayList<>();
        for (int i = 0; i < totalNodes; i++) {
            locations.add(new LocationPointDto(
                    "Stop " + i, "Stop " + i + ", Karnataka, India",
                    12.5 + i * 0.2, 75.5 + (i % 4) * 0.3, null, "Karnataka", "IN"
            ));
        }
        double[][] dist = new double[totalNodes][totalNodes];
        double[][] dur = new double[totalNodes][totalNodes];
        for (int i = 0; i < totalNodes; i++) {
            for (int j = 0; j < totalNodes; j++) {
                if (i != j) {
                    dist[i][j] = Math.abs(i - j) * 10_000.0 + (i > j ? 2500.0 : 0.0);
                    dur[i][j] = dist[i][j] / 12.0;
                }
            }
        }
        RouteMatrixResult matrix = new RouteMatrixResult(dist, dur, "geoapify", false, List.of());
        RouteOptimizationEngine engine = createEngine();
        FuelEstimator.ResolvedAssumptions fuel = new FuelEstimator.ResolvedAssumptions(true, 15.0, 102.0, "test");

        RouteOptimizationEngine.OptimizationResult result = engine.optimize(
                locations, matrix, VehicleType.CAR, OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO, false, fuel
        );

        assertEquals("HEURISTIC_NN_2OPT", result.orderAlgorithm());
        assertFalse(result.exactOptimal());
        assertEquals(14, result.optimizedDestinationIndices().size());
    }

    @Test
    void differentPrioritiesChangeOrderWhenTimeAndDistanceConflict() {
        // 0 (Origin), 1 (Stop A), 2 (Stop B)
        // Order 0->1->2 has distance 20km + 20km = 40km, duration 1800s + 1800s = 3600s
        // Order 0->2->1 has distance 12km + 15km = 27km (shorter!), duration 3000s + 2400s = 5400s (slower!)
        List<LocationPointDto> locations = List.of(
                new LocationPointDto("Origin", "Bengaluru", 12.9716, 77.5946, null, "Karnataka", "IN"),
                new LocationPointDto("Stop A", "Tumakuru", 13.3379, 77.1173, null, "Karnataka", "IN"),
                new LocationPointDto("Stop B", "Magadi", 12.9570, 77.2260, null, "Karnataka", "IN")
        );
        double[][] dist = {
                {0, 20_000, 12_000},
                {20_000, 0, 20_000},
                {12_000, 15_000, 0}
        };
        double[][] dur = {
                {0, 1800, 3000},
                {1800, 0, 1800},
                {3000, 2400, 0}
        };
        RouteMatrixResult matrix = new RouteMatrixResult(dist, dur, "geoapify", false, List.of());
        RouteOptimizationEngine engine = createEngine();
        FuelEstimator.ResolvedAssumptions fuel = new FuelEstimator.ResolvedAssumptions(true, 15.0, 102.0, "test");

        var minTime = engine.optimize(locations, matrix, VehicleType.CAR,
                OptimizationPriority.MIN_TIME, ShortestPathAlgorithm.DIJKSTRA, false, fuel);
        var minDist = engine.optimize(locations, matrix, VehicleType.CAR,
                OptimizationPriority.MIN_DISTANCE, ShortestPathAlgorithm.A_STAR, false, fuel);
        var minFuel = engine.optimize(locations, matrix, VehicleType.CAR,
                OptimizationPriority.MIN_FUEL, ShortestPathAlgorithm.AUTO, false, fuel);
        var minCost = engine.optimize(locations, matrix, VehicleType.CAR,
                OptimizationPriority.MIN_COST, ShortestPathAlgorithm.AUTO, false, fuel);
        var balanced = engine.optimize(locations, matrix, VehicleType.CAR,
                OptimizationPriority.BALANCED, ShortestPathAlgorithm.AUTO, false, fuel);

        assertEquals(List.of(0, 1), minTime.optimizedDestinationIndices());
        assertEquals(List.of(1, 0), minDist.optimizedDestinationIndices());
        assertEquals(minDist.optimizedDestinationIndices(), minFuel.optimizedDestinationIndices());
        assertEquals(minDist.optimizedDestinationIndices(), minCost.optimizedDestinationIndices());
        assertEquals("EXACT_HELD_KARP", balanced.orderAlgorithm());
        assertTrue(balanced.exactOptimal());
    }

    @Test
    void walkingModeProducesNullFuelAndCost() {
        FuelEstimator fuelEstimator = new FuelEstimator(null);
        FuelEstimator.ResolvedAssumptions walking = fuelEstimator.resolveAssumptions(VehicleType.WALKING, 15.0, 102.0);

        assertFalse(walking.applicable());
        assertNull(walking.efficiencyKmPerLiter());
        assertNull(walking.fuelPriceInrPerLiter());
        assertNull(fuelEstimator.estimateFuelLiters(5000.0, walking));
        assertNull(fuelEstimator.estimateCostInr(1.5, walking));
    }

    @Test
    void fuelAndCostFollowDistanceEfficiencyAndPrice() {
        FuelEstimator fuelEstimator = new FuelEstimator(null);
        FuelEstimator.ResolvedAssumptions car = new FuelEstimator.ResolvedAssumptions(true, 15.0, 102.0, "test");

        // 76.4 km at 15 km/L = 5.0933 L; at 102 INR/L = 519.52 INR.
        assertEquals(5.0933333, fuelEstimator.estimateFuelLiters(76_400.0, car), 1e-6);
        assertEquals(519.52, fuelEstimator.estimateCostInr(5.0933333, car), 0.01);

        // Bad assumptions must not leak NaN or Infinity into the response.
        FuelEstimator.ResolvedAssumptions zeroEfficiency =
                new FuelEstimator.ResolvedAssumptions(true, 0.0, 102.0, "bad");
        assertNull(fuelEstimator.estimateFuelLiters(10_000.0, zeroEfficiency));
        assertNull(fuelEstimator.estimateCostInr(Double.NaN, car));
    }

    private static List<Integer> bruteForceBest(double[][] weights, boolean roundTrip) {
        int k = weights.length - 1;
        List<Integer> items = new ArrayList<>();
        for (int i = 0; i < k; i++) items.add(i);
        List<Integer> best = new ArrayList<>(items);
        double[] bestCost = {Double.POSITIVE_INFINITY};
        permute(items, 0, weights, roundTrip, best, bestCost);
        return best;
    }

    private static void permute(
            List<Integer> arr, int idx, double[][] weights, boolean roundTrip,
            List<Integer> best, double[] bestCost
    ) {
        if (idx == arr.size()) {
            double c = sequenceCost(arr, weights, roundTrip);
            if (c < bestCost[0]) {
                bestCost[0] = c;
                best.clear();
                best.addAll(arr);
            }
            return;
        }
        for (int i = idx; i < arr.size(); i++) {
            java.util.Collections.swap(arr, idx, i);
            permute(arr, idx + 1, weights, roundTrip, best, bestCost);
            java.util.Collections.swap(arr, idx, i);
        }
    }

    private static double sequenceCost(List<Integer> order, double[][] weights, boolean roundTrip) {
        int[] arr = order.stream().mapToInt(Integer::intValue).toArray();
        return NearestNeighbourTwoOptOptimizer.computeSequenceCost(arr, weights, roundTrip);
    }
}
