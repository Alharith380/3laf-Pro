export type ApiMeta = {
  page: number;
  limit: number;
  total: number;
};

export type ApiResponse<T> = {
  success: true;
  data: T;
  meta?: ApiMeta;
};

export type ApiErrorResponse = {
  success: false;
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
};

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details: unknown[] = [],
  ) {
    super(message);
  }
}

function getApiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "/api/v1";
}

function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("auth_token");
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem("auth_token", token);
  else window.localStorage.removeItem("auth_token");
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options?: { idempotencyKey?: string },
): Promise<T> {
  if (process.env.NEXT_PUBLIC_MOCK_API === "1") {
    const { isMockApiEnabled, mockApiRequest } = await import("./mock-api");
    if (isMockApiEnabled()) {
      try {
        const body = init.body && !(init.body instanceof FormData) ? JSON.parse(String(init.body)) : undefined;
        return await mockApiRequest<T>(path, init.method ?? "GET", body);
      } catch (caught) {
        if (caught && typeof caught === "object" && "code" in caught) {
          const mockError = caught as { code: string; message: string; status: number; details?: unknown[] };
          throw new ApiError(mockError.code, mockError.message, mockError.status, mockError.details ?? []);
        }
        throw caught;
      }
    }
  }
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  headers.set("X-Request-Id", requestId);
  if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options?.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  let payload: ApiResponse<T> | ApiErrorResponse;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("BAD_REQUEST", "تعذر قراءة استجابة الخادم", response.status);
  }

  if (!response.ok || !payload.success) {
    const error = (payload as ApiErrorResponse).error;
    throw new ApiError(
      error?.code ?? "BAD_REQUEST",
      error?.message ?? "حدث خطأ غير متوقع",
      response.status,
      error?.details ?? [],
    );
  }

  return (payload as ApiResponse<T>).data;
}

/** Non-JSON responses (CSV export) bypass the success envelope and are read as text. */
export async function downloadText(path: string): Promise<string> {
  if (process.env.NEXT_PUBLIC_MOCK_API === "1") {
    const { isMockApiEnabled, mockApiRequest } = await import("./mock-api");
    if (isMockApiEnabled()) {
      const data = await mockApiRequest<unknown>(path, "GET");
      return typeof data === "string" ? data : JSON.stringify(data);
    }
  }
  const headers = new Headers({ Accept: "text/csv" });
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers });
  if (!response.ok) {
    let payload: ApiErrorResponse | undefined;
    try { payload = await response.json() as ApiErrorResponse; } catch { /* non-JSON error body */ }
    throw new ApiError(
      payload?.error?.code ?? "BAD_REQUEST",
      payload?.error?.message ?? "تعذر تنزيل الملف",
      response.status,
      payload?.error?.details ?? [],
    );
  }
  return response.text();
}

export const api = {
  get: <T>(path: string) => apiRequest<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    apiRequest<T>(
      path,
      { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) },
      { idempotencyKey },
    ),
  patch: <T>(path: string, body: unknown) =>
    apiRequest<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  download: downloadText,
};
