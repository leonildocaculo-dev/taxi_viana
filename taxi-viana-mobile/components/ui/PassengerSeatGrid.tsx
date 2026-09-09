import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

export interface SeatInfo {
  seatNumber: number;
  occupied: boolean;
  passengerName?: string;
  destinationStop?: string;
  isManual?: boolean;
  paid?: boolean;
}

interface PassengerSeatGridProps {
  seats: SeatInfo[];
  onSelectSeat?: (seat: SeatInfo) => void;
}

export function PassengerSeatGrid({ seats, onSelectSeat }: PassengerSeatGridProps) {
  // Garantir array com 15 assentos
  const fullSeatsList: SeatInfo[] = Array.from({ length: 15 }, (_, i) => {
    const num = i + 1;
    const existing = seats.find((s) => s.seatNumber === num);
    return existing || { seatNumber: num, occupied: false };
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>💺 Mapeamento de Lugares (15 Assentos)</Text>
      <View style={styles.grid}>
        {fullSeatsList.map((seat) => {
          const isOccupied = seat.occupied;
          const isPaid = seat.paid;

          let seatStyle = styles.emptySeat;
          let badgeText = "Vago";
          let badgeBg = "#E2E8F0";

          if (isOccupied) {
            if (isPaid) {
              seatStyle = styles.paidSeat;
              badgeText = "Pago";
              badgeBg = "#4CAF50";
            } else {
              seatStyle = styles.unpaidSeat;
              badgeText = "Pendente";
              badgeBg = "#FF9800";
            }
          }

          return (
            <TouchableOpacity
              key={seat.seatNumber}
              style={[styles.seatCard, seatStyle]}
              onPress={() => onSelectSeat && onSelectSeat(seat)}
              activeOpacity={0.7}
            >
              <Text style={styles.seatNum}>Lugar {seat.seatNumber}</Text>
              <Text style={styles.seatIcon}>{isOccupied ? "👤" : "🪑"}</Text>

              {isOccupied ? (
                <View style={{ alignItems: "center" }}>
                  <Text style={styles.passengerName} numberOfLines={1}>
                    {seat.passengerName || (seat.isManual ? "Manual" : "Passageiro")}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                    <Text style={styles.badgeText}>{badgeText}</Text>
                  </View>
                </View>
              ) : (
                <View style={[styles.badge, { backgroundColor: "#CBD5E1" }]}>
                  <Text style={[styles.badgeText, { color: "#475569" }]}>Livre</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 12 },
  title: { fontSize: 14, fontWeight: "700", color: "#1E293B", marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  seatCard: {
    width: "31%",
    aspectRatio: 1.1,
    borderRadius: 10,
    padding: 8,
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1.5,
  },
  emptySeat: { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" },
  paidSeat: { backgroundColor: "#F0FDF4", borderColor: "#86EFAC" },
  unpaidSeat: { backgroundColor: "#FFFBEB", borderColor: "#FCD34D" },
  seatNum: { fontSize: 10, fontWeight: "700", color: "#64748B" },
  seatIcon: { fontSize: 18 },
  passengerName: { fontSize: 11, fontWeight: "700", color: "#0F172A", textAlign: "center" },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginTop: 2 },
  badgeText: { fontSize: 9, fontWeight: "800", color: "#FFF" },
});
