package com.routewise.trip;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.auth.dto.RegisterRequest;
import com.routewise.auth.repository.UserRepository;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import com.routewise.route.service.RoutingGatewayService;
import com.routewise.trip.dto.SaveTripRequest;
import com.routewise.trip.repository.TripRepository;
import com.routewise.trip.repository.TripStopRepository;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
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
class TripValidationEdgeCaseTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TripRepository tripRepository;

    @Autowired
    private TripStopRepository tripStopRepository;

    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private RoutingGatewayService routingGatewayService;

    @BeforeEach
    void cleanDatabase() {
        tripStopRepository.deleteAll();
        tripRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void nullStopEntryReturnsValidationErrorInsteadOfServerError() throws Exception {
        Cookie cookie = registerAndLogin("trip.edge.nullstop@example.com");

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "origin": {
                                    "label": "Bengaluru",
                                    "latitude": 12.9716,
                                    "longitude": 77.5946
                                  },
                                  "vehicleType": "CAR",
                                  "roundTrip": false,
                                  "totalDistanceMeters": 0.0,
                                  "totalDurationSeconds": 0.0,
                                  "orderedStops": [null]
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void mismatchedTotalDurationIsRejected() throws Exception {
        Cookie cookie = registerAndLogin("trip.edge.duration@example.com");
        SaveTripRequest request = new SaveTripRequest(
                null,
                location("Bengaluru", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                435_000.0,
                1_000.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1, location("Mysuru", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2, location("Davanagere", 14.4644, 75.9218),
                                290_000.0, 18_000.0)
                )
        );

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void inputOrderOutsideStopRangeIsRejected() throws Exception {
        Cookie cookie = registerAndLogin("trip.edge.inputorder@example.com");
        SaveTripRequest request = new SaveTripRequest(
                null,
                location("Bengaluru", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                435_000.0,
                27_600.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1, location("Mysuru", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 9, location("Davanagere", 14.4644, 75.9218),
                                290_000.0, 18_000.0)
                )
        );

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    private static LocationPointDto location(String label, double latitude, double longitude) {
        return new LocationPointDto(label, label + ", Karnataka, India", latitude, longitude,
                null, "Karnataka", "IN");
    }

    private Cookie registerAndLogin(String email) throws Exception {
        RegisterRequest register = new RegisterRequest("Trip Tester", email, "Password@123", "Password@123");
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
