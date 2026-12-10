package com.routewise.route.optimization;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Exact Held-Karp dynamic programming optimizer for small multi-destination sets.
 * Time complexity: O(k^2 * 2^k), Space complexity: O(k * 2^k), where k is destination count.
 */
@Component
public class HeldKarpOptimizer {

    public static final int MAX_EXACT_DESTINATIONS = 12;

    /**
     * Finds the globally optimal visiting order of destinations 0..(k-1) starting from matrix index 0.
     *
     * @param weights   (k+1) x (k+1) objective cost matrix where index 0 is origin and 1..k are destinations
     * @param roundTrip whether the route must return to origin (index 0) after the last destination
     * @return 0-based destination indices in exact optimal visiting order
     */
    public List<Integer> optimize(double[][] weights, boolean roundTrip) {
        int n = weights.length;
        int k = n - 1;
        if (k <= 0) {
            return List.of();
        }
        if (k > MAX_EXACT_DESTINATIONS) {
            throw new IllegalArgumentException(
                    "Held-Karp exact optimization is capped at " + MAX_EXACT_DESTINATIONS + " destinations, got: " + k
            );
        }
        if (k == 1) {
            return List.of(0);
        }

        int subsetCount = 1 << k;
        double[][] dp = new double[subsetCount][k];
        int[][] parent = new int[subsetCount][k];
        for (int mask = 0; mask < subsetCount; mask++) {
            Arrays.fill(dp[mask], Double.POSITIVE_INFINITY);
            Arrays.fill(parent[mask], -1);
        }

        for (int d = 0; d < k; d++) {
            dp[1 << d][d] = weights[0][d + 1];
        }

        for (int mask = 1; mask < subsetCount; mask++) {
            for (int last = 0; last < k; last++) {
                if ((mask & (1 << last)) == 0 || Double.isInfinite(dp[mask][last])) {
                    continue;
                }
                double currentCost = dp[mask][last];
                for (int next = 0; next < k; next++) {
                    if ((mask & (1 << next)) != 0) {
                        continue;
                    }
                    int nextMask = mask | (1 << next);
                    double candidate = currentCost + weights[last + 1][next + 1];
                    if (candidate < dp[nextMask][next] - 1e-12) {
                        dp[nextMask][next] = candidate;
                        parent[nextMask][next] = last;
                    }
                }
            }
        }

        int fullMask = subsetCount - 1;
        double bestTotal = Double.POSITIVE_INFINITY;
        int bestLast = 0;
        for (int last = 0; last < k; last++) {
            double total = dp[fullMask][last] + (roundTrip ? weights[last + 1][0] : 0.0);
            if (total < bestTotal - 1e-12) {
                bestTotal = total;
                bestLast = last;
            }
        }

        List<Integer> reversed = new ArrayList<>(k);
        int mask = fullMask;
        int curr = bestLast;
        while (curr != -1) {
            reversed.add(curr);
            int prev = parent[mask][curr];
            mask ^= (1 << curr);
            curr = prev;
        }
        Collections.reverse(reversed);
        return reversed;
    }
}
