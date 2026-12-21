# HABITSETTERS design rules (Option D)

Every screen, old or new, follows the Option D mockup. Build from the shared pieces below; do not style one-off buttons, fields or colours inside a screen.

## Colours (`src/constants/theme.ts`)

| Use | Token | Hex |
| --- | --- | --- |
| Main accent, Outer Set, welcome and reward | `gold` | #F5DF91 |
| Today's block, welcome slab | `sunshine` | #F5DF91 |
| Reflect days | `butter` / `ochre` | #F4DC83 / #C8A449 |
| Selected card | `butterTint` | #FFF6D9 |
| Text, primary buttons, Inner Set accent | `ink` | #111111 |
| Cards | `mist` | #F4F4F4 |
| Round buttons, chips, bottom bar | `pill` | #F1F1F1 |
| Inputs | `field` / `line` | #F7F7F7 / #8A8A8A |
| Body / secondary text | `text` / `muted` | #333333 / #4A4A4A |
| Good / error | `success` / `error` | #15803D / #DC2626 |

Never write a hex value in a screen. Add a token here first.

## Type
`Type.heading` (Outfit 32, sentence case: starts with a capital letter, ends in a full stop), `Type.section` (Outfit 20), `body`, `title`, `detail`, `small`, `label` (12, caps).

## Screen structure
1. `Screen`: safe area, 20 px sides, fades and rises in each time it is shown.
2. Top: `TopBar` (round back button left, logo or step label right). Tab screens start with their own header.
3. `Title` (optional small line, heading, one short explanation).
4. Content: `Card`, `Option`, `SwitchCard`, `Chip`, `Field`, `Checkbox`.
5. `Footer`: pinned to the bottom. One primary `Button`, then at most one text button.

## Buttons
- `Button` primary: black pill, 60 high. `outline`: black border. `text`: 44 high, no background.
- Disabled is grey and the screen says what is still missing.
- Round icon actions use `IconButton` (44). Anything else tappable uses `PressableScale`.
- Minimum touch size 44.

## Shapes
Pills for buttons and chips. Corners: inputs 16, option cards 20, task cards 22, section cards 24-26, reward sheet 32.

## Motion (`src/constants/motion.ts`)
| Moment | Motion |
| --- | --- |
| Screen appears | fade and 10 px rise, 260 ms |
| List rows and cards | wrap in `<Rise index={i}>`: 12 px rise, 320 ms, 40 ms apart, replayed every time the page is shown |
| Press | shrink to 0.97, 120 ms |
| Tick or badge | `popIn()` |
| Task ticked | card bounces to 1.03 |
| Reward | `sheetIn()`: slides up 60 px, 350 ms |
| Day stacked | `stackPop()` on today's block |
| Bottom bar | black pill slides and tabs glide into place, 420 ms; the new white icon and name fade in after 140 ms |
| Calendar | cells fade in, 14 ms apart |

Motion follows the phone's Reduce Motion setting (the Reanimated default; don't override it).

## Wording
Only offer what works. Features that aren't built are left out or marked "coming soon". Privacy text follows the product decision: journals are private to the member, and Coach Cher can never read them. Only what a member shares to the feed is seen by others. Chats between two members are private to them; Coach Cher sees only messages (and their photos or files) that a member reports.

Tone (Coach Cher, Dec 20): legal text and system messages are professional, plain and short. Say Coach Cher is "notified", never "told". Canadian spelling: "practice" is the noun; avoid the verb "practise" in headings and labels.

## Before calling a screen done
- Uses the shared pieces and tokens above
- Compared with the matching mockup screen
- `npm run check` passes
- Looked at on an iPhone, including a small one and with larger text

## Lists and profile pieces

- Settings-style lists: `RowGroup` with `Row` (grey box, thin dividers). A row with nowhere to go says "Coming soon".
- Initials circle: `Avatar`.
- Reminder cards: `ReminderList`.

## Coach formatting and "New" flags (Dec 21)

- Coach Cher can **bold** and highlight words in announcements and resource messages. They are stored as `**words**` and `==words==` and shown with `RichText` (`src/components/rich-text.tsx`). Highlight uses the `highlight` token, so never show coach text on a gold card: new announcements use a `butterTint` card with a gold edge instead.
- Members see a "New" tag on resources they have not opened, and a dot on the Sets tab. New announcements keep their "New" tag and the bell dot.
- Anything the coach deletes asks first, with a destructive Delete button.
