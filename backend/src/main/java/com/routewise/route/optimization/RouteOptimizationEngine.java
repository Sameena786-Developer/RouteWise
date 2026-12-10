package com.routewise.route.optimization;

import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.OptimizationPriority;
import com.routewise.route.dto.RouteOptimizeResponse;
import com.routewise.route.dto.ShortestPathAlgorithm;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.provider.RouteMatrixResult;
import java.util.List;
import java.util.stream.IntStream;
import org.springframework.stereotype.Component;

/**
 * Deterministic multi-destination optimization engine combining objective weighting,
 * exact Held-Karp (<= 12 destinations), asymmetric Nearest-Neighbour + 2-opt (> 12),
 * and Dijkstra / A* waypoint-graph shortest-path diagnostics.
 */
@Component
public class RouteOptimizationEngine {

    public record OptimizationResult(
            List<Integer> optimizedDestinationIndices,
            String orderAlgorithm,
            boolean exactOptimal,
            String orderAlgorithmNote,
            String balancedObjectiveNote,
            RouteOptimizeResponse.ShortestPathDiagnostics shortestPathDiagnostics,
            double optimizedMatrixDistanceMeters,
            double optimizedMatrixDurationSeconds,
            double baselineDistanceMeters,
            double baselineDurationSeconds
    ) {
    }

    private final CostMatrixBuilder costMatrixBuilder;
    private final HeldKarpOptimizer heldKarpOptimizer;
    private final NearestNeighbourTwoOptOptimizer heuristicOptimizer;
    private final DijkstraShortestPathSolver dijkstraSolver;
    private final AStarShortestPathSolver aStarSolver;

    public RouteOptimizationEngine(
            CostMatrixBuilder costMatrixBuilder,
            HeldKarpOptimizer heldKarpOptimizer,
            NearestNeighbourTwoOptOptimizer heuristicOptimizer,
            DijkstraShortestPathSolver dijkstraSolver,
            AStarShortestPathSolver aStarSolver
    ) {
        this.costMatrixBuilder = costMatrixBuilder;
        this.heldKarpOptimizer = heldKarpOptimizer;
        this.heuristicOptimizer = heuristicOptimizer;
        this.dijkstraSolver = dijkstraSolver;
        this.aStarSolver = aStarSolver;
    }

    public OptimizationResult optimize(
            List<LocationPointDto> allLocations,
            RouteMatrixResult matrix,
            VehicleType vehicleType,
            OptimizationPriority priority,
            ShortestPathAlgorithm shortestPathAlgorithm,
            boolean roundTrip,
            FuelEstimator.ResolvedAssumptions fuelAssumptions
    ) {
        int k = allLocations.size() - 1;
        CostMatrixBuilder.ObjectiveGraphBundle bundle =
                costMatrixBuilder.build(allLocations, matrix, vehicleType, priority, fuelAssumptions);

        List<Integer> optimizedIndices;
        String orderAlgorithm;
        boolean exactOptimal;
        String orderNote;

        if (k <= HeldKarpOptimizer.MAX_EXACT_DESTINATIONS) {
            optimizedIndices = heldKarpOptimizer.optimize(bundle.weights(), roundTrip);
            orderAlgorithm = "EXACT_HELD_KARP";
            exactOptimal = true;
            orderNote = "Exact globally optimal visiting sequence computed via Held-Karp dynamic programming (<= "
                    + HeldKarpOptimizer.MAX_EXACT_DESTINATIONS + " destinations) over provider matrix costs.";
        } else {
            optimizedIndices = heuristicOptimizer.optimize(bundle.weights(), roundTrip);
            orderAlgorithm = "HEURISTIC_NN_2OPT";
            exactOptimal = false;
            orderNote = "Heuristic visiting sequence computed via Nearest-Neighbour + asymmetric 2-opt (> "
                    + HeldKarpOptimizer.MAX_EXACT_DESTINATIONS + " destinations); reduces backtracking but is not proven globally optimal.";
        }

        List<Integer> baselineIndices = IntStream.range(0, k).boxed().toList();
        double[] optTotals = sumMatrixMetrics(optimizedIndices, matrix, roundTrip);
        double[] baseTotals = sumMatrixMetrics(baselineIndices, matrix, roundTrip);

        RouteOptimizeResponse.ShortestPathDiagnostics spDiagnostics =
                runShortestPathComparison(bundle, shortestPathAlgorithm, optimizedIndices);

        return new OptimizationResult(
                optimizedIndices,
                orderAlgorithm,
                exactOptimal,
                orderNote,
                bundle.balancedObjectiveNote(),
                spDiagnostics,
                optTotals[0],
                optTotals[1],
                baseTotals[0],
                baseTotals[1]
        );
    }

    private RouteOptimizeResponse.ShortestPathDiagnostics runShortestPathComparison(
            CostMatrixBuilder.ObjectiveGraphBundle bundle,
            ShortestPathAlgorithm requestedAlgorithm,
            List<Integer> optimizedIndices
    ) {
        int targetNode = optimizedIndices.isEmpty() ? 0 : optimizedIndices.get(optimizedIndices.size() - 1) + 1;
        ShortestPathResult dijkstraResult =
                dijkstraSolver.findShortestPath(bundle.graph(), 0, targetNode, null);
        ShortestPathResult aStarResult =
                aStarSolver.findShortestPath(bundle.graph(), 0, targetNode, bundle.admissibleHeuristic());

        ShortestPathAlgorithm selected = requestedAlgorithm != null ? requestedAlgorithm : ShortestPathAlgorithm.AUTO;
        String selectedLabel = switch (selected) {
            case DIJKSTRA -> "DIJKSTRA";
            case A_STAR -> "A_STAR";
            case AUTO -> aStarResult.nodesExplored() <= dijkstraResult.nodesExplored() ? "A_STAR" : "DIJKSTRA";
        };

        return new RouteOptimizeResponse.ShortestPathDiagnostics(
                selectedLabel,
                bundle.graph().nodeCount(),
                bundle.graph().edgeCount(),
                dijkstraResult.nodesExplored(),
                aStarResult.nodesExplored(),
                Math.max(1L, dijkstraResult.elapsedNanos() / 1_000L),
                Math.max(1L, aStarResult.elapsedNanos() / 1_000L),
                "Evaluated on the weighted waypoint graph (origin to final stop) using non-negative priority costs and an admissible Haversine lower-bound heuristic for A*; street-level road geometry comes from the routing provider."
        );
    }

    private static double[] sumMatrixMetrics(
            List<Integer> destinationOrder,
            RouteMatrixResult matrix,
            boolean roundTrip
    ) {
        if (destinationOrder.isEmpty()) {
            return new double[]{0.0, 0.0};
        }
        double dist = 0.0;
        double dur = 0.0;
        int prevMatrixIdx = 0;
        for (int destIdx : destinationOrder) {
            int nextMatrixIdx = destIdx + 1;
            dist += matrix.distanceMeters()[prevMatrixIdx][nextMatrixIdx];
            dur += matrix.durationSeconds()[prevMatrixIdx][nextMatrixIdx];
            prevMatrixIdx = nextMatrixIdx;
        }
        if (roundTrip) {
            dist += matrix.distanceMeters()[prevMatrixIdx][0];
            dur += matrix.durationSeconds()[prevMatrixIdx][0];
        }
        return new double[]{dist, dur};
    }
}
