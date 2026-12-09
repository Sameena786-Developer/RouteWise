package com.routewise.auth.dto;

/**
 * Login confirmation payload; the signed JWT is transmitted in an HttpOnly cookie.
 */
public record LoginResponse(
        boolean authenticated,
        long expiresInMs,
        AuthUserResponse user
) {
}
