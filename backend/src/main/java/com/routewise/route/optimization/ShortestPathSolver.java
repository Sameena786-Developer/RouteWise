package com.routewise.route.optimization;

import java.util.function.ToDoubleBiFunction;

/**
 * Abstraction for deterministic weighted-graph shortest-path solvers.
 */
public interface ShortestPathSolver {

    String algorithmName();

    ShortestPathResult findShortestPath(
            WeightedGraph graph,
            int source,
            int target,
            ToDoubleBiFunction<WeightedGraph.Node, WeightedGraph.Node> heuristic
    );
}
