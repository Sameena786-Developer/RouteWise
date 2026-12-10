package com.routewise.route.controller;

import com.routewise.common.response.ApiResponse;
import com.routewise.route.dto.RouteConfigResponse;
import com.routewise.route.dto.RouteOptimizeRequest;
import com.routewise.route.dto.RouteOptimizeResponse;
import com.routewise.route.service.RoutePlanningService;
import com.routewise.route.service.RoutingGatewayService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes RouteWise planner capabilities and route optimization endpoints.
 */
@RestController
@RequestMapping("/api/v1/routes")
public class RouteController {

    private final RoutingGatewayService routingGatewayService;
    private final RoutePlanningService routePlanningService;

    public RouteController(
            RoutingGatewayService routingGatewayService,
            RoutePlanningService routePlanningService
    ) {
        this.routingGatewayService = routingGatewayService;
        this.routePlanningService = routePlanningService;
    }

    @GetMapping("/config")
    public ResponseEntity<ApiResponse<RouteConfigResponse>> getConfig() {
        return ResponseEntity.ok(ApiResponse.ok("Route planner configuration retrieved", routingGatewayService.getPlannerConfig()));
    }

    @PostMapping("/optimize")
    public ResponseEntity<ApiResponse<RouteOptimizeResponse>> optimize(
            @Valid @RequestBody RouteOptimizeRequest request
    ) {
        RouteOptimizeResponse response = routePlanningService.optimizeRoute(request);
        return ResponseEntity.ok(ApiResponse.ok("Route optimized successfully", response));
    }
}
