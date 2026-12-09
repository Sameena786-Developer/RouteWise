package com.routewise.health.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.routewise.auth.repository.UserRepository;
import com.routewise.auth.security.JwtService;
import com.routewise.config.AppProperties;
import com.routewise.config.SecurityConfig;
import com.routewise.health.dto.HealthStatusResponse;
import com.routewise.health.dto.HealthStatusResponse.DatabaseHealth;
import com.routewise.health.service.HealthService;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(HealthController.class)
@Import({SecurityConfig.class, com.routewise.auth.security.RestAuthenticationEntryPoint.class})
@EnableConfigurationProperties(AppProperties.class)
class HealthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private HealthService healthService;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private UserRepository userRepository;

    @Test
    void getHealthReturnsStructuredApiResponse() throws Exception {
        HealthStatusResponse payload = new HealthStatusResponse(
                "UP",
                "routewise-backend",
                "0.1.0",
                Instant.parse("2026-12-09T15:00:00Z"),
                new DatabaseHealth(true, "UP", "routewise_db", "MySQL connection verified")
        );
        when(healthService.getHealthStatus()).thenReturn(payload);

        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("RouteWise backend is operational"))
                .andExpect(jsonPath("$.data.status").value("UP"))
                .andExpect(jsonPath("$.data.service").value("routewise-backend"))
                .andExpect(jsonPath("$.data.version").value("0.1.0"))
                .andExpect(jsonPath("$.data.database.configured").value(true))
                .andExpect(jsonPath("$.data.database.status").value("UP"))
                .andExpect(jsonPath("$.data.database.databaseName").value("routewise_db"));
    }
}
