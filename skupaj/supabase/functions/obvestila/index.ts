// Načrtovano opravilo (vsakih nekaj minut): ustvari opomnike in pošlje obvestila na telefone.
// Upošteva nastavitve starša: tihi čas, sporočila takoj, enkrat na dan ali nikoli.
// Besedila so nevtralna in nikoli ne vsebujejo vsebine sporočila drugega starša.
import { adminClient, json } from "../_shared/common.ts";

type Notification = { id: string; user_id: string; kind: string; title: string; body: string; link: string };
type Prefs = { user_id: string; messages_mode: string; digest_hour: number; quiet_hours: boolean; quiet_start: number; quiet_end: number };

const DEFAULT_PREFS: Omit<Prefs, "user_id"> = { messages_mode: "takoj", digest_hour: 18, quiet_hours: true, quiet_start: 21, quiet_end: 7 };

function localHour(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Ljubljana", hour: "2-digit", hour12: false }).format(now)) % 24;
}

export function inQuietHours(hour: number, p: Pick<Prefs, "quiet_hours" | "quiet_start" | "quiet_end">): boolean {
  if (!p.quiet_hours || p.quiet_start === p.quiet_end) return false;
  return p.quiet_start < p.quiet_end ? hour >= p.quiet_start && hour < p.quiet_end : hour >= p.quiet_start || hour < p.quiet_end;
}

type Push = { to: string; title: string; body: string; data: { link: string }; sound: "default" };

async function sendToExpo(messages: Push[]): Promise<string[]> {
  // Vrne žetone, ki niso več veljavni (aplikacija odstranjena).
  const invalid: string[] = [];
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const token = Deno.env.get("EXPO_ACCESS_TOKEN");
  if (token) headers.Authorization = `Bearer ${token}`;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const url = Deno.env.get("EXPO_PUSH_URL") ?? "https://exp.host/--/api/v2/push/send";
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(chunk) });
    if (!res.ok) throw new Error(`Expo push ${res.status}: ${await res.text()}`);
    const out = await res.json();
    (out.data ?? []).forEach((ticket: { status: string; details?: { error?: string } }, j: number) => {
      if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") invalid.push(chunk[j].to);
    });
  }
  return invalid;
}

Deno.serve(async (req) => {
  const admin = adminClient();
  // Skrivnost je v Supabase Vault (setup_obvestila); CRON_SECRET v okolju jo nadomesti, npr. za lokalne teste.
  const given = req.headers.get("x-cron-secret") ?? "";
  const envSecret = Deno.env.get("CRON_SECRET");
  const allowed = envSecret
    ? given === envSecret
    : given.length > 0 && (await admin.rpc("cron_secret_ok", { p_secret: given })).data === true;
  if (!allowed) return json({ error: "Ni dostopa." }, 401);

  const { data: created, error: remErr } = await admin.rpc("generate_reminders");
  if (remErr) return json({ error: remErr.message }, 500);

  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const { data: pending, error } = await admin
    .from("notifications")
    .select("id, user_id, kind, title, body, link")
    .is("push_sent_at", null)
    .gte("created_at", since)
    .order("created_at")
    .limit(1000);
  if (error) return json({ error: error.message }, 500);
  const list = (pending ?? []) as Notification[];
  if (list.length === 0) return json({ created, sent: 0 });

  const users = [...new Set(list.map((n) => n.user_id))];
  const [{ data: prefRows }, { data: tokenRows }] = await Promise.all([
    admin.from("notification_prefs").select("*").in("user_id", users),
    admin.from("push_tokens").select("token, user_id").in("user_id", users),
  ]);
  const hour = localHour();
  const done: string[] = [];
  const pushes: Push[] = [];

  for (const uid of users) {
    const p = { ...DEFAULT_PREFS, ...((prefRows ?? []).find((r: Prefs) => r.user_id === uid) ?? {}) };
    if (inQuietHours(hour, p)) continue; // počaka do konca tihega časa
    const mine = list.filter((n) => n.user_id === uid);
    const tokens = (tokenRows ?? []).filter((t: { user_id: string }) => t.user_id === uid).map((t: { token: string }) => t.token);
    const messages = mine.filter((n) => n.kind === "message");
    const other = mine.filter((n) => n.kind !== "message");
    const out: { title: string; body: string; link: string }[] = other.map((n) => ({ title: n.title, body: n.body, link: n.link }));

    if (messages.length) {
      const ready = p.messages_mode === "takoj" || (p.messages_mode === "dnevno" && hour === p.digest_hour);
      if (p.messages_mode === "izklop") {
        done.push(...messages.map((n) => n.id)); // samo v aplikaciji
      } else if (ready) {
        out.push({
          title: messages.length === 1 ? "Novo sporočilo" : `${messages.length} nova sporočila`,
          body: messages.length === 1 ? "Preberete ga lahko, ko boste pripravljeni." : "Preberete jih lahko, ko boste pripravljeni.",
          link: "/sporocila",
        });
        done.push(...messages.map((n) => n.id));
      }
    }
    done.push(...other.map((n) => n.id));
    for (const t of tokens) for (const o of out) pushes.push({ to: t, title: o.title, body: o.body, data: { link: o.link }, sound: "default" });
  }

  let invalid: string[] = [];
  if (pushes.length) {
    try {
      invalid = await sendToExpo(pushes);
    } catch (e) {
      console.error(e);
      return json({ error: "Pošiljanje ni uspelo; poskusimo ob naslednjem zagonu." }, 502);
    }
  }
  if (invalid.length) await admin.from("push_tokens").delete().in("token", invalid);
  for (let i = 0; i < done.length; i += 200) {
    await admin.from("notifications").update({ push_sent_at: new Date().toISOString() }).in("id", done.slice(i, i + 200));
  }
  return json({ created, sent: pushes.length, handled: done.length });
});
