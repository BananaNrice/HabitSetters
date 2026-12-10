import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Today's date, kept current when the app comes back or midnight passes. */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () =>
      setToday((old) => {
        const now = new Date();
        return now.toDateString() === old.toDateString() ? old : now;
      });
    const timer = setInterval(refresh, 60_000);
    const sub = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return today;
}
