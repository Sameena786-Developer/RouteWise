package com.routewise.route.controller;

import com.routewise.common.response.ApiResponse;
import com.routewise.route.dto.RouteConfigResponse;
import com.routewise.route.service.RoutingGatewayService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes RouteWise planner capabilities and route optimization endpoints.
 */
@RestController
@RequestMapping("/api/v1/routes")
public class RouteController {

    private final RoutingGatewayService routingGatewayService;

    public RouteController(RoutingGatewayService routingGatewayService) {
        this.routingGatewayService = routingGatewayService;
    }

    @GetMapping("/config")
    public ResponseEntity<ApiResponse<RouteConfigResponse>> getConfig() {
        return ResponseEntity.ok(ApiResponse.ok("Route planner configuration retrieved", routingGatewayService.getPlannerConfig()));
    }
}
