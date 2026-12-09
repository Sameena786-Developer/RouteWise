package com.routewise.health.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.routewise.config.AppProperties;
import com.routewise.health.dto.HealthStatusResponse;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

class HealthServiceTest {

    private static final AppProperties.Security TEST_SECURITY =
            new AppProperties.Security("test-secret", 3600000L, "rw_access_token", false);

    @Test
    void reportsNotConfiguredWhenUsernameIsBlank() {
        AppProperties props = new AppProperties(
                "0.1.0",
                new AppProperties.Cors(List.of("http://localhost:5173")),
                new AppProperties.Database("localhost", "3306", "routewise_db", ""),
                TEST_SECURITY
        );
        @SuppressWarnings("unchecked")
        ObjectProvider<DataSource> provider = mock(ObjectProvider.class);

        HealthService service = new HealthService(props, provider);
        HealthStatusResponse response = service.getHealthStatus();

        assertThat(response.status()).isEqualTo("UP");
        assertThat(response.database().configured()).isFalse();
        assertThat(response.database().status()).isEqualTo("NOT_CONFIGURED");
        assertThat(response.database().databaseName()).isEqualTo("routewise_db");
    }

    @Test
    void reportsUpWhenDatabaseConnectionIsValid() throws SQLException {
        AppProperties props = new AppProperties(
                "0.1.0",
                new AppProperties.Cors(List.of("http://localhost:5173")),
                new AppProperties.Database("localhost", "3306", "routewise_db", "routewise_user"),
                TEST_SECURITY
        );
        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);

        @SuppressWarnings("unchecked")
        ObjectProvider<DataSource> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(dataSource);

        HealthService service = new HealthService(props, provider);
        HealthStatusResponse response = service.getHealthStatus();

        assertThat(response.database().configured()).isTrue();
        assertThat(response.database().status()).isEqualTo("UP");
    }

    @Test
    void reportsDownWhenDatabaseConnectionThrowsSqlException() throws SQLException {
        AppProperties props = new AppProperties(
                "0.1.0",
                new AppProperties.Cors(List.of("http://localhost:5173")),
                new AppProperties.Database("localhost", "3306", "routewise_db", "routewise_user"),
                TEST_SECURITY
        );
        DataSource dataSource = mock(DataSource.class);
        when(dataSource.getConnection()).thenThrow(new SQLException("Connection refused"));

        @SuppressWarnings("unchecked")
        ObjectProvider<DataSource> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(dataSource);

        HealthService service = new HealthService(props, provider);
        HealthStatusResponse response = service.getHealthStatus();

        assertThat(response.status()).isEqualTo("UP");
        assertThat(response.database().configured()).isTrue();
        assertThat(response.database().status()).isEqualTo("DOWN");
    }
}
