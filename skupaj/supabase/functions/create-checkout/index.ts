// Ustvari Stripe Checkout za izbrani paket (1 ali 2 leti), po želji tudi za drugega starša, in vrne povezavo do plačila.
import { adminClient, appUrl, corsHeaders, json, requireUser } from "../_shared/common.ts";
import { isPlan, priceId } from "../_shared/plans.ts";
import { stripe } from "../_shared/stripe.ts";

function stillValid(end: string | null): boolean {
  return !end || new Date(end) > new Date();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await requireUser(req);
    if (!user) return json({ error: "Niste prijavljeni." }, 401);

    const body = await req.json().catch(() => ({}));
    const plan = isPlan(body.plan) ? body.plan : "standard";
    const years: 1 | 2 = body.leta === 2 ? 2 : 1;
    const forBoth = body.za_oba === true;
    const price = priceId(plan, years);
    if (!price) return json({ error: "Ta paket še ni na voljo. Poskusite drugega ali nas kontaktirajte." }, 400);

    const admin = adminClient();
    const { data: sub, error } = await admin.from("subscriptions").select("*").eq("user_id", user.id).single();
    if (error || !sub) return json({ error: "Naročnine ni mogoče najti." }, 404);

    if (sub.status === "comp" && stillValid(sub.current_period_end)) {
      return json({ error: "Vaš račun je brezplačen, plačilo ni potrebno." }, 400);
    }
    if (sub.status === "active" && sub.stripe_subscription_id) {
      return json({ error: "Naročnina je že aktivna. Paket zamenjate ali prekličete v portalu za plačila." }, 400);
    }
    if (sub.source === "partner" && sub.status === "active" && stillValid(sub.current_period_end)) {
      return json({ error: "Naročnino vam že plačuje drugi starš." }, 400);
    }

    // Drugi starš: samo starš iz iste družine, ki nima lastne veljavne plačane ali brezplačne naročnine.
    let partnerId: string | null = null;
    if (forBoth) {
      const { data: fam } = await admin.from("family_members").select("family_id")
        .eq("user_id", user.id).eq("role", "parent").limit(1).maybeSingle();
      if (!fam) return json({ error: "Za drugega starša lahko plačate, ko se pridruži vaši družini." }, 400);
      const { data: pid } = await admin.rpc("partner_of", { p_payer: user.id, p_family: fam.family_id });
      if (!pid) return json({ error: "V družini še ni drugega starša. Povabite ga v Več › Družina." }, 400);
      const { data: psub } = await admin.from("subscriptions").select("*").eq("user_id", pid).maybeSingle();
      if (psub && ((psub.source === "stripe" && psub.status === "active") || psub.status === "comp") && stillValid(psub.current_period_end)) {
        return json({ error: "Drugi starš že ima svojo naročnino, zato plačate samo zase." }, 400);
      }
      partnerId = pid as string;
    }

    let customerId: string | null = sub.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email ?? undefined,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;
      await admin.from("subscriptions").update({ stripe_customer_id: customerId }).eq("user_id", user.id);
    }

    const metadata: Record<string, string> = { user_id: user.id, plan };
    if (partnerId) metadata.partner_user_id = partnerId;

    const automaticTax = Deno.env.get("STRIPE_AUTOMATIC_TAX") === "true";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price, quantity: partnerId ? 2 : 1 }],
      subscription_data: { metadata },
      success_url: `${appUrl()}/narocnina?placilo=uspesno`,
      cancel_url: `${appUrl()}/narocnina`,
      locale: "sl",
      allow_promotion_codes: true,
      automatic_tax: { enabled: automaticTax },
      ...(automaticTax ? { billing_address_collection: "required" as const, customer_update: { address: "auto" as const } } : {}),
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(e);
    return json({ error: "Plačila trenutno ni mogoče začeti. Poskusite znova." }, 500);
  }
});
