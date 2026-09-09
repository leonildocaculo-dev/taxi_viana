export type NotificationType = "trip" | "sos" | "system" | "payment";
export type NotificationStatus = "unread" | "read" | "dismissed";

export interface AppNotification {
  id: string;
  userId: string;
  titulo: string;
  mensagem: string;
  tipo: NotificationType;
  status: NotificationStatus;
  data?: Record<string, any>;
  createdAt: any;
}
