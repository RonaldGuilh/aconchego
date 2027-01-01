import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'home' | 'timeline' | 'plus' | 'calendar' | 'family' | 'back' | 'check' | 'trash' | 'drive';

export function Icon({ name, color, size = 26 }: { name: IconName; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'home' && (<><Path d="M3 11 12 4l9 7" {...p} /><Path d="M5 10v10h14V10" {...p} /></>)}
      {name === 'timeline' && (<><Circle cx="6" cy="6" r="2" {...p} /><Circle cx="6" cy="18" r="2" {...p} /><Path d="M6 8v8M11 6h9M11 18h9M11 12h6" {...p} /></>)}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} strokeWidth={2.6} />}
      {name === 'calendar' && (<><Rect x="3" y="5" width="18" height="16" rx="3" {...p} /><Path d="M3 10h18M8 3v4M16 3v4" {...p} /></>)}
      {name === 'family' && (<><Circle cx="9" cy="8" r="3.2" {...p} /><Path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" {...p} /><Circle cx="17" cy="9" r="2.4" {...p} /><Path d="M16 14c2.8 0 5 2.2 5 5" {...p} /></>)}
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...p} strokeWidth={2.4} />}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} strokeWidth={2.6} />}
      {name === 'trash' && (<><Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...p} /></>)}
      {name === 'drive' && (<><Path d="M8 4h8l5 9-4 7H7l-4-7z" {...p} /><Path d="M8 4l5 9H3M16 4l-5 9 4 7M13 13h8" {...p} /></>)}
    </Svg>
  );
}
