import React from "react";
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
} from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";

interface ButtonProps {
  onPress: () => void;
  title: string;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger" | "outline" | "accent";
  style?: ViewStyle;
  textStyle?: TextStyle;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  onPress,
  title,
  loading = false,
  disabled = false,
  variant = "primary",
  style,
  textStyle,
  icon,
}) => {
  const getBackgroundColor = () => {
    if (disabled) return "#E2E8F0";
    switch (variant) {
      case "primary": return COLORS.primary;
      case "secondary": return COLORS.surface;
      case "danger": return COLORS.danger;
      case "accent": return COLORS.accent;
      case "outline": return "transparent";
      default: return COLORS.primary;
    }
  };

  const getTextColor = () => {
    if (disabled) return "#94A3B8";
    switch (variant) {
      case "primary": return "#FFFFFF";
      case "secondary": return COLORS.textPrimary;
      case "danger": return "#FFFFFF";
      case "accent": return "#FFFFFF";
      case "outline": return COLORS.primary;
      default: return "#FFFFFF";
    }
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[
        styles.button,
        { backgroundColor: getBackgroundColor() },
        variant === "outline" && { borderWidth: 1.5, borderColor: COLORS.primary },
        variant === "primary" && SHADOWS.medium,
        disabled && { elevation: 0, shadowOpacity: 0 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} />
      ) : (
        <>
          {icon && icon}
          <Text style={[styles.text, { color: getTextColor() }, textStyle]}>
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 8,
  },
  text: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
