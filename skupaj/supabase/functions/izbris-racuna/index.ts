// Izbris računa na zahtevo uporabnika (zahteva App Store in Google Play ter GDPR, 17. člen).
// Kar je zapisano v skupnem zapisu družine (sporočila, stroški, spremembe), ostane drugemu staršu,
// ker je del njunega skupnega dokaza. Osebni podatki računa se izbrišejo, prijava ni več mogoča.
import { adminClient, corsHeaders, json, requireUser } from "../_shared/common.ts";
import { stripe } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Napačna zahteva." }, 405);
  try {
    const user = await requireUser(req);
    if (!user) return json({ error: "Niste prijavljeni." }, 401);
    const body = await req.json().catch(() => ({}));
    if (body?.potrdi !== "IZBRIŠI") return json({ error: "Za izbris vpišite IZBRIŠI." }, 400);

    const db = adminClient();
    const uid = user.id;

    // 1) Naročnina: prekličemo takoj, da ne pride do nobene nove bremenitve.
    const { data: sub } = await db.from("subscriptions").select("stripe_subscription_id").eq("user_id", uid).maybeSingle();
    if (sub?.stripe_subscription_id) {
      try {
        await stripe.subscriptions.cancel(sub.stripe_subscription_id);
      } catch (e) {
        // Že preklicana naročnina ni napaka.
        if ((e as { code?: string })?.code !== "resource_missing") throw e;
      }
    }

    // 2) Družine: če je uporabnik v družini sam, izbrišemo celo družino; sicer samo njegovo članstvo.
    const { data: mine } = await db.from("family_members").select("family_id").eq("user_id", uid);
    for (const m of mine ?? []) {
      const { count } = await db.from("family_members").select("user_id", { count: "exact", head: true }).eq("family_id", m.family_id).neq("user_id", uid);
      if (!count) {
        const { error } = await db.rpc("purge_family", { p_family: m.family_id, p_user: uid });
        if (error) throw error;
      }
    }
    await db.from("family_members").delete().eq("user_id", uid);

    // 3) Osebni podatki in naprave.
    for (const t of ["push_tokens", "notifications", "notification_prefs", "calendar_feeds", "message_insights"]) {
      const { error } = await db.from(t).delete().eq("user_id", uid);
      if (error && error.code !== "42703") console.error(t, error.message);
    }
    await db.from("invitations").delete().eq("created_by", uid).is("accepted_at", null);
    await db.from("profiles").update({ display_name: "Izbrisan račun", email: null }).eq("id", uid);
    await db.from("subscriptions").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("user_id", uid);

    // 4) Račun: mehki izbris zbriše e-naslov in prijave, vrstica ostane zaradi povezav v skupnem zapisu.
    const { error: delErr } = await db.auth.admin.deleteUser(uid, true);
    if (delErr) throw delErr;
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Računa trenutno ni mogoče izbrisati. Pišite na info@anamarijaskof.com." }, 500);
  }
});
