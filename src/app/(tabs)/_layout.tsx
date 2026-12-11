import { router, Tabs, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { NavBar } from '@/components/nav-bar';
import { useNotifications } from '@/lib/use-notifications';
import { useViewMode } from '@/lib/view-mode';

const ADMIN_PAGES = ['admin-today', 'admin-build', 'admin-content', 'admin-messages', 'admin-member'];

export default function TabsLayout() {
  const { adminView } = useViewMode();
  const segments: string[] = useSegments();
  const page = segments[1] ?? 'index';
  useNotifications();

  // Keep each view on its own pages: switching views, or opening the app in the admin view, lands on the right one.
  useEffect(() => {
    const onAdminPage = ADMIN_PAGES.includes(page);
    if (adminView && !onAdminPage) router.replace('/admin-today');
    if (!adminView && onAdminPage) router.replace('/');
  }, [adminView, page]);

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <NavBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="stack" options={{ title: 'Stack' }} />
      <Tabs.Screen name="community" options={{ title: 'Community' }} />
      <Tabs.Screen name="me" options={{ title: 'Me' }} />
      <Tabs.Screen name="admin-today" options={{ title: 'Today' }} />
      <Tabs.Screen name="admin-build" options={{ title: 'Build' }} />
      <Tabs.Screen name="admin-content" options={{ title: 'Content' }} />
      <Tabs.Screen name="admin-messages" options={{ title: 'Messages' }} />
      <Tabs.Screen name="admin-member" options={{ title: 'Member' }} />
    </Tabs>
  );
}
