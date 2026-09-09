import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { updatePushToken } from "./firestore";

export const registerForPushNotifications = async (uid: string) => {
  if (!Device.isDevice) return;

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;

  // SDK 54+: projectId é obrigatório
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    console.warn("Notifications: projectId não encontrado no app config.");
    return;
  }

  try {
    const token = (
      await Notifications.getExpoPushTokenAsync({ projectId })
    ).data;

    await updatePushToken(uid, token);
  } catch (error) {
    console.log("Erro ao registar notificações:", error);
  }
};