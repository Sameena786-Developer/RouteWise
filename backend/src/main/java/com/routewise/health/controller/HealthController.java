package com.routewise.health.controller;

import com.routewise.common.response.ApiResponse;
import com.routewise.health.dto.HealthStatusResponse;
import com.routewise.health.service.HealthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes public health and readiness verification for RouteWise.
 */
@RestController
@RequestMapping("/api/v1/health")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<HealthStatusResponse>> getHealth() {
        HealthStatusResponse status = healthService.getHealthStatus();
        return ResponseEntity.ok(ApiResponse.ok("RouteWise backend is operational", status));
    }
}
