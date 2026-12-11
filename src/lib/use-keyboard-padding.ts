// Lifts a screen above the keyboard. React Native's KeyboardAvoidingView measures its frame once,
// which goes wrong on screens that sit above a custom tab bar (the page collapsed when the keyboard closed).
// This measures the screen again every time the keyboard moves, so the gap is always right.
import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

type Measurable = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void };

export function useKeyboardPadding() {
  const node = useRef<Measurable | null>(null);
  const [padding, setPadding] = useState(0);

  useEffect(() => {
    const move = (event: { endCoordinates: { screenY: number; height: number } }) => {
      const target = node.current;
      if (!target) return;
      target.measureInWindow((_x, y, _w, height) => {
        const gap = y + height - event.endCoordinates.screenY;
        setPadding(Math.max(0, Math.round(gap)));
      });
    };
    const show = Keyboard.addListener('keyboardWillChangeFrame', move);
    const hide = Keyboard.addListener('keyboardWillHide', () => setPadding(0));
    const done = Keyboard.addListener('keyboardDidHide', () => setPadding(0));
    return () => {
      show.remove();
      hide.remove();
      done.remove();
    };
  }, []);

  /** Pass to the outer View's ref prop. */
  const ref = (instance: Measurable | null) => {
    node.current = instance;
  };
  return [ref, padding] as const;
}
