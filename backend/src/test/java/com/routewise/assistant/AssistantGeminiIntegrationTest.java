package com.routewise.assistant;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.assistant.dto.AssistantChatRequest;
import com.routewise.assistant.service.GeminiAssistantClient;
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
import java.util.Optional;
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
class AssistantGeminiIntegrationTest {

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

    @MockitoBean
    private GeminiAssistantClient geminiAssistantClient;

    @BeforeEach
    void cleanDatabase() {
        tripStopRepository.deleteAll();
        tripRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void geminiClassifiesIntentAndRewritesGroundedAnswer() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.ok@example.com");
        long tripId = readTripId(saveTrip(cookie));
        long firstStopId = firstStopId(cookie, tripId);

        when(geminiAssistantClient.isAvailable()).thenReturn(true);
        when(geminiAssistantClient.generate(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            if (prompt.startsWith("You classify")) {
                return Optional.of("NEXT_STOP");
            }
            return Optional.of("Your next stop is Mysuru (stop 1 of 2) in active trip #" + tripId
                    + ". The saved leg is 145.0 km and 2 h 40 min.");
        });

        mockMvc.perform(chat(cookie, "What happens now?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("NEXT_STOP"))
                .andExpect(jsonPath("$.data.answerSource").value("GEMINI"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.referencedStopId").value(firstStopId))
                .andExpect(jsonPath("$.data.answer").value("Your next stop is Mysuru (stop 1 of 2) in active trip #"
                        + tripId + ". The saved leg is 145.0 km and 2 h 40 min."));
        verify(geminiAssistantClient, times(2)).generate(anyString());
    }

    @Test
    void geminiInventedNumberIsRejectedAndRuleAnswerIsUsed() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.invent@example.com");
        long tripId = readTripId(saveTrip(cookie));

        when(geminiAssistantClient.isAvailable()).thenReturn(true);
        when(geminiAssistantClient.generate(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            if (prompt.startsWith("You classify")) {
                return Optional.of("ACTIVE_TRIP_PROGRESS");
            }
            return Optional.of("Active trip #99 has 9 stops: 0 delivered and 9 pending.");
        });

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("ACTIVE_TRIP_PROGRESS"))
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.answer").value("Active trip #" + tripId
                        + " has 2 stops: 0 delivered and 2 pending. Progress: 0%. Total stops: 2. Completed: 0. Pending: 2. Completed deliveries: none. Remaining deliveries: Mysuru, Davanagere. Remaining saved leg duration: 7 h 40 min."));
    }

    @Test
    void geminiDroppedNumberIsRejectedAndRuleAnswerIsUsed() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.drop@example.com");
        long tripId = readTripId(saveTrip(cookie));

        when(geminiAssistantClient.isAvailable()).thenReturn(true);
        when(geminiAssistantClient.generate(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            if (prompt.startsWith("You classify")) {
                return Optional.of("ACTIVE_TRIP_PROGRESS");
            }
            return Optional.of("Your trip has some stops that are still pending.");
        });

        mockMvc.perform(chat(cookie, "How many stops are left?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.answer").value(containsString("Remaining saved leg duration")));
    }

    @Test
    void geminiFailureFallsBackToRuleBasedAnswer() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.fail@example.com");
        long tripId = readTripId(saveTrip(cookie));

        when(geminiAssistantClient.isAvailable()).thenReturn(true);
        when(geminiAssistantClient.generate(anyString())).thenReturn(Optional.empty());

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("ACTIVE_TRIP_PROGRESS"))
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId))
                .andExpect(jsonPath("$.data.answer").value("Active trip #" + tripId
                        + " has 2 stops: 0 delivered and 2 pending. Progress: 0%. Total stops: 2. Completed: 0. Pending: 2. Completed deliveries: none. Remaining deliveries: Mysuru, Davanagere. Remaining saved leg duration: 7 h 40 min."));
    }

    @Test
    void invalidGeminiIntentKeepsRuleIntent() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.badintent@example.com");
        long tripId = readTripId(saveTrip(cookie));

        when(geminiAssistantClient.isAvailable()).thenReturn(true);
        when(geminiAssistantClient.generate(anyString())).thenAnswer(invocation -> {
            String prompt = invocation.getArgument(0);
            if (prompt.startsWith("You classify")) {
                return Optional.of("WEATHER_REPORT");
            }
            return Optional.empty();
        });

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.intent").value("ACTIVE_TRIP_PROGRESS"))
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId));
    }

    @Test
    void rulePathDoesNotCallGeminiWhenUnavailable() throws Exception {
        Cookie cookie = registerAndLogin("assistant.gemini.off@example.com");
        long tripId = readTripId(saveTrip(cookie));

        when(geminiAssistantClient.isAvailable()).thenReturn(false);

        mockMvc.perform(chat(cookie, "What is my delivery progress?"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.answerSource").value("RULE_BASED"))
                .andExpect(jsonPath("$.data.tripId").value(tripId));

        verify(geminiAssistantClient, never()).generate(anyString());
    }

    private org.springframework.test.web.servlet.RequestBuilder chat(Cookie cookie, String message) throws Exception {
        return post("/api/v1/assistant/chat")
                .cookie(cookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new AssistantChatRequest(message)));
    }

    private MvcResult saveTrip(Cookie cookie) throws Exception {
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
                        new SaveTripRequest.SavedStop(2, 2, location("Davanagere", 14.4644, 75.9218),
                                290_000.0, 18_000.0)
                )
        );
        return mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andReturn();
    }

    private long firstStopId(Cookie cookie, long tripId) throws Exception {
        MvcResult detail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();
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
