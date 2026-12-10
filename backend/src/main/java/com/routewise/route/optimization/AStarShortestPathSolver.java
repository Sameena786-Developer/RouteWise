package com.routewise.route.optimization;

import java.util.Arrays;
import java.util.List;
import java.util.PriorityQueue;
import java.util.function.ToDoubleBiFunction;
import org.springframework.stereotype.Component;

/**
 * Exact shortest-path solver using A* search with a caller-supplied admissible geographic heuristic.
 */
@Component
public class AStarShortestPathSolver implements ShortestPathSolver {

    private record QueueEntry(int nodeId, double fScore, double gScore) implements Comparable<QueueEntry> {
        @Override
        public int compareTo(QueueEntry other) {
            int cmp = Double.compare(this.fScore, other.fScore);
            if (cmp != 0) {
                return cmp;
            }
            cmp = Double.compare(this.gScore, other.gScore);
            return cmp != 0 ? cmp : Integer.compare(this.nodeId, other.nodeId);
        }
    }

    @Override
    public String algorithmName() {
        return "A_STAR";
    }

    @Override
    public ShortestPathResult findShortestPath(
            WeightedGraph graph,
            int source,
            int target,
            ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> heuristic
    ) {
        long startNanos = System.nanoTime();
        int n = graph.nodeCount();
        double[] gScore = new double[n];
        int[] parent = new int[n];
        boolean[] closed = new boolean[n];
        Arrays.fill(gScore, Double.POSITIVE_INFINITY);
        Arrays.fill(parent, -1);

        WeightedGraph.Node targetNode = graph.node(target);
        ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> h =
                heuristic != null ? heuristic : (a, b) -> 0.0;

        gScore[source] = 0.0;
        double initialH = Math.max(0.0, h.applyAsDouble(graph.node(source), targetNode));
        PriorityQueue<QueueEntry> openSet = new PriorityQueue<>();
        openSet.add(new QueueEntry(source, initialH, 0.0));

        int explored = 0;
        while (!openSet.isEmpty()) {
            QueueEntry current = openSet.poll();
            int u = current.nodeId();
            if (closed[u]) {
                continue;
            }
            closed[u] = true;
            explored++;

            if (u == target) {
                break;
            }

            for (WeightedGraph.Edge edge : graph.edgesFrom(u)) {
                int v = edge.to();
                if (closed[v]) {
                    continue;
                }
                double tentativeG = gScore[u] + edge.weight();
                if (tentativeG < gScore[v] - 1e-12) {
                    gScore[v] = tentativeG;
                    parent[v] = u;
                    double hVal = Math.max(0.0, h.applyAsDouble(graph.node(v), targetNode));
                    openSet.add(new QueueEntry(v, tentativeG + hVal, tentativeG));
                }
            }
        }

        long elapsed = System.nanoTime() - startNanos;
        if (Double.isInfinite(gScore[target])) {
            return new ShortestPathResult(List.of(), Double.POSITIVE_INFINITY, false, explored, elapsed, algorithmName());
        }

        List<Integer> path = DijkstraShortestPathSolver.reconstructPath(parent, source, target);
        return new ShortestPathResult(path, gScore[target], true, explored, elapsed, algorithmName());
    }
}
