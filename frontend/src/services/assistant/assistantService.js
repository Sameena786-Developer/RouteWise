import { apiRequest } from '../api/apiClient';

/**
 * POST /api/v1/assistant/chat.
 * The backend builds the answer from saved trip data. The frontend only sends the question text.
 */
export async function askAssistant(message, options = {}) {
  const response = await apiRequest('/assistant/chat', {
    method: 'POST',
    body: { message },
    timeoutMs: 15000,
    ...options,
  });
  return response?.data ?? null;
}
