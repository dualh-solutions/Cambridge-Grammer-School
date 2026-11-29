import { getAuth } from 'firebase/auth';
import type { ApiResponseBody } from '../../shared/types';

type RequestBody = Record<string, unknown>;

async function getIdToken(): Promise<string | null> {
  try {
    const { auth } = await import('./firebase');
    if (!auth) return null;
    const user = getAuth().currentUser ?? auth.currentUser;
    if (!user) return null;
    return user.getIdToken();
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiPost<T extends Record<string, unknown> = Record<string, never>>(
  path: string,
  body: RequestBody = {},
): Promise<T & { ok: true }> {
  const token = await getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  let data: ApiResponseBody<T>;
  try {
    data = (await response.json()) as ApiResponseBody<T>;
  } catch {
    throw new ApiError(
      'SERVER',
      `Unexpected server response (HTTP ${response.status})`,
      response.status,
    );
  }

  if (!data.ok) {
    throw new ApiError(data.code, data.message, response.status);
  }

  return data as T & { ok: true };
}
