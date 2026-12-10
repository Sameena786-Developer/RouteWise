package com.routewise.route.dto;

/**
 * Deterministic optimization objectives supported by the RouteWise engine.
 */
public enum OptimizationPriority {
    MIN_TIME("Minimum Travel Time", false),
    MIN_DISTANCE("Minimum Travel Distance", false),
    MIN_FUEL("Minimum Fuel Consumption", true),
    MIN_COST("Minimum Fuel Cost", true),
    BALANCED("Balanced Optimization", false);

    private final String displayName;
    private final boolean requiresFuel;

    OptimizationPriority(String displayName, boolean requiresFuel) {
        this.displayName = displayName;
        this.requiresFuel = requiresFuel;
    }

    public String getDisplayName() {
        return displayName;
    }

    public boolean requiresFuel() {
        return requiresFuel;
    }
}
