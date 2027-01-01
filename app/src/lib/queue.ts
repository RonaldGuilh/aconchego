import AsyncStorage from '@react-native-async-storage/async-storage';
import { backend } from './index';
import { UploadQueue, type QueueItem } from './uploadQueue';

const KEY = 'aconchego-fila-v1';

export const queue = new UploadQueue(backend.transport, {
  async load() {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as QueueItem[]) : null;
  },
  async save(items) {
    // as cópias geradas são refeitas se preciso; guardamos só o necessário para retomar
    await AsyncStorage.setItem(KEY, JSON.stringify(items.slice(-500)));
  },
});
