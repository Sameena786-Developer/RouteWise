package com.routewise.assistant.dto;

/**
 * Supported assistant intents. The assistant only answers from saved trip data.
 */
public enum AssistantIntent {
    ACTIVE_TRIP_PROGRESS,
    NEXT_STOP,
    STOP_STATUS,
    TRIP_SUMMARY,
    TRIP_HISTORY,
    UNKNOWN
}
