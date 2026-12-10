import { Rise } from '@/components/rise';
import { AdminHeader } from '@/components/admin-ui';
import { Body, Card, Screen, Section, Title } from '@/components/ui';
import { useDisplayName } from '@/lib/use-display-name';
import { useViewMode } from '@/lib/view-mode';

export default function AdminMessages() {
  const name = useDisplayName();
  const { setAdminView } = useViewMode();
  return (
    <Screen>
      <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
      <Title title="messages." />
      <Rise index={0} style={{ marginTop: 18 }}>
        <Card>
          <Section>coming soon</Section>
          <Body>Messages with members will appear here.</Body>
        </Card>
      </Rise>
    </Screen>
  );
}
