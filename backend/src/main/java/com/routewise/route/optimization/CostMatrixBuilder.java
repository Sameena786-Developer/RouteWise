package com.routewise.route.optimization;

import com.routewise.route.dto.DeliveryPriority;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.OptimizationPriority;
import com.routewise.route.dto.PriorityMode;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.provider.RouteMatrixResult;
import java.util.ArrayList;
import java.util.List;
import java.util.function.ToDoubleBiFunction;
import org.springframework.stereotype.Component;

/**
 * Translates provider road distance/duration matrices into priority-specific objective matrices
 * and non-negative weighted graphs with provably admissible A* heuristics.
 */
@Component
public class CostMatrixBuilder {

    public record ObjectiveGraphBundle(
            double[][] weights,
            WeightedGraph graph,
            ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> admissibleHeuristic,
            String balancedObjectiveNote
    ) {
    }

    private final FuelEstimator fuelEstimator;

    public CostMatrixBuilder(FuelEstimator fuelEstimator) {
        this.fuelEstimator = fuelEstimator;
    }

    public ObjectiveGraphBundle build(
            List<LocationPointDto> allLocations,
            RouteMatrixResult matrix,
            VehicleType vehicleType,
            OptimizationPriority priority,
            FuelEstimator.ResolvedAssumptions fuelAssumptions,
            List<DeliveryPriority> destinationPriorities,
            PriorityMode priorityMode
    ) {
        int n = allLocations.size();
        int destinationCount = n - 1;
        List<DeliveryPriority> priorities = destinationPriorities == null
                ? java.util.Collections.nCopies(destinationCount, DeliveryPriority.MEDIUM)
                : destinationPriorities;
        double[][] distances = matrix.distanceMeters();
        double[][] durations = matrix.durationSeconds();
        double[][] weights = new double[n][n];

        double maxDistance = 1.0;
        double maxDuration = 1.0;
        if (priority == OptimizationPriority.BALANCED) {
            for (int i = 0; i < n; i++) {
                for (int j = 0; j < n; j++) {
                    if (i != j) {
                        maxDistance = Math.max(maxDistance, distances[i][j]);
                        maxDuration = Math.max(maxDuration, durations[i][j]);
                    }
                }
            }
        }

        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                if (i == j) {
                    weights[i][j] = 0.0;
                    continue;
                }
                double d = Math.max(0.0, distances[i][j]);
                double t = Math.max(0.0, durations[i][j]);
                double baseWeight = switch (priority) {
                    case MIN_TIME -> t;
                    case MIN_DISTANCE -> d;
                    case MIN_FUEL -> {
                        Double liters = fuelEstimator.estimateFuelLiters(d, fuelAssumptions);
                        yield liters != null ? liters : d;
                    }
                    case MIN_COST -> {
                        Double liters = fuelEstimator.estimateFuelLiters(d, fuelAssumptions);
                        Double cost = fuelEstimator.estimateCostInr(liters, fuelAssumptions);
                        yield cost != null ? cost : d;
                    }
                    case BALANCED -> 0.50 * (t / maxDuration) + 0.50 * (d / maxDistance);
                };
                DeliveryPriority destinationPriority = (j >= 1 && j - 1 < priorities.size())
                        ? DeliveryPriority.fromNullable(priorities.get(j - 1))
                        : DeliveryPriority.MEDIUM;
                if (priorityMode == PriorityMode.BALANCED) {
                    double priorityFactor = switch (destinationPriority) {
                        case HIGH -> 0.65;
                        case MEDIUM -> 0.85;
                        case LOW -> 1.0;
                    };
                    baseWeight = baseWeight * priorityFactor;
                }
                weights[i][j] = baseWeight;
            }
        }

        List<WeightedGraph.Node> nodes = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            LocationPointDto loc = allLocations.get(i);
            nodes.add(new WeightedGraph.Node(i, loc.latitude(), loc.longitude()));
        }

        WeightedGraph graph = new WeightedGraph(nodes);
        double minWeightPerMeter = Double.POSITIVE_INFINITY;
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                if (i == j) {
                    continue;
                }
                graph.addEdge(i, j, weights[i][j]);
                double haversine = WeightedGraph.haversineMeters(nodes.get(i), nodes.get(j));
                double denom = Math.max(distances[i][j], haversine);
                if (denom > 1.0 && weights[i][j] > 0.0) {
                    minWeightPerMeter = Math.min(minWeightPerMeter, weights[i][j] / denom);
                }
            }
        }

        double alpha = Double.isFinite(minWeightPerMeter) ? minWeightPerMeter : 0.0;
        ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> heuristic =
                (u, goal) -> alpha * WeightedGraph.haversineMeters(u, goal);

        String balancedNote = priority == OptimizationPriority.BALANCED
                ? "Balanced mode weights normalized travel duration (50%) and normalized road distance (50%) equally without double-counting distance-derived fuel/cost."
                : (vehicleType.isMotorized() && (priority == OptimizationPriority.MIN_FUEL || priority == OptimizationPriority.MIN_COST)
                        ? "With constant vehicle efficiency and fuel price, minimum distance, minimum fuel, and minimum cost share proportional edge weights and may produce identical visiting orders."
                        : "Objective uses direct provider-derived road metrics for the selected priority.");

        return new ObjectiveGraphBundle(weights, graph, heuristic, balancedNote);
    }
}
