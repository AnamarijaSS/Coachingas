// Naročnina na koledar (iCal) za Google, Apple in Outlook koledar.
// Povezava vsebuje skrivni žeton člana družine; brez prijave, samo za branje.
// Vsebuje: dneve, ko so otroci pri vas, predaje, dogodke in tedenske dejavnosti.
// Pri zdravju je naslov splošen, ker se koledar hrani pri ponudniku koledarja.
import { adminClient } from "../_shared/common.ts";

const TZ = "Europe/Ljubljana";
const PAST_DAYS = 30;
const FUTURE_DAYS = 180;

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: string) => d.replaceAll("-", "");
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const localDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const isoWeekday = (iso: string) => ((new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;

/** Vrstice iCal so lahko dolge največ 75 znakov. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 74) {
    let cut = 74;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

const CAT: Record<string, string> = {
  health: "Zdravniški termin",
  school: "Šola",
  activity: "Dejavnost",
  performance: "Nastop",
  test: "Ocenjevanje",
  handover: "Predaja",
  other: "Dogodek",
};

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Ni najdeno", { status: 404 });
  const admin = adminClient();
  const { data: feed } = await admin.from("calendar_feeds").select("user_id, family_id").eq("token", token).maybeSingle();
  if (!feed) return new Response("Ni najdeno", { status: 404 });
  const { user_id: me, family_id: fam } = feed as { user_id: string; family_id: string };
  const { data: member } = await admin.from("family_members").select("role").eq("family_id", fam).eq("user_id", me).maybeSingle();
  if (!member) return new Response("Ni najdeno", { status: 404 });
  await admin.from("calendar_feeds").update({ last_used_at: new Date().toISOString() }).eq("token", token);

  const today = localDate(new Date());
  const from = addDays(today, -PAST_DAYS);
  const to = addDays(today, FUTURE_DAYS);

  const [{ data: days }, { data: events }, { data: acts }, { data: kids }, { data: fams }, { data: drivers }] = await Promise.all([
    admin.rpc("custody_days", { p_family: fam, p_from: from, p_to: to }),
    admin
      .from("events")
      .select("id, title, category, starts_at, location, child_id, subject")
      .eq("family_id", fam)
      .gte("starts_at", from + "T00:00:00Z")
      .lte("starts_at", to + "T23:59:59Z"),
    admin.from("recurring_activities").select("id, title, child_id, weekdays, start_time, end_time, location, start_date, end_date, cancelled_days, default_driver").eq("family_id", fam),
    admin.from("children").select("id, name").eq("family_id", fam),
    admin.from("families").select("name").eq("id", fam).maybeSingle(),
    admin.from("activity_drivers").select("activity_id, day, driver_id").eq("family_id", fam).gte("day", from).lte("day", to),
  ]);
  const childName = (id: string | null) => (kids ?? []).find((c: { id: string }) => c.id === id)?.name ?? "";
  const stamp = utcStamp(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nestalong//Koledar//SL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc("Nestalong" + (fams?.name ? " · " + fams.name : ""))}`,
    `X-WR-TIMEZONE:${TZ}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  const push = (uid: string, start: string, end: string, summary: string, extra: string[] = []) => {
    lines.push("BEGIN:VEVENT", `UID:${uid}@nestalong.app`, `DTSTAMP:${stamp}`, start, end, `SUMMARY:${esc(summary)}`, ...extra, "END:VEVENT");
  };

  // Dnevi pri vas: zaporedni dnevi v en celodnevni dogodek, predaja na dan menjave.
  const list = ((days ?? []) as { day: string; parent: string | null }[]).sort((a, b) => a.day.localeCompare(b.day));
  let runStart: string | null = null;
  for (let i = 0; i <= list.length; i++) {
    const cur = list[i];
    const mine = cur && cur.parent === me;
    if (mine && runStart === null) runStart = cur.day;
    if (!mine && runStart !== null) {
      const endDay = list[i - 1].day;
      push(`custody-${fam}-${me}-${runStart}`, `DTSTART;VALUE=DATE:${ymd(runStart)}`, `DTEND;VALUE=DATE:${ymd(addDays(endDay, 1))}`, "Otroci so pri vas", ["TRANSP:TRANSPARENT"]);
      runStart = null;
    }
    const prev = list[i - 1];
    if (cur && prev && cur.parent && prev.parent && cur.parent !== prev.parent && (cur.parent === me || prev.parent === me)) {
      push(`handover-${fam}-${cur.day}`, `DTSTART;VALUE=DATE:${ymd(cur.day)}`, `DTEND;VALUE=DATE:${ymd(addDays(cur.day, 1))}`,
        cur.parent === me ? "Predaja: otroci pridejo k vam" : "Predaja: otroci gredo k drugemu staršu", ["TRANSP:TRANSPARENT"]);
    }
  }

  for (const e of (events ?? []) as { id: string; title: string; category: string; starts_at: string; location: string; child_id: string | null; subject: string | null }[]) {
    const start = new Date(e.starts_at);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const who = childName(e.child_id);
    const title = e.category === "health" ? CAT.health : e.category === "test" && e.subject ? `Ocenjevanje: ${e.subject}` : e.title;
    const extra = [e.location && e.category !== "health" ? `LOCATION:${esc(e.location)}` : "", `DESCRIPTION:${esc([CAT[e.category] ?? "", who].filter(Boolean).join(" · ") + "\nPodrobnosti v aplikaciji Nestalong.")}`].filter(Boolean);
    push(`event-${e.id}`, `DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`, who ? `${title} (${who})` : title, extra);
  }

  // Tedenske dejavnosti: vsak termin posebej, da je viden voznik.
  const drv = new Map(((drivers ?? []) as { activity_id: string; day: string; driver_id: string }[]).map((d) => [`${d.activity_id}:${d.day}`, d.driver_id]));
  const custody = new Map(list.map((d) => [d.day, d.parent]));
  for (const a of (acts ?? []) as { id: string; title: string; child_id: string | null; weekdays: number[]; start_time: string; end_time: string | null; location: string; start_date: string; end_date: string | null; cancelled_days: string[] | null; default_driver: string | null }[]) {
    for (let d = a.start_date > from ? a.start_date : from; d <= to; d = addDays(d, 1)) {
      if (a.end_date && d > a.end_date) break;
      if (!a.weekdays.includes(isoWeekday(d)) || (a.cancelled_days ?? []).includes(d)) continue;
      const driver = drv.get(`${a.id}:${d}`) ?? a.default_driver ?? custody.get(d) ?? null;
      const who = childName(a.child_id);
      const t1 = a.start_time.replace(":", "") + "00";
      const t2 = (a.end_time ?? a.start_time).replace(":", "") + "00";
      const endLine = a.end_time ? `DTEND;TZID=${TZ}:${ymd(d)}T${t2}` : `DURATION:PT1H`;
      push(`act-${a.id}-${d}`, `DTSTART;TZID=${TZ}:${ymd(d)}T${t1}`, endLine, `${a.title}${who ? ` (${who})` : ""}${driver === me ? " · peljete vi" : ""}`,
        a.location ? [`LOCATION:${esc(a.location)}`] : []);
    }
  }

  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="nestalong.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
});
