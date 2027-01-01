// Notificações no celular (iPhone e Android). Na web não há: veja push.web.ts.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export const pushSupported = Device.isDevice;

export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  if (!pushSupported) return 'denied';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

/** Pede permissão (se precisar) e devolve o código deste aparelho para o servidor mandar avisos. */
export async function enablePush(register: (token: string, platform: 'ios' | 'android') => Promise<void>, ask = true): Promise<boolean> {
  if (!pushSupported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('familia', { name: 'Família', importance: AndroidImportance.DEFAULT });
  }
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && ask && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await register(data, Platform.OS === 'ios' ? 'ios' : 'android');
  return true;
}

/** Quando a pessoa toca numa notificação, abre a tela certa (foto, família, aprovação). */
export function onPushOpen(go: (url: string) => void): () => void {
  const open = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) go(url);
  };
  open(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
