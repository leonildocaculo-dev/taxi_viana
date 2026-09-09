import React, { useMemo, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, SHADOWS } from "../../utils/constants";

interface StopPickerModalProps {
  visible: boolean;
  title: string;
  icon?: string;
  placeholder?: string;
  emptyText?: string;
  options: string[];
  selected?: string;
  onSelect: (stopName: string) => void;
  onClose: () => void;
}

/**
 * Seletor de paragens partilhado pelo ecrã inicial e pelo pedido de viagem.
 * A app é de táxi de lotação: a paragem é escolhida numa lista pesquisável,
 * nunca num mapa.
 */
export function StopPickerModal({
  visible,
  title,
  icon = "📍",
  placeholder = "Pesquisar paragem...",
  emptyText = "Nenhuma paragem encontrada.",
  options,
  selected,
  onSelect,
  onClose,
}: StopPickerModalProps) {
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    const term = filter.toLowerCase().trim();
    if (!term) return options;
    return options.filter((option) => option.toLowerCase().includes(term));
  }, [options, filter]);

  const handleSelect = (stopName: string) => {
    setFilter("");
    onSelect(stopName);
  };

  const handleClose = () => {
    setFilter("");
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, SHADOWS.large]}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {icon} {title}
            </Text>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕ Fechar</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.search}
            placeholder={placeholder}
            placeholderTextColor={COLORS.textMuted}
            value={filter}
            onChangeText={setFilter}
            autoCorrect={false}
          />

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
            {filtered.length === 0 ? (
              <Text style={styles.empty}>{emptyText}</Text>
            ) : (
              filtered.map((option) => {
                const isSelected = selected === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.option, isSelected && styles.optionSelected]}
                    onPress={() => handleSelect(option)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.optionIcon}>{icon}</Text>
                    <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: COLORS.cardBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "82%",
    minHeight: 320,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
  },
  title: { flex: 1, fontSize: 16, fontWeight: "800", color: COLORS.textPrimary },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
  },
  closeText: { fontSize: 12, fontWeight: "800", color: COLORS.textSecondary },
  search: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textPrimary,
    marginBottom: 14,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  optionSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  optionIcon: { fontSize: 15 },
  optionText: { flex: 1, fontSize: 14, fontWeight: "700", color: COLORS.textPrimary },
  optionTextSelected: { color: "#FFFFFF" },
  empty: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontStyle: "italic",
    textAlign: "center",
    paddingVertical: 24,
  },
});
