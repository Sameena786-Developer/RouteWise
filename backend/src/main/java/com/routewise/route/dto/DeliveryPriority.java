package com.routewise.route.dto;

/**
 * Delivery urgency for an individual destination.
 *
 * This is separate from OptimizationPriority, which selects the objective
 * (distance, time, fuel, cost or balanced). DeliveryPriority describes how
 * urgent a stop is.
 */
public enum DeliveryPriority {
    HIGH("High", "Urgent delivery", 3),
    MEDIUM("Medium", "Normal delivery", 2),
    LOW("Low", "Non-urgent delivery", 1);

    private final String displayName;
    private final String description;
    private final int weight;

    DeliveryPriority(String displayName, String description, int weight) {
        this.displayName = displayName;
        this.description = description;
        this.weight = weight;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getDescription() {
        return description;
    }

    public int getWeight() {
        return weight;
    }

    public static DeliveryPriority fromNullable(DeliveryPriority value) {
        return value == null ? MEDIUM : value;
    }
}