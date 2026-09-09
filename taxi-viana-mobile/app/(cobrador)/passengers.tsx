import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../utils/constants";
import { PassengerHeaderNav } from "../../components/ui/PassengerHeaderNav";
import { PassengerSeatGrid, SeatInfo } from "../../components/ui/PassengerSeatGrid";
import { collection, query, where, onSnapshot, doc, setDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../services/firebase";
import { ACTIVE_TRIP_STATUSES } from "../../services/firestore";

export default function ConductorPassengersScreen() {
  const { user } = useAuth();
  const [activeTrip, setActiveTrip] = useState<any>(null);
  const [seats, setSeats] = useState<SeatInfo[]>([]);
  const [selectedSeat, setSelectedSeat] = useState<SeatInfo | null>(null);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualDest, setManualDest] = useState("Vila de Viana");

  useEffect(() => {
    if (!user?.uid) return;

    // Escutar apenas a viagem ativa da tripulação deste cobrador.
    const qActive = query(
      collection(db, "trips"),
      where("conductorId", "==", user.uid),
      where("status", "in", ACTIVE_TRIP_STATUSES)
    );

    const unsubscribe = onSnapshot(qActive, (snapshot) => {
      if (!snapshot.empty) {
        const tripData: any = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
        setActiveTrip(tripData);
        setSeats(tripData.seatsList || []);
      } else {
        setActiveTrip(null);
        setSeats([]);
      }
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const handleAddManualPassenger = async () => {
    if (!activeTrip) {
      Alert.alert("Aviso", "Não há nenhuma viagem ativa no momento.");
      return;
    }

    if (!selectedSeat) {
      Alert.alert("Seleção Necessária", "Selecione um lugar vago na grelha para acomodar o passageiro.");
      return;
    }

    const newSeat: SeatInfo = {
      seatNumber: selectedSeat.seatNumber,
      occupied: true,
      passengerName: manualName.trim() || `Passageiro (Lugar ${selectedSeat.seatNumber})`,
      destinationStop: manualDest,
      isManual: true,
      paid: true, // Passageiro direto paga na paragem ao cobrador
    };

    try {
      const tripRef = doc(db, "trips", activeTrip.id);
      const updatedSeats = seats
        .filter((s) => s.seatNumber !== newSeat.seatNumber)
        .concat(newSeat)
        .sort((a, b) => a.seatNumber - b.seatNumber);

      await setDoc(tripRef, {
        seatsList: updatedSeats,
        lotacaoAtual: updatedSeats.filter((s) => s.occupied).length,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      // Gravar rasto de auditoria no trip_events (Fase 21)
      await addDoc(collection(db, "trip_events"), {
        tripId: activeTrip.id,
        userId: user?.uid,
        userNome: user?.nome || "Cobrador",
        tipo: "passenger_onboard",
        descricao: `Passageiro manual embarcado no Lugar ${newSeat.seatNumber} (${newSeat.passengerName})`,
        timestamp: serverTimestamp(),
      });

      Alert.alert("✅ Embarque Confirmado", `Passageiro registado no Lugar ${newSeat.seatNumber}.`);
      setAddModalVisible(false);
      setManualName("");
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Falha ao registar passageiro.");
    }
  };

  const handleRemovePassenger = async (seat: SeatInfo) => {
    if (!activeTrip) return;

    Alert.alert(
      "Confirmar Desembarque",
      `Deseja dar como concluído o desembarque do passageiro no Lugar ${seat.seatNumber}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar Desembarque",
          onPress: async () => {
            try {
              const tripRef = doc(db, "trips", activeTrip.id);
              const updatedSeats = seats.filter((s) => s.seatNumber !== seat.seatNumber);

              await setDoc(tripRef, {
                seatsList: updatedSeats,
                lotacaoAtual: updatedSeats.filter((s) => s.occupied).length,
                updatedAt: serverTimestamp(),
              }, { merge: true });

              await addDoc(collection(db, "trip_events"), {
                tripId: activeTrip.id,
                userId: user?.uid,
                userNome: user?.nome || "Cobrador",
                tipo: "passenger_offboard",
                descricao: `Desembarque efetuado no Lugar ${seat.seatNumber}`,
                timestamp: serverTimestamp(),
              });

              Alert.alert("✅ Desembarque Efetuado", `Lugar ${seat.seatNumber} libertado.`);
            } catch (err: any) {
              Alert.alert("Erro", err?.message || "Falha ao remover passageiro.");
            }
          },
        },
      ]
    );
  };

  const handleSeatClick = (seat: SeatInfo) => {
    setSelectedSeat(seat);
    if (seat.occupied) {
      handleRemovePassenger(seat);
    } else {
      setAddModalVisible(true);
    }
  };

  const occupiedCount = seats.filter((s) => s.occupied).length;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={{ flex: 1 }}>
        <PassengerHeaderNav title="Gestão de Passageiros" subtitle="Controlo de Embarques e Lotação" showBack />

        <ScrollView contentContainerStyle={styles.container}>
          {/* PAINEL DE LOTAÇÃO DA VIATURA */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>🚖 Lotação do Toyota Hiace (15 Lugares)</Text>
            <View style={styles.metricsRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>A Bordo:</Text>
                <Text style={[styles.metricVal, { color: "#16A34A" }]}>{occupiedCount} / 15</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricLabel}>Vagos:</Text>
                <Text style={[styles.metricVal, { color: COLORS.primary }]}>{15 - occupiedCount}</Text>
              </View>
            </View>
          </View>

          {/* GRELHA VISUAL DE 15 LUGARES */}
          <PassengerSeatGrid seats={seats} onSelectSeat={handleSeatClick} />

          {/* INSTRUÇÕES OPERACIONAIS */}
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>💡 Instruções de Operação na Paragem:</Text>
            <Text style={styles.infoText}>• Clica num lugar livre na grelha para registar um passageiro na paragem.</Text>
            <Text style={styles.infoText}>• Clica num lugar ocupado para dar baixa do desembarque.</Text>
            <Text style={styles.infoText}>• Todos os embarques atualizam em tempo real o ecrã do Motorista e do Gestor.</Text>
          </View>
        </ScrollView>
      </View>

      {/* MODAL ADICIONAR PASSAGEIRO NA PARAGEM */}
      <Modal visible={addModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>💺 Adicionar Passageiro (Lugar {selectedSeat?.seatNumber})</Text>
            <Text style={styles.modalSub}>Passageiro direto na paragem sem app mobile</Text>

            <Text style={styles.inputLabel}>Nome ou Identificação:</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Manuel da Estalagem"
              value={manualName}
              onChangeText={setManualName}
            />

            <Text style={styles.inputLabel}>Paragem de Destino:</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Vila de Viana"
              value={manualDest}
              onChangeText={setManualDest}
            />

            <TouchableOpacity style={styles.saveBtn} onPress={handleAddManualPassenger}>
              <Text style={styles.saveBtnText}>✅ Confirmar Embarque & Cobrar (300 Kz)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddModalVisible(false)}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  container: { padding: 16, paddingBottom: 40 },
  summaryCard: { backgroundColor: "#FFF", borderRadius: 14, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: "#E2E8F0" },
  summaryTitle: { fontSize: 15, fontWeight: "800", color: "#1E293B", marginBottom: 10 },
  metricsRow: { flexDirection: "row", justifyContent: "space-around", backgroundColor: "#F1F5F9", padding: 12, borderRadius: 10 },
  metricBox: { alignItems: "center" },
  metricLabel: { fontSize: 12, color: "#64748B", fontWeight: "700" },
  metricVal: { fontSize: 20, fontWeight: "900", marginTop: 2 },
  infoCard: { backgroundColor: "#EFF6FF", borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1, borderColor: "#BFDBFE" },
  infoTitle: { fontSize: 13, fontWeight: "800", color: COLORS.primary, marginBottom: 6 },
  infoText: { fontSize: 12, color: "#334155", marginBottom: 4, lineHeight: 16 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: 20 },
  modalBox: { backgroundColor: "#FFF", width: "100%", borderRadius: 16, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: "800", color: "#1E293B", marginBottom: 4 },
  modalSub: { fontSize: 12, color: "#64748B", marginBottom: 14 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: "#334155", marginBottom: 4 },
  input: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 12 },
  saveBtn: { backgroundColor: "#16A34A", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 6, marginBottom: 10 },
  saveBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
  cancelBtn: { paddingVertical: 8, alignItems: "center" },
  cancelBtnText: { color: "#64748B", fontWeight: "600", fontSize: 13 },
});
