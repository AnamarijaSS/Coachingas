import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };
const base = (size = 22) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', strokeWidth: 1.8 });

export function CalendarIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Rect x="3" y="5" width="18" height="16" rx="2" />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </Svg>
  );
}
export function MessageIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M4 5h16v11H9l-5 4z" />
    </Svg>
  );
}
export function WalletIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Rect x="3" y="6" width="18" height="13" rx="2" />
      <Path d="M3 10h18M7 15h4" />
    </Svg>
  );
}
export function ChildrenIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Circle cx="9" cy="8" r="3" />
      <Circle cx="17" cy="10" r="2.4" />
      <Path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 20c.2-2.6 1.4-4.2 3.5-4.2 2 0 3 1.6 3 4.2" />
    </Svg>
  );
}
export function MoreIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  );
}
export function LockIcon({ color, size }: P) {
  return (
    <Svg {...base(size ?? 14)} stroke={color} strokeWidth={2}>
      <Rect x="5" y="11" width="14" height="10" rx="2" />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Svg>
  );
}
export function HomeIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M4 11l8-7 8 7v9H4z" />
      <Path d="M10 20v-6h4v6" />
    </Svg>
  );
}
