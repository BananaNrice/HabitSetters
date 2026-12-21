// Option D palette from the "HABITSTACKERS App Mockup" canvas. See DESIGN.md.
// Rule: words people need to read are always black on yellow.
export const Colors = {
  // The brand yellow (Dec 20: softened to #F5DF91 at Jim's request). Black text on it reads well.
  gold: '#F5DF91',
  sunshine: '#F5DF91',
  honey: '#DDA52C',
  butter: '#F4DC83',
  butterTint: '#FFF6D9',
  // Words Coach Cher highlights in an announcement or message. Never used as a card background.
  highlight: '#F5DF91',
  ochre: '#C8A449',
  ink: '#111111',
  white: '#FFFFFF',
  mist: '#F4F4F4',
  pill: '#F1F1F1',
  field: '#F7F7F7',
  text: '#333333',
  muted: '#4A4A4A',
  disabled: '#6B6B6B',
  line: '#8A8A8A',
  missed: '#C9C9C9',
  hairline: '#DCDCDC',
  faint: '#EDEDED',
  empty: '#E4E4E4',
  valid: '#16A34A',
  success: '#15803D',
  error: '#DC2626',
  scrim: 'rgba(17, 17, 17, 0.55)',
} as const;

export const Fonts = {
  heading: 'Outfit_800ExtraBold',
  section: 'Outfit_700Bold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  strong: 'Inter_600SemiBold',
} as const;

/** Text styles shared by every screen. */
export const Type = {
  heading: { fontFamily: Fonts.heading, fontSize: 32, lineHeight: 36, letterSpacing: -1, color: Colors.ink },
  section: { fontFamily: Fonts.section, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: Colors.ink },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 24, color: Colors.text },
  title: { fontFamily: Fonts.strong, fontSize: 16, lineHeight: 24, color: Colors.ink },
  detail: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Colors.muted },
  small: { fontFamily: Fonts.strong, fontSize: 14, lineHeight: 20, color: Colors.ink },
  label: { fontFamily: Fonts.strong, fontSize: 12, lineHeight: 16, letterSpacing: 0.7, textTransform: 'uppercase', color: Colors.muted },
} as const;
