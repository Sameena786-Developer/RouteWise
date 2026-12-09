package com.routewise.common.response;

import java.time.Instant;
import java.util.List;

/**
 * Standard envelope for error API responses.
 */
public record ApiErrorResponse(
        boolean success,
        ErrorBody error,
        Instant timestamp,
        String path
) {
    public record ErrorBody(String code, String message, List<String> details) {
    }

    public static ApiErrorResponse of(String code, String message, List<String> details, String path) {
        return new ApiErrorResponse(false, new ErrorBody(code, message, details), Instant.now(), path);
    }
}
