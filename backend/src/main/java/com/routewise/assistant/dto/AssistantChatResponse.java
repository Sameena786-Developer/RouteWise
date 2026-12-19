package com.routewise.assistant.dto;

import com.routewise.trip.entity.TripStatus;

/**
 * Grounded assistant reply. Numeric and status fields come only from saved trip records.
 * Fields that do not apply to the question are null.
 */
public record AssistantChatResponse(
        String answer,
        AssistantIntent intent,
        AssistantAnswerSource answerSource,
        Long tripId,
        TripStatus tripStatus,
        Integer totalStopCount,
        Integer deliveredStopCount,
        Integer pendingStopCount,
        Long referencedStopId
) {
}
