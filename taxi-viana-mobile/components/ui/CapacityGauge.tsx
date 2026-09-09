import React from "react";
import { View, Text, StyleSheet } from "react-native";

interface CapacityGaugeProps {
  current: number;
  max?: number;
  showDetails?: boolean;
}

export function CapacityGauge({ current, max = 15, showDetails = true }: CapacityGaugeProps) {
  const percentage = Math.min(100, Math.max(0, Math.round((current / max) * 100)));
  const isFull = current >= max;
  const isHigh = current >= max * 0.8;

  const barColor = isFull ? "#E53935" : isHigh ? "#FF9800" : "#4CAF50";

  return (
    <View style={styles.container}>
      {showDetails && (
        <View style={styles.header}>
          <Text style={styles.label}>Lotação da Viatura (Toyota Hiace)</Text>
          <Text style={[styles.countText, { color: barColor }]}>
            {current} / {max} {isFull ? "(LOTADO)" : "lugares"}
          </Text>
        </View>
      )}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${percentage}%`, backgroundColor: barColor }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", marginVertical: 8 },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6, alignItems: "center" },
  label: { fontSize: 13, color: "#666", fontWeight: "600" },
  countText: { fontSize: 13, fontWeight: "800" },
  track: { height: 10, backgroundColor: "#E2E8F0", borderRadius: 5, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 5 },
});
