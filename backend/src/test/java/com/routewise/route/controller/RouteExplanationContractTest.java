package com.routewise.route.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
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
import com.routewise.route.provider.RouteDirectionsResult;
import com.routewise.route.provider.RouteMatrixResult;
import com.routewise.route.service.RoutingGatewayService;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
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
class RouteExplanationContractTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private RoutingGatewayService routingGatewayService;

    @Test
    void explanationIsPopulatedFromBackendFactsWhenRequested() throws Exception {
        Cookie cookie = registerAndLogin("explanation.contract@example.com");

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
                        435_000,
                        27_600,
                        List.of(
                                new RouteDirectionsResult.LegGeometry(145_000, 9_600,
                                        List.of(new double[]{12.9716, 77.5946}, new double[]{12.2958, 76.6394})),
                                new RouteDirectionsResult.LegGeometry(290_000, 18_000,
                                        List.of(new double[]{12.2958, 76.6394}, new double[]{14.4644, 75.9218}))
                        ),
                        List.of(
                                new double[]{12.9716, 77.5946},
                                new double[]{12.2958, 76.6394},
                                new double[]{14.4644, 75.9218}
                        ),
                        "geoapify",
                        false,
                        List.of()
                ));

        RouteOptimizeRequest request = new RouteOptimizeRequest(
                location("Bengaluru", 12.9716, 77.5946, "p0"),
                List.of(
                        location("Davanagere", 14.4644, 75.9218, "p2"),
                        location("Mysuru", 12.2958, 76.6394, "p1")
                ),
                VehicleType.CAR,
                OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO,
                false,
                null,
                null,
                true
        );

        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.explanation.source").value("DETERMINISTIC_TEMPLATE"))
                .andExpect(jsonPath("$.data.explanation.summaryText").value(containsString("Total saved road distance: 435.0 km")))
                .andExpect(jsonPath("$.data.explanation.whyFirstStop").value(containsString("The first stop is Mysuru")))
                .andExpect(jsonPath("$.data.explanation.whySequence").value(containsString("Held-Karp exact optimization")))
                .andExpect(jsonPath("$.data.explanation.whySequence").value(containsString("Bengaluru -> Mysuru -> Davanagere")))
                .andExpect(jsonPath("$.data.explanation.priorityAlignment").value(containsString("Minimum Travel Distance")))
                .andExpect(jsonPath("$.data.explanation.benefitVsBaseline").value(containsString("120.0 km")))
                .andExpect(jsonPath("$.data.explanation.limitations").value(containsString("do not reflect live traffic")));

        // Without the flag the explanation stays null, as documented.
        RouteOptimizeRequest withoutFlag = new RouteOptimizeRequest(
                location("Bengaluru", 12.9716, 77.5946, "p0"),
                List.of(
                        location("Davanagere", 14.4644, 75.9218, "p2"),
                        location("Mysuru", 12.2958, 76.6394, "p1")
                ),
                VehicleType.CAR,
                OptimizationPriority.MIN_DISTANCE,
                ShortestPathAlgorithm.AUTO,
                false,
                null,
                null,
                false
        );
        mockMvc.perform(post("/api/v1/routes/optimize")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(withoutFlag)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.explanation").value(nullValue()));
    }

    private static LocationPointDto location(String label, double latitude, double longitude, String placeId) {
        return new LocationPointDto(label, label + ", Karnataka, India", latitude, longitude,
                placeId, "Karnataka", "IN");
    }

    private Cookie registerAndLogin(String email) throws Exception {
        RegisterRequest register = new RegisterRequest("Explanation Tester", email, "Password@123", "Password@123");
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(register)));

        String loginJson = objectMapper.writeValueAsString(Map.of("email", email, "password", "Password@123"));
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andReturn();
        return result.getResponse().getCookie("rw_access_token");
    }
}
