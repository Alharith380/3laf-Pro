import * as Notifications from 'expo-notifications';

export async function configureLocalNotifications(): Promise<void> {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }) });
}

export async function showLocalNotification(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
}
