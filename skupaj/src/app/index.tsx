import { Redirect } from 'expo-router';
import { useApp } from '@/lib/app-state';

export default function Index() {
  const { session, family, needsPrivacy } = useApp();
  if (!session) return <Redirect href="/prijava" />;
  if (needsPrivacy) return <Redirect href="/soglasje" />;
  if (!family) return <Redirect href="/zacetek" />;
  return <Redirect href="/pregled" />;
}
