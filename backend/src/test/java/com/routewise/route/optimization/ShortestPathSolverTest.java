package com.routewise.route.optimization;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.function.ToDoubleBiFunction;
import org.junit.jupiter.api.Test;

class ShortestPathSolverTest {

    private final DijkstraShortestPathSolver dijkstra = new DijkstraShortestPathSolver();
    private final AStarShortestPathSolver aStar = new AStarShortestPathSolver();

    @Test
    void dijkstraAndAStarFindSameOptimalPathWithAdmissibleHeuristic() {
        // Coordinates modeled roughly along central Karnataka corridor
        List<WeightedGraph.Node> nodes = List.of(
                new WeightedGraph.Node(0, 12.9716, 77.5946), // Bengaluru
                new WeightedGraph.Node(1, 13.3379, 77.1173), // Tumakuru
                new WeightedGraph.Node(2, 13.9299, 75.5681), // Shivamogga
                new WeightedGraph.Node(3, 14.4644, 75.9218), // Davanagere
                new WeightedGraph.Node(4, 15.3647, 75.1240), // Hubballi
                new WeightedGraph.Node(5, 12.2958, 76.6394)  // Mysuru (off-corridor branch)
        );
        WeightedGraph graph = new WeightedGraph(nodes);
        // Direct Bengaluru -> Hubballi expensive detour
        graph.addEdge(0, 4, 460_000);
        // Optimal corridor: 0 -> 1 -> 3 -> 4
        graph.addEdge(0, 1, 72_000);
        graph.addEdge(1, 3, 195_000);
        graph.addEdge(3, 4, 145_000);
        // Slightly longer branch via Shivamogga: 1 -> 2 -> 4
        graph.addEdge(1, 2, 210_000);
        graph.addEdge(2, 4, 175_000);
        // Off-corridor Mysuru branch
        graph.addEdge(0, 5, 145_000);
        graph.addEdge(5, 3, 310_000);

        ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> haversine = WeightedGraph::haversineMeters;

        ShortestPathResult dRes = dijkstra.findShortestPath(graph, 0, 4, null);
        ShortestPathResult aRes = aStar.findShortestPath(graph, 0, 4, haversine);

        assertTrue(dRes.reachable());
        assertTrue(aRes.reachable());
        assertEquals(List.of(0, 1, 3, 4), dRes.nodePath());
        assertEquals(List.of(0, 1, 3, 4), aRes.nodePath());
        assertEquals(412_000.0, dRes.totalCost(), 1e-6);
        assertEquals(dRes.totalCost(), aRes.totalCost(), 1e-6);
        assertTrue(aRes.nodesExplored() <= dRes.nodesExplored());
    }

    @Test
    void handlesUnreachableTargetGracefully() {
        List<WeightedGraph.Node> nodes = List.of(
                new WeightedGraph.Node(0, 12.97, 77.59),
                new WeightedGraph.Node(1, 13.34, 77.11),
                new WeightedGraph.Node(2, 15.36, 75.12)
        );
        WeightedGraph graph = new WeightedGraph(nodes);
        graph.addEdge(0, 1, 70_000);

        ShortestPathResult dRes = dijkstra.findShortestPath(graph, 0, 2, null);
        ShortestPathResult aRes = aStar.findShortestPath(graph, 0, 2, WeightedGraph::haversineMeters);

        assertFalse(dRes.reachable());
        assertFalse(aRes.reachable());
        assertTrue(dRes.nodePath().isEmpty());
        assertTrue(aRes.nodePath().isEmpty());
    }

    @Test
    void rejectsNegativeEdgeWeights() {
        List<WeightedGraph.Node> nodes = List.of(
                new WeightedGraph.Node(0, 12.97, 77.59),
                new WeightedGraph.Node(1, 13.34, 77.11)
        );
        WeightedGraph graph = new WeightedGraph(nodes);
        assertThrows(IllegalArgumentException.class, () -> graph.addEdge(0, 1, -5.0));
    }
}
