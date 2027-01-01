// Configuração lida do ambiente (arquivo .env, nunca com segredos: só chaves públicas).
export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  workerUrl: (process.env.EXPO_PUBLIC_WORKER_URL ?? '').replace(/\/$/, ''),
  webUrl: (process.env.EXPO_PUBLIC_WEB_URL ?? '').replace(/\/$/, ''),
  consentVersion: '2027-01',
};

/** Modo demonstração: sem servidor, dados só neste aparelho. Ligado quando não há Supabase configurado. */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1' || !config.supabaseUrl;
