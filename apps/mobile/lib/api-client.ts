import { authClient } from "./auth-client";
import { env } from "./env";

/** A failed API answer: the message, and the HTTP status behind it. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type FetchOptions = {
  params?: Record<string, string | number | boolean | undefined>;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function apiFetch<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { params, method = "GET" } = options;
  // The API validates the input of every write as an object, even an empty one.
  const body = options.body ?? (method === "GET" || method === "DELETE" ? undefined : {});

  // Build URL with query params
  let url = `${env.EXPO_PUBLIC_API_URL}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  // Get cookies from better-auth expo client for authenticated requests
  const cookies = await authClient.getCookie();
  const headers: Record<string, string> = {
    Cookie: cookies,
  };

  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "omit", // Don't auto-include credentials, we set cookies manually
  });

  if (!response.ok) {
    // The routes answer `{ message }` (oRPC); the middleware before them, `{ error: { message } }`.
    const problem = await response.json().catch(() => null);
    throw new ApiError(
      problem?.message || problem?.error?.message || `HTTP ${response.status}`,
      response.status,
    );
  }

  return response.json();
}
