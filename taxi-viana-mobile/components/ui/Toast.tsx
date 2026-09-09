import React, { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, Text, TouchableOpacity } from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";

export type ToastVariant = "success" | "error" | "info";

export interface ToastData {
  id: number;
  variant: ToastVariant;
  message: string;
}

const VARIANTS: Record<ToastVariant, { icon: string; bg: string; border: string; text: string }> = {
  success: { icon: "✅", bg: COLORS.successBg, border: COLORS.success, text: "#1B5E20" },
  error: { icon: "⚠️", bg: COLORS.dangerBg, border: COLORS.danger, text: "#8C1D18" },
  info: { icon: "ℹ️", bg: COLORS.infoBg, border: COLORS.info, text: "#1E3A8A" },
};

interface ToastProps {
  toast: ToastData;
  onDismiss: (id: number) => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const style = VARIANTS[toast.variant] || VARIANTS.info;
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [anim]);

  return (
    <Animated.View
      style={[
        styles.toast,
        SHADOWS.medium,
        { backgroundColor: style.bg, borderColor: style.border },
        {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
        },
      ]}
    >
      <Text style={styles.icon}>{style.icon}</Text>
      <Text style={[styles.message, { color: style.text }]}>{toast.message}</Text>
      <TouchableOpacity
        onPress={() => onDismiss(toast.id)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Text style={[styles.close, { color: style.text }]}>✕</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  icon: { fontSize: 16 },
  message: { flex: 1, fontSize: 13, fontWeight: "700", lineHeight: 18 },
  close: { fontSize: 14, fontWeight: "800", opacity: 0.6 },
});
