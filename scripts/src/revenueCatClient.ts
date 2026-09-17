import { ReplitConnectors } from "@replit/connectors-sdk";

export async function getUncachableRevenueCatClient() {
  const connectors = new ReplitConnectors();
  return {
    request(path: string, init?: { method?: string; headers?: Record<string, string>; body?: unknown }) {
      return connectors.proxy("revenuecat", path, init);
    },
  };
}