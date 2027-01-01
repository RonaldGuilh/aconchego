// Na web não há notificações no celular: os avisos aparecem só dentro do app.
export const pushSupported = false;
export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  return 'denied';
}
export async function enablePush(): Promise<boolean> {
  return false;
}
export function onPushOpen(): () => void {
  return () => undefined;
}
