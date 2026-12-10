package com.routewise.route.provider;

/**
 * Geographic bounds and region heuristics for India-only restriction and Karnataka prioritization.
 */
public final class IndiaGeoBounds {

    public static final double INDIA_MIN_LAT = 6.0;
    public static final double INDIA_MAX_LAT = 37.5;
    public static final double INDIA_MIN_LON = 68.0;
    public static final double INDIA_MAX_LON = 97.5;

    public static final double KARNATAKA_MIN_LAT = 11.5;
    public static final double KARNATAKA_MAX_LAT = 18.5;
    public static final double KARNATAKA_MIN_LON = 74.0;
    public static final double KARNATAKA_MAX_LON = 78.6;

    // Geographic center of Karnataka (near Davanagere / Haveri)
    public static final double KARNATAKA_CENTER_LAT = 14.65;
    public static final double KARNATAKA_CENTER_LON = 75.75;

    private IndiaGeoBounds() {
    }

    public static boolean isWithinIndia(double lat, double lon) {
        return lat >= INDIA_MIN_LAT && lat <= INDIA_MAX_LAT
                && lon >= INDIA_MIN_LON && lon <= INDIA_MAX_LON;
    }

    public static boolean isLikelyKarnataka(String state, double lat, double lon) {
        if (state != null && state.toLowerCase().contains("karnataka")) {
            return true;
        }
        return lat >= KARNATAKA_MIN_LAT && lat <= KARNATAKA_MAX_LAT
                && lon >= KARNATAKA_MIN_LON && lon <= KARNATAKA_MAX_LON;
    }

    public static boolean isIndiaCountryCode(String countryCode) {
        return countryCode != null && "IN".equalsIgnoreCase(countryCode.trim());
    }
}
