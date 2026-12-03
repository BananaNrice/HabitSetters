import type { Task } from './stack';

// Placeholder until the month's stack is loaded from Supabase.
export const sampleStack: Task[] = [
  { id: 'morning', side: 'inner', when: 'Morning', title: 'Morning gratitude', detail: '3 things you’re grateful for' },
  { id: 'evening', side: 'inner', when: 'Before bed', title: 'Evening gratitude', detail: '3 more things before you sleep' },
  { id: 'action', side: 'outer', when: 'By 12 p.m.', title: 'Gratitude in action', detail: 'Thank one person with a letter, message or note' },
];
