import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import { config } from './config';

/** Endereço base do app na web, usado nos links de convite. */
export function webBase(): string {
  if (config.webUrl) return config.webUrl;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
    return `${window.location.origin}${base}`;
  }
  return 'aconchego:/'; // sem site configurado: link que abre direto o app
}

/** Abre o "compartilhar" do celular (WhatsApp etc.). Na web, usa o do navegador ou copia. */
export async function shareText(message: string, url: string): Promise<'shared' | 'copied'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return 'shared';
  }
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: { text: string; url?: string }) => Promise<void> }) : null;
  if (nav?.share) {
    try {
      await nav.share({ text: message });
      return 'shared';
    } catch {
      /* cancelado ou bloqueado: copia */
    }
  }
  await copyText(url);
  return 'copied';
}

export async function copyText(text: string) {
  if (Platform.OS === 'web') {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* cai no expo-clipboard */
    }
  }
  await Clipboard.setStringAsync(text);
}
