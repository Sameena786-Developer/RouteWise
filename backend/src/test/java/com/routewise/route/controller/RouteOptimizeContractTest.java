package com.routewise.route.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.auth.dto.RegisterRequest;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.OptimizationPriority;
import com.routewise.route.dto.RouteOptimizeRequest;
import com.routewise.route.dto.ShortestPathAlgorithm;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.provider.ProviderRoutingException;
import com.routewise.route.provider.RouteDirectionsResult;
import com.routewise.route.provider.RouteMatrixResult;
import com.routewise.route.service.RoutingGatewayService;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class RouteOptimizeContractTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private RoutingGatewayService routingGatewayService;

    private LocationPointDto blr() {
        return new LocationPointDto("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946, "p0", "Karnataka", "IN");
    }

    private LocationPointDto mys() {
        return new LocationPointDto("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394, "p1", "Karnataka", "IN");
    }

    private LocationPointDto dvg() {
        return new LocationPointDto("Davanagere", "Davanagere, Karnataka, India", 14.4644, 75.9218, "p2", "Karnataka", "IN");
    }

    @Test
    void optimizeRequiresAuthentication() throws Exception {
        RouteOptimizeRequest request = new RouteOptimizeRequest(
                blr(), List.of(mys()), VehicleType.CAR, OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO, false, null, null, false
        );

        mockMvc.perform(post("/api/v1/routes/optimize")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void optimizeValidatesWalkingFuelPriorityAndDestinationBounds() throws Exception {
        Cookie authCookie = registerAndLogin("opt.validator@example.com");

        RouteOptimizeRequest walkingFuel = new RouteOptimizeRequest(
                blr(), List.of(mys()), VehicleType.WALKING, OptimizationPriority.MIN_FUEL,
                ShortestPathAlgorithm.AUTO, false, null, null, false
        );
        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(walkingFuel)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        LocationPointDto outsideIndia = new LocationPointDto("London", "London, UK", 51.5072, -0.1276, null, null, "GB");
        RouteOptimizeRequest badCoords = new RouteOptimizeRequest(
                blr(), List.of(outsideIndia), VehicleType.CAR, OptimizationPriority.MIN_TIME,
                ShortestPathAlgorithm.AUTO, false, null, null, false
        );
        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badCoords)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        List<LocationPointDto> tooMany = new ArrayList<>();
        for (int i = 0; i < 26; i++) {
            tooMany.add(mys());
        }
        RouteOptimizeRequest overflow = new RouteOptimizeRequest(
                blr(), tooMany, VehicleType.CAR, OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO, false, null, null, false
        );
        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(overflow)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void optimizeReturnsCompleteDeterministicResponseForRoundTripAndWalking() throws Exception {
        Cookie authCookie = registerAndLogin("opt.runner@example.com");

        when(routingGatewayService.defaultEfficiency(VehicleType.CAR)).thenReturn(15.0);
        when(routingGatewayService.defaultFuelPrice()).thenReturn(102.0);

        double[][] dist = {
                {0, 265_000, 145_000},
                {265_000, 0, 290_000},
                {145_000, 290_000, 0}
        };
        double[][] dur = {
                {0, 16_200, 9_600},
                {16_200, 0, 18_000},
                {9_600, 18_000, 0}
        };
        when(routingGatewayService.fetchMatrix(any(), eq(VehicleType.CAR)))
                .thenReturn(new RouteMatrixResult(dist, dur, "geoapify", false, List.of()));

        when(routingGatewayService.fetchRoute(any(), eq(VehicleType.CAR)))
                .thenReturn(new RouteDirectionsResult(
                        700_000,
                        43_800,
                        List.of(
                                new RouteDirectionsResult.LegGeometry(145_000, 9_600, List.of(new double[]{12.9716, 77.5946}, new double[]{12.2958, 76.6394})),
                                new RouteDirectionsResult.LegGeometry(290_000, 18_000, List.of(new double[]{12.2958, 76.6394}, new double[]{14.4644, 75.9218})),
                                new RouteDirectionsResult.LegGeometry(265_000, 16_200, List.of(new double[]{14.4644, 75.9218}, new double[]{12.9716, 77.5946}))
                        ),
                        List.of(
                                new double[]{12.9716, 77.5946},
                                new double[]{12.2958, 76.6394},
                                new double[]{14.4644, 75.9218},
                                new double[]{12.9716, 77.5946}
                        ),
                        "geoapify",
                        false,
                        List.of()
                ));

        // Entered order: Davanagere first, Mysuru second
        RouteOptimizeRequest request = new RouteOptimizeRequest(
                blr(), List.of(dvg(), mys()), VehicleType.CAR, OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO, true, null, null, false
        );

        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.originalDestinations[0].label").value("Davanagere"))
                .andExpect(jsonPath("$.data.orderedStops[0].visitOrder").value(1))
                .andExpect(jsonPath("$.data.orderedStops[0].location.label").value("Mysuru"))
                .andExpect(jsonPath("$.data.orderedStops[0].inputOrder").value(2))
                .andExpect(jsonPath("$.data.returnLegToOrigin.distanceMeters").value(265000.0))
                .andExpect(jsonPath("$.data.summary.totalDistanceMeters").value(700000.0))
                .andExpect(jsonPath("$.data.summary.fuelAssumptions.applicable").value(true))
                .andExpect(jsonPath("$.data.optimizationInfo.orderAlgorithm").value("EXACT_HELD_KARP"))
                .andExpect(jsonPath("$.data.optimizationInfo.exactOptimal").value(true))
                .andExpect(jsonPath("$.data.optimizationInfo.providerInfo.routingProvider").value("geoapify"));

        // Verify walking mode omits fuel & cost
        when(routingGatewayService.fetchMatrix(any(), eq(VehicleType.WALKING)))
                .thenReturn(new RouteMatrixResult(
                        new double[][]{{0, 3200}, {3200, 0}},
                        new double[][]{{0, 2400}, {2400, 0}},
                        "osrm-fallback",
                        true,
                        List.of("Fallback active")
                ));
        when(routingGatewayService.fetchRoute(any(), eq(VehicleType.WALKING)))
                .thenReturn(new RouteDirectionsResult(
                        3200,
                        2400,
                        List.of(new RouteDirectionsResult.LegGeometry(3200, 2400, List.of(new double[]{12.9716, 77.5946}, new double[]{12.9816, 77.6046}))),
                        List.of(new double[]{12.9716, 77.5946}, new double[]{12.9816, 77.6046}),
                        "osrm-fallback",
                        true,
                        List.of("Fallback active")
                ));

        RouteOptimizeRequest walkReq = new RouteOptimizeRequest(
                blr(), List.of(mys()), VehicleType.WALKING, OptimizationPriority.MIN_TIME,
                ShortestPathAlgorithm.DIJKSTRA, false, null, null, false
        );
        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(walkReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.summary.estimatedFuelLiters").doesNotExist())
                .andExpect(jsonPath("$.data.summary.estimatedCostInr").doesNotExist())
                .andExpect(jsonPath("$.data.summary.fuelAssumptions.applicable").value(false))
                .andExpect(jsonPath("$.data.optimizationInfo.providerInfo.fallbackUsed").value(true));
    }

    @Test
    void optimizePropagatesProviderErrorsWithoutFakeData() throws Exception {
        Cookie authCookie = registerAndLogin("opt.fail@example.com");

        when(routingGatewayService.defaultEfficiency(VehicleType.CAR)).thenReturn(15.0);
        when(routingGatewayService.defaultFuelPrice()).thenReturn(102.0);
        when(routingGatewayService.fetchMatrix(any(), eq(VehicleType.CAR)))
                .thenThrow(ProviderRoutingException.timeout("geoapify", "read timed out"));

        RouteOptimizeRequest request = new RouteOptimizeRequest(
                blr(), List.of(mys()), VehicleType.CAR, OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO, false, null, null, false
        );

        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.error.code").value("PROVIDER_TIMEOUT"));
    }

    private Cookie registerAndLogin(String email) throws Exception {
        RegisterRequest register = new RegisterRequest("Route Tester", email, "Password@123", "Password@123");
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(register)));

        String loginJson = """
                {"email":"%s","password":"Password@123"}
                """.formatted(email);

        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andReturn();

        return result.getResponse().getCookie("rw_access_token");
    }
}
