package com.routewise.route.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Validated geographic location point constrained within India bounds.
 */
public record LocationPointDto(
        @NotBlank(message = "Location label is required")
        @Size(max = 160, message = "Location label must not exceed 160 characters")
        String label,

        @Size(max = 300, message = "Formatted address must not exceed 300 characters")
        String formattedAddress,

        @NotNull(message = "Latitude is required")
        @DecimalMin(value = "6.0", message = "Latitude must be within India (6.0 to 37.5)")
        @DecimalMax(value = "37.5", message = "Latitude must be within India (6.0 to 37.5)")
        Double latitude,

        @NotNull(message = "Longitude is required")
        @DecimalMin(value = "68.0", message = "Longitude must be within India (68.0 to 97.5)")
        @DecimalMax(value = "97.5", message = "Longitude must be within India (68.0 to 97.5)")
        Double longitude,

        @Size(max = 120)
        String placeId,

        @Size(max = 100)
        String state,

        @Size(max = 10)
        String countryCode
) {
}
