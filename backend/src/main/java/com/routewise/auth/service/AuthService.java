package com.routewise.auth.service;

import com.routewise.auth.dto.AuthUserResponse;
import com.routewise.auth.dto.LoginRequest;
import com.routewise.auth.dto.LoginResponse;
import com.routewise.auth.dto.RegisterRequest;
import com.routewise.auth.entity.User;
import com.routewise.auth.repository.UserRepository;
import com.routewise.auth.security.JwtService;
import com.routewise.common.exception.ApiException;
import java.time.Duration;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Handles user registration, credential verification, and HttpOnly JWT cookie issuance.
 */
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthUserResponse register(RegisterRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "PASSWORD_MISMATCH",
                    "Password and confirm password do not match"
            );
        }

        String normalizedEmail = normalizeEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_EMAIL",
                    "An account with this email address already exists"
            );
        }

        String trimmedName = request.fullName().trim();
        String passwordHash = passwordEncoder.encode(request.password());

        try {
            User savedUser = userRepository.save(new User(trimmedName, normalizedEmail, passwordHash));
            return AuthUserResponse.from(savedUser);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "DUPLICATE_EMAIL",
                    "An account with this email address already exists"
            );
        }
    }

    @Transactional(readOnly = true)
    public AuthLoginResult login(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED,
                        "INVALID_CREDENTIALS",
                        "Invalid email or password"
                ));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS",
                    "Invalid email or password"
            );
        }

        String jwt = jwtService.generateToken(user);
        ResponseCookie cookie = ResponseCookie.from(jwtService.getCookieName(), jwt)
                .httpOnly(true)
                .secure(jwtService.isCookieSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(Duration.ofMillis(jwtService.getExpirationMs()))
                .build();

        LoginResponse response = new LoginResponse(
                true,
                jwtService.getExpirationMs(),
                AuthUserResponse.from(user)
        );
        return new AuthLoginResult(response, cookie);
    }

    public ResponseCookie clearAuthCookie() {
        return ResponseCookie.from(jwtService.getCookieName(), "")
                .httpOnly(true)
                .secure(jwtService.isCookieSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(0)
                .build();
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public record AuthLoginResult(LoginResponse response, ResponseCookie cookie) {
    }
}
