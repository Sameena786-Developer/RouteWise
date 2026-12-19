package com.routewise.trip.entity;

import com.routewise.route.dto.LocationPointDto;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * A single destination stop inside a saved trip, in optimized visiting order.
 * Delivery status starts as PENDING and changes only through an explicit user action.
 */
@Entity
@Table(
        name = "trip_stops",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_trip_stops_trip_sequence", columnNames = {"trip_id", "stop_sequence"})
        },
        indexes = {
                @Index(name = "idx_trip_stops_trip", columnList = "trip_id")
        }
)
public class TripStop {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "trip_id", nullable = false, foreignKey = @ForeignKey(name = "fk_trip_stops_trip"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Trip trip;

    @Column(name = "stop_sequence", nullable = false)
    private int stopSequence;

    @Column(name = "input_order", nullable = false)
    private int inputOrder;

    @Column(name = "label", nullable = false, length = 160)
    private String label;

    @Column(name = "formatted_address", length = 300)
    private String formattedAddress;

    @Column(name = "latitude", nullable = false)
    private double latitude;

    @Column(name = "longitude", nullable = false)
    private double longitude;

    @Column(name = "place_id", length = 120)
    private String placeId;

    @Column(name = "state", length = 100)
    private String state;

    @Column(name = "country_code", length = 10)
    private String countryCode;

    @Column(name = "leg_distance_meters", nullable = false)
    private double legDistanceMeters;

    @Column(name = "leg_duration_seconds", nullable = false)
    private double legDurationSeconds;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status", nullable = false, length = 20)
    private DeliveryStatus deliveryStatus = DeliveryStatus.PENDING;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected TripStop() {
    }

    public TripStop(
            int stopSequence,
            int inputOrder,
            LocationPointDto location,
            double legDistanceMeters,
            double legDurationSeconds
    ) {
        this.stopSequence = stopSequence;
        this.inputOrder = inputOrder;
        this.label = location.label().trim();
        this.formattedAddress = location.formattedAddress();
        this.latitude = location.latitude();
        this.longitude = location.longitude();
        this.placeId = location.placeId();
        this.state = location.state();
        this.countryCode = location.countryCode();
        this.legDistanceMeters = legDistanceMeters;
        this.legDurationSeconds = legDurationSeconds;
        this.deliveryStatus = DeliveryStatus.PENDING;
    }

    void attachTo(Trip trip) {
        this.trip = trip;
    }

    public void markDelivered(Instant when) {
        this.deliveryStatus = DeliveryStatus.DELIVERED;
        this.deliveredAt = when;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Trip getTrip() {
        return trip;
    }

    public int getStopSequence() {
        return stopSequence;
    }

    public int getInputOrder() {
        return inputOrder;
    }

    public String getLabel() {
        return label;
    }

    public String getFormattedAddress() {
        return formattedAddress;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public String getPlaceId() {
        return placeId;
    }

    public String getState() {
        return state;
    }

    public String getCountryCode() {
        return countryCode;
    }

    public double getLegDistanceMeters() {
        return legDistanceMeters;
    }

    public double getLegDurationSeconds() {
        return legDurationSeconds;
    }

    public DeliveryStatus getDeliveryStatus() {
        return deliveryStatus;
    }

    public Instant getDeliveredAt() {
        return deliveredAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
