import { useQuery } from "@tanstack/react-query";
import { configApi } from "./api";

export function useAppConfig() {
  return useQuery({
    queryKey: ["app-config"],
    queryFn: configApi.get,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
