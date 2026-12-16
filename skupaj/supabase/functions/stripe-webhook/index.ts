// Sprejema dogodke Stripe in posodablja tabelo subscriptions.
import Stripe from "npm:stripe@23";
import { adminClient, json } from "../_shared/common.ts";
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
  // Brezplačnega računa plačilo ne prepiše.
  if (status && !compActive) {
    update.status = status;
    update.source = "stripe";
    update.current_period_end = periodEnd(sub);
  }
  const { error } = await admin.from("subscriptions").update(update).eq("user_id", userId);
  if (error) throw error;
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
