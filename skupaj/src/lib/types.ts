export type Role = 'parent' | 'caregiver' | 'observer';

export type PlanId = 'osnovni' | 'standard' | 'premium';

export type PlanInfo = {
  id: PlanId;
  ime: string;
  cena_1: number;
  cena_2: number;
  opis: string;
  priljubljen?: boolean;
};

export type Subscription = {
  user_id: string;
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'comp' | 'expired';
  source: 'trial' | 'stripe' | 'comp' | 'partner';
  plan: PlanId;
  covered_by: string | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  comp_reason: string | null;
};

export type Family = { id: string; name: string; created_by: string };

export type Member = {
  family_id: string;
  user_id: string;
  role: Role;
  label: string;
  profile?: { display_name: string; email: string | null } | null;
};

export type Child = {
  id: string;
  family_id: string;
  name: string;
  birth_date: string | null;
  institution_type: 'none' | 'kindergarten' | 'school';
  institution_name: string;
  group_name: string;
  teacher: string;
  clothing_size: string;
  shoe_size: string;
  notes: string;
};

export type ChildHealth = {
  child_id: string;
  family_id: string;
  allergies: string;
  conditions: string;
  pediatrician: string;
  dentist: string;
  vaccinations: string;
  notes: string;
  updated_by: string | null;
  updated_at: string;
};

export type Medication = {
  id: string;
  child_id: string;
  family_id: string;
  name: string;
  dose: string;
  schedule: string;
  active: boolean;
};

export type PackingItem = { id: string; child_id: string; family_id: string; label: string; done: boolean };

export type Schedule = {
  id: string;
  family_id: string;
  pattern: string;
  start_date: string;
  cycle: string[];
  visits?: Visit[];
  created_at: string;
};

/** Reden obisk pri staršu, pri katerem otroci ne živijo. weekday: 1 = ponedeljek … 7 = nedelja. */
export type Visit = {
  weekday: number;
  start: string;
  end: string;
  parent: string;
  /** 2 = vsak drugi teden; brez vrednosti = vsak teden. */
  every?: 1 | 2;
  /** Pri every = 2: 0 = prvi teden urnika (in vsak drugi za njim), 1 = drugi teden. */
  week?: 0 | 1;
};

export type Override = { id: string; family_id: string; day: string; parent_id: string };

export type SwapRequest = {
  id: string;
  family_id: string;
  requested_by: string;
  days: string[];
  to_parent: string;
  return_days: string[];
  note: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
};

export type EventRow = {
  id: string;
  family_id: string;
  child_id: string | null;
  title: string;
  category: 'handover' | 'health' | 'school' | 'activity' | 'other' | 'test' | 'performance';
  starts_at: string;
  location: string;
  responsible_id: string | null;
  notes: string;
  subject?: string;
  prep_days?: number;
  result?: string;
};

export type Attendance = { event_id: string; family_id: string; user_id: string; status: 'pridem' | 'ne_morem' };

export type RecurringActivity = {
  id: string;
  family_id: string;
  child_id: string | null;
  title: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  location: string;
  start_date: string;
  end_date: string | null;
  cancelled_days?: string[];
  /** Starš, ki pelje vedno; brez vrednosti pelje tisti, pri katerem je otrok. */
  default_driver?: string | null;
};

export type ActivityDriver = { activity_id: string; family_id: string; day: string; driver_id: string | null };

export type Topic = 'general' | 'health' | 'school' | 'expenses' | 'schedule';

export type Message = {
  id: string;
  family_id: string;
  seq: number;
  sender_id: string;
  topic: Topic;
  body: string;
  created_at: string;
  prev_hash: string;
  hash: string;
};

/** read_at je null, ko ima bralec vklopljen način Manj stika: drugi starš vidi samo, da je prebrano. */
export type MessageRead = { message_id: string; user_id: string; read_at: string | null };

export type Expense = {
  id: string;
  family_id: string;
  child_id: string | null;
  description: string;
  category: 'health' | 'school' | 'clothes' | 'activities' | 'food' | 'other';
  amount_cents: number;
  paid_by: string;
  payer_share_pct: number;
  /** Točen znesek, ki ga krije drugi starš. Če je nastavljen, velja namesto odstotka. */
  other_share_cents?: number | null;
  expense_date: string;
  receipt_path: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reject_reason: string | null;
  created_at: string;
};

export type ShareKey = 'default' | 'health' | 'school' | 'clothes' | 'activities' | 'food' | 'other';

export type ExpenseAgreement = {
  id: string;
  family_id: string;
  proposed_by: string;
  /** Delež predlagatelja v odstotkih: privzeto in po kategorijah. */
  shares: Partial<Record<ShareKey, number>> & { default: number };
  note: string;
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn';
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
};

export type SettlementStatus = { settlement_id: string; status: 'confirmed' | 'disputed'; auto: boolean; decided_at: string };

export type Settlement = {
  id: string;
  family_id: string;
  from_user: string;
  to_user: string;
  amount_cents: number;
  note: string;
  created_at: string;
};

export type Activity = {
  id: number;
  family_id: string;
  actor_id: string | null;
  table_name: string;
  row_id: string;
  action: string;
  created_at: string;
};

export type AppNotification = {
  id: string;
  user_id: string;
  family_id: string | null;
  kind: string;
  title: string;
  body: string;
  link: string;
  created_at: string;
  read_at: string | null;
};

export type NotificationPrefs = {
  user_id: string;
  messages_mode: 'takoj' | 'dnevno' | 'izklop';
  digest_hour: number;
  email_mode: 'takoj' | 'dnevno' | 'izklop';
  quiet_hours: boolean;
  quiet_start: number;
  quiet_end: number;
  ai_enabled: boolean;
  ai_consent_at?: string | null;
  manj_stika: boolean;
  teme_obvezne: boolean;
  odnos?: 'sodelujeva' | 'tezko' | 'razhod' | null;
  preveri_ton?: boolean;
};

export type FamilyStats = {
  since: string;
  messages: number;
  chain_ok: boolean;
  swaps_accepted: number;
  expenses_decided: number;
  expenses_cents: number;
  events: number;
};
