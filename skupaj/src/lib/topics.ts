import type { Topic } from './types';

export const TOPICS: { id: Topic | 'all'; label: string }[] = [
  { id: 'all', label: 'Vse' },
  { id: 'health', label: 'Zdravje' },
  { id: 'school', label: 'Šola, vrtec' },
  { id: 'schedule', label: 'Urnik' },
  { id: 'expenses', label: 'Stroški' },
  { id: 'general', label: 'Splošno' },
];

export function topicLabel(t: Topic): string {
  return TOPICS.find((x) => x.id === t)?.label ?? t;
}
