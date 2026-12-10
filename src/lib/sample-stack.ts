import { dayKey } from './member-data';
import type { MonthStack } from './stack';

// Demo mode only: shown when Supabase is not configured. Real members get the stack Cher builds.
export const sampleMonth: MonthStack = {
  month: dayKey(new Date()).slice(0, 7),
  topic: 'Gratitude',
  innerHeading: 'Gratitude Within',
  outerHeading: 'Gratitude in Action',
  tasks: [
    { id: 'morning', side: 'inner', when: 'Morning', title: 'Morning gratitude', detail: 'What are you grateful for this morning? Write it or add a photo.' },
    { id: 'evening', side: 'inner', when: 'Before bed', title: 'Evening gratitude', detail: 'What are you grateful for tonight? Write it or add a photo.' },
    { id: 'action', side: 'outer', when: 'By 12 p.m.', title: 'Gratitude in action', detail: 'Thank one person with a letter, message or note' },
  ],
};

export const sampleStack = sampleMonth.tasks;
