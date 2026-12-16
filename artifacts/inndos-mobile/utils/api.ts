import Constants from "expo-constants";

export type UnauthorizedHandler = (token: string) => void | Promise<void>;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/** Fetch helper for authenticated requests made outside the generated API client. */
export async function fetchAuthenticated(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = /^Bearer\s+(.+)$/i.exec(headers.get("authorization") ?? "")?.[1];
  const response = await fetch(input, { ...init, headers });

  if (response.status === 401 && token && unauthorizedHandler) {
    try {
      await unauthorizedHandler(token);
    } catch {
      // Keep the original response available to the screen's error handling.
    }
  }

  return response;
}

/**
 * The mobile app runs outside the web reverse proxy, so requests must always
 * use an absolute origin. The domain can be supplied with or without https.
 */
export function getApiBaseUrl(): string {
  const environmentDomain = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  const configuredDomain = Constants.expoConfig?.extra?.apiDomain as string | undefined;
  // Development needs the Replit host so Expo Go can reach the workspace.
  // Release builds must use the production domain baked into app.json, even
  // if a stale build-time environment value is still present.
  const raw = __DEV__
    ? environmentDomain || configuredDomain || ""
    : configuredDomain || environmentDomain || "";

  if (!raw) return "";
  return raw.startsWith("http://") || raw.startsWith("https://")
    ? raw.replace(/\/+$/, "")
    : `https://${raw.replace(/\/+$/, "")}`;
}