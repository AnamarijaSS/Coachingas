// Ustvari Stripe Checkout za letno naročnino in vrne povezavo do plačila.
import { adminClient, appUrl, corsHeaders, json, requireUser } from "../_shared/common.ts";
import { stripe } from "../_shared/stripe.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const user = await requireUser(req);
    if (!user) return json({ error: "Niste prijavljeni." }, 401);

    const admin = adminClient();
    const { data: sub, error } = await admin.from("subscriptions").select("*").eq("user_id", user.id).single();
    if (error || !sub) return json({ error: "Naročnine ni mogoče najti." }, 404);

    const compActive = sub.status === "comp" && (!sub.current_period_end || new Date(sub.current_period_end) > new Date());
    if (compActive) return json({ error: "Vaš račun je brezplačen, plačilo ni potrebno." }, 400);
    if (sub.status === "active" && sub.stripe_subscription_id) {
      return json({ error: "Naročnina je že aktivna. Upravljate jo lahko v portalu za plačila." }, 400);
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

    const automaticTax = Deno.env.get("STRIPE_AUTOMATIC_TAX") === "true";
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: Deno.env.get("STRIPE_PRICE_ID")!, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id } },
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
