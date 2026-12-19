package com.routewise.assistant;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.assistant.dto.AssistantChatRequest;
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
class AssistantIntegrationTest {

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
    void chatRequiresAuthentication() throws Exception {
        mockMvc.perform(post("/api/v1/assistant/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssistantChatRequest("Show my delivery progress"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void chatRejectsBlankMessage() throws Exception {
        Cookie cookie = registerAndLogin("assistant.invalid@example.com");

        mockMvc.perform(post("/api/v1/assistant/chat")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AssistantChatRequest("   "))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void progressAndNextStopUseSavedTripData() throws Exception {
        Cookie cookie = registerAndLogin("assistant.progress@example.com");
        MvcResult saved = saveTrip(cookie, sampleTrip());
        long tripId = readTripId(saved);
        MvcResult detail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        var stops = objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("stops");
        long firstStopId = stops.get(0).path("id").asLong();

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.intent").value("ACTIVE_TRIP_PROGRESS"))
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.tripStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.data.totalStopCount").value(2))
                .andExpect(jsonPath("$.data.deliveredStopCount").value(0))
                .andExpect(jsonPath("$.data.pendingStopCount").value(2))
                .andExpect(jsonPath("$.data.answer").value("Active trip #" + tripId
                        + " has 2 stops: 0 delivered and 2 pending. Progress: 0%. Total stops: 2. Completed: 0. Pending: 2. Completed deliveries: none. Remaining deliveries: Mysuru, Davanagere. Remaining saved leg duration: 7 h 40 min."));

        mockMvc.perform(chat(cookie, "What is my next stop?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("NEXT_STOP"))
                .andExpect(jsonPath("$.data.referencedStopId").value(firstStopId))
                .andExpect(jsonPath("$.data.answer").value("Next stop: Mysuru (stop 1 of 2) in active trip #"
                        + tripId + ". Address: Mysuru, Karnataka, India. Saved leg distance: 145.0 km, saved leg duration: 2 h 40 min."));

        verifyNoInteractions(routingGatewayService);
    }

    @Test
    void stopStatusReflectsDeliveredStateFromSavedTrip() throws Exception {
        Cookie cookie = registerAndLogin("assistant.status@example.com");
        MvcResult saved = saveTrip(cookie, sampleTrip());
        long tripId = readTripId(saved);
        MvcResult detail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        var stops = objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("stops");
        long firstStopId = stops.get(0).path("id").asLong();
        long secondStopId = stops.get(1).path("id").asLong();

        mockMvc.perform(chat(cookie, "Is Mysuru delivered?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("STOP_STATUS"))
                .andExpect(jsonPath("$.data.referencedStopId").value(firstStopId))
                .andExpect(jsonPath("$.data.answer").value(
                        "Stop Mysuru (stop 1 of 2) in active trip #" + tripId + " is PENDING."));

        mockMvc.perform(patch("/api/v1/trips/" + tripId + "/stops/" + firstStopId + "/delivered")
                        .cookie(cookie))
                .andExpect(status().isOk());

        mockMvc.perform(chat(cookie, "Is Mysuru delivered?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveredStopCount").value(1))
                .andExpect(jsonPath("$.data.pendingStopCount").value(1))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "Stop Mysuru (stop 1 of 2) in active trip #" + tripId + " is DELIVERED.")));

        mockMvc.perform(chat(cookie, "Is Davanagere delivered?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.referencedStopId").value(secondStopId))
                .andExpect(jsonPath("$.data.answer").value(
                        "Stop Davanagere (stop 2 of 2) in active trip #" + tripId + " is PENDING."));

        mockMvc.perform(chat(cookie, "What is my next stop?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.referencedStopId").value(secondStopId))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "Next stop: Davanagere")));
    }

    @Test
    void tripSummaryUsesSavedTotals() throws Exception {
        Cookie cookie = registerAndLogin("assistant.summary@example.com");
        long tripId = readTripId(saveTrip(cookie, sampleTrip()));

        mockMvc.perform(chat(cookie, "Give me a summary of my route"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("TRIP_SUMMARY"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.answer").value("Active trip #" + tripId
                        + " is a CAR open route from Bengaluru with 2 stops. "
                        + "Total saved distance: 435.0 km. Total saved duration: 7 h 40 min. "
                        + "0 of 2 stops delivered. Remaining stops: 2. "
                        + "Optimized stop sequence: 1. Mysuru, 2. Davanagere. Vehicle type: CAR."));
    }

    @Test
    void noActiveTripIsReportedWithoutInventingData() throws Exception {
        Cookie cookie = registerAndLogin("assistant.empty@example.com");

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("ACTIVE_TRIP_PROGRESS"))
                .andExpect(jsonPath("$.data.tripId").value(nullValue()))
                .andExpect(jsonPath("$.data.deliveredStopCount").value(nullValue()))
                .andExpect(jsonPath("$.data.answer").value(
                        "You have no active trip. Save an optimized route as a trip first."));

        mockMvc.perform(chat(cookie, "Show my trip history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("TRIP_HISTORY"))
                .andExpect(jsonPath("$.data.answer").value("You have no saved trips."));
    }

    @Test
    void historyIsScopedToTheAuthenticatedUser() throws Exception {
        Cookie ownerCookie = registerAndLogin("assistant.history.owner@example.com");
        Cookie otherCookie = registerAndLogin("assistant.history.other@example.com");
        long firstId = readTripId(saveTrip(ownerCookie, sampleTrip()));
        long secondId = readTripId(saveTrip(ownerCookie, secondTripRequest()));

        mockMvc.perform(chat(ownerCookie, "Show my trip history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("TRIP_HISTORY"))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "You have 2 saved trips.")))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "#" + secondId + " ACTIVE")))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "#" + firstId + " COMPLETED")));

        mockMvc.perform(chat(otherCookie, "Show my trip history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.answer").value("You have no saved trips."));
    }

    @Test
    void unknownQuestionListsSupportedTopics() throws Exception {
        Cookie cookie = registerAndLogin("assistant.unknown@example.com");

        mockMvc.perform(chat(cookie, "What is the weather on Mars?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("UNKNOWN"))
                .andExpect(jsonPath("$.data.answer").value(org.hamcrest.Matchers.containsString(
                        "questions about your saved trips")));
    }

    private org.springframework.test.web.servlet.RequestBuilder chat(Cookie cookie, String message) throws Exception {
        return post("/api/v1/assistant/chat")
                .cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new AssistantChatRequest(message)));
    }

    private MvcResult saveTrip(Cookie cookie, SaveTripRequest request) throws Exception {
        return mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn();
    }

    private SaveTripRequest sampleTrip() {
        return new SaveTripRequest(
                null,
                location("Bengaluru", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                435_000.0,
                27_600.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1, location("Mysuru", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2, location("Davanagere", 14.4644, 75.9218),
                                290_000.0, 18_000.0)
                )
        );
    }

    private SaveTripRequest secondTripRequest() {
        return new SaveTripRequest(
                null,
                location("Bengaluru", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                460_000.0,
                29_000.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1, location("Mysuru", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2, location("Hubballi", 15.3647, 75.1240),
                                315_000.0, 19_400.0)
                )
        );
    }

    private static LocationPointDto location(String label, double latitude, double longitude) {
        return new LocationPointDto(label, label + ", Karnataka, India", latitude, longitude,
                null, "Karnataka", "IN");
    }

    private static long readTripId(MvcResult result) throws Exception {
        return new ObjectMapper().readTree(result.getResponse().getContentAsString())
                .path("data").path("id").asLong();
    }

    private Cookie registerAndLogin(String email) throws Exception {
        RegisterRequest register = new RegisterRequest("Assistant Tester", email, "Password@123", "Password@123");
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
