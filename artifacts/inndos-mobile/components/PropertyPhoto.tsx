import { Image as ExpoImage } from "expo-image";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { useColors } from "@/hooks/useColors";

const IMAGE_LOAD_TIMEOUT_MS = 12_000;

interface PropertyPhotoProps {
  uri: string | null | undefined;
  style: StyleProp<ViewStyle>;
  contentFit?: "cover" | "contain";
  fallbackIcon?: React.ComponentProps<typeof Feather>["name"];
  fallbackIconSize?: number;
  accessibilityLabel?: string;
}

export function PropertyPhoto({
  uri,
  style,
  contentFit = "cover",
  fallbackIcon = "image",
  fallbackIconSize = 28,
  accessibilityLabel = "Property photo unavailable",
}: PropertyPhotoProps) {
  const colors = useColors();
  const [loadedUri, setLoadedUri] = useState<string | null>(null);
  const [unavailableUri, setUnavailableUri] = useState<string | null>(null);

  useEffect(() => {
    if (!uri || loadedUri === uri || unavailableUri === uri) return;
    const timeout = setTimeout(() => setUnavailableUri(uri), IMAGE_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [loadedUri, unavailableUri, uri]);

  if (!uri || unavailableUri === uri) {
    return (
      <View
        style={[style, styles.fallback, { backgroundColor: colors.muted }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
      >
        <Feather name={fallbackIcon} size={fallbackIconSize} color={colors.mutedForeground} />
      </View>
    );
  }

  return (
    <View style={[style, styles.frame, { backgroundColor: colors.muted }]}>
      {loadedUri !== uri && (
        <Feather
          name={fallbackIcon}
          size={fallbackIconSize}
          color={colors.mutedForeground}
          accessibilityLabel="Loading property photo"
        />
      )}
      <ExpoImage
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit={contentFit}
        cachePolicy="memory-disk"
        transition={120}
        onLoad={() => setLoadedUri(uri)}
        onError={() => setUnavailableUri(uri)}
        accessibilityLabel="Property photo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
});
