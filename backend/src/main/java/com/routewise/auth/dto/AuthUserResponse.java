package com.routewise.auth.dto;

import com.routewise.auth.entity.User;
import java.time.Instant;

/**
 * Public-safe representation of an authenticated user (never exposes password hash).
 */
public record AuthUserResponse(
        Long id,
        String fullName,
        String email,
        Instant createdAt,
        Instant updatedAt
) {
    public static AuthUserResponse from(User user) {
        return new AuthUserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}
