import { useAuth } from './auth';
import { shownName } from './member-data';
import { useMemberData } from './store';

export function useDisplayName() {
  const { user } = useAuth();
  const { data } = useMemberData();
  return shownName(data, user?.name ?? '');
}
