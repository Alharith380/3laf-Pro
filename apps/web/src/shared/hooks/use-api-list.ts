"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";

export function useApiList<T>(path: string, cacheKey = path) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get<unknown>(path);
      setData(Array.isArray(response) ? response as T[] : []);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل البيانات");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { void reload(); }, [reload]);

  return { data, loading, error, reload, cacheKey };
}
