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
export function SwapIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M4 8h13l-3-3M20 16H7l3 3" />
    </Svg>
  );
}
export function BookIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" />
      <Path d="M12 6v14" />
    </Svg>
  );
}
export function BallIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 7.5l4 3-1.5 4.5h-5L8 10.5zM12 3.5v4M20 10.5l-4 0M15 20l-.5-5M9 20l.5-5M4 10.5h4" />
    </Svg>
  );
}
export function NoteIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Rect x="5" y="3" width="14" height="18" rx="2" />
      <Path d="M9 8h6M9 12h6M9 16h3" />
    </Svg>
  );
}
export function BagIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Rect x="4" y="8" width="16" height="12" rx="2" />
      <Path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </Svg>
  );
}
export function ExportIcon({ color, size }: P) {
  return (
    <Svg {...base(size)} stroke={color}>
      <Path d="M12 3v12M7 8l5-5 5 5M5 15v4h14v-4" />
    </Svg>
  );
}
