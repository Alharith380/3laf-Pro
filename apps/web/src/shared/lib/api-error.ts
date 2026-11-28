import { ApiError } from "../../lib/api";
import { resolveError } from "./error-map";

/** Converts any thrown API value into a stable Arabic message for the UI. */
export function errorMessage(caught: unknown, fallback = "حدث خطأ غير متوقع"): string {
  if (caught instanceof ApiError) {
    return resolveError(caught.code, caught.message || fallback);
  }
  if (caught && typeof caught === "object" && "message" in caught) {
    const message = (caught as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

export function errorCode(caught: unknown): string {
  return caught instanceof ApiError ? caught.code : "";
}
