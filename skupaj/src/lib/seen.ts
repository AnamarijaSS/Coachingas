import { supabase } from './supabase';

/** Ko starš odpre zaslon, so obvestila te vrste prebrana (da ne ostanejo »viseti«). */
export async function markSeen(kinds: string[]): Promise<void> {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).in('kind', kinds);
}
