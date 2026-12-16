import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useColors } from "@/hooks/useColors";
import { useSubscription } from "@/lib/revenuecat";
import { fetchAuthenticated, getApiBaseUrl } from "@/utils/api";
import type { PurchasesPackage } from "react-native-purchases";

type Plan = {
  name: "free" | "basic" | "pro" | "enterprise";
  displayName: string;
  pricePerMonth: number;
  listingLimit: number;
  imageLimit: number;
  videoLimit: number;
  featuredLimit: number;
  discoveryEnabled: boolean;
  phoneSupport: boolean;
  features?: string[];
};

type Subscription = {
  plan: string;
  status: string;
  endDate: string;
  listingCount: number;
  listingLimit: number;
  imageLimit: number;
  videoLimit: number;
  featuredAllowance: number;
  featuredUsed: number;
  featuredRemaining: number;
  features: string[];
};

type OwnedProperty = {
  id: string;
  title: string;
  address: string;
  isVerified: boolean;
  propertyStatus: string;
  isFeatured: boolean;
  featuredUntil?: string | null;
};

export default function SubscriptionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const nativeStoreName = Platform.OS === "ios" ? "App Store" : "Google Play";
  const { user, token } = useAuth();
  const {
    currentOffering,
    hasPaidEntitlement,
    isConfigured: isRevenueCatConfigured,
    isLoading: isRevenueCatLoading,
    isPurchasing,
    isRestoring,
    purchase,
    restore,
  } = useSubscription();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [purchaseMessage, setPurchaseMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ownedProperties, setOwnedProperties] = useState<OwnedProperty[]>([]);
  const [featureBusy, setFeatureBusy] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError(null);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const canManageListings = user?.role === "owner" || user?.role === "host";
      const [plansResponse, subscriptionResponse, propertiesResponse] = await Promise.all([
        fetchAuthenticated(`${getApiBaseUrl()}/api/subscriptions/plans`, { headers }),
        fetchAuthenticated(`${getApiBaseUrl()}/api/subscriptions/me`, { headers }),
        canManageListings
          ? fetchAuthenticated(`${getApiBaseUrl()}/api/properties?ownerId=${encodeURIComponent(user.id)}`, { headers })
          : Promise.resolve(null),
      ]);
      if (!plansResponse.ok || !subscriptionResponse.ok) {
        const failedResponse = !plansResponse.ok ? plansResponse : subscriptionResponse;
        const body = await failedResponse.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error ?? `The server could not load subscription details (HTTP ${failedResponse.status}).`);
      }
      setPlans(await plansResponse.json());
      setSubscription(await subscriptionResponse.json());
      if (propertiesResponse?.ok) {
        const properties = await propertiesResponse.json();
        setOwnedProperties(Array.isArray(properties) ? properties : []);
      } else if (!canManageListings) {
        setOwnedProperties([]);
      }
    } catch (error) {
      setLoadError(error instanceof Error
        ? error.message
        : "Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const packageForPlan = useCallback((planName: string): PurchasesPackage | undefined => {
    return currentOffering?.availablePackages.find((pkg) => {
      const identifier = pkg.product.identifier.toLowerCase();
      return identifier.includes(`inndos_${planName}_`);
    });
  }, [currentOffering]);

  const startPurchase = async (plan: Plan) => {
    if (plan.name === "enterprise") {
      Alert.alert("Enterprise plan", "Enterprise pricing is custom. Please contact the INNDOS team to request access.");
      return;
    }
    const pkg = packageForPlan(plan.name);
    if (!pkg) {
      Alert.alert("Package unavailable", "This package is not available in the current app store configuration.");
      return;
    }
    setPurchaseMessage(null);
    try {
      await purchase(pkg);
      await load();
      setPurchaseMessage("Purchase complete. Your package is active.");
    } catch (error) {
      if (error && typeof error === "object" && "userCancelled" in error && error.userCancelled) return;
      Alert.alert("Purchase could not complete", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const restorePurchases = async () => {
    setPurchaseMessage(null);
    try {
      await restore();
      await load();
      setPurchaseMessage("Your purchases were restored and verified.");
    } catch (error) {
      Alert.alert("Could not restore purchases", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const featureProperty = async (property: OwnedProperty) => {
    if (!token) return;
    const isCurrentlyFeatured = Boolean(
      property.isFeatured && property.featuredUntil && new Date(property.featuredUntil) > new Date()
    );
    setFeatureBusy((current) => ({ ...current, [property.id]: true }));
    try {
      const response = await fetchAuthenticated(`${getApiBaseUrl()}/api/properties/${property.id}/feature`, {
        method: isCurrentlyFeatured ? "DELETE" : "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json() as OwnedProperty & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update the featured listing.");
      setOwnedProperties((current) => current.map((item) => item.id === property.id ? { ...item, ...result } : item));
      await load();
      Alert.alert(isCurrentlyFeatured ? "Listing removed" : "Listing featured", isCurrentlyFeatured ? "This listing is no longer featured." : "It will appear in Featured Listings for exactly seven days.");
    } catch (error) {
      Alert.alert("Could not update featured listing", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setFeatureBusy((current) => ({ ...current, [property.id]: false }));
    }
  };

  if (!user) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Sign in to manage a plan</Text>
        <Pressable style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={() => router.push("/(auth)/login")}>
          <Text style={[styles.primaryButtonText, { color: colors.primaryForeground }]}>Sign in</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: (Platform.OS === "web" ? 67 : insets.top) + 14 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Feather name="arrow-left" size={22} color={colors.foreground} /></Pressable>
        <Text style={[styles.title, { color: colors.foreground }]}>Subscription</Text>
        <View style={{ width: 22 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        {purchaseMessage && (
          <View style={[styles.stateCard, { borderColor: colors.primary, backgroundColor: colors.card }]}>
            <Text style={[styles.stateTitle, { color: colors.primary }]}>{purchaseMessage}</Text>
          </View>
        )}
        {loadError && (
          <View style={[styles.stateCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={[styles.stateTitle, { color: colors.foreground }]}>Could not load subscription details</Text>
            <Text style={[styles.stateText, { color: colors.mutedForeground }]}>{loadError}</Text>
            <Pressable
              style={[styles.planButton, { backgroundColor: colors.primary }]}
              onPress={() => void load()}
            >
              <Text style={[styles.planButtonText, { color: colors.primaryForeground }]}>Try again</Text>
            </Pressable>
          </View>
        )}
        {loading || isRevenueCatLoading ? <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} /> : (
          <>
            <View style={[styles.currentCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>CURRENT PACKAGE</Text>
              <Text style={[styles.currentPlan, { color: colors.foreground }]}>{subscription?.plan ?? "free"} plan</Text>
              <Text style={[styles.currentMeta, { color: colors.mutedForeground }]}>
                {subscription?.status ?? "active"} · {subscription?.listingCount ?? 0}/{subscription?.listingLimit ?? 3} listings used
              </Text>
              <Text style={[styles.currentMeta, { color: colors.mutedForeground }]}>
                {(subscription?.imageLimit ?? 5) >= 2147483647 ? "Unlimited" : subscription?.imageLimit ?? 5} photos · {subscription?.videoLimit ?? 0} video{(subscription?.videoLimit ?? 0) === 1 ? "" : "s"} per listing
              </Text>
              <Text style={[styles.currentMeta, { color: colors.mutedForeground }]}>
                Featured this month: {subscription?.featuredUsed ?? 0}/{subscription?.featuredAllowance ?? 0} used · {subscription?.featuredRemaining ?? 0} remaining
              </Text>
              {subscription?.plan !== "free" && <Text style={[styles.currentMeta, { color: colors.mutedForeground }]}>Renews or ends {subscription?.endDate}</Text>}
            </View>
            {Platform.OS === "ios" &&
              hasPaidEntitlement &&
              (subscription?.plan ?? "free") === "free" && (
                <View style={[styles.stateCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                  <Text style={[styles.stateTitle, { color: colors.primary }]}>Apple subscription detected</Text>
                  <Text style={[styles.stateText, { color: colors.mutedForeground }]}>
                    INNDOS is waiting for server verification before enabling the plan.
                  </Text>
                </View>
              )}
            {(subscription?.featuredAllowance ?? 0) > 0 && (
              <View style={[styles.featureChooser, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.featureChooserTitle, { color: colors.foreground }]}>Choose featured listings</Text>
                <Text style={[styles.featureChooserText, { color: colors.mutedForeground }]}>
                  {(subscription?.featuredRemaining ?? 0) > 0
                    ? `${subscription?.featuredRemaining} slot${subscription?.featuredRemaining === 1 ? "" : "s"} remain this month. Each featured listing appears for exactly 7 days.`
                    : "Your monthly featured allocation has been used."}
                </Text>
                {ownedProperties.filter((property) => property.isVerified && property.propertyStatus !== "sold").length === 0 ? (
                  <Text style={[styles.featureChooserText, { color: colors.mutedForeground }]}>Approved listings will appear here after they are verified.</Text>
                ) : ownedProperties.filter((property) => property.isVerified && property.propertyStatus !== "sold").map((property) => {
                  const featuredNow = property.isFeatured && !!property.featuredUntil && new Date(property.featuredUntil) > new Date();
                  return (
                    <View key={property.id} style={[styles.propertyChoice, { borderColor: colors.border }]}>
                      <View style={styles.propertyChoiceText}>
                        <Text numberOfLines={1} style={[styles.propertyChoiceTitle, { color: colors.foreground }]}>{property.title}</Text>
                        <Text numberOfLines={1} style={[styles.propertyChoiceAddress, { color: colors.mutedForeground }]}>{property.address}</Text>
                        {featuredNow && <Text style={[styles.propertyChoiceStatus, { color: colors.primary }]}>Featured until {new Date(property.featuredUntil!).toLocaleDateString()}</Text>}
                      </View>
                      <Pressable
                        style={[styles.featureButton, { backgroundColor: featuredNow ? colors.muted : colors.primary, opacity: featureBusy[property.id] || (!featuredNow && (subscription?.featuredRemaining ?? 0) < 1) ? 0.55 : 1 }]}
                        disabled={featureBusy[property.id] || (!featuredNow && (subscription?.featuredRemaining ?? 0) < 1)}
                        onPress={() => void featureProperty(property)}
                      >
                        {featureBusy[property.id] ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Text style={[styles.featureButtonText, { color: featuredNow ? colors.mutedForeground : colors.primaryForeground }]}>{featuredNow ? "Remove" : "Feature"}</Text>}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Choose a package</Text>
            {!isRevenueCatConfigured && Platform.OS !== "web" && (
              <Text style={[styles.featureChooserText, { color: colors.mutedForeground }]}>
                Store subscriptions are not available in this build yet. Please try again after the app store configuration finishes.
              </Text>
            )}
            {plans.filter((plan) => plan.name !== "free" || subscription?.plan === "free").map((plan) => {
              const isCurrent = subscription?.plan === plan.name;
              const purchasePackage = packageForPlan(plan.name);
              const isPurchasingThisPlan = isPurchasing && !!purchasePackage;
              return (
                <View key={plan.name} style={[styles.planCard, { backgroundColor: colors.card, borderColor: isCurrent ? colors.primary : colors.border }]}>
                  <View style={styles.planHeader}>
                    <View>
                      <Text style={[styles.planName, { color: colors.foreground }]}>{plan.displayName ?? plan.name}</Text>
                      <Text style={[styles.price, { color: colors.foreground }]}>
                        {purchasePackage?.product.priceString ?? (plan.name === "enterprise" ? "Custom pricing" : "Unavailable")}
                      </Text>
                    </View>
                    {isCurrent && <Text style={[styles.currentBadge, { color: colors.primary, borderColor: colors.primary }]}>Current</Text>}
                  </View>
                  <View style={styles.featureList}>
                    {(plan.features ?? [
                      `${plan.listingLimit >= 2147483647 ? "Unlimited" : plan.listingLimit} listings`,
                      `${plan.imageLimit} photos per listing`,
                      `${plan.videoLimit} videos per listing`,
                    ]).map((feature) => <Text key={feature} style={[styles.featureText, { color: colors.mutedForeground }]}>• {feature}</Text>)}
                  </View>
                  <Pressable
                    style={[styles.planButton, { backgroundColor: isCurrent ? colors.muted : colors.primary, opacity: isPurchasing || isCurrent || (!purchasePackage && plan.name !== "enterprise") ? 0.55 : 1 }]}
                    disabled={isCurrent || isPurchasing || (!purchasePackage && plan.name !== "enterprise")}
                    onPress={() => void startPurchase(plan)}
                  >
                    {isPurchasingThisPlan ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={[styles.planButtonText, { color: isCurrent ? colors.mutedForeground : colors.primaryForeground }]}>{isCurrent ? "Active package" : plan.name === "enterprise" ? "Contact us" : `Subscribe with ${nativeStoreName}`}</Text>}
                  </Pressable>
                </View>
              );
            })}
            <Pressable
              style={[styles.restoreButton, { borderColor: colors.border, opacity: isRestoring ? 0.6 : 1 }]}
              disabled={isRestoring || !isRevenueCatConfigured}
              onPress={() => void restorePurchases()}
            >
              {isRestoring ? <ActivityIndicator color={colors.primary} /> : <Text style={[styles.restoreButtonText, { color: colors.primary }]}>Restore purchases</Text>}
            </Pressable>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingBottom: 16 },
  title: { fontFamily: "Outfit_700Bold", fontSize: 22 },
  content: { paddingHorizontal: 20, gap: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  emptyTitle: { fontFamily: "Outfit_600SemiBold", fontSize: 18 },
  primaryButton: { paddingVertical: 13, paddingHorizontal: 28, borderRadius: 10 },
  primaryButtonText: { fontFamily: "Outfit_600SemiBold", fontSize: 15 },
  stateCard: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 4 },
  stateTitle: { fontFamily: "Outfit_700Bold", fontSize: 15 },
  stateText: { fontFamily: "Outfit_400Regular", fontSize: 13, lineHeight: 18 },
  currentCard: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 5 },
  eyebrow: { fontFamily: "Outfit_600SemiBold", fontSize: 10, letterSpacing: 1 },
  currentPlan: { fontFamily: "Outfit_700Bold", fontSize: 22, textTransform: "capitalize" },
  currentMeta: { fontFamily: "Outfit_400Regular", fontSize: 13 },
  featureChooser: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 10 },
  featureChooserTitle: { fontFamily: "Outfit_700Bold", fontSize: 17 },
  featureChooserText: { fontFamily: "Outfit_400Regular", fontSize: 13, lineHeight: 18 },
  propertyChoice: { borderWidth: 1, borderRadius: 10, padding: 11, flexDirection: "row", alignItems: "center", gap: 10 },
  propertyChoiceText: { flex: 1, gap: 2 },
  propertyChoiceTitle: { fontFamily: "Outfit_600SemiBold", fontSize: 14 },
  propertyChoiceAddress: { fontFamily: "Outfit_400Regular", fontSize: 12 },
  propertyChoiceStatus: { fontFamily: "Outfit_500Medium", fontSize: 11, marginTop: 2 },
  featureButton: { minWidth: 70, minHeight: 36, paddingHorizontal: 10, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  featureButtonText: { fontFamily: "Outfit_600SemiBold", fontSize: 12 },
  sectionTitle: { fontFamily: "Outfit_700Bold", fontSize: 18, marginTop: 8 },
  planCard: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  planHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  planName: { fontFamily: "Outfit_700Bold", fontSize: 18, textTransform: "capitalize" },
  price: { fontFamily: "Outfit_500Medium", fontSize: 14, marginTop: 2 },
  currentBadge: { borderWidth: 1, borderRadius: 12, paddingVertical: 3, paddingHorizontal: 8, fontFamily: "Outfit_600SemiBold", fontSize: 11 },
  featureText: { fontFamily: "Outfit_400Regular", fontSize: 13, lineHeight: 18 },
  featureList: { gap: 3 },
  planButton: { minHeight: 44, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  planButtonText: { fontFamily: "Outfit_600SemiBold", fontSize: 14 },
  restoreButton: { minHeight: 44, borderWidth: 1, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  restoreButtonText: { fontFamily: "Outfit_600SemiBold", fontSize: 14 },
});