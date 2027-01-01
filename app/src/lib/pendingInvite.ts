import AsyncStorage from '@react-native-async-storage/async-storage';

// Guarda o convite aberto antes do login, para continuar depois de entrar.
const KEY = 'aconchego-convite';
export const savePendingInvite = (token: string) => AsyncStorage.setItem(KEY, token);
export const getPendingInvite = () => AsyncStorage.getItem(KEY);
export const clearPendingInvite = () => AsyncStorage.removeItem(KEY);
