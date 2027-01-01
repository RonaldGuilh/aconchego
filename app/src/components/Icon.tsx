import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'home' | 'timeline' | 'plus' | 'calendar' | 'family' | 'back' | 'check' | 'trash' | 'drive' | 'heart' | 'heartFill' | 'comment' | 'bell' | 'link' | 'share' | 'download' | 'send' | 'x';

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
      {name === 'heart' && <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" {...p} />}
      {name === 'heartFill' && <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" {...p} fill={color} />}
      {name === 'comment' && <Path d="M4 5h16v11H9l-5 4z" {...p} />}
      {name === 'bell' && (<><Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" {...p} /><Path d="M10 20a2 2 0 0 0 4 0" {...p} /></>)}
      {name === 'link' && (<><Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" {...p} /><Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} /></>)}
      {name === 'share' && (<><Path d="M12 3v12M7 8l5-5 5 5" {...p} /><Path d="M5 13v7h14v-7" {...p} /></>)}
      {name === 'download' && (<><Path d="M12 4v11M7 10l5 5 5-5" {...p} /><Path d="M5 20h14" {...p} /></>)}
      {name === 'send' && <Path d="M4 12l16-8-6 16-3-7z" {...p} />}
      {name === 'x' && <Path d="M6 6l12 12M18 6L6 18" {...p} strokeWidth={2.4} />}
      {name === 'drive' && (<><Path d="M8 4h8l5 9-4 7H7l-4-7z" {...p} /><Path d="M8 4l5 9H3M16 4l-5 9 4 7M13 13h8" {...p} /></>)}
    </Svg>
  );
}
