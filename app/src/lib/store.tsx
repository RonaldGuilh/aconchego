import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { Session } from './backend';
import { backend } from './index';
import { queue } from './queue';
import { enablePush } from './push';
import type { Child, Family, Media, PendingRequest } from './types';
import type { QueueItem } from './uploadQueue';

type State = {
  ready: boolean;
  session: Session | null;
  consent: boolean;
  family: Family | null;
  children: Child[];
  media: Media[];
  childId: string | null; // filho escolhido no Início / Linha do tempo
  uploads: QueueItem[];
  pending: PendingRequest[]; // pedidos meus aguardando aprovação
  unread: number; // avisos não lidos
  counts: Record<string, { likes: number; comments: number }>;
};

type Ctx = State & {
  refresh: () => Promise<void>;
  refreshMedia: () => Promise<void>;
  refreshNotes: () => Promise<void>;
  /** só fotos já aprovadas (o que a família toda vê) */
  approved: Media[];
  setChildId: (id: string | null) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ ready: false, session: null, consent: false, family: null, children: [], media: [], childId: null, uploads: [], pending: [], unread: 0, counts: {} });

  const refresh = useCallback(async () => {
    const session = await backend.getSession();
    if (!session) return setS((p) => ({ ...p, ready: true, session: null, consent: false, family: null, children: [], media: [], pending: [], unread: 0, counts: {} }));
    const consent = await backend.hasConsent().catch(() => false);
    const family = consent ? await backend.myFamily().catch(() => null) : null;
    const [kids, media, counts, notes, pending] = family
      ? await Promise.all([backend.children(family.id), backend.media(family.id), backend.socialCounts(family.id).catch(() => ({})), backend.notifications(family.id).catch(() => []), []])
      : [[], [], {}, [], consent ? await backend.myPendingRequests().catch(() => []) : []];
    setS((p) => ({
      ...p, ready: true, session, consent, family, children: kids, media, counts, pending, unread: notes.filter((n) => !n.read).length,
      childId: p.childId && kids.some((k) => k.id === p.childId) ? p.childId : kids[0]?.id ?? null,
    }));
    // aparelho já autorizado: renova o código de notificação (sem perguntar de novo)
    if (family) enablePush((t, pl) => backend.registerPushToken(t, pl), false).catch(() => undefined);
  }, []);

  const refreshMedia = useCallback(async () => {
    const f = s.family;
    if (!f) return;
    const [media, counts] = await Promise.all([backend.media(f.id), backend.socialCounts(f.id).catch(() => ({}))]);
    setS((p) => ({ ...p, media, counts }));
  }, [s.family]);

  const refreshNotes = useCallback(async () => {
    const f = s.family;
    if (!f) return;
    const notes = await backend.notifications(f.id).catch(() => []);
    setS((p) => ({ ...p, unread: notes.filter((n) => !n.read).length }));
  }, [s.family]);

  const refreshMediaRef = useRef(refreshMedia);
  const refreshNotesRef = useRef(refreshNotes);
  useEffect(() => {
    refreshMediaRef.current = refreshMedia;
    refreshNotesRef.current = refreshNotes;
  }, [refreshMedia, refreshNotes]);

  useEffect(() => {
    // carga inicial vinda do servidor (assíncrona: o estado só muda depois da resposta)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const off = backend.onAuthChange(() => refresh());
    let done = -1;
    const unsub = queue.subscribe((uploads) => {
      setS((p) => ({ ...p, uploads }));
      // quando mais um envio termina, atualiza a lista de fotos
      const n = uploads.filter((u) => u.state === 'done').length;
      if (done >= 0 && n > done) refreshMediaRef.current();
      done = n;
    });
    queue.restore();
    return () => {
      off();
      unsub();
    };
  }, [refresh]);

  // com o app aberto, busca fotos e avisos novos a cada minuto e ao voltar para o app
  useEffect(() => {
    if (!s.family) return;
    const tick = () => {
      refreshMediaRef.current();
      refreshNotesRef.current();
    };
    const id = setInterval(tick, 60_000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [s.family]);

  const approved = useMemo(() => s.media.filter((m) => m.status === 'ready'), [s.media]);
  const value = useMemo<Ctx>(
    () => ({ ...s, approved, refresh, refreshMedia, refreshNotes, setChildId: (childId) => setS((p) => ({ ...p, childId })) }),
    [s, approved, refresh, refreshMedia, refreshNotes],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const v = useContext(AppCtx);
  if (!v) throw new Error('AppProvider ausente');
  return v;
}
