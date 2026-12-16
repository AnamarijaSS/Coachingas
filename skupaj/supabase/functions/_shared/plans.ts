// Paketi in cene v Stripu. ID-je cen nastavite v skrivnosti STRIPE_PRICES kot JSON, na primer:
// {"osnovni_1":"price_…","osnovni_2":"price_…","standard_1":"price_…","standard_2":"price_…","premium_1":"price_…","premium_2":"price_…"}
// Ključ je paket in trajanje v letih; cena v Stripu je cena za enega starša.

export const PLANS = ["osnovni", "standard", "premium"] as const;
export type Plan = typeof PLANS[number];

export function isPlan(v: unknown): v is Plan {
  return typeof v === "string" && (PLANS as readonly string[]).includes(v);
}

function prices(): Record<string, string> {
  try {
    const raw = JSON.parse(Deno.env.get("STRIPE_PRICES") ?? "{}");
    return raw && typeof raw === "object" ? raw as Record<string, string> : {};
  } catch {
    return {};
  }
}

/** ID cene v Stripu za paket in trajanje (1 ali 2 leti) ali null, če ni nastavljen. */
export function priceId(plan: Plan, years: 1 | 2): string | null {
  return prices()[`${plan}_${years}`] ?? null;
}

/** Paket za ID cene iz Stripa (tudi po menjavi paketa v portalu za plačila). */
export function planForPrice(id: string | null | undefined): Plan | null {
  if (!id) return null;
  const hit = Object.entries(prices()).find(([, v]) => v === id);
  const plan = hit?.[0].split("_")[0];
  return isPlan(plan) ? plan : null;
}
