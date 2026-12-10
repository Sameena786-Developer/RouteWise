package com.routewise.route.optimization;

import java.util.List;

/**
 * Deterministic result of a single-source shortest-path graph query.
 */
public record ShortestPathResult(
        List<Integer> nodePath,
        double totalCost,
        boolean reachable,
        int nodesExplored,
        long elapsedNanos,
        String algorithmName
) {
}
