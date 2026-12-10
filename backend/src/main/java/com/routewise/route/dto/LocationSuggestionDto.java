package com.routewise.route.dto;

/**
 * Normalized India-restricted location suggestion returned by geocoding autocomplete and reverse lookup.
 */
public record LocationSuggestionDto(
        String placeId,
        String label,
        String formattedAddress,
        String city,
        String district,
        String state,
        String countryCode,
        double latitude,
        double longitude,
        boolean inKarnataka,
        String provider,
        boolean fallback
) {
}
