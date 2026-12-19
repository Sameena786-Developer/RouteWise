package com.routewise.assistant.controller;

import com.routewise.assistant.dto.AssistantChatRequest;
import com.routewise.assistant.dto.AssistantChatResponse;
import com.routewise.assistant.service.AssistantService;
import com.routewise.auth.entity.User;
import com.routewise.common.exception.ApiException;
import com.routewise.common.response.ApiResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes the grounded delivery assistant. Answers come only from the user's saved trips.
 */
@RestController
@RequestMapping("/api/v1/assistant")
public class AssistantController {

    private final AssistantService assistantService;

    public AssistantController(AssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/chat")
    public ResponseEntity<ApiResponse<AssistantChatResponse>> chat(
            @AuthenticationPrincipal User principal,
            @Valid @RequestBody AssistantChatRequest request
    ) {
        User user = requireUser(principal);
        AssistantChatResponse response = assistantService.chat(user.getId(), request);
        return ResponseEntity.ok(ApiResponse.ok("Assistant reply generated", response));
    }

    private static User requireUser(User principal) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Authentication required");
        }
        return principal;
    }
}
