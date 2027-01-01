import { useColorScheme, useWindowDimensions } from 'react-native';

const light = { bg: '#fffaf7', card: '#ffffff', rose: '#f7ddd5', ink: '#2a2023', mut: '#6e5f63', line: '#ecdcd6', coral: '#c94a35', onCoral: '#ffffff', sky: '#dbe6f8', ok: '#2f7d5b', warn: '#fff3d6', danger: '#b3261e' };
const dark: typeof light = { bg: '#1b1517', card: '#271e21', rose: '#35262a', ink: '#f5ece9', mut: '#bfaeb1', line: '#44353a', coral: '#ff8b74', onCoral: '#2a1410', sky: '#243049', ok: '#6fd1a4', warn: '#3b3220', danger: '#ffb4ab' };
export type Colors = typeof light;

export function useTheme() {
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const c = scheme === 'dark' ? dark : light;
  // iPad e navegador largo: mais colunas na grade e abas na lateral
  const wide = width >= 768;
  return { c, wide, width, cols: width >= 1100 ? 6 : wide ? 5 : 3 };
}

// Letras grandes, pensadas também para os avós; o sistema ainda pode ampliar (allowFontScaling).
export const type = { title: 30, h2: 22, body: 18, small: 15 };
export const CHILD_COLORS = ['#e58a74', '#7d9bd6', '#c98fb4', '#8fb89c', '#e0b36f'];
