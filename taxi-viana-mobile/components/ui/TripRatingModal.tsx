import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  Alert,
} from "react-native";
import { COLORS } from "../../utils/constants";
import { addDoc, collection, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../services/firebase";

interface TripRatingModalProps {
  visible: boolean;
  tripId: string;
  requestId?: string;
  driverId: string;
  driverNome: string;
  passengerId: string;
  passengerNome: string;
  onClose: () => void;
}

const FEEDBACK_TAGS = [
  "Condução Segura 🛡️",
  "Simpatia do Cobrador 😃",
  "Viatura Limpa 🚖",
  "Pontualidade ⏰",
  "Excelente Rota 📍",
];

export function TripRatingModal({
  visible,
  tripId,
  requestId,
  driverId,
  driverNome,
  passengerId,
  passengerNome,
  onClose,
}: TripRatingModalProps) {
  const [stars, setStars] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comentario, setComentario] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleSubmitRating = async () => {
    setSubmitting(true);
    try {
      // 1. Registar na coleção de avaliações
      await addDoc(collection(db, "trip_ratings"), {
        tripId: tripId || null,
        requestId: requestId || null,
        driverId,
        driverNome,
        passengerId,
        passengerNome,
        stars,
        tags: selectedTags,
        comentario,
        createdAt: serverTimestamp(),
      });

      // 2. Atualizar a nota nas entidades da viagem.
      // Usamos setDoc(merge) porque updateDoc rebenta se o documento não existir
      // (era o caso quando aqui chegava o id da chamada em vez do id da viagem).
      const ratingPayload = {
        rating: stars,
        ratingTags: selectedTags,
        ratingComment: comentario,
        ratedAt: serverTimestamp(),
      };

      if (tripId) {
        await setDoc(doc(db, "trips", tripId), ratingPayload, { merge: true });
      }
      if (requestId) {
        await setDoc(doc(db, "trip_requests", requestId), ratingPayload, { merge: true });
      }

      Alert.alert("⭐ Obrigado!", "A tua avaliação foi submetida com sucesso.");
      onClose();
    } catch (err: any) {
      Alert.alert("Erro", err?.message || "Não foi possível enviar a avaliação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <Text style={styles.title}>🎉 Viagem Concluída!</Text>
          <Text style={styles.subtitle}>Como foi a tua experiência com o motorista {driverNome}?</Text>

          {/* ESTRELAS DE AVALIAÇÃO (1 a 5) */}
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((s) => (
              <TouchableOpacity key={s} onPress={() => setStars(s)}>
                <Text style={[styles.starIcon, stars >= s && styles.starActive]}>
                  {stars >= s ? "⭐" : "☆"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.starsLabel}>
            {stars === 5 ? "Excelente! 🌟" : stars >= 4 ? "Muito Bom! 👍" : stars >= 3 ? "Satisfeito 😐" : "Pode Melhorar 👎"}
          </Text>

          {/* ETIQUETAS DE ELOGIO / FEEDBACK */}
          <Text style={styles.tagsTitle}>Destaques da Viagem:</Text>
          <View style={styles.tagsContainer}>
            {FEEDBACK_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <TouchableOpacity
                  key={tag}
                  style={[styles.tagChip, active && styles.activeTagChip]}
                  onPress={() => toggleTag(tag)}
                >
                  <Text style={[styles.tagText, active && styles.activeTagText]}>{tag}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* COMENTÁRIO OPCIONAL */}
          <TextInput
            style={styles.commentInput}
            placeholder="Deixa um comentário opcional sobre o serviço..."
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            value={comentario}
            onChangeText={setComentario}
          />

          {/* BOTÕES */}
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmitRating}
            disabled={submitting}
          >
            <Text style={styles.submitBtnText}>✅ Enviar Avaliação</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={onClose}>
            <Text style={styles.skipBtnText}>Pular Avaliação</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.75)", justifyContent: "center", alignItems: "center", padding: 20 },
  modalCard: { backgroundColor: "#FFF", width: "100%", borderRadius: 20, padding: 20, alignItems: "center" },
  title: { fontSize: 20, fontWeight: "900", color: "#0F172A", marginBottom: 4 },
  subtitle: { fontSize: 13, color: "#64748B", textAlign: "center", marginBottom: 16 },
  starsRow: { flexDirection: "row", gap: 10, marginBottom: 6 },
  starIcon: { fontSize: 36, color: "#CBD5E1" },
  starActive: { color: "#F59E0B" },
  starsLabel: { fontSize: 14, fontWeight: "800", color: COLORS.primary, marginBottom: 16 },
  tagsTitle: { fontSize: 12, fontWeight: "800", color: "#334155", alignSelf: "flex-start", marginBottom: 8 },
  tagsContainer: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  tagChip: { backgroundColor: "#F1F5F9", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: "#E2E8F0" },
  activeTagChip: { backgroundColor: "#EFF6FF", borderColor: COLORS.primary },
  tagText: { fontSize: 11, fontWeight: "700", color: "#475569" },
  activeTagText: { color: COLORS.primary },
  commentInput: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, width: "100%", padding: 10, fontSize: 13, color: "#0F172A", height: 60, marginBottom: 14, textAlignVertical: "top" },
  submitBtn: { backgroundColor: COLORS.primary, width: "100%", paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  submitBtnText: { color: "#FFF", fontSize: 14, fontWeight: "800" },
  skipBtn: { marginTop: 10, paddingVertical: 6 },
  skipBtnText: { color: "#64748B", fontSize: 12, fontWeight: "600" },
});
