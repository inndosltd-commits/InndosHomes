import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [currentOffering, setCurrentOffering] = useState<PurchasesOffering | null>(null);
  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const refresh = useCallback(async () => {
    if (!isConfigured) return;
    const [info, offerings] = await Promise.all([
      Purchases.getCustomerInfo(),
      Purchases.getOfferings(),
    ]);
    setCustomerInfo(info);
    setCurrentOffering(offerings.current ?? null);
  }, [isConfigured]);

  useEffect(() => {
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

  const purchase = useCallback(async (pkg: PurchasesPackage) => {
    if (!token) throw new Error("Sign in before purchasing a subscription.");
    setIsPurchasing(true);
    try {
      const result = await Purchases.purchasePackage(pkg);
      setCustomerInfo(result.customerInfo);
      await syncVerifiedSubscription(token);
      return result.customerInfo;
    } finally {
      setIsPurchasing(false);
    }
  }, [token]);

  const restore = useCallback(async () => {
    if (!token || !isConfigured) throw new Error("Sign in before restoring purchases.");
    setIsRestoring(true);
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
      await syncVerifiedSubscription(token);
      return info;
    } finally {
      setIsRestoring(false);
    }
  }, [isConfigured, token]);

  const value = useMemo(() => ({
    currentOffering,
    customerInfo,
    isConfigured,
    isLoading,
    isPurchasing,
    isRestoring,
    purchase,
    restore,
    refresh,
  }), [currentOffering, customerInfo, isConfigured, isLoading, isPurchasing, isRestoring, purchase, refresh, restore]);

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export function useSubscription() {
  const context = useContext(SubscriptionContext);
  if (!context) throw new Error("useSubscription must be used within SubscriptionProvider");
  return context;
}