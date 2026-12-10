package com.routewise.route.controller;

import com.routewise.common.response.ApiResponse;
import com.routewise.route.dto.LocationSuggestionDto;
import com.routewise.route.service.LocationSearchService;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Authenticated endpoints for India-restricted, Karnataka-biased location autocomplete and reverse lookup.
 */
@RestController
@RequestMapping("/api/v1/locations")
@Validated
public class LocationController {

    private final LocationSearchService locationSearchService;

    public LocationController(LocationSearchService locationSearchService) {
        this.locationSearchService = locationSearchService;
    }

    @GetMapping("/autocomplete")
    public ResponseEntity<ApiResponse<List<LocationSuggestionDto>>> autocomplete(
            @RequestParam("q")
            @NotBlank(message = "Query parameter q is required")
            @Size(min = 2, max = 120, message = "Query must be between 2 and 120 characters")
            String query,
            @RequestParam(value = "limit", defaultValue = "6")
            @Min(value = 1, message = "Limit must be between 1 and 8")
            @Max(value = 8, message = "Limit must be between 1 and 8")
            int limit
    ) {
        List<LocationSuggestionDto> suggestions = locationSearchService.autocomplete(query, limit);
        return ResponseEntity.ok(ApiResponse.ok("Location suggestions retrieved", suggestions));
    }

    @GetMapping("/reverse")
    public ResponseEntity<ApiResponse<LocationSuggestionDto>> reverseGeocode(
            @RequestParam("lat")
            @DecimalMin(value = "6.0", message = "Latitude must be within India (6.0 to 37.5)")
            @DecimalMax(value = "37.5", message = "Latitude must be within India (6.0 to 37.5)")
            double latitude,
            @RequestParam("lon")
            @DecimalMin(value = "68.0", message = "Longitude must be within India (68.0 to 97.5)")
            @DecimalMax(value = "97.5", message = "Longitude must be within India (68.0 to 97.5)")
            double longitude
    ) {
        LocationSuggestionDto suggestion = locationSearchService.reverseGeocode(latitude, longitude);
        return ResponseEntity.ok(ApiResponse.ok("Location resolved", suggestion));
    }
}
