const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = [] } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseJsonSafely(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Centralized HTTP client aligned with RouteWise backend ApiResponse / ApiErrorResponse contracts.
 * Sends HttpOnly authentication cookies automatically via credentials: 'include'.
 */
export async function apiRequest(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 8000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: options.method || 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal || controller.signal,
    });

    const payload = await parseJsonSafely(response);

    if (!response.ok) {
      const errorBody = payload?.error;
      throw new ApiClientError(
        errorBody?.message || `Request failed with status ${response.status}`,
        {
          status: response.status,
          code: errorBody?.code || 'HTTP_ERROR',
          details: errorBody?.details || [],
        }
      );
    }

    if (payload && payload.success === false) {
      throw new ApiClientError(
        payload.error?.message || 'Backend reported an unsuccessful response',
        {
          status: response.status,
          code: payload.error?.code || 'API_ERROR',
          details: payload.error?.details || [],
        }
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error.name === 'AbortError') {
      throw new ApiClientError('Backend request timed out', {
        status: 0,
        code: 'TIMEOUT',
      });
    }
    throw new ApiClientError('Unable to reach the RouteWise backend service', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
