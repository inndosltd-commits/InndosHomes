import { getUncachableRevenueCatClient } from "./revenueCatClient";

const projectId = process.env.REVENUECAT_PROJECT_ID;
if (!projectId) throw new Error("REVENUECAT_PROJECT_ID is required");

type App = { id: string; type: string; name: string };
type Product = { id: string; app_id: string; store_identifier: string };
type Entitlement = { id: string; lookup_key: string };
type Offering = { id: string; lookup_key: string; is_current: boolean };
type Package = { id: string; lookup_key: string };
type ListResponse<T> = { items?: T[] };

async function seedRevenueCat() {
  const client = await getUncachableRevenueCatClient();

  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    allowedStatuses: number[] = [],
  ): Promise<T> {
    const response = await client.request(`/v2${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok && !allowedStatuses.includes(response.status)) {
      throw new Error(`${method} ${path} failed: ${response.status} ${payload.message ?? ""}`);
    }
    return payload;
  }

  const apps = (await request<ListResponse<App>>(`/projects/${projectId}/apps?limit=100`)).items ?? [];
  async function ensureApp(type: "app_store" | "play_store", name: string, details: object) {
    const existing = apps.find((app) => app.type === type);
    if (existing) return existing;
    return request<App>(`/projects/${projectId}/apps`, "POST", { name, type, ...details });
  }

  const ios = await ensureApp("app_store", "INNDOS iOS", {
    app_store: { bundle_id: "com.inndos.app" },
  });
  const android = await ensureApp("play_store", "INNDOS Android", {
    play_store: { package_name: "com.inndos.app" },
  });

  const products = (await request<ListResponse<Product>>(`/projects/${projectId}/products?limit=100`)).items ?? [];
  const productDefinitions = [
    { plan: "basic", displayName: "INNDOS Basic", ios: "inndos_basic_monthly", android: "inndos_basic_monthly:monthly" },
    { plan: "pro", displayName: "INNDOS Pro", ios: "inndos_pro_monthly", android: "inndos_pro_monthly:monthly" },
  ];

  for (const definition of productDefinitions) {
    for (const app of [ios, android]) {
      const storeIdentifier = app.type === "app_store" ? definition.ios : definition.android;
      if (!products.some((product) => product.app_id === app.id && product.store_identifier === storeIdentifier)) {
        await request(`/projects/${projectId}/products`, "POST", {
          store_identifier: storeIdentifier,
          app_id: app.id,
          type: "subscription",
          display_name: definition.displayName,
        });
      }
    }
  }

  const allProducts = (await request<ListResponse<Product>>(`/projects/${projectId}/products?limit=100`)).items ?? [];
  const paidProducts = allProducts.filter((product) =>
    product.store_identifier.startsWith("inndos_basic_") || product.store_identifier.startsWith("inndos_pro_"),
  );
  const entitlements = (await request<ListResponse<Entitlement>>(`/projects/${projectId}/entitlements?limit=100`)).items ?? [];
  const entitlement = entitlements.find((item) => item.lookup_key === "inndos_paid") ??
    await request<Entitlement>(`/projects/${projectId}/entitlements`, "POST", {
      lookup_key: "inndos_paid",
      display_name: "INNDOS Paid Plan",
    });
  await request(
    `/projects/${projectId}/entitlements/${entitlement.id}/actions/attach_products`,
    "POST",
    { product_ids: paidProducts.map((product) => product.id) },
    [422],
  );

  const offerings = (await request<ListResponse<Offering>>(`/projects/${projectId}/offerings?limit=100`)).items ?? [];
  const offering = offerings.find((item) => item.lookup_key === "default") ??
    await request<Offering>(`/projects/${projectId}/offerings`, "POST", {
      lookup_key: "default",
      display_name: "INNDOS Plans",
    });
  if (!offering.is_current) {
    await request(`/projects/${projectId}/offerings/${offering.id}`, "POST", { is_current: true });
  }
  const packages = (await request<ListResponse<Package>>(
    `/projects/${projectId}/offerings/${offering.id}/packages?limit=100`,
  )).items ?? [];
  for (const definition of productDefinitions) {
    const lookupKey = `${definition.plan}_monthly`;
    const pkg = packages.find((item) => item.lookup_key === lookupKey) ??
      await request<Package>(`/projects/${projectId}/offerings/${offering.id}/packages`, "POST", {
        lookup_key: lookupKey,
        display_name: `${definition.displayName} Monthly`,
      });
    await request(
      `/projects/${projectId}/packages/${pkg.id}/actions/attach_products`,
      "POST",
      {
        products: paidProducts
          .filter((product) => product.store_identifier.includes(`inndos_${definition.plan}_`))
          .map((product) => ({ product_id: product.id, eligibility_criteria: "all" })),
      },
      [422],
    );
  }

  const keys = await Promise.all(
    [ios, android].map(async (app) => ({
      app,
      keys: (await request<ListResponse<{ key: string; environment: string }>>(
        `/projects/${projectId}/apps/${app.id}/public_api_keys?limit=100`,
      )).items ?? [],
    })),
  );

  console.log(JSON.stringify({
    projectId,
    iosAppId: ios.id,
    androidAppId: android.id,
    keys: keys.map(({ app, keys: appKeys }) => ({ app: app.type, keys: appKeys })),
    note: "The RevenueCat project API currently exposes App Store and Play Store apps; use App Store sandbox and Google Play license testers for testing.",
  }, null, 2));
}

seedRevenueCat().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});