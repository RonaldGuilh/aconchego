import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from './backend';
import { backend } from './index';
import { queue } from './queue';
import type { Child, Family, Media } from './types';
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
};

type Ctx = State & {
  refresh: () => Promise<void>;
  refreshMedia: () => Promise<void>;
  setChildId: (id: string | null) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ ready: false, session: null, consent: false, family: null, children: [], media: [], childId: null, uploads: [] });

  const refresh = useCallback(async () => {
    const session = await backend.getSession();
    if (!session) return setS((p) => ({ ...p, ready: true, session: null, consent: false, family: null, children: [], media: [] }));
    const consent = await backend.hasConsent().catch(() => false);
    const family = consent ? await backend.myFamily().catch(() => null) : null;
    const [kids, media] = family ? await Promise.all([backend.children(family.id), backend.media(family.id)]) : [[], []];
    setS((p) => ({ ...p, ready: true, session, consent, family, children: kids, media, childId: p.childId && kids.some((k) => k.id === p.childId) ? p.childId : kids[0]?.id ?? null }));
  }, []);

  const refreshMedia = useCallback(async () => {
    const f = s.family;
    if (!f) return;
    const media = await backend.media(f.id);
    setS((p) => ({ ...p, media }));
  }, [s.family]);

  const refreshMediaRef = useRef(refreshMedia);
  useEffect(() => {
    refreshMediaRef.current = refreshMedia;
  }, [refreshMedia]);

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

  const value = useMemo<Ctx>(() => ({ ...s, refresh, refreshMedia, setChildId: (childId) => setS((p) => ({ ...p, childId })) }), [s, refresh, refreshMedia]);
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const v = useContext(AppCtx);
  if (!v) throw new Error('AppProvider ausente');
  return v;
}
