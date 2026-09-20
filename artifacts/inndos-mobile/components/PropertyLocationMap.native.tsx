import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { Feather } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { getApiBaseUrl } from "@/utils/api";
import Constants from "expo-constants";

interface PropertyLocationMapProps {
  lat: string;
  lng: string;
  title: string;
  address?: string;
}

interface RouteStep {
  instruction: string;
  distance: string;
  duration: string;
  end: { latitude: number; longitude: number } | null;
}

interface RouteInfo {
  polyline: string;
  distance: string;
  duration: string;
  startAddress: string;
  endAddress: string;
  steps: RouteStep[];
}

function decodePolyline(encoded: string): { latitude: number; longitude: number }[] {
  const points: { latitude: number; longitude: number }[] = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    latitude += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    longitude += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ latitude: latitude / 1e5, longitude: longitude / 1e5 });
  }
  return points;
}

function safeDecodePolyline(encoded: unknown): { latitude: number; longitude: number }[] {
  if (typeof encoded !== "string" || encoded.length === 0 || encoded.length > 1_000_000) return [];
  try {
    return decodePolyline(encoded).filter(isValidCoordinate);
  } catch {
    return [];
  }
}

function normalizeRouteStep(value: unknown): RouteStep | null {
  if (!value || typeof value !== "object") return null;
  const step = value as Partial<RouteStep>;
  return {
    instruction: typeof step.instruction === "string" ? step.instruction : "Continue",
    distance: typeof step.distance === "string" ? step.distance : "",
    duration: typeof step.duration === "string" ? step.duration : "",
    end: isValidCoordinate(step.end) ? step.end : null,
  };
}

function distanceInMeters(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number }
): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = rad(to.latitude - from.latitude);
  const dLng = rad(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(a));
}

function distanceToRouteInMeters(
  point: { latitude: number; longitude: number },
  route: { latitude: number; longitude: number }[]
): number {
  if (route.length === 0) return Infinity;
  if (route.length === 1) return distanceInMeters(point, route[0]);
  // Project short local segments onto a plane so sparse polyline vertices do
  // not make a user travelling correctly along a long segment appear off-route.
  const metresPerDegree = 111_320;
  const longitudeScale = Math.cos((point.latitude * Math.PI) / 180) * metresPerDegree;
  return route.slice(1).reduce((closest, end, index) => {
    const start = route[index];
    const ax = (start.longitude - point.longitude) * longitudeScale;
    const ay = (start.latitude - point.latitude) * metresPerDegree;
    const bx = (end.longitude - point.longitude) * longitudeScale;
    const by = (end.latitude - point.latitude) * metresPerDegree;
    const denominator = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = denominator === 0 ? 0 : Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / denominator));
    return Math.min(closest, Math.hypot(ax + t * (bx - ax), ay + t * (by - ay)));
  }, Infinity);
}

/** Arrival threshold in metres */
const ARRIVAL_THRESHOLD = 50;
const OFF_ROUTE_THRESHOLD = 80;
const REROUTE_THROTTLE_MS = 15_000;

function isValidCoordinate(value: { latitude: number; longitude: number } | null | undefined): value is { latitude: number; longitude: number } {
  return Boolean(value)
    && Number.isFinite(value!.latitude)
    && Number.isFinite(value!.longitude)
    && Math.abs(value!.latitude) <= 90
    && Math.abs(value!.longitude) <= 180;
}

export function PropertyLocationMap({ lat, lng, title, address }: PropertyLocationMapProps) {
  const colors = useColors();
  const { token } = useAuth();
  const [sharing, setSharing] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [mapTimedOut, setMapTimedOut] = useState(false);
  const [mapRetryKey, setMapRetryKey] = useState(0);
  const [travelMode, setTravelMode] = useState<"driving" | "walking">("driving");
  const mapRef = useRef<MapView>(null);
  const subscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const routeRef = useRef<RouteInfo | null>(null);
  const lastRerouteAtRef = useRef(0);
  const reroutingRef = useRef(false);
  const travelModeRef = useRef<"driving" | "walking">("driving");
  const mapIsBeingExploredRef = useRef(false);
  const mapGestureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const navigationGenerationRef = useRef(0);
  const routeRequestRef = useRef(0);
  const googleMapsConfigured = Constants.expoConfig?.extra?.googleMapsConfigured !== false;
  const mapAvailable = googleMapsConfigured || Platform.OS === "ios";
  const latitude = Number(lat);
  const longitude = Number(lng);
  const validLocation = Number.isFinite(latitude) && Number.isFinite(longitude)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;

  const region = {
    latitude,
    longitude,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  };

  useEffect(() => {
    if (mapReady || !mapAvailable) return;
    const timeout = setTimeout(() => setMapTimedOut(true), 8000);
    return () => clearTimeout(timeout);
  }, [mapAvailable, mapReady]);

  const destination = { latitude, longitude };
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address ? `${title}, ${address}` : `${latitude},${longitude}`)}&travelmode=${travelMode}`;

  const handleOpenMaps = async () => {
    try {
      await Linking.openURL(mapsUrl);
    } catch {
      Alert.alert("Google Maps unavailable", "Could not open Google Maps on this device.");
    }
  };

  const handleRetryMap = () => {
    setMapReady(false);
    setMapTimedOut(false);
    setMapRetryKey((value) => value + 1);
  };

  useEffect(() => () => {
    mountedRef.current = false;
    navigationGenerationRef.current += 1;
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    if (mapGestureTimeoutRef.current) clearTimeout(mapGestureTimeoutRef.current);
  }, []);

  const handleMapPan = () => {
    mapIsBeingExploredRef.current = true;
    if (mapGestureTimeoutRef.current) clearTimeout(mapGestureTimeoutRef.current);
    mapGestureTimeoutRef.current = setTimeout(() => {
      mapIsBeingExploredRef.current = false;
    }, 5_000);
  };

  const stopNavigation = () => {
    navigationGenerationRef.current += 1;
    routeRequestRef.current += 1;
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    setIsNavigating(false);
    setArrived(false);
    setRoute(null);
    routeRef.current = null;
    setCurrentLocation(null);
    setActiveStep(0);
    reroutingRef.current = false;
  };

  const fetchRoute = useCallback(async (
    origin: { latitude: number; longitude: number },
    mode: "driving" | "walking",
    fitMap = false,
    preserveActiveStep = false
  ) => {
    const requestId = ++routeRequestRef.current;
    const response = await fetch(
      `${getApiBaseUrl()}/api/maps/directions?origin=${encodeURIComponent(`${origin.latitude},${origin.longitude}`)}&destination=${encodeURIComponent(`${latitude},${longitude}`)}&mode=${mode}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const json = await response.json() as Partial<RouteInfo> & { error?: string };
    if (!response.ok || typeof json.polyline !== "string") throw new Error(json.error ?? `No ${mode} route is available`);
    const validCoordinates = safeDecodePolyline(json.polyline);
    if (validCoordinates.length < 2) {
      throw new Error(`No ${mode} route is available`);
    }
    if (!mountedRef.current || requestId !== routeRequestRef.current) return;

    const normalizedRoute: RouteInfo = {
      polyline: json.polyline,
      distance: typeof json.distance === "string" ? json.distance : "",
      duration: typeof json.duration === "string" ? json.duration : "",
      startAddress: typeof json.startAddress === "string" ? json.startAddress : "",
      endAddress: typeof json.endAddress === "string" ? json.endAddress : "",
      steps: Array.isArray(json.steps)
        ? json.steps.map(normalizeRouteStep).filter((step): step is RouteStep => step !== null)
        : [],
    };

    routeRef.current = normalizedRoute;
    lastRerouteAtRef.current = Date.now();
    setRoute(normalizedRoute);
    if (preserveActiveStep) {
      setActiveStep((currentStep) => Math.min(currentStep, Math.max(0, normalizedRoute.steps.length - 1)));
    } else {
      setActiveStep(0);
    }
    if (fitMap && mapReady && isValidCoordinate(origin)) {
      mapRef.current?.fitToCoordinates([...validCoordinates, origin], {
        edgePadding: { top: 80, right: 36, bottom: 145, left: 36 },
        animated: true,
      });
    }
  }, [latitude, longitude, mapReady, token]);

  const handleDirections = async () => {
    if (isNavigating || arrived) {
      stopNavigation();
      return;
    }
    if (!token) {
      Alert.alert(
        "Sign in required",
        "Sign in to use live in-app directions.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open in Google Maps", onPress: handleOpenMaps },
        ]
      );
      return;
    }
    const generation = ++navigationGenerationRef.current;
    setLoadingRoute(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert(
          "Location access needed",
          "Allow location access to receive live directions inside INNDOS.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open in Google Maps", onPress: handleOpenMaps },
          ]
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const origin = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      if (!isValidCoordinate(origin)) throw new Error("Your current location is unavailable. Please try again.");
      await fetchRoute(origin, travelMode, true);
      if (!mountedRef.current || navigationGenerationRef.current !== generation) return;
      setCurrentLocation(origin);
      setIsNavigating(true);
      setArrived(false);
      subscriptionRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000 },
        (nextPosition) => {
          const next = { latitude: nextPosition.coords.latitude, longitude: nextPosition.coords.longitude };
          if (!mountedRef.current || navigationGenerationRef.current !== generation || !isValidCoordinate(next)) return;
          setCurrentLocation(next);
          if (mapReady && !mapIsBeingExploredRef.current) {
            mapRef.current?.animateCamera(
              { center: next, zoom: 16 },
              { duration: 600 }
            );
          }

          // Check arrival at destination
          const distToDest = distanceInMeters(next, destination);
          if (distToDest < ARRIVAL_THRESHOLD) {
            setArrived(true);
            subscriptionRef.current?.remove();
            subscriptionRef.current = null;
            return;
          }

          const latestRoute = routeRef.current;
          setActiveStep((stepIndex) => {
            const stepEnd = latestRoute?.steps?.[stepIndex]?.end;
            return stepEnd && distanceInMeters(next, stepEnd) < 45
              ? Math.min(stepIndex + 1, Math.max(0, (latestRoute?.steps.length ?? 1) - 1))
              : stepIndex;
          });

           const routeCoordinates = latestRoute ? safeDecodePolyline(latestRoute.polyline) : [];
          const distanceFromRoute = distanceToRouteInMeters(next, routeCoordinates);
          if (
            !reroutingRef.current
            && Date.now() - lastRerouteAtRef.current >= REROUTE_THROTTLE_MS
            && distanceFromRoute > OFF_ROUTE_THRESHOLD
          ) {
            reroutingRef.current = true;
            setLoadingRoute(true);
            fetchRoute(next, travelModeRef.current, false, true)
              .catch(() => {
                // Keep the current route visible if a background refresh fails.
              })
              .finally(() => {
                if (!mountedRef.current || navigationGenerationRef.current !== generation) return;
                reroutingRef.current = false;
                setLoadingRoute(false);
              });
          }
        }
      );
      if (!mountedRef.current || navigationGenerationRef.current !== generation) {
        subscriptionRef.current?.remove();
        subscriptionRef.current = null;
      }
    } catch (error) {
      Alert.alert(
        "Directions unavailable",
        error instanceof Error ? error.message : "Please try again.",
        [
          { text: "OK", style: "cancel" },
          { text: "Open in Google Maps", onPress: handleOpenMaps },
        ]
      );
    } finally {
      if (mountedRef.current && navigationGenerationRef.current === generation) {
        setLoadingRoute(false);
      }
    }
  };

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await Share.share({
        title,
        message: `${title}\n${mapsUrl}`,
      });
    } catch {
    } finally {
      setSharing(false);
    }
  };

  const handleTravelModeChange = (mode: "driving" | "walking") => {
    if (mode === travelMode) return;
    travelModeRef.current = mode;
    setTravelMode(mode);
    if (isNavigating && currentLocation) {
      setLoadingRoute(true);
      fetchRoute(currentLocation, mode)
        .catch((error) => Alert.alert(
          "Directions unavailable",
          error instanceof Error ? error.message : "Please try again."
        ))
        .finally(() => setLoadingRoute(false));
    }
  };

  if (!validLocation) {
    return (
      <View style={[styles.invalidLocation, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Feather name="map-pin" size={20} color={colors.mutedForeground} />
        <Text style={[styles.invalidLocationText, { color: colors.mutedForeground }]}>This property does not have a valid map location yet.</Text>
      </View>
    );
  }

  const routeCoordinates = route ? safeDecodePolyline(route.polyline) : [];
  const currentStep = route?.steps?.[activeStep];
  // Progress: fraction of steps completed
  const stepCount = route?.steps.length ?? 0;
  const progressFraction = stepCount > 0 ? activeStep / stepCount : 0;

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: colors.mutedForeground }]}>LOCATION</Text>
      <View style={[styles.mapContainer, { borderRadius: 12 }]}>
        {mapAvailable && (
          <MapView
            key={mapRetryKey}
            ref={mapRef}
            provider={googleMapsConfigured ? PROVIDER_GOOGLE : undefined}
            style={styles.map}
            initialRegion={region}
            scrollEnabled
            zoomEnabled
            rotateEnabled={false}
            pitchEnabled={false}
            moveOnMarkerPress={false}
            onPanDrag={handleMapPan}
            onMapReady={() => { setMapReady(true); setMapTimedOut(false); }}
          >
            <Marker
              coordinate={{ latitude, longitude }}
              title={title}
              description={address}
              anchor={{ x: 0.5, y: 1 }}
              tracksViewChanges={false}
            >
              <View pointerEvents="none" style={styles.destinationMarker}>
                <View style={[styles.destinationLabel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.destinationLabelText, { color: colors.foreground }]} numberOfLines={1}>
                    {title}
                  </Text>
                </View>
                <View style={[styles.destinationPin, { backgroundColor: colors.primary, borderColor: colors.card }]} />
              </View>
            </Marker>
            {routeCoordinates.length > 1 && (
              <Polyline coordinates={routeCoordinates} strokeColor={colors.routeLine} strokeWidth={5} />
            )}
            {currentLocation && (
              <Marker coordinate={currentLocation} pinColor={colors.primary} />
            )}
          </MapView>
        )}

        {/* Loading state */}
        {mapAvailable && !mapReady && !mapTimedOut ? (
          <View pointerEvents="none" style={[styles.mapState, { backgroundColor: colors.card + "E8" }]}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.mapStateText, { color: colors.mutedForeground }]}>
              Loading {googleMapsConfigured ? "Google" : "Apple"} Maps…
            </Text>
          </View>
        ) : null}

        {/* No Maps key */}
        {!mapAvailable ? (
          <View style={[styles.mapState, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="map" size={22} color={colors.primary} />
            <Text style={[styles.mapStateTitle, { color: colors.foreground }]}>Maps are unavailable in this build</Text>
            <Text style={[styles.mapStateText, { color: colors.mutedForeground }]}>
              Android requires the Google Maps key to show this property map.
            </Text>
          </View>
        ) : null}

        {/* Timeout state */}
        {mapAvailable && !mapReady && mapTimedOut ? (
          <View style={[styles.mapState, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="refresh-cw" size={22} color={colors.primary} />
            <Text style={[styles.mapStateTitle, { color: colors.foreground }]}>
              {googleMapsConfigured ? "Google Maps is taking longer to load" : "Apple Maps is taking longer to load"}
            </Text>
            <Text style={[styles.mapStateText, { color: colors.mutedForeground }]}>
              Check your connection, then retry this property map.
            </Text>
            <Pressable onPress={handleRetryMap} style={[styles.mapRetryButton, { backgroundColor: colors.primary }]}>
              <Text style={[styles.mapRetryText, { color: colors.primaryForeground }]}>Retry map</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Arrived banner */}
        {arrived && (
          <View style={[styles.arrivedCard, { backgroundColor: "#16a34a" }]}>
            <Feather name="check-circle" size={16} color="#fff" />
            <View style={styles.arrivedTextCol}>
              <Text style={styles.arrivedTitle}>You have arrived!</Text>
              <Text style={styles.arrivedSub}>{title}</Text>
            </View>
            <Pressable onPress={stopNavigation} hitSlop={8}>
              <Feather name="x" size={16} color="#fff" />
            </Pressable>
          </View>
        )}

        <View style={[styles.modePicker, { backgroundColor: colors.card }]}>
          {(["driving", "walking"] as const).map((mode) => (
            <Pressable
              key={mode}
              onPress={() => handleTravelModeChange(mode)}
              style={[styles.modeButton, travelMode === mode && { backgroundColor: colors.primary }]}
              accessibilityRole="button"
              accessibilityState={{ selected: travelMode === mode }}
            >
              <Feather name={mode === "driving" ? "truck" : "navigation-2"} size={12} color={travelMode === mode ? colors.primaryForeground : colors.mutedForeground} />
              <Text style={[styles.modeText, { color: travelMode === mode ? colors.primaryForeground : colors.mutedForeground }]}>
                {mode === "driving" ? "Drive" : "Walk"}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Button row */}
        <View style={styles.buttonsRow}>
          {/* Share (secondary) */}
          <Pressable
            onPress={handleShare}
            style={[styles.secondaryBtn, { backgroundColor: colors.card }]}
            hitSlop={4}
          >
            <Feather name="share-2" size={13} color={colors.foreground} />
          </Pressable>

          {/* Open in Google Maps (secondary, small text link) */}
          {!isNavigating && !arrived && (
            <Pressable
              onPress={handleOpenMaps}
              style={[styles.secondaryBtn, { backgroundColor: colors.card }]}
              hitSlop={4}
            >
              <Feather name="external-link" size={13} color={colors.mutedForeground} />
              <Text style={[styles.secondaryBtnText, { color: colors.mutedForeground }]}>Maps</Text>
            </Pressable>
          )}

          {/* Primary: In-app directions */}
          <Pressable
            onPress={handleDirections}
            disabled={loadingRoute}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: arrived
                  ? "#16a34a"
                  : isNavigating
                  ? colors.destructive
                  : colors.primary,
                opacity: loadingRoute ? 0.65 : 1,
              },
            ]}
          >
            {loadingRoute ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Feather
                name={arrived ? "check" : isNavigating ? "x" : "navigation"}
                size={13}
                color={colors.primaryForeground}
              />
            )}
            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
              {arrived ? "Arrived" : isNavigating ? "End" : "Directions"}
            </Text>
          </Pressable>
        </View>
      </View>
      {/* Live navigation card stays below the map so turn details never cover it. */}
      {isNavigating && !arrived && route && (
        <View style={[styles.navigationCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.navigationTop}>
            <Feather name="navigation" size={14} color={colors.primary} />
            <Text style={[styles.navigationTitle, { color: colors.foreground }]}>Live directions</Text>
            <Text style={[styles.navigationStats, { color: colors.mutedForeground }]}>
              {route.distance} · {route.duration}
            </Text>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: colors.muted }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: colors.primary, width: `${Math.round(progressFraction * 100)}%` },
              ]}
            />
          </View>

          <Text style={[styles.instruction, { color: colors.foreground }]} numberOfLines={3}>
            {currentStep?.instruction || "Continue to your destination"}
          </Text>
          {currentStep?.distance ? (
            <Text style={[styles.stepDistance, { color: colors.mutedForeground }]}>
              {currentStep.distance} · turn {activeStep + 1} of {stepCount}
            </Text>
          ) : null}
          <View style={[styles.routePlaces, { borderTopColor: colors.border }]}>
            <Text style={[styles.routePlace, { color: colors.mutedForeground }]} numberOfLines={2}>
              From: {route.startAddress || "Your current location"}
            </Text>
            <Text style={[styles.routePlace, { color: colors.foreground }]} numberOfLines={2}>
              To: {title}{address ? ` · ${address}` : route.endAddress ? ` · ${route.endAddress}` : ""}
            </Text>
          </View>
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator
            style={[styles.turnList, { borderTopColor: colors.border }]}
            contentContainerStyle={styles.turnListContent}
          >
            {route.steps.map((step, index) => (
              <View key={`${index}-${step.instruction}`} style={styles.turnRow}>
                <Text style={[styles.turnNumber, { backgroundColor: index === activeStep ? colors.primary : colors.muted, color: index === activeStep ? colors.primaryForeground : colors.mutedForeground }]}>
                  {index + 1}
                </Text>
                <View style={styles.turnText}>
                  <Text style={[styles.turnInstruction, { color: colors.foreground }]}>{step.instruction || "Continue"}</Text>
                  <Text style={[styles.turnMeta, { color: colors.mutedForeground }]}>{[step.distance, step.duration].filter(Boolean).join(" · ")}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  label: {
    fontSize: 10,
    fontFamily: "Outfit_600SemiBold",
    letterSpacing: 1,
  },
  mapContainer: {
    height: 340,
    overflow: "hidden",
  },
  invalidLocation: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  invalidLocationText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Outfit_400Regular",
  },
  map: {
    width: "100%",
    height: "100%",
  },
  destinationMarker: {
    alignItems: "center",
    gap: 4,
  },
  destinationLabel: {
    maxWidth: 180,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 3,
  },
  destinationLabelText: {
    fontSize: 11,
    fontFamily: "Outfit_600SemiBold",
  },
  destinationPin: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 3,
  },
  mapState: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
  },
  mapStateTitle: {
    fontSize: 14,
    fontFamily: "Outfit_600SemiBold",
    textAlign: "center",
  },
  mapStateText: {
    fontSize: 12,
    fontFamily: "Outfit_400Regular",
    lineHeight: 17,
    textAlign: "center",
  },
  mapRetryButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 18,
  },
  mapRetryText: {
    fontSize: 12,
    fontFamily: "Outfit_600SemiBold",
  },
  buttonsRow: {
    position: "absolute",
    bottom: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 3,
  },
  secondaryBtnText: {
    fontSize: 11,
    fontFamily: "Outfit_500Medium",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  primaryBtnText: {
    fontSize: 13,
    fontFamily: "Outfit_600SemiBold",
  },
  navigationCard: {
    borderRadius: 10,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  navigationTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  navigationTitle: { fontSize: 12, fontFamily: "Outfit_700Bold" },
  navigationStats: { marginLeft: "auto", fontSize: 12, fontFamily: "Outfit_500Medium" },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    marginVertical: 6,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
  instruction: { fontSize: 14, fontFamily: "Outfit_600SemiBold", lineHeight: 19 },
  stepDistance: { fontSize: 11, fontFamily: "Outfit_400Regular", marginTop: 2 },
  routePlaces: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 7,
    paddingTop: 6,
    gap: 2,
  },
  routePlace: { fontSize: 10, fontFamily: "Outfit_400Regular" },
  turnList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 7,
    maxHeight: 82,
  },
  turnListContent: { paddingTop: 6, gap: 7 },
  turnRow: { flexDirection: "row", gap: 7, alignItems: "flex-start" },
  turnNumber: {
    width: 18,
    height: 18,
    borderRadius: 9,
    overflow: "hidden",
    textAlign: "center",
    fontSize: 10,
    lineHeight: 18,
    fontFamily: "Outfit_600SemiBold",
  },
  turnText: { flex: 1, gap: 1 },
  turnInstruction: { fontSize: 11, fontFamily: "Outfit_500Medium", lineHeight: 15 },
  turnMeta: { fontSize: 10, fontFamily: "Outfit_400Regular" },
  modePicker: {
    position: "absolute",
    bottom: 10,
    left: 10,
    flexDirection: "row",
    padding: 3,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 3,
  },
  modeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 16,
  },
  modeText: { fontSize: 11, fontFamily: "Outfit_600SemiBold" },
  userDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  arrivedCard: {
    position: "absolute",
    left: 10,
    right: 10,
    top: 10,
    borderRadius: 10,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  arrivedTextCol: { flex: 1 },
  arrivedTitle: { fontSize: 13, fontFamily: "Outfit_700Bold", color: "#fff" },
  arrivedSub: { fontSize: 11, fontFamily: "Outfit_400Regular", color: "rgba(255,255,255,0.85)" },
});
