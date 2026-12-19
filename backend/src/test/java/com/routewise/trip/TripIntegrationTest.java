package com.routewise.trip;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
import com.routewise.trip.entity.Trip;
import com.routewise.trip.entity.TripStatus;
import com.routewise.trip.repository.TripRepository;
import com.routewise.trip.repository.TripStopRepository;
import com.routewise.trip.service.TripService;
import com.routewise.trip.service.TripService.SaveTripResult;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@AutoConfigureMockMvc
class TripIntegrationTest {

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

    @Autowired
    private TripService tripService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoBean
    private RoutingGatewayService routingGatewayService;

    @BeforeEach
    void cleanDatabase() {
        tripStopRepository.deleteAll();
        tripRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void saveTripRequiresAuthentication() throws Exception {
        mockMvc.perform(post("/api/v1/trips")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void saveTripPersistsOptimizedSnapshotWithoutRecalculatingRoute() throws Exception {
        Cookie cookie = registerAndLogin("trip.saver@example.com");
        SaveTripRequest request = sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600);

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andExpect(jsonPath("$.data.vehicleType").value("CAR"))
                .andExpect(jsonPath("$.data.origin.label").value("Bengaluru"))
                .andExpect(jsonPath("$.data.totalDistanceMeters").value(435_000.0))
                .andExpect(jsonPath("$.data.totalDurationSeconds").value(27_600.0))
                .andExpect(jsonPath("$.data.stopCount").value(2))
                .andExpect(jsonPath("$.data.deliveredStopCount").value(0))
                .andExpect(jsonPath("$.data.completedAt").value(nullValue()))
                .andExpect(jsonPath("$.data.stops.length()").value(2))
                .andExpect(jsonPath("$.data.stops[0].stopSequence").value(1))
                .andExpect(jsonPath("$.data.stops[0].location.label").value("Mysuru"))
                .andExpect(jsonPath("$.data.stops[0].inputOrder").value(1))
                .andExpect(jsonPath("$.data.stops[0].legDistanceMeters").value(145_000.0))
                .andExpect(jsonPath("$.data.stops[0].legDurationSeconds").value(9_600.0))
                .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.stops[0].deliveredAt").value(nullValue()))
                .andExpect(jsonPath("$.data.stops[1].stopSequence").value(2))
                .andExpect(jsonPath("$.data.stops[1].location.label").value("Davanagere"));

        verifyNoInteractions(routingGatewayService);
    }

    @Test
    void retriedSaveDoesNotCreateDuplicateTrip() throws Exception {
        Cookie cookie = registerAndLogin("trip.retry@example.com");
        SaveTripRequest request = sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600);
        String payload = objectMapper.writeValueAsString(request);

        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "save-key-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andReturn();
        long tripId = readTripId(first);

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "save-key-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(tripId))
                .andExpect(jsonPath("$.data.status").value("ACTIVE"));

        // Same request without an idempotency key must also return the active trip.
        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(tripId));

        org.assertj.core.api.Assertions.assertThat(tripRepository.count()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(tripStopRepository.count()).isEqualTo(2);
    }

    @Test
    void newTripCompletesPreviousActiveTripAndKeepsHistory() throws Exception {
        Cookie cookie = registerAndLogin("trip.history@example.com");

        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long firstId = readTripId(first);

        SaveTripRequest secondRequest = new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                460_000.0,
                29_000.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2,
                                location("Hubballi", "Hubballi, Karnataka, India", 15.3647, 75.1240),
                                315_000.0, 19_400.0)
                )
        );

        MvcResult second = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondRequest)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"))
                .andReturn();
        long secondId = readTripId(second);

        mockMvc.perform(get("/api/v1/trips").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].id").value(secondId))
                .andExpect(jsonPath("$.data[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.data[1].id").value(firstId))
                .andExpect(jsonPath("$.data[1].status").value("COMPLETED"))
                .andExpect(jsonPath("$.data[1].completedAt").value(org.hamcrest.Matchers.notNullValue()));

        mockMvc.perform(get("/api/v1/trips/" + firstId).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.stops.length()").value(2))
                .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("PENDING"));

        mockMvc.perform(get("/api/v1/trips/active").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(secondId));

        org.assertj.core.api.Assertions.assertThat(
                tripRepository.findByUser_IdAndStatus(
                        userRepository.findByEmailIgnoreCase("trip.history@example.com").orElseThrow().getId(),
                        com.routewise.trip.entity.TripStatus.ACTIVE
                )
        ).isPresent();
    }

    @Test
    void ownershipAndStatusRulesAreEnforcedForTripAndStopAccess() throws Exception {
        Cookie ownerCookie = registerAndLogin("trip.owner@example.com");
        Cookie otherCookie = registerAndLogin("trip.other@example.com");

        // First trip is active, then completed by saving a second trip.
        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(ownerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long completedTripId = readTripId(first);
        MvcResult completedDetail = mockMvc.perform(get("/api/v1/trips/" + completedTripId).cookie(ownerCookie))
                .andExpect(status().isOk())
                .andReturn();
        long completedStopId = objectMapper.readTree(completedDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        SaveTripRequest secondRequest = new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                460_000.0,
                29_000.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2,
                                location("Hubballi", "Hubballi, Karnataka, India", 15.3647, 75.1240),
                                315_000.0, 19_400.0)
                )
        );
        MvcResult second = mockMvc.perform(post("/api/v1/trips")
                        .cookie(ownerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondRequest)))
                .andExpect(status().isCreated())
                .andReturn();
        long activeTripId = readTripId(second);
        MvcResult activeDetail = mockMvc.perform(get("/api/v1/trips/" + activeTripId).cookie(ownerCookie))
                .andExpect(status().isOk())
                .andReturn();
        long activeStopId = objectMapper.readTree(activeDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        // Another user cannot see or change the owner's trips or stops.
        mockMvc.perform(get("/api/v1/trips/" + activeTripId).cookie(otherCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(get("/api/v1/trips").cookie(otherCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(0));
        mockMvc.perform(get("/api/v1/trips/active").cookie(otherCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("NO_ACTIVE_TRIP"));
        mockMvc.perform(patch("/api/v1/trips/" + activeTripId + "/stops/" + activeStopId + "/delivered")
                        .cookie(otherCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("TRIP_NOT_FOUND"));

        // A stop from another trip of the same user is not valid for the active trip.
        mockMvc.perform(patch("/api/v1/trips/" + activeTripId + "/stops/" + completedStopId + "/delivered")
                        .cookie(ownerCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("STOP_NOT_FOUND"));

        // Completed history cannot be changed.
        mockMvc.perform(patch("/api/v1/trips/" + completedTripId + "/stops/" + completedStopId + "/delivered")
                        .cookie(ownerCookie))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("TRIP_NOT_ACTIVE"));
    }

    @Test
    void markStopDeliveredUpdatesStatusOnceAndStaysIdempotent() throws Exception {
        Cookie cookie = registerAndLogin("trip.delivery@example.com");

        MvcResult created = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long tripId = readTripId(created);
        MvcResult detail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        long stopId = objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();
        String updatedAtBefore = objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("updatedAt").asText();
        Thread.sleep(25);

        mockMvc.perform(patch("/api/v1/trips/" + tripId + "/stops/" + stopId + "/delivered")
                        .cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.deliveryStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.data.deliveredAt").value(org.hamcrest.Matchers.notNullValue()));
        // Read the stored timestamps so H2 microsecond rounding does not affect the comparison.
        MvcResult storedDetail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        var storedData = objectMapper.readTree(storedDetail.getResponse().getContentAsString()).path("data");
        String storedDeliveredAt = storedData.path("stops").get(0).path("deliveredAt").asText();
        String updatedAtAfterDelivery = storedData.path("updatedAt").asText();
        assertThat(updatedAtAfterDelivery).isNotEqualTo(updatedAtBefore);

        // Calling again returns the same delivered stop without changing deliveredAt or updatedAt.
        mockMvc.perform(patch("/api/v1/trips/" + tripId + "/stops/" + stopId + "/delivered").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveryStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.data.deliveredAt").value(storedDeliveredAt));

        mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveredStopCount").value(1))
                .andExpect(jsonPath("$.data.updatedAt").value(updatedAtAfterDelivery))
                .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("DELIVERED"))
                .andExpect(jsonPath("$.data.stops[1].deliveryStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.stops[1].deliveredAt").value(nullValue()));
    }

    @Test
    void concurrentDeliveriesOnSameStopKeepOneDeliveredTimestamp() throws Exception {
        Cookie cookie = registerAndLogin("trip.delivery.concurrent@example.com");
        MvcResult created = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long tripId = readTripId(created);
        MvcResult detail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        long stopId = objectMapper.readTree(detail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        List<MvcResult> results = runConcurrently(
                () -> mockMvc.perform(patch("/api/v1/trips/" + tripId + "/stops/" + stopId + "/delivered")
                                .cookie(cookie))
                        .andReturn(),
                () -> mockMvc.perform(patch("/api/v1/trips/" + tripId + "/stops/" + stopId + "/delivered")
                                .cookie(cookie))
                        .andReturn()
        );

        List<String> deliveredAts = new ArrayList<>();
        for (MvcResult result : results) {
            assertThat(result.getResponse().getStatus()).isEqualTo(200);
            var data = objectMapper.readTree(result.getResponse().getContentAsString()).path("data");
            assertThat(data.path("deliveryStatus").asText()).isEqualTo("DELIVERED");
            deliveredAts.add(data.path("deliveredAt").asText());
        }
        // Compare at millisecond precision because H2 rounds stored timestamps to microseconds.
        java.util.Set<java.time.Instant> deliveredAtMillis = new HashSet<>();
        for (String deliveredAt : deliveredAts) {
            deliveredAtMillis.add(java.time.Instant.parse(deliveredAt)
                    .truncatedTo(java.time.temporal.ChronoUnit.MILLIS));
        }
        assertThat(deliveredAtMillis).hasSize(1);

        MvcResult storedDetail = mockMvc.perform(get("/api/v1/trips/" + tripId).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveredStopCount").value(1))
                .andReturn();
        String storedDeliveredAt = objectMapper.readTree(storedDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("deliveredAt").asText();
        assertThat(java.time.Instant.parse(storedDeliveredAt)
                .truncatedTo(java.time.temporal.ChronoUnit.MILLIS)).isEqualTo(deliveredAtMillis.iterator().next());
    }

    @Test
    void deliveryRacingWithNewTripSeesTripReplacedBeforeUpdate() throws Exception {
        String email = "trip.delivery.race@example.com";
        Cookie cookie = registerAndLogin(email);
        Long userId = userRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long oldTripId = readTripId(first);
        MvcResult oldDetail = mockMvc.perform(get("/api/v1/trips/" + oldTripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        long oldStopId = objectMapper.readTree(oldDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        SaveTripRequest replacement = secondTripRequest();
        TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
        CountDownLatch lockHeld = new CountDownLatch(1);
        CountDownLatch releaseLock = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Long> saver = executor.submit(() -> transactionTemplate.execute(status -> {
                tripRepository.lockUserRow(userId);
                lockHeld.countDown();
                awaitLatch(releaseLock);
                return tripService.saveTrip(userId, "race-new-trip", replacement).trip().id();
            }));
            awaitLatch(lockHeld);

            Future<MvcResult> deliverer = executor.submit(() -> mockMvc.perform(
                            patch("/api/v1/trips/" + oldTripId + "/stops/" + oldStopId + "/delivered")
                                    .cookie(cookie))
                    .andReturn());

            Thread.sleep(300);
            assertThat(deliverer.isDone()).isFalse();

            releaseLock.countDown();
            long newTripId = saver.get(10, TimeUnit.SECONDS);
            MvcResult result = deliverer.get(10, TimeUnit.SECONDS);

            assertThat(result.getResponse().getStatus()).isEqualTo(409);
            String body = result.getResponse().getContentAsString();
            assertThat(objectMapper.readTree(body).path("error").path("code").asText())
                    .isEqualTo("TRIP_NOT_ACTIVE");

            mockMvc.perform(get("/api/v1/trips/" + oldTripId).cookie(cookie))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                    .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("PENDING"))
                    .andExpect(jsonPath("$.data.stops[0].deliveredAt").value(nullValue()));
            mockMvc.perform(get("/api/v1/trips/active").cookie(cookie))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.id").value(newTripId));
        } finally {
            releaseLock.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void markDeliveredRejectsCompletedTrip() throws Exception {
        Cookie cookie = registerAndLogin("trip.delivery.completed@example.com");
        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long completedTripId = readTripId(first);
        MvcResult completedDetail = mockMvc.perform(get("/api/v1/trips/" + completedTripId).cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        long completedStopId = objectMapper.readTree(completedDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondTripRequest())))
                .andExpect(status().isCreated());

        mockMvc.perform(patch("/api/v1/trips/" + completedTripId + "/stops/" + completedStopId + "/delivered")
                        .cookie(cookie))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("TRIP_NOT_ACTIVE"));

        mockMvc.perform(get("/api/v1/trips/" + completedTripId).cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("PENDING"))
                .andExpect(jsonPath("$.data.stops[0].deliveredAt").value(nullValue()));
    }

    @Test
    void markDeliveredRejectsStopFromAnotherTripOrAnotherUser() throws Exception {
        Cookie ownerCookie = registerAndLogin("trip.delivery.stop.owner@example.com");
        Cookie otherCookie = registerAndLogin("trip.delivery.stop.other@example.com");
        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(ownerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long oldTripId = readTripId(first);
        MvcResult oldDetail = mockMvc.perform(get("/api/v1/trips/" + oldTripId).cookie(ownerCookie))
                .andExpect(status().isOk())
                .andReturn();
        long oldStopId = objectMapper.readTree(oldDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        MvcResult second = mockMvc.perform(post("/api/v1/trips")
                        .cookie(ownerCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondTripRequest())))
                .andExpect(status().isCreated())
                .andReturn();
        long activeTripId = readTripId(second);
        MvcResult activeDetail = mockMvc.perform(get("/api/v1/trips/" + activeTripId).cookie(ownerCookie))
                .andExpect(status().isOk())
                .andReturn();
        long activeStopId = objectMapper.readTree(activeDetail.getResponse().getContentAsString())
                .path("data").path("stops").get(0).path("id").asLong();

        mockMvc.perform(patch("/api/v1/trips/" + activeTripId + "/stops/" + oldStopId + "/delivered")
                        .cookie(ownerCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("STOP_NOT_FOUND"));

        mockMvc.perform(patch("/api/v1/trips/" + activeTripId + "/stops/" + activeStopId + "/delivered")
                        .cookie(otherCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(get("/api/v1/trips/" + activeTripId).cookie(ownerCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveredStopCount").value(0))
                .andExpect(jsonPath("$.data.stops[0].deliveryStatus").value("PENDING"));
    }

    @Test
    void saveTripRejectsInvalidSequencesAndTotals() throws Exception {
        Cookie cookie = registerAndLogin("trip.invalid@example.com");

        SaveTripRequest emptyStops = new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR, false, 0.0, 0.0, List.of()
        );
        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(emptyStops)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        SaveTripRequest duplicateVisitOrder = new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR, false, 290_000.0, 19_200.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(1, 2,
                                location("Davanagere", "Davanagere, Karnataka, India", 14.4644, 75.9218),
                                145_000.0, 9_600.0)
                )
        );
        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(duplicateVisitOrder)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        SaveTripRequest wrongTotal = new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR, false, 500_000.0, 19_200.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2,
                                location("Davanagere", "Davanagere, Karnataka, India", 14.4644, 75.9218),
                                145_000.0, 9_600.0)
                )
        );
        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(wrongTotal)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        org.assertj.core.api.Assertions.assertThat(tripRepository.count()).isZero();
    }

    // Concurrency tests run against H2 in MySQL mode with LOCK_TIMEOUT=10000.
    // H2 MVCC/locking semantics differ from MySQL InnoDB (for example REPEATABLE READ snapshots),
    // so these tests exercise the locking order and idempotency logic, not MySQL isolation itself.

    @Test
    void saveRechecksIdempotencyKeyAfterWaitingForUserLock() throws Exception {
        String email = "trip.lock.recheck@example.com";
        Cookie cookie = registerAndLogin(email);
        Long userId = userRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
        SaveTripRequest request = sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600);
        String payload = objectMapper.writeValueAsString(request);

        TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
        CountDownLatch lockHeld = new CountDownLatch(1);
        CountDownLatch releaseLock = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Long> holder = executor.submit(() -> transactionTemplate.execute(status -> {
                tripRepository.lockUserRow(userId);
                lockHeld.countDown();
                awaitLatch(releaseLock);
                SaveTripResult result = tripService.saveTrip(userId, "lock-key", request);
                return result.trip().id();
            }));
            awaitLatch(lockHeld);

            Future<MvcResult> saver = executor.submit(() -> mockMvc.perform(post("/api/v1/trips")
                            .cookie(cookie)
                            .header("Idempotency-Key", "lock-key")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andReturn());

            Thread.sleep(300);
            assertThat(saver.isDone()).isFalse();

            releaseLock.countDown();
            long tripId = holder.get(10, TimeUnit.SECONDS);
            MvcResult result = saver.get(10, TimeUnit.SECONDS);

            assertThat(result.getResponse().getStatus()).isEqualTo(200);
            assertThat(readTripId(result)).isEqualTo(tripId);
            assertThat(tripRepository.count()).isEqualTo(1);
            assertThat(tripStopRepository.count()).isEqualTo(2);
        } finally {
            releaseLock.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void concurrentSavesWithSameKeyCreateOneTripAndBothReturnIt() throws Exception {
        Cookie cookie = registerAndLogin("trip.concurrent.same@example.com");
        SaveTripRequest request = sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600);
        String payload = objectMapper.writeValueAsString(request);

        List<MvcResult> results = runConcurrently(
                () -> mockMvc.perform(post("/api/v1/trips")
                                .cookie(cookie)
                                .header("Idempotency-Key", "same-key")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andReturn(),
                () -> mockMvc.perform(post("/api/v1/trips")
                                .cookie(cookie)
                                .header("Idempotency-Key", "same-key")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andReturn()
        );

        List<Integer> statuses = new ArrayList<>();
        List<Long> ids = new ArrayList<>();
        for (MvcResult result : results) {
            statuses.add(result.getResponse().getStatus());
            ids.add(readTripId(result));
        }
        statuses.sort(Integer::compareTo);
        assertThat(statuses).containsExactly(200, 201);
        assertThat(new HashSet<>(ids)).hasSize(1);
        assertThat(tripRepository.count()).isEqualTo(1);
        assertThat(tripStopRepository.count()).isEqualTo(2);
    }

    @Test
    void concurrentSavesWithDifferentKeysKeepOneActiveTrip() throws Exception {
        String email = "trip.concurrent.different@example.com";
        Cookie cookie = registerAndLogin(email);
        Long userId = userRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
        String firstPayload = objectMapper.writeValueAsString(
                sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600));
        String secondPayload = objectMapper.writeValueAsString(secondTripRequest());

        List<MvcResult> results = runConcurrently(
                () -> mockMvc.perform(post("/api/v1/trips")
                                .cookie(cookie)
                                .header("Idempotency-Key", "different-key-a")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(firstPayload))
                        .andReturn(),
                () -> mockMvc.perform(post("/api/v1/trips")
                                .cookie(cookie)
                                .header("Idempotency-Key", "different-key-b")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(secondPayload))
                        .andReturn()
        );

        List<Long> ids = new ArrayList<>();
        for (MvcResult result : results) {
            assertThat(result.getResponse().getStatus()).isEqualTo(201);
            ids.add(readTripId(result));
        }
        assertThat(new HashSet<>(ids)).hasSize(2);

        List<Trip> trips = tripRepository.findByUser_IdOrderByCreatedAtDesc(userId);
        assertThat(trips).hasSize(2);
        assertThat(trips.stream().filter(trip -> trip.getStatus() == TripStatus.ACTIVE).count()).isEqualTo(1);
        assertThat(trips.stream()
                .filter(trip -> trip.getStatus() == TripStatus.COMPLETED && trip.getCompletedAt() != null)
                .count()).isEqualTo(1);
        assertThat(tripStopRepository.count()).isEqualTo(4);
    }

    @Test
    void sameKeyWithDifferentPayloadReturnsIdempotencyConflict() throws Exception {
        Cookie cookie = registerAndLogin("trip.conflict@example.com");
        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "conflict-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600))))
                .andExpect(status().isCreated())
                .andReturn();
        long tripId = readTripId(first);

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "conflict-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(secondTripRequest())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("IDEMPOTENCY_CONFLICT"));

        assertThat(tripRepository.count()).isEqualTo(1);
        assertThat(tripStopRepository.count()).isEqualTo(2);
        mockMvc.perform(get("/api/v1/trips/active").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(tripId));
    }

    @Test
    void retryWithOldKeyReturnsOriginalCompletedTripWithoutChangingActiveTrip() throws Exception {
        Cookie cookie = registerAndLogin("trip.retry.history@example.com");
        String firstPayload = objectMapper.writeValueAsString(
                sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600));
        String secondPayload = objectMapper.writeValueAsString(secondTripRequest());

        MvcResult first = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "retry-old")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(firstPayload))
                .andExpect(status().isCreated())
                .andReturn();
        long firstId = readTripId(first);

        MvcResult second = mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "retry-new")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondPayload))
                .andExpect(status().isCreated())
                .andReturn();
        long secondId = readTripId(second);

        mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "retry-old")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(firstPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(firstId))
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        mockMvc.perform(get("/api/v1/trips/active").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(secondId));
        assertThat(tripRepository.count()).isEqualTo(2);
    }

    @Test
    void switchingBetweenActiveTripsKeepsOneActiveAndFullHistory() throws Exception {
        Cookie cookie = registerAndLogin("trip.switch@example.com");
        String payloadA = objectMapper.writeValueAsString(
                sampleTrip("Bengaluru", "Mysuru", 145_000, 9_600));
        String payloadB = objectMapper.writeValueAsString(secondTripRequest());

        long firstA = readTripId(mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "switch-a1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadA))
                .andExpect(status().isCreated())
                .andReturn());
        long firstB = readTripId(mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "switch-b1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadB))
                .andExpect(status().isCreated())
                .andReturn());
        long secondA = readTripId(mockMvc.perform(post("/api/v1/trips")
                        .cookie(cookie)
                        .header("Idempotency-Key", "switch-a2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadA))
                .andExpect(status().isCreated())
                .andReturn());

        assertThat(new HashSet<>(List.of(firstA, firstB, secondA))).hasSize(3);
        mockMvc.perform(get("/api/v1/trips/active").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(secondA));
        mockMvc.perform(get("/api/v1/trips").cookie(cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(3))
                .andExpect(jsonPath("$.data[0].id").value(secondA))
                .andExpect(jsonPath("$.data[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$.data[1].status").value("COMPLETED"))
                .andExpect(jsonPath("$.data[2].status").value("COMPLETED"));
        assertThat(tripRepository.count()).isEqualTo(3);
        assertThat(tripStopRepository.count()).isEqualTo(6);
    }

    private SaveTripRequest secondTripRequest() {
        return new SaveTripRequest(
                null,
                location("Bengaluru", "Bengaluru, Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                460_000.0,
                29_000.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location("Mysuru", "Mysuru, Karnataka, India", 12.2958, 76.6394),
                                145_000.0, 9_600.0),
                        new SaveTripRequest.SavedStop(2, 2,
                                location("Hubballi", "Hubballi, Karnataka, India", 15.3647, 75.1240),
                                315_000.0, 19_400.0)
                )
        );
    }

    @SafeVarargs
    private List<MvcResult> runConcurrently(Callable<MvcResult>... calls) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(calls.length);
        CountDownLatch ready = new CountDownLatch(calls.length);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<MvcResult>> futures = new ArrayList<>();
            for (Callable<MvcResult> call : calls) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(10, TimeUnit.SECONDS)) {
                        throw new IllegalStateException("Timed out waiting to start");
                    }
                    return call.call();
                }));
            }
            if (!ready.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting for workers");
            }
            start.countDown();
            List<MvcResult> results = new ArrayList<>();
            for (Future<MvcResult> future : futures) {
                results.add(future.get(30, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            executor.shutdownNow();
        }
    }

    private static void awaitLatch(CountDownLatch latch) {
        try {
            if (!latch.await(10, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Timed out waiting for latch");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for latch", ex);
        }
    }

    private SaveTripRequest sampleTrip(String originLabel, String firstStopLabel, double firstLegDistance, double firstLegDuration) {
        return new SaveTripRequest(
                null,
                location(originLabel, originLabel + ", Karnataka, India", 12.9716, 77.5946),
                VehicleType.CAR,
                false,
                435_000.0,
                27_600.0,
                List.of(
                        new SaveTripRequest.SavedStop(1, 1,
                                location(firstStopLabel, firstStopLabel + ", Karnataka, India", 12.2958, 76.6394),
                                firstLegDistance, firstLegDuration),
                        new SaveTripRequest.SavedStop(2, 2,
                                location("Davanagere", "Davanagere, Karnataka, India", 14.4644, 75.9218),
                                290_000.0, 18_000.0)
                )
        );
    }

    private static LocationPointDto location(String label, String formattedAddress, double latitude, double longitude) {
        return new LocationPointDto(label, formattedAddress, latitude, longitude, null, "Karnataka", "IN");
    }

    private static long readTripId(MvcResult result) throws Exception {
        return new ObjectMapper().readTree(result.getResponse().getContentAsString())
                .path("data").path("id").asLong();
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
