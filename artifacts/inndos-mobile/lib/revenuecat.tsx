import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import Purchases, {
  type CustomerInfo,
  type PurchasesPackage,
  type PurchasesOffering,
} from "react-native-purchases";
import { useAuth } from "@/context/AuthContext";
import { getApiBaseUrl } from "@/utils/api";

export const REVENUECAT_ENTITLEMENT_IDENTIFIER = "inndos_paid";

type SubscriptionContextValue = {
  currentOffering: PurchasesOffering | null;
  customerInfo: CustomerInfo | null;
  hasPaidEntitlement: boolean;
  isConfigured: boolean;
  isLoading: boolean;
  isPurchasing: boolean;
  isRestoring: boolean;
  purchase: (pkg: PurchasesPackage) => Promise<CustomerInfo>;
  restore: () => Promise<CustomerInfo>;
  refresh: () => Promise<void>;
};

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

function getApiKey() {
  if (Platform.OS === "ios") return process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  if (Platform.OS === "android") return process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  return undefined;
}

async function syncVerifiedSubscription(token: string) {
  const response = await fetch(`${getApiBaseUrl()}/api/subscriptions/revenuecat/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("The subscription could not be verified yet.");
}

async function syncAndVerifyIosSubscription(token: string): Promise<boolean> {
  const response = await fetch(`${getApiBaseUrl()}/api/subscriptions/revenuecat/sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("The subscription could not be verified yet.");

  const result = await response.json() as { synced?: boolean; plan?: string };
  return result.synced === true && (result.plan === "basic" || result.plan === "pro");
}

function logCustomerInfo(info: CustomerInfo, event: string, customerId: string | null) {
  if (!__DEV__) return;
  console.info("[RevenueCat] Customer info", {
    event,
    customerId: customerId ?? info.originalAppUserId,
    activeEntitlementIds: Object.keys(info.entitlements.active),
    activeProductIds: Object.values(info.entitlements.active).map((entitlement) => entitlement.productIdentifier),
  });
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { user, token, isLoading: isAuthLoading } = useAuth();
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [currentOffering, setCurrentOffering] = useState<PurchasesOffering | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const iosSdkConfiguredRef = useRef(false);
  const iosApiKeyRef = useRef<string | null>(null);
  const iosAppUserIdRef = useRef<string | null>(null);
  const iosRequestedUserIdRef = useRef<string | null>(null);
  const iosIdentityQueueRef = useRef<Promise<void>>(Promise.resolve());
  const iosCustomerInfoListenerRef = useRef<((info: CustomerInfo) => void) | null>(null);

  const isConfiguredForCurrentUser =
    Platform.OS === "ios"
      ? Boolean(user?.id && isConfigured && iosAppUserIdRef.current === user.id)
      : isConfigured;
  const customerInfoForCurrentUser =
    Platform.OS === "ios" && (!user?.id || iosAppUserIdRef.current !== user.id)
      ? null
      : customerInfo;
  const currentOfferingForCurrentUser =
    Platform.OS === "ios" && (!user?.id || iosAppUserIdRef.current !== user.id)
      ? null
      : currentOffering;

  const setCustomerInfoAndLog = useCallback((info: CustomerInfo, event: string) => {
    setCustomerInfo(info);
    if (Platform.OS === "ios") {
      logCustomerInfo(info, event, iosAppUserIdRef.current);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!isConfiguredForCurrentUser) return;
    const [info, offerings] = await Promise.all([
      Purchases.getCustomerInfo(),
      Purchases.getOfferings(),
    ]);
    setCustomerInfoAndLog(info, "refresh");
    setCurrentOffering(offerings.current ?? null);
  }, [isConfiguredForCurrentUser, setCustomerInfoAndLog]);

  useEffect(() => {
    if (Platform.OS === "ios") return;
    let cancelled = false;
    const apiKey = getApiKey();

    async function configure() {
      setIsLoading(true);
      setCustomerInfo(null);
      setCurrentOffering(null);
      if (!user || !apiKey || Platform.OS === "web") {
        setIsConfigured(false);
        setIsLoading(false);
        return;
      }

      try {
        Purchases.setLogLevel(__DEV__ ? Purchases.LOG_LEVEL.WARN : Purchases.LOG_LEVEL.ERROR);
        Purchases.configure({ apiKey, appUserID: user.id });
        const listener = (info: CustomerInfo) => {
          if (!cancelled) setCustomerInfo(info);
        };
        Purchases.addCustomerInfoUpdateListener(listener);
        const [info, offerings] = await Promise.all([
          Purchases.getCustomerInfo(),
          Purchases.getOfferings(),
        ]);
        if (cancelled) return;
        setCustomerInfo(info);
        setCurrentOffering(offerings.current ?? null);
        setIsConfigured(true);
        if (token) {
          await syncVerifiedSubscription(token).catch(() => undefined);
        }
        return () => Purchases.removeCustomerInfoUpdateListener(listener);
      } catch {
        if (!cancelled) setIsConfigured(false);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    let cleanup: (() => void) | undefined;
    void configure().then((result) => {
      cleanup = result;
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [token, user?.id]);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let cancelled = false;

    if (isAuthLoading) {
      setIsLoading(true);
      return () => {
        cancelled = true;
      };
    }

    const apiKey = getApiKey();
    const appUserId = user?.id ?? null;
    iosRequestedUserIdRef.current = appUserId;

    if (!apiKey) {
      setCustomerInfo(null);
      setCurrentOffering(null);
      setIsConfigured(false);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    if (!appUserId && !iosSdkConfiguredRef.current) {
      setCustomerInfo(null);
      setCurrentOffering(null);
      setIsConfigured(false);
      setIsLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const identityChanged =
      !iosSdkConfiguredRef.current || iosAppUserIdRef.current !== appUserId;
    if (identityChanged) {
      setIsLoading(true);
      setIsConfigured(false);
      setCustomerInfo(null);
      setCurrentOffering(null);
    }

    const operation = iosIdentityQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (cancelled) return;

        try {
          Purchases.setLogLevel(__DEV__ ? Purchases.LOG_LEVEL.WARN : Purchases.LOG_LEVEL.ERROR);
          let infoFromIdentityChange: CustomerInfo | null = null;

          if (!iosSdkConfiguredRef.current) {
            if (!appUserId) return;

            Purchases.configure({ apiKey, appUserID: appUserId });
            iosSdkConfiguredRef.current = true;
            iosApiKeyRef.current = apiKey;
            iosAppUserIdRef.current = appUserId;
          } else {
            if (iosApiKeyRef.current !== apiKey) {
              throw new Error("The RevenueCat API key changed. Restart the app to apply the new build configuration.");
            }

            if (iosAppUserIdRef.current !== appUserId) {
              if (appUserId) {
                const result = await Purchases.logIn(appUserId);
                infoFromIdentityChange = result.customerInfo;
                iosAppUserIdRef.current = appUserId;
              } else {
                await Purchases.logOut();
                iosAppUserIdRef.current = null;
              }
            }
          }

          if (appUserId && !iosCustomerInfoListenerRef.current) {
            const listener = (info: CustomerInfo) => {
              if (
                !iosAppUserIdRef.current ||
                iosAppUserIdRef.current !== iosRequestedUserIdRef.current
              ) {
                return;
              }
              setCustomerInfoAndLog(info, "customer info updated");
            };
            iosCustomerInfoListenerRef.current = listener;
            Purchases.addCustomerInfoUpdateListener(listener);
          }

          if (cancelled) return;
          if (!appUserId) {
            setCustomerInfo(null);
            setCurrentOffering(null);
            setIsConfigured(false);
            return;
          }

          setIsConfigured(true);
          const [info, offerings] = await Promise.all([
            infoFromIdentityChange
              ? Promise.resolve(infoFromIdentityChange)
              : Purchases.getCustomerInfo(),
            Purchases.getOfferings(),
          ]);
          if (cancelled) return;

          setCustomerInfoAndLog(info, identityChanged ? "identity changed" : "refresh");
          setCurrentOffering(offerings.current ?? null);
          setIsConfigured(true);
        } catch (error) {
          if (!cancelled) {
            const identityIsReady =
              Boolean(appUserId) &&
              iosSdkConfiguredRef.current &&
              iosAppUserIdRef.current === appUserId;
            setIsConfigured(identityIsReady);
            if (__DEV__) {
              console.warn(
                "[RevenueCat] iOS customer setup failed",
                error instanceof Error ? error.message : error,
              );
            }
          }
        } finally {
          if (!cancelled) setIsLoading(false);
        }
      });

    iosIdentityQueueRef.current = operation.catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthLoading, setCustomerInfoAndLog, token, user?.id]);

  useEffect(() => {
    if (Platform.OS !== "ios" || !isConfiguredForCurrentUser || !token || !user?.id) return;
    let cancelled = false;
    void syncAndVerifyIosSubscription(token).catch((error) => {
      if (!cancelled && __DEV__) {
        console.warn(
          "[RevenueCat] iOS server sync failed",
          error instanceof Error ? error.message : error,
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isConfiguredForCurrentUser, token, user?.id]);

  useEffect(() => () => {
    if (Platform.OS === "ios" && iosCustomerInfoListenerRef.current) {
      Purchases.removeCustomerInfoUpdateListener(iosCustomerInfoListenerRef.current);
      iosCustomerInfoListenerRef.current = null;
    }
  }, []);

  const purchase = useCallback(async (pkg: PurchasesPackage) => {
    if (!token) throw new Error("Sign in before purchasing a subscription.");
    if (Platform.OS === "ios" && !isConfiguredForCurrentUser) {
      throw new Error("RevenueCat is still switching to your account. Please try again shortly.");
    }
    setIsPurchasing(true);
    try {
      const result = await Purchases.purchasePackage(pkg);
      setCustomerInfoAndLog(result.customerInfo, "purchase");
      if (Platform.OS === "ios") {
        if (!result.customerInfo.entitlements.active[REVENUECAT_ENTITLEMENT_IDENTIFIER]) {
          throw new Error("Apple completed the purchase, but RevenueCat has not activated the INNDOS entitlement yet.");
        }
        const verified = await syncAndVerifyIosSubscription(token);
        if (!verified) {
          throw new Error("RevenueCat reports the purchase, but INNDOS has not verified it on the server yet.");
        }
      } else {
        await syncVerifiedSubscription(token);
      }
      return result.customerInfo;
    } finally {
      setIsPurchasing(false);
    }
  }, [isConfiguredForCurrentUser, setCustomerInfoAndLog, token]);

  const restore = useCallback(async () => {
    if (!token || !isConfiguredForCurrentUser) throw new Error("Sign in before restoring purchases.");
    setIsRestoring(true);
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfoAndLog(info, "restore");
      if (Platform.OS === "ios") {
        if (!info.entitlements.active[REVENUECAT_ENTITLEMENT_IDENTIFIER]) {
          throw new Error("No active INNDOS subscription was found for this Apple account.");
        }
        const verified = await syncAndVerifyIosSubscription(token);
        if (!verified) {
          throw new Error("RevenueCat reports the purchase, but INNDOS has not verified it on the server yet.");
        }
      } else {
        await syncVerifiedSubscription(token);
      }
      return info;
    } finally {
      setIsRestoring(false);
    }
  }, [isConfiguredForCurrentUser, setCustomerInfoAndLog, token]);

  const hasPaidEntitlement = Boolean(
    customerInfoForCurrentUser?.entitlements.active[REVENUECAT_ENTITLEMENT_IDENTIFIER],
  );

  const value = useMemo(() => ({
    currentOffering: currentOfferingForCurrentUser,
    customerInfo: customerInfoForCurrentUser,
    hasPaidEntitlement,
    isConfigured: isConfiguredForCurrentUser,
    isLoading,
    isPurchasing,
    isRestoring,
    purchase,
    restore,
    refresh,
  }), [currentOfferingForCurrentUser, customerInfoForCurrentUser, hasPaidEntitlement, isConfiguredForCurrentUser, isLoading, isPurchasing, isRestoring, purchase, refresh, restore]);

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription() {
  const context = useContext(SubscriptionContext);
  if (!context) throw new Error("useSubscription must be used within SubscriptionProvider");
  return context;
}