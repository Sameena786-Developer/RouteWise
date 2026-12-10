package com.routewise.route.optimization;

import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Scalable deterministic heuristic optimizer using Nearest-Neighbour initialization
 * followed by asymmetric-safe local improvement.
 *
 * <p>Road networks are directed: {@code weights[i][j]} need not equal {@code weights[j][i]}.
 * Two move families are evaluated against the exact sequence cost:
 * <ul>
 *   <li>2-opt segment reversal (reverses the direction of every internal edge).</li>
 *   <li>Or-opt segment relocation of 1..3 consecutive stops (keeps edge directions).</li>
 * </ul>
 * Exact cost recomputation is used on purpose. A closed-form 2-opt delta formula assumes
 * {@code w(i,j) == w(j,i)} and would report wrong gains on asymmetric matrices.
 */
@Component
public class NearestNeighbourTwoOptOptimizer {

    private static final double IMPROVEMENT_EPSILON = 1e-9;
    private static final int MAX_PASSES = 100;
    private static final int MAX_RELOCATED_SEGMENT = 3;

    /**
     * Computes a heuristic visiting order of destinations 0..(k-1) starting from matrix index 0.
     */
    public List<Integer> optimize(double[][] weights, boolean roundTrip) {
        int k = weights.length - 1;
        if (k <= 0) {
            return List.of();
        }
        if (k == 1) {
            return List.of(0);
        }

        int[] order = nearestNeighbourInitialOrder(weights, k);
        applyAsymmetricTwoOpt(order, weights, roundTrip);

        List<Integer> result = new ArrayList<>(k);
        for (int destIdx : order) {
            result.add(destIdx);
        }
        return result;
    }

    int[] nearestNeighbourInitialOrder(double[][] weights, int k) {
        boolean[] visited = new boolean[k];
        int[] order = new int[k];
        int currentMatrixIdx = 0;

        for (int step = 0; step < k; step++) {
            int bestDest = -1;
            double bestCost = Double.POSITIVE_INFINITY;
            for (int d = 0; d < k; d++) {
                if (visited[d]) {
                    continue;
                }
                double cost = weights[currentMatrixIdx][d + 1];
                if (cost < bestCost - IMPROVEMENT_EPSILON) {
                    bestCost = cost;
                    bestDest = d;
                }
            }
            visited[bestDest] = true;
            order[step] = bestDest;
            currentMatrixIdx = bestDest + 1;
        }
        return order;
    }

    void applyAsymmetricTwoOpt(int[] order, double[][] weights, boolean roundTrip) {
        int k = order.length;
        if (k < 2) {
            return;
        }

        double bestCost = computeSequenceCost(order, weights, roundTrip);
        boolean improved = true;
        int pass = 0;

        while (improved && pass < MAX_PASSES) {
            improved = false;
            pass++;

            if (applySegmentReversals(order, weights, roundTrip, bestCost)) {
                improved = true;
                bestCost = computeSequenceCost(order, weights, roundTrip);
            }

            if (applySegmentRelocations(order, weights, roundTrip, bestCost)) {
                improved = true;
                bestCost = computeSequenceCost(order, weights, roundTrip);
            }
        }
    }

    private boolean applySegmentReversals(int[] order, double[][] weights, boolean roundTrip, double bestCost) {
        int k = order.length;
        boolean improved = false;
        for (int i = 0; i < k - 1; i++) {
            for (int j = i + 1; j < k; j++) {
                reverseRange(order, i, j);
                double candidateCost = computeSequenceCost(order, weights, roundTrip);
                if (candidateCost < bestCost - IMPROVEMENT_EPSILON) {
                    bestCost = candidateCost;
                    improved = true;
                } else {
                    reverseRange(order, i, j);
                }
            }
        }
        return improved;
    }

    private boolean applySegmentRelocations(int[] order, double[][] weights, boolean roundTrip, double bestCost) {
        int k = order.length;
        boolean improved = false;
        int maxLength = Math.min(MAX_RELOCATED_SEGMENT, k - 1);

        for (int length = 1; length <= maxLength; length++) {
            for (int start = 0; start + length <= k; start++) {
                for (int insertAt = 0; insertAt <= k - length; insertAt++) {
                    if (insertAt == start) {
                        continue;
                    }
                    int[] candidate = relocateSegment(order, start, length, insertAt);
                    double candidateCost = computeSequenceCost(candidate, weights, roundTrip);
                    if (candidateCost < bestCost - IMPROVEMENT_EPSILON) {
                        System.arraycopy(candidate, 0, order, 0, k);
                        bestCost = candidateCost;
                        improved = true;
                    }
                }
            }
        }
        return improved;
    }

    /**
     * Removes {@code length} stops at {@code start} and inserts them, in their original order,
     * at index {@code insertAt} of the remaining sequence. Edge directions are not reversed.
     */
    static int[] relocateSegment(int[] order, int start, int length, int insertAt) {
        int k = order.length;
        int[] segment = new int[length];
        System.arraycopy(order, start, segment, 0, length);

        int[] rest = new int[k - length];
        int p = 0;
        for (int i = 0; i < k; i++) {
            if (i < start || i >= start + length) {
                rest[p++] = order[i];
            }
        }

        int[] result = new int[k];
        int out = 0;
        for (int i = 0; i < insertAt; i++) {
            result[out++] = rest[i];
        }
        for (int value : segment) {
            result[out++] = value;
        }
        for (int i = insertAt; i < rest.length; i++) {
            result[out++] = rest[i];
        }
        return result;
    }

    static double computeSequenceCost(int[] order, double[][] weights, boolean roundTrip) {
        double total = weights[0][order[0] + 1];
        for (int i = 0; i < order.length - 1; i++) {
            total += weights[order[i] + 1][order[i + 1] + 1];
        }
        if (roundTrip) {
            total += weights[order[order.length - 1] + 1][0];
        }
        return total;
    }

    private static void reverseRange(int[] array, int left, int right) {
        while (left < right) {
            int tmp = array[left];
            array[left] = array[right];
            array[right] = tmp;
            left++;
            right--;
        }
    }
}
