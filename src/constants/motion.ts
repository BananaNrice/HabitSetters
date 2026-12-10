// Timings and curves from the Option D mockup.
import { Easing, Keyframe } from 'react-native-reanimated';

export const Ease = {
  screen: Easing.bezier(0.2, 0.8, 0.2, 1),
  pop: Easing.bezier(0.2, 0.9, 0.3, 1.4),
  slide: Easing.bezier(0.22, 0.9, 0.24, 1),
};

export const Duration = { press: 120, screen: 260, item: 320, stagger: 40, sheet: 350, nav: 420 };

/** The reward sheet slides up from below. */
export const sheetIn = () =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 60 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: Ease.screen },
  }).duration(Duration.sheet);

/** Calendar days fade in one after another. */
export const cellIn = (day: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.9 }] },
    100: { opacity: 1, transform: [{ scale: 1 }], easing: Ease.screen },
  })
    .duration(240)
    .delay(day * 14);

/** Ticks and badges pop in. */
export const popIn = () =>
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.3 }] },
    100: { opacity: 1, transform: [{ scale: 1 }], easing: Ease.pop },
  }).duration(260);

/** Welcome blocks drop and settle. */
export const dropIn = (delay: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: -160 }] },
    55: { opacity: 1, transform: [{ translateY: 0 }] },
    72: { opacity: 1, transform: [{ translateY: -10 }] },
    86: { opacity: 1, transform: [{ translateY: 0 }] },
    93: { opacity: 1, transform: [{ translateY: -3 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }] },
  })
    .duration(600)
    .delay(delay);

/** Today's block grows when the whole stack is done. */
export const stackPop = () =>
  new Keyframe({
    0: { transform: [{ scaleY: 0.2 }] },
    60: { transform: [{ scaleY: 1.4 }] },
    100: { transform: [{ scaleY: 1 }] },
  }).duration(500);
