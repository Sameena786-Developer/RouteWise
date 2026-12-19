package com.routewise.trip.entity;

import com.routewise.auth.entity.User;
import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import jakarta.persistence.CascadeType;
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
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * Persisted snapshot of an optimized route that a user explicitly saved.
 * The trip stores the route engine output as-is; it is never recomputed on save.
 */
@Entity
@Table(
        name = "trips",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_trips_user_idempotency", columnNames = {"user_id", "idempotency_key"})
        },
        indexes = {
                @Index(name = "idx_trips_user_status", columnList = "user_id, status"),
                @Index(name = "idx_trips_user_created", columnList = "user_id, created_at")
        }
)
public class Trip {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, foreignKey = @ForeignKey(name = "fk_trips_user"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private TripStatus status = TripStatus.ACTIVE;

    @Enumerated(EnumType.STRING)
    @Column(name = "vehicle_type", nullable = false, length = 20)
    private VehicleType vehicleType;

    @Column(name = "round_trip", nullable = false)
    private boolean roundTrip;

    @Column(name = "origin_label", nullable = false, length = 160)
    private String originLabel;

    @Column(name = "origin_formatted_address", length = 300)
    private String originFormattedAddress;

    @Column(name = "origin_latitude", nullable = false)
    private double originLatitude;

    @Column(name = "origin_longitude", nullable = false)
    private double originLongitude;

    @Column(name = "origin_place_id", length = 120)
    private String originPlaceId;

    @Column(name = "origin_state", length = 100)
    private String originState;

    @Column(name = "origin_country_code", length = 10)
    private String originCountryCode;

    @Column(name = "total_distance_meters", nullable = false)
    private double totalDistanceMeters;

    @Column(name = "total_duration_seconds", nullable = false)
    private double totalDurationSeconds;

    @Column(name = "idempotency_key", length = 100)
    private String idempotencyKey;

    @Column(name = "request_fingerprint", nullable = false, length = 64)
    private String requestFingerprint;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @OneToMany(mappedBy = "trip", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("stopSequence ASC")
    private List<TripStop> stops = new ArrayList<>();

    protected Trip() {
    }

    public Trip(
            User user,
            VehicleType vehicleType,
            boolean roundTrip,
            LocationPointDto origin,
            double totalDistanceMeters,
            double totalDurationSeconds,
            String idempotencyKey,
            String requestFingerprint
    ) {
        this.user = user;
        this.vehicleType = vehicleType;
        this.roundTrip = roundTrip;
        this.originLabel = origin.label().trim();
        this.originFormattedAddress = origin.formattedAddress();
        this.originLatitude = origin.latitude();
        this.originLongitude = origin.longitude();
        this.originPlaceId = origin.placeId();
        this.originState = origin.state();
        this.originCountryCode = origin.countryCode();
        this.totalDistanceMeters = totalDistanceMeters;
        this.totalDurationSeconds = totalDurationSeconds;
        this.idempotencyKey = idempotencyKey;
        this.requestFingerprint = requestFingerprint;
        this.status = TripStatus.ACTIVE;
    }

    public void addStop(TripStop stop) {
        stop.attachTo(this);
        this.stops.add(stop);
    }

    public void markCompleted(Instant when) {
        this.status = TripStatus.COMPLETED;
        this.completedAt = when;
    }

    public void touchUpdatedAt(Instant when) {
        this.updatedAt = when;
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

    public User getUser() {
        return user;
    }

    public TripStatus getStatus() {
        return status;
    }

    public VehicleType getVehicleType() {
        return vehicleType;
    }

    public boolean isRoundTrip() {
        return roundTrip;
    }

    public String getOriginLabel() {
        return originLabel;
    }

    public String getOriginFormattedAddress() {
        return originFormattedAddress;
    }

    public double getOriginLatitude() {
        return originLatitude;
    }

    public double getOriginLongitude() {
        return originLongitude;
    }

    public String getOriginPlaceId() {
        return originPlaceId;
    }

    public String getOriginState() {
        return originState;
    }

    public String getOriginCountryCode() {
        return originCountryCode;
    }

    public double getTotalDistanceMeters() {
        return totalDistanceMeters;
    }

    public double getTotalDurationSeconds() {
        return totalDurationSeconds;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public String getRequestFingerprint() {
        return requestFingerprint;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public List<TripStop> getStops() {
        return stops;
    }
}
