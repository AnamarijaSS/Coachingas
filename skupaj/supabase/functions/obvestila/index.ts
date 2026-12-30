// Načrtovano opravilo (vsakih nekaj minut): ustvari opomnike, pošlje obvestila na telefone in po e-pošti.
// Upošteva nastavitve starša: tihi čas, sporočila takoj, enkrat na dan ali nikoli.
// Besedila so nevtralna in nikoli ne vsebujejo vsebine sporočila drugega starša.
import webpush from "npm:web-push@3.6.7";
import { adminClient, json } from "../_shared/common.ts";

type Notification = { id: string; user_id: string; kind: string; title: string; body: string; link: string };
type Prefs = {
  user_id: string;
  messages_mode: string;
  digest_hour: number;
  quiet_hours: boolean;
  quiet_start: number;
  quiet_end: number;
  email_mode: string;
  email_digest_on: string | null;
};

const DEFAULT_PREFS: Omit<Prefs, "user_id"> = {
  messages_mode: "takoj",
  digest_hour: 18,
  quiet_hours: true,
  quiet_start: 21,
  quiet_end: 7,
  email_mode: "dnevno",
  email_digest_on: null,
};

const APP_URL = Deno.env.get("APP_URL") ?? "https://nestalong.app";
// Te gredo po e-pošti vedno in takoj: zadevajo naročnino in denar.
const ACCOUNT_KINDS = new Set(["trial_end", "renewal"]);
// Pri teh je besedilo nevtralno in ga lahko pokažemo v e-pošti; pri drugih samo naslov.
const BODY_KINDS = new Set(["trial_end", "renewal", "handover", "swap_wait", "test_prep", "activity"]);

function localDate(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana" }).format(now);
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function emailHtml(name: string, items: Notification[], digest: boolean): { subject: string; html: string; text: string } {
  const subject = items.length === 1 ? items[0].title : digest ? `Nestalong: ${items.length} novosti danes` : `Nestalong: ${items.length} novosti`;
  const rows = items
    .map((n) => {
      const body = BODY_KINDS.has(n.kind) && n.body ? `<div style="color:#655C51;font-size:14px;margin-top:2px">${esc(n.body)}</div>` : "";
      return `<tr><td style="padding:12px 0;border-top:1px solid #EFE9E1"><a href="${APP_URL}${esc(n.link)}" style="color:#1F1B17;font-size:16px;font-weight:600;text-decoration:none">${esc(n.title)}</a>${body}</td></tr>`;
    })
    .join("");
  const html = `<div style="background:#F7F3EE;padding:32px 16px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #E8E1D7;border-radius:18px;padding:28px">
<div style="color:#B4532B;font-size:11px;font-weight:700;letter-spacing:2px">NESTALONG</div>
<h1 style="font-family:Georgia,serif;font-weight:500;font-size:24px;color:#1F1B17;margin:10px 0 6px">${name ? `Pozdravljeni, ${esc(name)}` : "Pozdravljeni"}</h1>
<p style="color:#3A342D;font-size:15px;line-height:22px;margin:0 0 8px">${digest ? "To je vaš povzetek za danes." : "V Nestalongu je nekaj novega."} Podrobnosti preberete v aplikaciji, ko vam ustreza.</p>
<table style="width:100%;border-collapse:collapse">${rows}</table>
<a href="${APP_URL}/pregled" style="display:inline-block;margin-top:18px;background:#B4532B;color:#fff;text-decoration:none;font-weight:600;padding:13px 22px;border-radius:12px">Odpri Nestalong</a>
<p style="color:#776E63;font-size:12px;line-height:18px;margin-top:24px">E-pošta nikoli ne vsebuje besedila sporočil. Kako pogosto prejemate te e-maile, spremenite v Nastavitvah › Obvestila po e-pošti.</p>
</div></div>`;
  const text = [subject, "", ...items.map((n) => `• ${n.title}`), "", `Odpri: ${APP_URL}/pregled`, "", "Pogostost spremenite v Nastavitvah › Obvestila po e-pošti."].join("\n");
  return { subject, html, text };
}

async function sendEmail(to: string, name: string, items: Notification[], digest: boolean): Promise<void> {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new Error("BREVO_API_KEY ni nastavljen");
  const { subject, html, text } = emailHtml(name, items, digest);
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Nestalong", email: Deno.env.get("EMAIL_FROM") ?? "no-reply@nestalong.app" },
      to: [{ email: to, name: name || undefined }],
      subject,
      htmlContent: html,
      textContent: text,
      tags: ["obvestila"],
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

async function runEmails(admin: ReturnType<typeof adminClient>): Promise<{ emailed: number; skipped?: string }> {
  if (!Deno.env.get("BREVO_API_KEY")) return { emailed: 0, skipped: "brez ključa" };
  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await admin
    .from("notifications")
    .select("id, user_id, kind, title, body, link, read_at")
    .is("email_sent_at", null)
    .gte("created_at", since)
    .order("created_at")
    .limit(2000);
  if (error) throw new Error(error.message);
  const list = (data ?? []) as (Notification & { read_at: string | null })[];
  if (!list.length) return { emailed: 0 };
  const users = [...new Set(list.map((n) => n.user_id))];
  const [{ data: prefRows }, { data: profiles }] = await Promise.all([
    admin.from("notification_prefs").select("*").in("user_id", users),
    admin.from("profiles").select("id, display_name, email").in("id", users),
  ]);
  const hour = localHour();
  const today = localDate();
  let emailed = 0;
  for (const uid of users) {
    const p = { ...DEFAULT_PREFS, ...((prefRows ?? []).find((r: Prefs) => r.user_id === uid) ?? {}) };
    const prof = (profiles ?? []).find((x: { id: string }) => x.id === uid) as { display_name: string; email: string | null } | undefined;
    const mine = list.filter((n) => n.user_id === uid);
    const account = mine.filter((n) => ACCOUNT_KINDS.has(n.kind));
    // Kar je starš že videl v aplikaciji, ne pošiljamo še po e-pošti.
    const seen = mine.filter((n) => !ACCOUNT_KINDS.has(n.kind) && n.read_at);
    const rest = mine.filter((n) => !ACCOUNT_KINDS.has(n.kind) && !n.read_at);
    const done: string[] = seen.map((n) => n.id);
    let send: Notification[] = [];
    let digest = false;
    if (!prof?.email) {
      done.push(...mine.map((n) => n.id));
    } else if (!inQuietHours(hour, p)) {
      send = [...account];
      if (p.email_mode === "izklop") done.push(...rest.map((n) => n.id));
      else if (p.email_mode === "takoj") send.push(...rest);
      else if (p.email_mode === "dnevno" && hour === p.digest_hour && p.email_digest_on !== today && rest.length) {
        send.push(...rest);
        digest = true;
      }
    }
    if (send.length && prof?.email) {
      try {
        await sendEmail(prof.email, (prof.display_name ?? "").split(" ")[0], send, digest);
        emailed++;
        done.push(...send.map((n) => n.id));
        if (digest) await admin.from("notification_prefs").upsert({ user_id: uid, email_digest_on: today }, { onConflict: "user_id" });
      } catch (e) {
        console.error(e);
      }
    }
    for (let i = 0; i < done.length; i += 200) {
      await admin.from("notifications").update({ email_sent_at: new Date().toISOString() }).in("id", done.slice(i, i + 200));
    }
  }
  return { emailed };
}

function localHour(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Ljubljana", hour: "2-digit", hour12: false }).format(now)) % 24;
}

export function inQuietHours(hour: number, p: Pick<Prefs, "quiet_hours" | "quiet_start" | "quiet_end">): boolean {
  if (!p.quiet_hours || p.quiet_start === p.quiet_end) return false;
  return p.quiet_start < p.quiet_end ? hour >= p.quiet_start && hour < p.quiet_end : hour >= p.quiet_start || hour < p.quiet_end;
}

type Push = { to: string; title: string; body: string; data: { link: string }; sound: "default" };
type WebPush = { token: string; title: string; body: string; link: string };

/** Obvestila v brskalniku (Web Push). Vrne naročnine, ki ne veljajo več. */
async function sendWebPush(messages: WebPush[]): Promise<string[]> {
  const pub = Deno.env.get("VAPID_PUBLIC_KEY");
  const priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!pub || !priv || messages.length === 0) return [];
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:info@anamarijaskof.com", pub, priv);
  const invalid = new Set<string>();
  await Promise.all(
    messages.map(async (m) => {
      try {
        await webpush.sendNotification(JSON.parse(m.token), JSON.stringify({ title: m.title, body: m.body, link: m.link }), { TTL: 12 * 3600 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) invalid.add(m.token);
        else console.error("web push", code ?? e);
      }
    }),
  );
  return [...invalid];
}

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

// Ob uvozu za predogled e-maila strežnika ne zaženemo.
if (import.meta.main) Deno.serve(async (req) => {
  const admin = adminClient();
  // Skrivnost je v Supabase Vault (setup_obvestila); CRON_SECRET v okolju jo nadomesti, npr. za lokalne teste.
  const given = req.headers.get("x-cron-secret") ?? "";
  const envSecret = Deno.env.get("CRON_SECRET");
  const allowed = envSecret
    ? given === envSecret
    : given.length > 0 && (await admin.rpc("cron_secret_ok", { p_secret: given })).data === true;
  if (!allowed) return json({ error: "Ni dostopa." }, 401);

  // Testni klic (samo s skrivnostjo opravila): pošlje en testni e-mail, da preverimo ključ za Brevo.
  const payload = await req.json().catch(() => ({}));
  if (typeof payload?.test_email === "string") {
    try {
      await sendEmail(payload.test_email, "", [
        { id: "test", user_id: "", kind: "handover", title: "Testno obvestilo Nestalong", body: "Če ste prejeli ta e-mail, e-poštna obvestila delujejo.", link: "/pregled" },
      ], false);
      return json({ test: "poslano" });
    } catch (e) {
      return json({ test: "napaka", error: String(e) }, 502);
    }
  }

  const { data: created, error: remErr } = await admin.rpc("generate_reminders");
  if (remErr) return json({ error: remErr.message }, 500);
  const { error: schoolErr } = await admin.rpc("generate_school_reminders");
  if (schoolErr) console.error(schoolErr.message);
  const { error: eventErr } = await admin.rpc("generate_event_reminders");
  if (eventErr) console.error(eventErr.message);
  const { error: settleErr } = await admin.rpc("auto_confirm_settlements");
  if (settleErr) console.error(settleErr.message);

  let mail: { emailed: number; skipped?: string } = { emailed: 0 };
  try {
    mail = await runEmails(admin);
  } catch (e) {
    console.error(e);
  }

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
  if (list.length === 0) return json({ created, sent: 0, ...mail });

  const users = [...new Set(list.map((n) => n.user_id))];
  const [{ data: prefRows }, { data: tokenRows }] = await Promise.all([
    admin.from("notification_prefs").select("*").in("user_id", users),
    admin.from("push_tokens").select("token, user_id, platform").in("user_id", users),
  ]);
  const hour = localHour();
  const done: string[] = [];
  const pushes: Push[] = [];
  const webPushes: WebPush[] = [];

  for (const uid of users) {
    const p = { ...DEFAULT_PREFS, ...((prefRows ?? []).find((r: Prefs) => r.user_id === uid) ?? {}) };
    if (inQuietHours(hour, p)) continue; // počaka do konca tihega časa
    const mine = list.filter((n) => n.user_id === uid);
    const own = (tokenRows ?? []).filter((t: { user_id: string }) => t.user_id === uid) as { token: string; platform: string }[];
    const tokens = own.filter((t) => t.platform !== "web").map((t) => t.token);
    const webTokens = own.filter((t) => t.platform === "web").map((t) => t.token);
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
    for (const t of webTokens) for (const o of out) webPushes.push({ token: t, title: o.title, body: o.body, link: o.link });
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
  try {
    invalid.push(...(await sendWebPush(webPushes)));
  } catch (e) {
    console.error(e);
  }
  if (invalid.length) await admin.from("push_tokens").delete().in("token", invalid);
  for (let i = 0; i < done.length; i += 200) {
    await admin.from("notifications").update({ push_sent_at: new Date().toISOString() }).in("id", done.slice(i, i + 200));
  }
  return json({ created, sent: pushes.length, web: webPushes.length, handled: done.length, ...mail });
});
