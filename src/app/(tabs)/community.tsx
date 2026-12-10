
import { Rise } from '@/components/rise';
import { Body, Card, Screen, Section, Title } from '@/components/ui';

export default function Community() {
  return (
    <Screen>
      <Title title="community." />
      <Rise index={0} style={{ marginTop: 18 }}>
        <Card>
          <Section>coming soon</Section>
          <Body>Announcements and wins from members will appear here.</Body>
        </Card>
      </Rise>
    </Screen>
  );
}
