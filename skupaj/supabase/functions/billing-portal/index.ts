// Odpre Stripe portal, kjer uporabnik zamenja kartico, prenese račune ali prekliče naročnino.
import { adminClient, appUrl, corsHeaders, json, requireUser } from "../_shared/common.ts";
import { stripe } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await requireUser(req);
    if (!user) return json({ error: "Niste prijavljeni." }, 401);
    const { data: sub } = await adminClient().from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).single();
    if (!sub?.stripe_customer_id) return json({ error: "Plačilnega računa še ni." }, 400);
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${appUrl()}/narocnina`,
      locale: "sl",
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(e);
    return json({ error: "Portala trenutno ni mogoče odpreti." }, 500);
  }
});
