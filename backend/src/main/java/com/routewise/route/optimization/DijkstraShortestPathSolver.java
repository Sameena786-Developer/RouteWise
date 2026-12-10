package com.routewise.route.optimization;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.PriorityQueue;
import java.util.function.ToDoubleBiFunction;
import org.springframework.stereotype.Component;

/**
 * Exact shortest-path solver using Dijkstra's algorithm on graphs with non-negative edge weights.
 */
@Component
public class DijkstraShortestPathSolver implements ShortestPathSolver {

    private record QueueEntry(int nodeId, double dist) implements Comparable<QueueEntry> {
        @Override
        public int compareTo(QueueEntry other) {
            int cmp = Double.compare(this.dist, other.dist);
            return cmp != 0 ? cmp : Integer.compare(this.nodeId, other.nodeId);
        }
    }

    @Override
    public String algorithmName() {
        return "DIJKSTRA";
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
        double[] dist = new double[n];
        int[] parent = new int[n];
        boolean[] settled = new boolean[n];
        Arrays.fill(dist, Double.POSITIVE_INFINITY);
        Arrays.fill(parent, -1);

        dist[source] = 0.0;
        PriorityQueue<QueueEntry> queue = new PriorityQueue<>();
        queue.add(new QueueEntry(source, 0.0));

        int explored = 0;
        while (!queue.isEmpty()) {
            QueueEntry current = queue.poll();
            int u = current.nodeId();
            if (settled[u]) {
                continue;
            }
            settled[u] = true;
            explored++;

            if (u == target) {
                break;
            }

            for (WeightedGraph.Edge edge : graph.edgesFrom(u)) {
                int v = edge.to();
                if (settled[v]) {
                    continue;
                }
                double candidate = dist[u] + edge.weight();
                if (candidate < dist[v] - 1e-12) {
                    dist[v] = candidate;
                    parent[v] = u;
                    queue.add(new QueueEntry(v, candidate));
                }
            }
        }

        long elapsed = System.nanoTime() - startNanos;
        if (Double.isInfinite(dist[target])) {
            return new ShortestPathResult(List.of(), Double.POSITIVE_INFINITY, false, explored, elapsed, algorithmName());
        }

        List<Integer> path = reconstructPath(parent, source, target);
        return new ShortestPathResult(path, dist[target], true, explored, elapsed, algorithmName());
    }

    static List<Integer> reconstructPath(int[] parent, int source, int target) {
        List<Integer> path = new ArrayList<>();
        int cursor = target;
        while (cursor != -1) {
            path.add(cursor);
            if (cursor == source) {
                break;
            }
            cursor = parent[cursor];
        }
        Collections.reverse(path);
        return path;
    }
}
