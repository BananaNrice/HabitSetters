import { router, Tabs, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { NavBar } from '@/components/nav-bar';
import { useNotifications } from '@/lib/use-notifications';
import { useViewMode } from '@/lib/view-mode';

const ADMIN_PAGES = ['admin-today', 'admin-build', 'admin-content', 'admin-messages', 'admin-member'];

export default function TabsLayout() {
  const { adminView } = useViewMode();
  const segments: string[] = useSegments();
  // This layout stays mounted under screens opened on top of the tabs (a chat, Reflection
  // prompts, Chat reports). Those aren't tab pages, so they are left alone.
  const inTabs = segments[0] === '(tabs)';
  const page = segments[1] ?? 'index';
  useNotifications();

  // Keep each view on its own tab pages: switching views, or opening the app in the admin view, lands on the right one.
  useEffect(() => {
    if (!inTabs) return;
    const onAdminPage = ADMIN_PAGES.includes(page);
    if (adminView && !onAdminPage) router.replace('/admin-today');
    if (!adminView && onAdminPage) router.replace('/');
  }, [adminView, page, inTabs]);

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <NavBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="sets" options={{ title: 'Sets' }} />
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
