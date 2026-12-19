import { useQuery } from '@tanstack/react-query';
import { config } from '@config';

interface HealthResponse {
  status: string;
  version?: string;
}

async function fetchBackendVersion(): Promise<string | null> {
  try {
    const healthUrl = new URL('/health', config.API_BASE_URL).toString();
    const response = await fetch(healthUrl, { cache: 'no-store' });
    if (!response.ok) return null;
    const data: HealthResponse = await response.json();
    return data.version ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetches the live backend deploy version from GET /health.
 * Cached for 5 minutes; fails silently if offline/unreachable.
 */
export function useBackendVersion(): string | null {
  const { data } = useQuery({
    queryKey: ['system', 'backend-version'],
    queryFn: fetchBackendVersion,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  return data ?? null;
}
