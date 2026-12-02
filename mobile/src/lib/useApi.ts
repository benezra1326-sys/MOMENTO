import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText } from "./api";

/** Charge une ressource de l'API, avec rechargement (tirer pour actualiser). */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const [refreshing, setRefreshing] = useState(false);
  const alive = useRef(true);

  const load = useCallback(
    async (mode: "initial" | "refresh" | "silent" = "initial") => {
      if (!path) return;
      if (mode === "refresh") setRefreshing(true);
      else if (mode === "initial") setLoading(true);
      try {
        const d = await api<T>(path);
        if (!alive.current) return;
        setData(d);
        setError(null);
      } catch (e) {
        if (alive.current) setError(errorText(e));
      } finally {
        if (alive.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [path],
  );

  useEffect(() => {
    alive.current = true;
    void load("initial");
    return () => {
      alive.current = false;
    };
  }, [load]);

  return { data, setData, error, loading, refreshing, reload: () => load("silent"), refresh: () => load("refresh") };
}
