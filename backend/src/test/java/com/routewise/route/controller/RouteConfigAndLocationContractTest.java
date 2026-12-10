package com.routewise.route.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.routewise.auth.dto.RegisterRequest;
import com.routewise.route.dto.LocationSuggestionDto;
import com.routewise.route.service.LocationSearchService;
import jakarta.servlet.http.Cookie;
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
class RouteConfigAndLocationContractTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private LocationSearchService locationSearchService;

    @Test
    void routeConfigIsPublicAndReportsCapabilitiesWithoutSecrets() throws Exception {
        mockMvc.perform(get("/api/v1/routes/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.vehicles.length()").value(4))
                .andExpect(jsonPath("$.data.vehicles[3].id").value("WALKING"))
                .andExpect(jsonPath("$.data.vehicles[3].motorized").value(false))
                .andExpect(jsonPath("$.data.priorities.length()").value(5))
                .andExpect(jsonPath("$.data.limits.exactHeldKarpMaxDestinations").value(12))
                .andExpect(jsonPath("$.data.providerStatus.geoapifyConfigured").value(false))
                .andExpect(jsonPath("$.data.providerStatus.geocodingFallbackActive").value(true));
    }

    @Test
    void locationEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/locations/autocomplete").param("q", "Bengaluru"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/locations/reverse").param("lat", "12.9716").param("lon", "77.5946"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void authenticatedLocationAutocompleteValidatesInputAndReturnsSuggestions() throws Exception {
        Cookie authCookie = registerAndLogin("planner.user@example.com");

        mockMvc.perform(get("/api/v1/locations/autocomplete")
                        .cookie(authCookie)
                        .param("q", "a"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/v1/locations/reverse")
                        .cookie(authCookie)
                        .param("lat", "51.5072")
                        .param("lon", "-0.1276"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        when(locationSearchService.autocomplete("Bengaluru", 6)).thenReturn(List.of(
                new LocationSuggestionDto(
                        "geo:1", "Bengaluru", "Bengaluru, Karnataka, India",
                        "Bengaluru", "Bengaluru Urban", "Karnataka", "IN",
                        12.9716, 77.5946, true, "geoapify", false
                )
        ));

        mockMvc.perform(get("/api/v1/locations/autocomplete")
                        .cookie(authCookie)
                        .param("q", "Bengaluru"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].label").value("Bengaluru"))
                .andExpect(jsonPath("$.data[0].inKarnataka").value(true));
    }

    private Cookie registerAndLogin(String email) throws Exception {
        RegisterRequest register = new RegisterRequest("Planner Tester", email, "Password@123", "Password@123");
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
