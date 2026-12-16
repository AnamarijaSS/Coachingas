import { supabase } from './supabase';

/** Pokliče strežniško funkcijo in vrne podatke ali vrže napako z razumljivim besedilom. */
export async function invokeFn<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const detail = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(detail?.error ?? 'Strežnik trenutno ni dosegljiv. Poskusite znova.');
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
