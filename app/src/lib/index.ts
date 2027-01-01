import type { Backend } from './backend';
import { createDemoBackend, type DemoBackend } from './backend.demo';
import { createSupabaseBackend } from './backend.supabase';
import { DEMO } from './config';

export const backend: Backend = DEMO ? createDemoBackend() : createSupabaseBackend();
export const demoBackend = DEMO ? (backend as DemoBackend) : null;
