package com.routewise.route.dto;

/**
 * How delivery priorities influence the optimized visiting order.
 */
public enum PriorityMode {
    STRICT("Strict Priority", "Complete high-priority deliveries before medium, and medium before low, while optimizing within each group."),
    BALANCED("Balanced Priority", "Prefer high-priority deliveries while balancing total distance, travel time and traffic conditions.");

    private final String displayName;
    private final String description;

    PriorityMode(String displayName, String description) {
        this.displayName = displayName;
        this.description = description;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getDescription() {
        return description;
    }

    public static PriorityMode fromNullable(PriorityMode value) {
        return value == null ? BALANCED : value;
    }
}