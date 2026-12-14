import { useQuery } from "@tanstack/react-query";
import { useSync } from "@/components/shell";
import { cacheGet, cacheSet, isNetwork } from "@/lib/offline";

export function useFirmQuery<T>(key: string, fn: () => Promise<T>) {
  const { rev, offline } = useSync();
  return useQuery({
    queryKey: [key, rev || "off"],
    enabled: rev > 0 || offline,
    queryFn: async () => {
      try {
        const data = await fn();
        cacheSet(key, data);
        return data;
      } catch (error) {
        if (isNetwork(error)) {
          const cached = cacheGet<T>(key);
          if (cached) return cached;
        }
        throw error;
      }
    },
  });
}
