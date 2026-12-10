package com.routewise.route.provider;

import com.routewise.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Typed exception for external mapping/routing provider failures, timeouts, rate limits,
 * and unroutable location errors.
 */
public class ProviderRoutingException extends ApiException {

    public ProviderRoutingException(HttpStatus status, String code, String message) {
        super(status, code, message);
    }

    public static ProviderRoutingException timeout(String provider, String detail) {
        return new ProviderRoutingException(
                HttpStatus.GATEWAY_TIMEOUT,
                "PROVIDER_TIMEOUT",
                provider + " request timed out: " + detail
        );
    }

    public static ProviderRoutingException rateLimited(String provider) {
        return new ProviderRoutingException(
                HttpStatus.TOO_MANY_REQUESTS,
                "PROVIDER_RATE_LIMITED",
                provider + " rate limit exceeded. Please wait briefly and try again."
        );
    }

    public static ProviderRoutingException unavailable(String provider, String detail) {
        return new ProviderRoutingException(
                HttpStatus.BAD_GATEWAY,
                "PROVIDER_UNAVAILABLE",
                provider + " could not complete the request: " + detail
        );
    }

    public static ProviderRoutingException unroutable(String detail) {
        return new ProviderRoutingException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                "UNROUTABLE_LOCATION",
                detail
        );
    }
}
