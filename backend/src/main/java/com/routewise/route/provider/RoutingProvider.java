package com.routewise.route.provider;

import com.routewise.route.dto.LocationPointDto;
import com.routewise.route.dto.VehicleType;
import java.util.List;

/**
 * Provider abstraction for real road-network matrix and multi-stop route geometry computation.
 */
public interface RoutingProvider {

    String providerName();

    boolean isAvailable();

    RouteMatrixResult computeMatrix(List<LocationPointDto> locations, VehicleType vehicleType);

    RouteDirectionsResult computeRoute(List<LocationPointDto> orderedLocations, VehicleType vehicleType);
}
