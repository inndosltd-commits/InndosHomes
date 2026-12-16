import {
  useCancelBooking,
  useListBookings,
  getListBookingsQueryKey,
  useListReceivedBookings,
  getListReceivedBookingsQueryKey,
} from "@workspace/api-client-react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getImageUrl } from "@/utils/imageUrl";
import { fetchAuthenticated, getApiBaseUrl } from "@/utils/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";

type BookingStatus = "pending" | "confirmed" | "cancelled";
type BookingView = "received" | "sent" | "all";

const STATUS_COLORS: Record<BookingStatus, string> = {
  pending: "#f59e0b",
  confirmed: "#10b981",
  cancelled: "#ef4444",
};

export default function BookingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ view?: string }>();
  const { user, token } = useAuth();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [bookingActionId, setBookingActionId] = useState<string | null>(null);
  const [bookingView, setBookingView] = useState<BookingView>(
    params.view === "received" || params.view === "sent" ? params.view : "all",
  );
  const isWeb = Platform.OS === "web";
  const isLister = user?.role === "owner" || user?.role === "host";

  useEffect(() => {
    setBookingView(
      params.view === "received" || params.view === "sent" ? params.view : "all",
    );
  }, [params.view]);

  const { data: bookings, isLoading, error, refetch } = useListBookings({
    query: { queryKey: getListBookingsQueryKey(), enabled: !!user },
  });
  const {
    data: receivedBookings,
    isLoading: receivedLoading,
    error: receivedError,
    refetch: refetchReceived,
  } = useListReceivedBookings({
    query: { queryKey: getListReceivedBookingsQueryKey(), enabled: !!user && isLister },
  });

  const { mutate: cancelBooking, isPending: isCancelling } = useCancelBooking();

  const handleRefresh = async () => {
    setRefreshing(true);
    await (isLister ? Promise.all([refetch(), refetchReceived()]) : refetch());
    setRefreshing(false);
  };

  const handleCancel = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      "Cancel Link-Up",
      "Are you sure you want to cancel this link-up?",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: () => {
            cancelBooking(
              { id },
              {
                onSuccess: () => {
                  queryClient.invalidateQueries({ queryKey: getListBookingsQueryKey() });
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                },
              }
            );
          },
        },
      ]
    );
  };

  const handleBookingStatusUpdate = async (
    id: string,
    status: Extract<BookingStatus, "confirmed" | "cancelled">,
  ) => {
    if (!token) {
      Alert.alert("Sign in required", "Please sign in again to update this Link-Up.");
      return;
    }

    setBookingActionId(id);
    try {
      const response = await fetchAuthenticated(`${getApiBaseUrl()}/api/bookings/${id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;

      if (!response.ok) {
        throw new Error(payload?.error || "Could not update this Link-Up.");
      }

      // Update visible received records first, then refetch both views so the
      // status is current everywhere the booking can appear.
      queryClient.setQueryData(
        getListReceivedBookingsQueryKey(),
        (current: typeof receivedBookings) =>
          current?.map((booking) => booking.id === id ? { ...booking, status } : booking),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListBookingsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListReceivedBookingsQueryKey() }),
      ]);
      await Promise.all([refetch(), refetchReceived()]);

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        status === "confirmed" ? "Link-Up confirmed" : "Link-Up declined",
        status === "confirmed"
          ? "The guest has been notified that their Link-Up is confirmed."
          : "The guest has been notified that their Link-Up was declined.",
      );
    } catch (actionError) {
      Alert.alert(
        "Action failed",
        actionError instanceof Error ? actionError.message : "Could not update this Link-Up.",
      );
    } finally {
      setBookingActionId(null);
    }
  };

  const topPadding = isWeb ? 67 : insets.top;
  const styles = getStyles(colors);
  const receivedIds = new Set((receivedBookings ?? []).map((item) => item.id));
  const sentBookings = (bookings ?? []).filter((item) => !receivedIds.has(item.id));
  const unSortedBookings = isLister
    ? bookingView === "received"
      ? receivedBookings ?? []
      : bookingView === "sent"
        ? sentBookings
        : [...(receivedBookings ?? []), ...sentBookings]
    : bookings ?? [];
  const visibleBookings = [...unSortedBookings].sort((a, b) => {
    const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
    return bTime - aTime;
  });
  const visibleLoading = isLister ? (receivedLoading || isLoading) : isLoading;
  const visibleError = isLister ? (receivedError || error) : error;

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPadding + 16 }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Link-Ups</Text>
        </View>
        <View style={styles.guestState}>
          <Feather name="link" size={48} color={colors.border} />
          <Text style={[styles.guestTitle, { color: colors.foreground }]}>Your link-ups</Text>
          <Text style={[styles.guestSubtitle, { color: colors.mutedForeground }]}>
            Sign in to view and manage your link-ups
          </Text>
          <Pressable
            style={[styles.authBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push("/(auth)/login")}
          >
            <Text style={[styles.authBtnText, { color: colors.primaryForeground }]}>Sign In</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 16 }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {isLister && bookingView === "received" ? "Reservations" : "Link-Ups"}
        </Text>
      </View>

      {isLister && (
        <View style={[styles.viewTabs, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          {([
            ["received", "Reservations"],
            ["sent", "Sent"],
            ["all", "All"],
          ] as const).map(([value, label]) => {
            const active = bookingView === value;
            return (
              <Pressable
                key={value}
                style={[styles.viewTab, active && { backgroundColor: colors.primary }]}
                onPress={() => setBookingView(value)}
              >
                <Text style={[styles.viewTabText, { color: active ? colors.primaryForeground : colors.foreground }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {visibleLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : visibleError ? (
        <View style={styles.center}>
          <Feather name="alert-circle" size={32} color={colors.mutedForeground} />
          <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
            Could not load link-ups
          </Text>
          <Text style={[styles.errorText, { color: colors.mutedForeground, textAlign: "center" }]}>
            {visibleError instanceof Error ? visibleError.message : "Check your connection and try again."}
          </Text>
          <Pressable
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
            onPress={() => void (isLister ? Promise.all([refetch(), refetchReceived()]) : refetch())}
          >
            <Text style={[styles.retryText, { color: colors.primaryForeground }]}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visibleBookings}
          keyExtractor={(item) => item.id}
          scrollEnabled={!!visibleBookings && visibleBookings.length > 0}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: isWeb ? 34 + 84 : insets.bottom + 84 },
          ]}
          ListEmptyComponent={
            <View style={styles.center}>
              <Feather name="calendar" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No link-ups yet</Text>
              <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
                {isLister && bookingView === "received"
                  ? "New customer reservations will appear here"
                  : isLister ? "Received and sent Link-Ups will appear here" : "Browse properties to make your first link-up"}
              </Text>
              <Pressable
                style={[styles.browseBtn, { borderColor: colors.primary }]}
                onPress={() => router.push("/")}
              >
                <Text style={[styles.browseBtnText, { color: colors.primary }]}>Browse Properties</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => {
            const status = item.status as BookingStatus;
            const isReceived = isLister && receivedIds.has(item.id);
            const canManageReceived =
              isReceived && item.ownerId === user.id && status === "pending";
            const canCancelOutgoing =
              !isReceived && item.userId === user.id && status !== "cancelled";
            const actionLoading = bookingActionId === item.id;

            const coverImage = (item.propertyImages && item.propertyImages.length > 0)
              ? item.propertyImages[0]
              : item.propertyVideoPosters?.[0] ?? item.propertyImage;
            const imageUrl = getImageUrl(coverImage);

            return (
              <Pressable
                style={[styles.bookingCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => router.push(`/booking/${item.id}` as never)}
              >
                {imageUrl ? (
                  <Image
                    source={{ uri: imageUrl }}
                    style={styles.thumbnail}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.thumbnailPlaceholder, { backgroundColor: colors.border }]}>
                    <Feather name="image" size={24} color={colors.mutedForeground} />
                  </View>
                )}
                <View style={styles.bookingHeader}>
                  <View style={styles.bookingTitleRow}>
                    <Text style={[styles.bookingProperty, { color: colors.foreground }]} numberOfLines={1}>
                      {item.propertyTitle ?? "Property"}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: STATUS_COLORS[status] + "20" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          { color: STATUS_COLORS[status] },
                        ]}
                      >
                        {status.charAt(0).toUpperCase() + status.slice(1)}
                      </Text>
                    </View>
                  </View>
                  {item.propertyAddress && (
                    <View style={styles.addressRow}>
                      <Feather name="map-pin" size={12} color={colors.mutedForeground} />
                      <Text style={[styles.addressText, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {item.propertyAddress}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.bookingDates}>
                  <View style={styles.dateBlock}>
                    <Text style={[styles.dateLabel, { color: colors.mutedForeground }]}>
                      {isReceived ? "RECEIVED FROM CUSTOMER" : "SENT TO LISTER"}
                    </Text>
                    <Text style={[styles.dateValue, { color: colors.foreground }]}>
                      {isReceived
                        ? (item.guestName ?? "Customer")
                        : (item.ownerBusinessName || item.ownerName || "Property lister")}
                    </Text>
                    {isReceived ? (
                      <Text style={[styles.contactValue, { color: colors.mutedForeground }]}>
                        Listed by {item.ownerBusinessName || item.ownerName || "your account"}
                      </Text>
                    ) : null}
                    {!isReceived && item.ownerBusinessName && item.ownerName ? (
                      <Text style={[styles.contactValue, { color: colors.mutedForeground }]}>{item.ownerName}</Text>
                    ) : null}
                    <Text style={[styles.contactValue, { color: colors.mutedForeground }]}>
                      {isReceived ? (item.guestPhone || "No phone provided") : (item.ownerPhone || "No phone provided")}
                    </Text>
                    <Text style={[styles.contactValue, { color: colors.mutedForeground }]}>
                      {isReceived ? (item.guestEmail || "No email provided") : (item.ownerEmail || "No email provided")}
                    </Text>
                    <Text style={[styles.linkedDate, { color: colors.mutedForeground }]}>
                      Linked {item.createdAt
                        ? new Date(item.createdAt).toLocaleString("en-KE", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "recently"}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    style={[styles.viewPropertyBtn, { backgroundColor: colors.primary }]}
                    onPress={(event) => {
                      event.stopPropagation?.();
                      router.push(`/property/${item.propertyId}` as never);
                    }}
                  >
                    <Feather name="home" size={14} color={colors.primaryForeground} />
                    <Text style={[styles.viewPropertyText, { color: colors.primaryForeground }]}>View linked property</Text>
                  </Pressable>
                  {((isReceived ? item.guestPhone : item.ownerPhone)) ? (
                    <Pressable
                      style={[styles.contactBtn, { borderColor: colors.border }]}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        void Linking.openURL(`tel:${isReceived ? item.guestPhone : item.ownerPhone}`);
                      }}
                    >
                      <Feather name="phone" size={14} color={colors.foreground} />
                    </Pressable>
                  ) : null}
                </View>

                {canManageReceived && (
                  <View style={styles.decisionActions}>
                    <Pressable
                      style={[
                        styles.confirmBtn,
                        { backgroundColor: STATUS_COLORS.confirmed },
                        actionLoading && styles.disabledAction,
                      ]}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        void handleBookingStatusUpdate(item.id, "confirmed");
                      }}
                      disabled={actionLoading}
                    >
                      {actionLoading ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Feather name="check" size={15} color="#fff" />
                          <Text style={styles.confirmText}>Confirm</Text>
                        </>
                      )}
                    </Pressable>
                    <Pressable
                      style={[styles.declineBtn, { borderColor: STATUS_COLORS.cancelled }, actionLoading && styles.disabledAction]}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        void handleBookingStatusUpdate(item.id, "cancelled");
                      }}
                      disabled={actionLoading}
                    >
                      <Feather name="x" size={15} color={STATUS_COLORS.cancelled} />
                      <Text style={[styles.declineText, { color: STATUS_COLORS.cancelled }]}>Decline</Text>
                    </Pressable>
                  </View>
                )}

                {canCancelOutgoing && (
                  <Pressable
                    style={[styles.cancelBtn, { borderColor: colors.border }]}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      handleCancel(item.id);
                    }}
                    disabled={isCancelling}
                  >
                    <Text style={[styles.cancelText, { color: colors.mutedForeground }]}>Cancel</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

function getStyles(colors: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    container: { flex: 1 },
    header: {
      paddingHorizontal: 20,
      paddingBottom: 12,
    },
    title: {
      fontSize: 24,
      fontFamily: "Outfit_700Bold",
    },
    viewTabs: {
      marginHorizontal: 20,
      marginBottom: 10,
      padding: 4,
      borderWidth: 1,
      borderRadius: 10,
      flexDirection: "row",
    },
    viewTab: {
      flex: 1,
      minHeight: 38,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 7,
    },
    viewTabText: {
      fontSize: 12,
      fontFamily: "Outfit_600SemiBold",
    },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      paddingHorizontal: 40,
    },
    guestState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      paddingHorizontal: 40,
    },
    guestTitle: {
      fontSize: 20,
      fontFamily: "Outfit_700Bold",
    },
    guestSubtitle: {
      fontSize: 14,
      fontFamily: "Outfit_400Regular",
      textAlign: "center",
    },
    authBtn: {
      paddingHorizontal: 32,
      paddingVertical: 14,
      marginTop: 8,
      borderRadius: 8,
    },
    authBtnText: {
      fontSize: 15,
      fontFamily: "Outfit_600SemiBold",
    },
    listContent: {
      paddingTop: 8,
      paddingHorizontal: 20,
      gap: 16,
    },
    bookingCard: {
      borderWidth: 1,
      borderRadius: 12,
      overflow: "hidden",
    },
    thumbnail: {
      width: "100%",
      height: 140,
    },
    thumbnailPlaceholder: {
      width: "100%",
      height: 140,
      alignItems: "center",
      justifyContent: "center",
    },
    bookingHeader: {
      padding: 16,
      paddingBottom: 0,
      gap: 6,
    },
    bookingTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    bookingProperty: {
      fontSize: 16,
      fontFamily: "Outfit_600SemiBold",
      flex: 1,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    statusText: {
      fontSize: 12,
      fontFamily: "Outfit_600SemiBold",
    },
    addressRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    addressText: {
      fontSize: 12,
      fontFamily: "Outfit_400Regular",
    },
    divider: {
      height: 1,
      marginVertical: 14,
      marginHorizontal: 16,
    },
    bookingDates: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    dateBlock: {
      flex: 1,
      gap: 2,
    },
    dateLabel: {
      fontSize: 10,
      fontFamily: "Outfit_600SemiBold",
      letterSpacing: 1,
    },
    dateValue: {
      fontSize: 13,
      fontFamily: "Outfit_500Medium",
    },
    contactValue: {
      fontSize: 12,
      fontFamily: "Outfit_400Regular",
      marginTop: 3,
    },
    linkedDate: {
      fontSize: 11,
      fontFamily: "Outfit_500Medium",
      marginTop: 8,
    },
    cardActions: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 2,
    },
    viewPropertyBtn: {
      flex: 1,
      minHeight: 40,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      paddingHorizontal: 12,
    },
    viewPropertyText: {
      fontSize: 12,
      fontFamily: "Outfit_600SemiBold",
    },
    contactBtn: {
      width: 42,
      minHeight: 40,
      borderWidth: 1,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    priceBlock: {
      alignItems: "flex-end",
      gap: 2,
    },
    priceLabel: {
      fontSize: 10,
      fontFamily: "Outfit_600SemiBold",
      letterSpacing: 1,
    },
    priceValue: {
      fontSize: 14,
      fontFamily: "Outfit_700Bold",
    },
    cancelBtn: {
      marginTop: 14,
      marginHorizontal: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
    },
    cancelText: {
      fontSize: 13,
      fontFamily: "Outfit_500Medium",
    },
    decisionActions: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 16,
    },
    confirmBtn: {
      flex: 1,
      minHeight: 42,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    confirmText: {
      color: "#fff",
      fontSize: 13,
      fontFamily: "Outfit_600SemiBold",
    },
    declineBtn: {
      flex: 1,
      minHeight: 42,
      borderWidth: 1,
      borderRadius: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    declineText: {
      fontSize: 13,
      fontFamily: "Outfit_600SemiBold",
    },
    disabledAction: {
      opacity: 0.6,
    },
    errorText: {
      fontSize: 15,
      fontFamily: "Outfit_400Regular",
    },
    retryBtn: {
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 8,
    },
    retryText: {
      fontSize: 14,
      fontFamily: "Outfit_600SemiBold",
    },
    emptyTitle: {
      fontSize: 18,
      fontFamily: "Outfit_600SemiBold",
    },
    emptySubtitle: {
      fontSize: 14,
      fontFamily: "Outfit_400Regular",
      textAlign: "center",
    },
    browseBtn: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 24,
      paddingVertical: 12,
      marginTop: 8,
    },
    browseBtnText: {
      fontSize: 14,
      fontFamily: "Outfit_600SemiBold",
    },
  });
}
