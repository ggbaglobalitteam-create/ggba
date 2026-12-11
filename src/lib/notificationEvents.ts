export const NOTIFICATIONS_READ_EVENT = "ggba:notifications-read";

export type NotificationsReadDetail = {
  unreadCount: number;
  id?: string;
};

export function notifyNotificationsRead(detail: NotificationsReadDetail) {
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_READ_EVENT, { detail }));
}
