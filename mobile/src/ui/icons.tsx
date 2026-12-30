// Ikony liniowe 24×24, obrys 2, zaokrąglone końce — jak w pasku zakładek z wzoru 01.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'home'
  | 'games'
  | 'widgets'
  | 'heart'
  | 'heartFill'
  | 'gear'
  | 'arrow'
  | 'back'
  | 'chevron'
  | 'close'
  | 'kiss'
  | 'dice'
  | 'calendar'
  | 'map'
  | 'photo'
  | 'list'
  | 'mail'
  | 'brush'
  | 'star'
  | 'search'
  | 'plus'
  | 'check'
  | 'lock'
  | 'cloud'
  | 'flame'
  | 'gift'
  | 'mic'
  | 'touch'
  | 'share'
  | 'qr'
  | 'copy'
  | 'pin'
  | 'clock'
  | 'chart'
  | 'piggy'
  | 'ticket'
  | 'book'
  | 'hourglass'
  | 'peace'
  | 'eye'
  | 'trash'
  | 'refresh'
  | 'play'
  | 'pause'
  | 'x'
  | 'sparkle'
  | 'paw'
  | 'radio'
  | 'flag'
  | 'undo'
  | 'pencil'
  | 'filter'
  | 'leaf'
  | 'fork'
  | 'drop'
  | 'phone'
  | 'nav'
  | 'coin'
  | 'info';

const P: Record<IconName, string> = {
  home: 'M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z',
  games: 'M7 8h10a4 4 0 0 1 4 4.5l-.6 3.2a2.4 2.4 0 0 1-4.2 1L14.6 15H9.4l-1.6 1.7a2.4 2.4 0 0 1-4.2-1L3 12.5A4 4 0 0 1 7 8zM8 10.5v3M6.5 12h3M15 11.2h.01M17 13h.01',
  widgets: '',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  heartFill: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  arrow: 'M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5',
  back: 'M19.5 12h-15M10 6.5 4.5 12l5.5 5.5',
  chevron: 'm9 5.5 6.5 6.5L9 18.5',
  close: 'M6 6l12 12M18 6 6 18',
  x: 'M6 6l12 12M18 6 6 18',
  kiss: 'M5 12.5c2-1.6 4.5-1.6 7 0 2.5-1.6 5-1.6 7 0M5 12.5c2.3 3 4.6 4 7 4s4.7-1 7-4',
  dice: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  calendar: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4',
  map: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z',
  photo: 'M4 7h3l1.5-2h7L17 7h3v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  brush: 'M14.5 4.5l5 5-8.5 8.5-5-5zM6 13l5 5-3.5 1.5L4.5 21 3 19.5l1.5-3z',
  star: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  cloud: 'M7 18h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.2A3.5 3.5 0 0 0 7 18z',
  flame: 'M12 21c3.6 0 6-2.4 6-5.7 0-3.8-3.2-5.6-4.2-9.3-2.3 1.5-3.6 3.8-3.5 6.2-1-.6-1.7-1.6-1.9-2.8C6.9 10.6 6 12.6 6 15.3 6 18.6 8.4 21 12 21z',
  gift: 'M4 9h16v4H4zM5.5 13h13v7h-13zM12 9v11M12 9S10.5 4.5 8 5.5 9 9 12 9zm0 0s1.5-4.5 4-3.5S15 9 12 9z',
  mic: 'M12 14.5a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.5a3 3 0 0 0 3 3zM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5',
  touch: 'M9 11V6.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v3.5a6.5 6.5 0 0 1-6.5 6.5H11a5 5 0 0 1-4.2-2.3L4.5 14.6a1.4 1.4 0 0 1 2.2-1.7L9 15',
  share: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v6h14v-6',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  chart: 'M5 20V10M10 20V5M15 20v-7M20 20v-4',
  piggy: 'M5 11.5C5 8.5 8 6.5 11.5 6.5c2 0 3.6.5 4.8 1.4L19 7v3l1.5 1v3l-2 .5-1.5 2.5V19h-2.5v-1.5h-4V19H8v-2.2A5.2 5.2 0 0 1 5 11.5zM15 10.5h.01',
  ticket: 'M4 8V6h16v2a2 2 0 0 0 0 4 2 2 0 0 0 0 4v2H4v-2a2 2 0 0 0 0-4 2 2 0 0 0 0-4zM14 6v12',
  book: 'M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19',
  hourglass: 'M7 4h10M7 20h10M8 4c0 4 4 5 4 8s-4 4-4 8M16 4c0 4-4 5-4 8s4 4 4 8',
  peace: 'M8 13.5V8a1.5 1.5 0 0 1 3 0v4.5M11 12V6a1.5 1.5 0 0 1 3 0v6M14 12.5V9.5a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-.5a5 5 0 0 1-4.3-2.5L4 15.5',
  eye: 'M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  trash: 'M5 7h14M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13',
  refresh: 'M19 12a7 7 0 1 1-2.1-5M19 4.5V9h-4.5',
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M8 5.5v13M16 5.5v13',
  sparkle: 'M12 3.5l1.8 5.2L19 10.5l-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z',
  paw: 'M12 20c-3 0-5-1.5-5-3.5S9.5 12 12 12s5 2.5 5 4.5-2 3.5-5 3.5zM6 11.5h.01M9 7.5h.01M15 7.5h.01M18 11.5h.01',
  radio: 'M5 9h14v11H5zM7 9l10-5M9.5 14.5a1.5 1.5 0 1 0 0-.01M14 13h3M14 16h3',
  flag: 'M5 21V4M5 5h11l-2 3.5 2 3.5H5',
  undo: 'M9 14 4.5 9.5 9 5M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3',
  pencil: 'M15.5 4.5l4 4L9 19H5v-4z',
  filter: 'M4 6h16M7 12h10M10 18h4',
  leaf: 'M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l7-7',
  fork: 'M7 3v7a2 2 0 0 0 4 0V3M9 10v11M16 3c-2 1.5-2.5 4-2.5 7H17V3zM17 10v11',
  drop: 'M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z',
  phone: 'M6.5 3.5h3l1.5 4-2 1.3a10 10 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z',
  nav: 'M4 11l16-7-7 16-2-7z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5',
  coin: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5v9M9.5 9.5c0-1 1.1-1.7 2.5-1.7s2.5.7 2.5 1.7-1 1.4-2.5 1.8-2.5.8-2.5 1.9 1.1 1.8 2.5 1.8 2.5-.7 2.5-1.7',
};

export function Icon({ name, size = 24, color = '#141414', stroke = 2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  if (name === 'widgets') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke}>
        <Rect x={4} y={4} width={6.5} height={6.5} rx={2} />
        <Rect x={13.5} y={4} width={6.5} height={6.5} rx={2} />
        <Rect x={4} y={13.5} width={6.5} height={6.5} rx={2} />
        <Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={2} />
      </Svg>
    );
  }
  if (name === 'radio') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        <Rect x={4} y={9} width={16} height={11} rx={2} />
        <Path d="M7 9l10-5M14 13h3M14 16h3" />
        <Circle cx={9} cy={14.5} r={1.8} />
      </Svg>
    );
  }
  const fill = name === 'heartFill' ? color : 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <Path d={P[name]} />
    </Svg>
  );
}
