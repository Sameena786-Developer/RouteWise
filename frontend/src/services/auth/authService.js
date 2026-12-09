import { apiRequest } from '../api/apiClient';

/**
 * Registers a new user account via POST /api/v1/auth/register.
 */
export async function registerUser({ fullName, email, password, confirmPassword }) {
  const response = await apiRequest('/auth/register', {
    method: 'POST',
    body: { fullName, email, password, confirmPassword },
  });
  return response?.data;
}

/**
 * Authenticates an existing user via POST /api/v1/auth/login (sets HttpOnly JWT cookie).
 */
export async function loginUser({ email, password }) {
  const response = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  return response?.data;
}

/**
 * Logs out the current session via POST /api/v1/auth/logout.
 */
export async function logoutUser() {
  await apiRequest('/auth/logout', {
    method: 'POST',
  });
}

/**
 * Retrieves the currently authenticated user profile from GET /api/v1/users/me.
 */
export async function fetchCurrentUser(options = {}) {
  const response = await apiRequest('/users/me', {
    method: 'GET',
    ...options,
  });
  return response?.data;
}
