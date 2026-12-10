// Admins can look at the app two ways: as a member sees it, or as an admin. Only accounts with the
// coach role in the database ever get the choice; everyone else always sees the member app.
import './install-storage';
import { createContext, use, useState, type PropsWithChildren } from 'react';

import { useStacks } from './stack-data';

const storageKey = (userId: string) => `admin-view:${userId}`;

function read(userId: string | null) {
  try {
    return Boolean(userId) && localStorage.getItem(storageKey(userId!)) === '1';
  } catch {
    return false;
  }
}

type ViewMode = {
  /** True only for an admin who has the admin view turned on. */
  adminView: boolean;
  setAdminView: (on: boolean) => void;
};

const ViewModeContext = createContext<ViewMode | null>(null);

/** Give it `key={userId}` so a different person signing in starts fresh. */
export function ViewModeProvider({ userId, children }: PropsWithChildren<{ userId: string | null }>) {
  const { isCoach } = useStacks();
  const [on, setOn] = useState(() => read(userId));

  function setAdminView(next: boolean) {
    setOn(next);
    try {
      if (userId) localStorage.setItem(storageKey(userId), next ? '1' : '0');
    } catch {
      // The choice still works until the app closes.
    }
  }

  return <ViewModeContext value={{ adminView: isCoach && on, setAdminView }}>{children}</ViewModeContext>;
}

export function useViewMode() {
  const mode = use(ViewModeContext);
  if (!mode) throw new Error('useViewMode must be used inside ViewModeProvider');
  return mode;
}
