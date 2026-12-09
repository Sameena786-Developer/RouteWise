package com.routewise.health.dto;

import java.time.Instant;

/**
 * Health check payload describing API and database readiness.
 */
public record HealthStatusResponse(
        String status,
        String service,
        String version,
        Instant timestamp,
        DatabaseHealth database
) {
    public record DatabaseHealth(
            boolean configured,
            String status,
            String databaseName,
            String details
    ) {
    }
}
