// Keeps a half-written post or message on this phone, so tapping another tab by accident
// (or closing the app) does not lose it. Cleared as soon as the text is sent or emptied.
import { useState } from 'react';

const storeKey = (key: string) => `draft:${key}`;

function read(key: string): string {
  try {
    return localStorage.getItem(storeKey(key)) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, text: string) {
  try {
    if (text) localStorage.setItem(storeKey(key), text);
    else localStorage.removeItem(storeKey(key));
  } catch {
    // A draft that cannot be saved is not worth interrupting typing for.
  }
}

/** Like useState for a text box, but remembered per key (for example per chat partner). */
export function useDraft(key: string) {
  const [state, setState] = useState(() => ({ key, text: read(key) }));
  let current = state;
  if (state.key !== key) {
    // The box now belongs to another conversation: show that one's saved draft.
    current = { key, text: read(key) };
    setState(current);
  }
  const setText = (text: string) => {
    setState({ key, text });
    write(key, text);
  };
  return [current.text, setText] as const;
}
