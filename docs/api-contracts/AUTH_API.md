# Authentication & User Profile API Contract

## Security Mechanism
- JWT (HS256) signed using `JWT_SECRET` (environment variable) with configurable expiration `JWT_EXPIRATION_MS` (default `86400000` ms / 24 hours).
- Issued via an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie (`rw_access_token`) on login so browser JavaScript never stores JWTs in `localStorage` or `sessionStorage`.
- `JwtAuthenticationFilter` resolves the JWT from the `rw_access_token` `HttpOnly` cookie (or `Authorization: Bearer <token>` header for API tooling).
- Frontend requests use `credentials: 'include'` with explicit CORS `allowedOrigins` (`allowCredentials: true`).

---

## 1. Register User
`POST /api/v1/auth/register`

### Authentication
None (public).

### Request DTO (`RegisterRequest`)
```json
{
  "fullName": "Alex Rivera",
  "email": "alex@example.com",
  "password": "Password@123",
  "confirmPassword": "Password@123"
}
```
Validation rules:
- `fullName`: required, trimmed, 2 to 100 characters.
- `email`: required, valid email format, max 254 characters, normalized lowercase.
- `password`: required, 8 to 100 characters, must include at least one uppercase letter, one lowercase letter, and one digit.
- `confirmPassword`: required, must match `password`.

### Response (`201 Created`)
`ApiResponse<AuthUserResponse>`
```json
{
  "success": true,
  "message": "Account registered successfully",
  "data": {
    "id": 5,
    "fullName": "Alex Rivera",
    "email": "alex@example.com",
    "createdAt": "2026-12-09T16:00:00Z",
    "updatedAt": "2026-12-09T16:00:00Z"
  },
  "timestamp": "2026-12-09T16:00:00Z"
}
```

### Error Cases
- `400 VALIDATION_ERROR`: missing/invalid fields or password mismatch.
- `409 DUPLICATE_EMAIL`: an account with the email already exists.

### Persistence Effects
- Inserts a new row into `users` with a BCrypt-hashed `password_hash`.

---

## 2. Login
`POST /api/v1/auth/login`

### Authentication
None (public).

### Request DTO (`LoginRequest`)
```json
{
  "email": "alex@example.com",
  "password": "Password@123"
}
```
Validation rules:
- `email`: required, valid email format.
- `password`: required.

### Response (`200 OK`)
Sets `Set-Cookie: rw_access_token=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`.
Body: `ApiResponse<LoginResponse>`
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "authenticated": true,
    "expiresInMs": 86400000,
    "user": {
      "id": 5,
      "fullName": "Alex Rivera",
      "email": "alex@example.com",
      "createdAt": "2026-12-09T16:00:00Z",
      "updatedAt": "2026-12-09T16:00:00Z"
    }
  },
  "timestamp": "2026-12-09T16:00:00Z"
}
```

### Error Cases
- `400 VALIDATION_ERROR`: missing or malformed email/password.
- `401 INVALID_CREDENTIALS`: unknown email or incorrect password (non-enumerating message).

---

## 3. Logout
`POST /api/v1/auth/logout`

### Authentication
Public (idempotent cookie clear).

### Response (`200 OK`)
Clears `rw_access_token` cookie (`Max-Age=0`).
```json
{
  "success": true,
  "message": "Logged out successfully",
  "data": null,
  "timestamp": "2026-12-09T16:00:00Z"
}
```

---

## 4. Current Authenticated User Profile
`GET /api/v1/users/me`

### Authentication
Required (valid `rw_access_token` cookie or `Authorization: Bearer <token>`).

### Response (`200 OK`)
`ApiResponse<AuthUserResponse>`
```json
{
  "success": true,
  "message": "User profile retrieved",
  "data": {
    "id": 5,
    "fullName": "Alex Rivera",
    "email": "alex@example.com",
    "createdAt": "2026-12-09T16:00:00Z",
    "updatedAt": "2026-12-09T16:00:00Z"
  },
  "timestamp": "2026-12-09T16:00:00Z"
}
```

### Error Cases
- `401 UNAUTHORIZED`: missing, expired, or invalid JWT.
