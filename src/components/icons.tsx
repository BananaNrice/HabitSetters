import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { Colors } from '@/constants/theme';

const shapes = {
  bell: (
    <>
      <Path d="M6 17V11a6 6 0 0112 0v6l2 2H4z" />
      <Path d="M10 21h4" />
    </>
  ),
  play: <Path d="M8 5l11 7-11 7z" />,
  document: (
    <>
      <Path d="M6 3h8l4 4v14H6z" />
      <Path d="M14 3v4h4M9 12h6M9 16h6" />
    </>
  ),
  back: <Path d="M15 6l-6 6 6 6" />,
  next: <Path d="M9 6l6 6-6 6" />,
  forward: <Path d="M9 6l6 6-6 6" />,
  check: <Path d="M5 12l5 5 9-10" />,
  calendar: (
    <>
      <Rect x={4} y={5} width={16} height={15} rx={3} />
      <Path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  today: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M8 12l3 3 5-6" />
    </>
  ),
  stack: (
    <>
      <Path d="M12 3l9 5-9 5-9-5z" />
      <Path d="M3 13l9 5 9-5" />
    </>
  ),
  community: <Path d="M4 5h16v11H9l-5 4z" />,
  me: (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </>
  ),
  settings: (
    <>
      <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <Circle cx={16} cy={7} r={2} />
      <Circle cx={8} cy={17} r={2} />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  down: <Path d="M6 9l6 6 6-6" />,
  help: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5M12 17h.01" />
    </>
  ),
  build: (
    <>
      <Rect x={4} y={4} width={16} height={16} rx={4} />
      <Path d="M12 8v8M8 12h8" />
    </>
  ),
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  alert: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 8v5M12 16h.01" />
    </>
  ),
  offline: (
    <>
      <Path d="M2 8.5a15 15 0 0120 0M5 12a10 10 0 0114 0M8.5 15.5a5 5 0 017 0" />
      <Circle cx={12} cy={19} r={1} />
      <Path d="M3 3l18 18" />
    </>
  ),
  clock: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  send: <Path d="M4 12l16-8-6 16-3-7z" />,
  edit: <Path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />,
  trash: <Path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  more: (
    <>
      <Circle cx={5} cy={12} r={1} />
      <Circle cx={12} cy={12} r={1} />
      <Circle cx={19} cy={12} r={1} />
    </>
  ),
  lock: (
    <>
      <Rect x={5} y={11} width={14} height={9} rx={2} />
      <Path d="M8 11V8a4 4 0 018 0v3" />
    </>
  ),
};

export type IconName = keyof typeof shapes;

type Props = { name: IconName; size?: number; color?: string; weight?: number };

export function Icon({ name, size = 20, color = Colors.ink, weight = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
      {shapes[name]}
    </Svg>
  );
}
