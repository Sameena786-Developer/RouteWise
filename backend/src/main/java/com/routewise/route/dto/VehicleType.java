package com.routewise.route.dto;

/**
 * Supported vehicle and travel modes for RouteWise planning.
 * WALKING is a non-motorized travel mode and never carries fuel consumption or fuel cost.
 */
public enum VehicleType {
    CAR("Car", true, "drive", "driving"),
    MOTORCYCLE("Motorcycle", true, "motorcycle", "driving"),
    VAN("Van", true, "light_truck", "driving"),
    WALKING("Walking", false, "walk", "foot");

    private final String displayName;
    private final boolean motorized;
    private final String geoapifyMode;
    private final String osrmProfile;

    VehicleType(String displayName, boolean motorized, String geoapifyMode, String osrmProfile) {
        this.displayName = displayName;
        this.motorized = motorized;
        this.geoapifyMode = geoapifyMode;
        this.osrmProfile = osrmProfile;
    }

    public String getDisplayName() {
        return displayName;
    }

    public boolean isMotorized() {
        return motorized;
    }

    public String getGeoapifyMode() {
        return geoapifyMode;
    }

    public String getOsrmProfile() {
        return osrmProfile;
    }
}
