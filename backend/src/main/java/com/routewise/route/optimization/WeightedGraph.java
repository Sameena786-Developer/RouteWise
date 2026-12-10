package com.routewise.route.optimization;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Directed weighted graph with geographic coordinates and strictly non-negative edge weights.
 */
public class WeightedGraph {

    public static final double EARTH_RADIUS_METERS = 6_371_000.0;

    public record Node(int id, double latitude, double longitude) {
    }

    public record Edge(int to, double weight) {
        public Edge {
            if (Double.isNaN(weight) || Double.isInfinite(weight) || weight < 0.0) {
                throw new IllegalArgumentException("Edge weight must be finite and non-negative, got: " + weight);
            }
        }
    }

    private final List<Node> nodes;
    private final List<List<Edge>> adjacency;
    private int edgeCount;

    public WeightedGraph(List<Node> nodes) {
        if (nodes == null || nodes.isEmpty()) {
            throw new IllegalArgumentException("Graph must contain at least one node");
        }
        this.nodes = List.copyOf(nodes);
        this.adjacency = new ArrayList<>(nodes.size());
        for (int i = 0; i < nodes.size(); i++) {
            if (nodes.get(i).id() != i) {
                throw new IllegalArgumentException("Node ids must match 0..N-1 index order");
            }
            this.adjacency.add(new ArrayList<>());
        }
    }

    public void addEdge(int from, int to, double weight) {
        validateNodeIndex(from);
        validateNodeIndex(to);
        adjacency.get(from).add(new Edge(to, weight));
        edgeCount++;
    }

    public int nodeCount() {
        return nodes.size();
    }

    public int edgeCount() {
        return edgeCount;
    }

    public Node node(int id) {
        validateNodeIndex(id);
        return nodes.get(id);
    }

    public List<Edge> edgesFrom(int id) {
        validateNodeIndex(id);
        return Collections.unmodifiableList(adjacency.get(id));
    }

    private void validateNodeIndex(int id) {
        if (id < 0 || id >= nodes.size()) {
            throw new IllegalArgumentException("Node index out of bounds: " + id);
        }
    }

    public static double haversineMeters(Node a, Node b) {
        double lat1 = Math.toRadians(a.latitude());
        double lon1 = Math.toRadians(a.longitude());
        double lat2 = Math.toRadians(b.latitude());
        double lon2 = Math.toRadians(b.longitude());

        double dLat = lat2 - lat1;
        double dLon = lon2 - lon1;

        double sinLat = Math.sin(dLat / 2.0);
        double sinLon = Math.sin(dLon / 2.0);
        double h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
        return 2.0 * EARTH_RADIUS_METERS * Math.asin(Math.min(1.0, Math.sqrt(h)));
    }
}
