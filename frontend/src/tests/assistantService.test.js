import { afterEach, describe, expect, it, vi } from 'vitest';
import { askAssistant } from '../services/assistant/assistantService';
import { ApiClientError } from '../services/api/apiClient';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('assistantService', () => {
  it('posts the message to the assistant chat endpoint and unwraps data', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message: 'Assistant reply generated',
          data: {
            answer: 'Active trip #12 has 2 stops: 1 delivered and 1 pending.',
            intent: 'ACTIVE_TRIP_PROGRESS',
            answerSource: 'RULE_BASED',
            tripId: 12,
            tripStatus: 'ACTIVE',
            totalStopCount: 2,
            deliveredStopCount: 1,
            pendingStopCount: 1,
            referencedStopId: null,
          },
        }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await askAssistant('What is my delivery progress?');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8080/api/v1/assistant/chat');
    expect(options.method).toBe('POST');
    expect(options.credentials).toBe('include');
    expect(JSON.parse(options.body)).toEqual({ message: 'What is my delivery progress?' });
    expect(data.intent).toBe('ACTIVE_TRIP_PROGRESS');
    expect(data.tripId).toBe(12);
  });

  it('throws an ApiClientError with the backend error code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 401,
        text: async () =>
          JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Authentication required', details: [] },
          }),
      }))
    );

    await expect(askAssistant('Show my trip history')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('maps a network failure to NETWORK_ERROR without fake data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );

    await expect(askAssistant('What is my next stop?')).rejects.toBeInstanceOf(ApiClientError);
  });
});
