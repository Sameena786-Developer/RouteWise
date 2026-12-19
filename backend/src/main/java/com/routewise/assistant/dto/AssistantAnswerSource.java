package com.routewise.assistant.dto;

/**
 * Where the final answer text came from.
 * RULE_BASED means the backend built the answer from saved trip data without an LLM.
 * GEMINI means Gemini reworded a backend-built answer and all factual tokens were checked.
 */
public enum AssistantAnswerSource {
    RULE_BASED,
    GEMINI
}
