import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCurrentUser, type AuthState } from "./auth";
import { localDemoPro } from "../billing/entitlement";

const AUTH_KEY = ["kivora", "auth"] as const;

/** Signed-in user + plan, resolved from the server. */
export function useAuth() {
  const query = useQuery<AuthState>({
    queryKey: AUTH_KEY,
    queryFn: () => getCurrentUser(),
    staleTime: 30_000,
    retry: false,
  });
  return {
    user: query.data?.user ?? null,
    plan: query.data?.plan ?? "free",
    isLoading: query.isLoading,
  };
}

/** Invalidate the cached auth state after sign-in/out or an upgrade. */
export function useRefreshAuth() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: AUTH_KEY });
}

/** Pro if the server says so, or the local demo flag is set (no-backend dev). */
export function useIsPro(): boolean {
  const { plan } = useAuth();
  return plan === "pro" || localDemoPro();
}
