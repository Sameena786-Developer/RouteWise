package com.routewise.route.provider;

import com.routewise.route.dto.LocationSuggestionDto;
import java.util.List;
import java.util.Optional;

/**
 * Provider abstraction for India-restricted location autocomplete and reverse geocoding.
 */
public interface GeocodingProvider {

    String providerName();

    boolean isAvailable();

    List<LocationSuggestionDto> autocomplete(String query, int limit);

    Optional<LocationSuggestionDto> reverseGeocode(double latitude, double longitude);
}
