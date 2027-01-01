import "server-only";

export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number | null,
    detail: string,
  ) {
    super(`${provider}: ${detail}`);
    this.name = "ProviderError";
  }
}

const TIMEOUT_MS = 20_000;

export async function getJson(
  provider: string,
  url: URL,
  headers: Record<string, string> = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    // The URL can carry an API key, so it stays out of the message.
    const reason = error instanceof Error ? error.name : "unknown error";
    throw new ProviderError(provider, null, `request failed (${reason})`);
  }
  if (!response.ok) {
    throw new ProviderError(provider, response.status, `HTTP ${response.status}`);
  }
  return response.json();
}
