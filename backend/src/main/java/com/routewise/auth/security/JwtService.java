package com.routewise.auth.security;

import com.routewise.auth.entity.User;
import com.routewise.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Generates and validates signed HS256 JWT tokens for RouteWise authentication.
 */
@Service
public class JwtService {

    private final AppProperties appProperties;

    public JwtService(AppProperties appProperties) {
        this.appProperties = appProperties;
    }

    public String generateToken(User user) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + getExpirationMs());

        return Jwts.builder()
                .subject(String.valueOf(user.getId()))
                .claim("email", user.getEmail())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(getSigningKey())
                .compact();
    }

    public Long extractUserId(String token) {
        Claims claims = parseClaims(token);
        return Long.parseLong(claims.getSubject());
    }

    public boolean isTokenValid(String token) {
        try {
            Claims claims = parseClaims(token);
            return claims.getExpiration() != null && claims.getExpiration().after(new Date());
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    public long getExpirationMs() {
        return appProperties.security() != null && appProperties.security().jwtExpirationMs() > 0
                ? appProperties.security().jwtExpirationMs()
                : 86_400_000L;
    }

    public String getCookieName() {
        return appProperties.security() != null && StringUtils.hasText(appProperties.security().cookieName())
                ? appProperties.security().cookieName()
                : "rw_access_token";
    }

    public boolean isCookieSecure() {
        return appProperties.security() != null && appProperties.security().cookieSecure();
    }

    private Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private SecretKey getSigningKey() {
        String rawSecret = appProperties.security() != null ? appProperties.security().jwtSecret() : null;
        if (!StringUtils.hasText(rawSecret)) {
            throw new IllegalStateException("JWT_SECRET must be configured in the environment");
        }
        byte[] keyBytes = rawSecret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            try {
                keyBytes = MessageDigest.getInstance("SHA-256").digest(keyBytes);
            } catch (NoSuchAlgorithmException ex) {
                throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
            }
        }
        return Keys.hmacShaKeyFor(keyBytes);
    }
}
