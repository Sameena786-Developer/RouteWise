package com.routewise.user.controller;

import com.routewise.auth.dto.AuthUserResponse;
import com.routewise.auth.entity.User;
import com.routewise.common.exception.ApiException;
import com.routewise.common.response.ApiResponse;
import com.routewise.user.service.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes authenticated user profile endpoints.
 */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<AuthUserResponse>> getCurrentUser(@AuthenticationPrincipal User principal) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Authentication required");
        }
        AuthUserResponse profile = userService.getCurrentUserProfile(principal.getId());
        return ResponseEntity.ok(ApiResponse.ok("User profile retrieved", profile));
    }
}
