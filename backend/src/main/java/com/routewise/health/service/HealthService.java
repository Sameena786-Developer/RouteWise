package com.routewise.health.service;

import com.routewise.config.AppProperties;
import com.routewise.health.dto.HealthStatusResponse;
import com.routewise.health.dto.HealthStatusResponse.DatabaseHealth;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.Instant;
import javax.sql.DataSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Evaluates backend service availability and actual MySQL connectivity.
 */
@Service
public class HealthService {

    private static final int VALIDATION_TIMEOUT_SECONDS = 2;

    private final AppProperties appProperties;
    private final ObjectProvider<DataSource> dataSourceProvider;

    public HealthService(AppProperties appProperties, ObjectProvider<DataSource> dataSourceProvider) {
        this.appProperties = appProperties;
        this.dataSourceProvider = dataSourceProvider;
    }

    public HealthStatusResponse getHealthStatus() {
        DatabaseHealth databaseHealth = checkDatabase();
        String version = appProperties.version() != null ? appProperties.version() : "0.1.0";

        return new HealthStatusResponse(
                "UP",
                "routewise-backend",
                version,
                Instant.now(),
                databaseHealth
        );
    }

    private DatabaseHealth checkDatabase() {
        String dbName = appProperties.database() != null && StringUtils.hasText(appProperties.database().name())
                ? appProperties.database().name()
                : "routewise_db";
        String username = appProperties.database() != null ? appProperties.database().username() : null;

        if (!StringUtils.hasText(username)) {
            return new DatabaseHealth(
                    false,
                    "NOT_CONFIGURED",
                    dbName,
                    "MYSQL_USERNAME is not set in the local environment"
            );
        }

        DataSource dataSource = dataSourceProvider.getIfAvailable();
        if (dataSource == null) {
            return new DatabaseHealth(
                    false,
                    "NOT_CONFIGURED",
                    dbName,
                    "No DataSource bean is available"
            );
        }

        try (Connection connection = dataSource.getConnection()) {
            boolean valid = connection.isValid(VALIDATION_TIMEOUT_SECONDS);
            return valid
                    ? new DatabaseHealth(true, "UP", dbName, "MySQL connection verified")
                    : new DatabaseHealth(true, "DOWN", dbName, "MySQL connection validation failed");
        } catch (SQLException ex) {
            return new DatabaseHealth(
                    true,
                    "DOWN",
                    dbName,
                    "Unable to connect to MySQL (" + ex.getClass().getSimpleName() + ")"
            );
        }
    }
}
