import { ReplitConnectors } from "@replit/connectors-sdk";

const DEFAULT_PROJECT_ID = "proj6169e3f3";

type RevenueCatSubscription = {
  id: string;
  product_id: string | null;
  status?: string;
  gives_access?: boolean | null;
  current_period_ends_at?: number | null;
  current_period_starts_at?: number | null;
  auto_renewal_status?: string;
};

type RevenueCatProduct = {
  id: string;
  store_identifier: string;
};

type RevenueCatList<T> = { items?: T[] };

const connectors = new ReplitConnectors();

function projectId() {
  return process.env.REVENUECAT_PROJECT_ID?.trim() || DEFAULT_PROJECT_ID;
}

async function revenueCatRequest<T>(path: string): Promise<T | null> {
  const response = await connectors.proxy("revenuecat", path, { method: "GET" });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`RevenueCat request failed with ${response.status}`);
  }
  return response.json() as Promise<T>;
}

function isAccessGrantActive(subscription: RevenueCatSubscription) {
  const accessState = ["trialing", "active", "in_grace_period", "in_billing_retry"].includes(
    subscription.status ?? "",
  );
  const hasFutureExpiry =
    !subscription.current_period_ends_at ||
    subscription.current_period_ends_at > Date.now();
  return subscription.gives_access !== false && accessState && hasFutureExpiry;
}

function planForStoreIdentifier(identifier: string) {
  if (identifier.includes("inndos_pro_")) return "pro" as const;
  if (identifier.includes("inndos_basic_")) return "basic" as const;
  return null;
}

export type RevenueCatEntitlement = {
  plan: "basic" | "pro";
  endDate: string;
  billingMonths: 1;
  paymentMethod: "apple_iap" | "google_play_iap";
  subscriptionId: string;
};

export async function getRevenueCatEntitlement(
  userId: string,
): Promise<RevenueCatEntitlement | null> {
  const customerId = encodeURIComponent(userId);
  const subscriptions = await revenueCatRequest<RevenueCatList<RevenueCatSubscription>>(
    `/v2/projects/${projectId()}/customers/${customerId}/subscriptions?limit=100`,
  );
  if (!subscriptions?.items?.length) return null;

  const active = subscriptions.items
    .filter(isAccessGrantActive)
    .sort((a, b) => (b.current_period_ends_at ?? 0) - (a.current_period_ends_at ?? 0))[0];
  if (!active?.product_id) return null;

  const product = await revenueCatRequest<RevenueCatProduct>(
    `/v2/projects/${projectId()}/products/${encodeURIComponent(active.product_id)}`,
  );
  if (!product) return null;

  const plan = planForStoreIdentifier(product.store_identifier);
  if (!plan) return null;

  const endDate = new Date(active.current_period_ends_at ?? Date.now()).toISOString().slice(0, 10);
  const paymentMethod = product.store_identifier.includes(":")
    ? "google_play_iap"
    : "apple_iap";

  return {
    plan,
    endDate,
    billingMonths: 1,
    paymentMethod,
    subscriptionId: active.id,
  };
}