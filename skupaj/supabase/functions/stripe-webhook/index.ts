// Sprejema dogodke Stripe in posodablja tabelo subscriptions.
import Stripe from "npm:stripe@23";
import { adminClient, json } from "../_shared/common.ts";
import { isPlan, planForPrice } from "../_shared/plans.ts";
import { stripe } from "../_shared/stripe.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();

function mapStatus(s: Stripe.Subscription.Status): string | null {
  switch (s) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
    case "unpaid":
    case "incomplete_expired":
      return "expired";
    default:
      return null; // incomplete, paused: ne spreminjamo
  }
}

function periodEnd(sub: Stripe.Subscription): string | null {
  // Novejše različice API-ja hranijo konec obdobja na postavki naročnine.
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const fromItem = sub.items?.data?.[0]?.current_period_end;
  const ts = legacy ?? fromItem;
  return ts ? new Date(ts * 1000).toISOString() : null;
}

async function syncSubscription(sub: Stripe.Subscription) {
  const admin = adminClient();
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  let userId = sub.metadata?.user_id;
  if (!userId) {
    const { data } = await admin.from("subscriptions").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId) {
    console.error("Ni uporabnika za stranko", customerId);
    return;
  }
  const status = mapStatus(sub.status);
  const { data: current } = await admin.from("subscriptions").select("*").eq("user_id", userId).single();

  const update: Record<string, unknown> = {
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    updated_at: new Date().toISOString(),
  };
  const compActive = current?.status === "comp" &&
    (!current.current_period_end || new Date(current.current_period_end) > new Date());
  // Paket iz cene (velja tudi po menjavi paketa v portalu), sicer iz podatkov ob nakupu.
  const item = sub.items?.data?.[0];
  const plan = planForPrice(item?.price?.id) ?? (isPlan(sub.metadata?.plan) ? sub.metadata.plan : null);
  const end = periodEnd(sub);
  // Brezplačnega računa plačilo ne prepiše.
  if (status && !compActive) {
    update.status = status;
    update.source = "stripe";
    update.covered_by = null;
    update.current_period_end = end;
    if (plan) update.plan = plan;
  }
  const { error } = await admin.from("subscriptions").update(update).eq("user_id", userId);
  if (error) throw error;

  // Plačilo za drugega starša: dva sedeža pokrijeta tudi njega, en sedež ali preklic kritje konča.
  const partnerId = sub.metadata?.partner_user_id;
  const coversPartner = !!partnerId && (item?.quantity ?? 1) >= 2 && (status === "active" || status === "past_due");
  if (coversPartner && plan) {
    const { error: pe } = await admin.rpc("sync_partner", {
      p_payer: userId, p_partner: partnerId, p_status: status, p_plan: plan, p_period_end: end,
    });
    if (pe) throw pe;
  } else if (status) {
    const { error: ee } = await admin.rpc("end_partner_cover", { p_payer: userId });
    if (ee) throw ee;
  }
}

Deno.serve(async (req) => {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return json({ error: "Manjka podpis." }, 400);
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body, signature, Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, cryptoProvider,
    );
  } catch (e) {
    console.error("Neveljaven podpis", e);
    return json({ error: "Neveljaven podpis." }, 400);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.subscription) {
          const id = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
          await syncSubscription(await stripe.subscriptions.retrieve(id));
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object as Stripe.Subscription);
        break;
    }
    return json({ received: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Napaka pri obdelavi." }, 500);
  }
});
