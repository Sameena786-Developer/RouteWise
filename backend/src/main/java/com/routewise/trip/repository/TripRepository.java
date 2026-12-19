package com.routewise.trip.repository;

import com.routewise.trip.entity.Trip;
import com.routewise.trip.entity.TripStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TripRepository extends JpaRepository<Trip, Long> {

    Optional<Trip> findByIdAndUser_Id(Long id, Long userId);

    List<Trip> findByUser_IdOrderByCreatedAtDesc(Long userId);

    Optional<Trip> findByUser_IdAndStatus(Long userId, TripStatus status);

    Optional<Trip> findByUser_IdAndIdempotencyKey(Long userId, String idempotencyKey);

    /**
     * Locking read so the idempotency check sees the latest committed trip after the user lock is held.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Trip t where t.user.id = :userId and t.idempotencyKey = :idempotencyKey")
    Optional<Trip> findByUserIdAndIdempotencyKeyForUpdate(
            @Param("userId") Long userId,
            @Param("idempotencyKey") String idempotencyKey
    );

    /**
     * Locking read so the active-trip lookup sees the latest committed trip after the user lock is held.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Trip t where t.user.id = :userId and t.status = :status")
    Optional<Trip> findByUserIdAndStatusForUpdate(
            @Param("userId") Long userId,
            @Param("status") TripStatus status
    );

    /**
     * Locking read so a delivery update sees the latest committed trip state after the user lock is held.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Trip t where t.id = :tripId and t.user.id = :userId")
    Optional<Trip> findByUserIdAndIdForUpdate(
            @Param("userId") Long userId,
            @Param("tripId") Long tripId
    );

    /**
     * Locks the owning user row so two concurrent saves cannot both create an ACTIVE trip.
     */
    @Query(value = "SELECT id FROM users WHERE id = :userId FOR UPDATE", nativeQuery = true)
    Long lockUserRow(@Param("userId") Long userId);
}
