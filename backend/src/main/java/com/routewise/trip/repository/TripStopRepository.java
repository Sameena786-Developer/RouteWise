package com.routewise.trip.repository;

import com.routewise.trip.entity.TripStop;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TripStopRepository extends JpaRepository<TripStop, Long> {

    Optional<TripStop> findByIdAndTrip_Id(Long id, Long tripId);

    /**
     * Locking read scoped to the trip so a delivery update rechecks the stop after the user and trip locks.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from TripStop s where s.id = :stopId and s.trip.id = :tripId")
    Optional<TripStop> findByIdAndTripIdForUpdate(
            @Param("stopId") Long stopId,
            @Param("tripId") Long tripId
    );
}
