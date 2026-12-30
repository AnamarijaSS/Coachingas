import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import type { Child, Family, Member, PlanId, PlanInfo, Role, Subscription } from './types';

export type Relation = 'sodelujeva' | 'tezko' | 'razhod';

type AppState = {
  loading: boolean;
  session: Session | null;
  userId: string | null;
  subscription: Subscription | null;
  hasAccess: boolean;
  family: Family | null;
  members: Member[];
  children: Child[];
  myRole: Role | null;
  /** Starš z aktivno naročnino. */
  canWrite: boolean;
  otherParent: Member | null;
  /** Cenik paketov iz baze (cene z DDV). */
  plans: PlanInfo[];
  /** Paket, ki trenutno velja, ali null brez naročnine. */
  plan: PlanId | null;
  /** Ali paket vključuje funkcije danega paketa (npr. can('standard')). */
  can: (min: PlanId) => boolean;
  /** Uporabnik ima vklopljen način Manj stika. */
  lowContact: boolean;
  /** Drugi starš zahteva, da ima vsako sporočilo temo (sam ali v načinu Manj stika). */
  topicRequired: boolean;
  /** AI pomoč je na voljo: starš z naročnino, AI vklopljen globalno in uporabnik je dal soglasje. */
  aiAvailable: boolean;
  /** Uporabnik je dal soglasje za AI pomoč (ne glede na naročnino). */
  aiConsented: boolean;
  /** Opozorilo na ostrejši ton pred pošiljanjem. */
  toneCheck: boolean;
  /** Kako starš sam opiše odnos (zasebno). */
  relation: Relation | null;
  /** Drugi starš uporablja AI pomoč (pogoj za bistvo njegovih sporočil). */
  peerAi: boolean;
  /** Prijavljen uporabnik še ni sprejel trenutne politike zasebnosti. */
  needsPrivacy: boolean;
  refresh: () => Promise<void>;
  memberName: (userId: string | null | undefined) => string;
  /** Vloga v družini (Mama, Oče, Varuška), tudi za vas same; za stavke kot »pelje Mama«. */
  roleName: (userId: string | null | undefined) => string;
};

const Ctx = createContext<AppState | null>(null);

export function planRank(p: PlanId | null | undefined): number {
  return p === 'premium' ? 3 : p === 'standard' ? 2 : p === 'osnovni' ? 1 : 0;
}

export function subscriptionActive(s: Subscription | null): boolean {
  if (!s) return false;
  if (!['trialing', 'active', 'past_due', 'comp'].includes(s.status)) return false;
  return !s.current_period_end || new Date(s.current_period_end) > new Date();
}

export function AppProvider({ children: content }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  // Za katerega uporabnika so podatki naloženi (prvo nalaganje kaže zaslon za čakanje, osvežitve ne).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [kids, setKids] = useState<Child[]>([]);
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [lowContact, setLowContact] = useState(false);
  const [topicRequired, setTopicRequired] = useState(false);
  const [aiGlobal, setAiGlobal] = useState(true);
  const [aiConsented, setAiConsented] = useState(false);
  const [toneCheck, setToneCheck] = useState(true);
  const [relation, setRelation] = useState<Relation | null>(null);
  const [aiUsers, setAiUsers] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<{ current: string | null; accepted: string | null }>({ current: null, accepted: null });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const refresh = useCallback(async () => {
    if (!userId) {
      setSubscription(null);
      setFamily(null);
      setMembers([]);
      setKids([]);
      return;
    }
    try {
      const [subRes, memRes, settingsRes, prefsRes] = await Promise.all([
        supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('family_members').select('family_id, families(id, name, created_by)').eq('user_id', userId).limit(1),
        supabase.from('app_settings').select('key, value').in('key', ['plans', 'ai_enabled', 'privacy_version']),
        supabase.from('notification_prefs').select('ai_enabled, ai_consent_at, manj_stika, odnos, preveri_ton').eq('user_id', userId).maybeSingle(),
      ]);
      const { data: me } = await supabase.from('profiles').select('privacy_version').eq('id', userId).maybeSingle();
      setSubscription((subRes.data as Subscription) ?? null);
      const setting = (k: string) => settingsRes.data?.find((r) => r.key === k)?.value;
      if (Array.isArray(setting('plans'))) setPlans(setting('plans') as PlanInfo[]);
      setLowContact(!!prefsRes.data?.manj_stika);
      setToneCheck(prefsRes.data?.preveri_ton !== false);
      setRelation((prefsRes.data?.odnos as Relation | null | undefined) ?? null);
      setAiGlobal(setting('ai_enabled') !== false);
      setAiConsented(!!prefsRes.data?.ai_enabled && !!prefsRes.data?.ai_consent_at);
      setPrivacy({ current: (setting('privacy_version') as string | undefined) ?? null, accepted: me?.privacy_version ?? null });

      const fam = (memRes.data?.[0] as unknown as { families: Family } | undefined)?.families ?? null;
      setFamily(fam);
      if (!fam) {
        setMembers([]);
        setKids([]);
        setAiUsers([]);
        setTopicRequired(false);
        return;
      }
      const [mRes, cRes, lcRes] = await Promise.all([
        supabase.from('family_members').select('family_id, user_id, role, label').eq('family_id', fam.id),
        supabase.from('children').select('*').eq('family_id', fam.id).order('birth_date', { ascending: true }),
        supabase.rpc('topic_required', { p_family: fam.id }),
      ]);
      // Drug skrbnik (varuška) sporočil ne vidi, zato zanj AI podatkov ne beremo.
      const myMember = ((mRes.data ?? []) as Member[]).find((m) => m.user_id === userId);
      const aiRes = myMember?.role === 'caregiver' ? { data: [] } : await supabase.rpc('ai_members', { p_family: fam.id });
      setTopicRequired(lcRes.data === true);
      setAiUsers(((aiRes.data ?? []) as unknown[]).map((x) => String(typeof x === 'object' && x ? Object.values(x)[0] : x)));
      const ms = (mRes.data ?? []) as Member[];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, display_name, email')
        .in('id', ms.map((m) => m.user_id));
      setMembers(
        ms.map((m) => ({ ...m, profile: profiles?.find((p) => p.id === m.user_id) ?? null })),
      );
      setKids((cRes.data ?? []) as Child[]);
    } finally {
      setLoadedFor(userId);
    }
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo<AppState>(() => {
    const me = members.find((m) => m.user_id === userId) ?? null;
    const hasAccess = subscriptionActive(subscription);
    const canWrite = me?.role === 'parent' && hasAccess;
    const plan = hasAccess ? subscription?.plan ?? null : null;
    const can = (min: PlanId) => planRank(plan) >= planRank(min);
    return {
      loading: !authReady || (userId !== null && loadedFor !== userId),
      session,
      userId,
      subscription,
      hasAccess,
      family,
      members,
      children: kids,
      myRole: me?.role ?? null,
      canWrite,
      aiAvailable: canWrite && aiGlobal && aiConsented && can('standard'),
      aiConsented,
      toneCheck,
      relation,
      peerAi: aiUsers.some((id) => id !== userId),
      needsPrivacy: !!userId && !!privacy.current && privacy.accepted !== privacy.current,
      otherParent: members.find((m) => m.role === 'parent' && m.user_id !== userId) ?? null,
      plans,
      plan,
      can,
      lowContact,
      topicRequired,
      refresh,
      memberName: (id) => {
        if (!id) return '';
        if (id === userId) return 'Jaz';
        const m = members.find((x) => x.user_id === id);
        return m?.label || m?.profile?.display_name || 'Član';
      },
      roleName: (id) => {
        if (!id) return '';
        const m = members.find((x) => x.user_id === id);
        return m?.label || m?.profile?.display_name || 'Član';
      },
    };
  }, [authReady, loadedFor, session, userId, subscription, family, members, kids, plans, lowContact, topicRequired, aiGlobal, aiConsented, toneCheck, relation, aiUsers, privacy, refresh]);

  return <Ctx.Provider value={value}>{content}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp zunaj AppProvider');
  return v;
}
