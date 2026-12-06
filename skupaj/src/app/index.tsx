import { Redirect } from 'expo-router';
import { useApp } from '@/lib/app-state';

export default function Index() {
  const { session, family } = useApp();
  if (!session) return <Redirect href="/prijava" />;
  if (!family) return <Redirect href="/zacetek" />;
  return <Redirect href="/koledar" />;
}
