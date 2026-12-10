import { Rise } from '@/components/rise';
import { AdminHeader } from '@/components/admin-ui';
import { Body, Card, Screen, Section, Title } from '@/components/ui';
import { useDisplayName } from '@/lib/use-display-name';
import { useViewMode } from '@/lib/view-mode';

export default function AdminContent() {
  const name = useDisplayName();
  const { setAdminView } = useViewMode();
  return (
    <Screen>
      <AdminHeader name={name} onMemberView={() => setAdminView(false)} />
      <Title title="content." />
      <Rise index={0} style={{ marginTop: 18 }}>
        <Card>
          <Section>coming soon</Section>
          <Body>Intro videos, worksheets and reflection questions for members will be added here.</Body>
        </Card>
      </Rise>
    </Screen>
  );
}
