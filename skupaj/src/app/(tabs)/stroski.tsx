import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Badge, Button, Card, ErrorText, Eyebrow, Field, H1, H2, Notice, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatDay } from '@/lib/dates';
import { CATEGORIES, balanceFor, currentAgreements, formatEur, otherShareCents, splitLabel } from '@/lib/money';
import { markSeen } from '@/lib/seen';
import { errorText, supabase } from '@/lib/supabase';
import { colors, radius } from '@/lib/theme';
import type { Expense, ExpenseAgreement, Settlement, SettlementStatus } from '@/lib/types';

export default function Stroski() {
  const { family, userId, canWrite, memberName, otherParent, children } = useApp();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [statuses, setStatuses] = useState<Map<string, SettlementStatus>>(new Map());
  const [agreements, setAgreements] = useState<ExpenseAgreement[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!family) return;
    const [e, s, st, ag] = await Promise.all([
      supabase.from('expenses').select('*').eq('family_id', family.id).order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(300),
      supabase.from('settlements').select('*').eq('family_id', family.id).order('created_at', { ascending: false }),
      supabase.from('settlement_status').select('settlement_id, status, auto, decided_at').eq('family_id', family.id),
      supabase.from('expense_agreements').select('*').eq('family_id', family.id).order('created_at', { ascending: false }).limit(20),
    ]);
    setAgreements((ag.data ?? []) as ExpenseAgreement[]);
    setStatuses(new Map(((st.data ?? []) as SettlementStatus[]).map((x) => [x.settlement_id, x])));
    if (e.error || s.error) setError(errorText(e.error || s.error));
    setExpenses((e.data ?? []) as Expense[]);
    markSeen(['expense', 'expense_decided', 'expense_wait', 'settlement', 'agreement']);
    setSettlements((s.data ?? []) as Settlement[]);
  }, [family]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function decide(id: string, approve: boolean) {
    setError('');
    setBusyId(id);
    const { error: e } = await supabase.rpc('decide_expense', { p_id: id, p_approve: approve, p_reason: approve ? null : reason.trim() || null });
    setRejecting(null);
    setBusyId(null);
    if (e) setError(errorText(e));
    load();
  }

  async function remove(id: string) {
    const { error: e } = await supabase.from('expenses').delete().eq('id', id);
    if (e) setError(errorText(e));
    load();
  }

  async function openReceipt(path: string) {
    const { data, error: e } = await supabase.storage.from('receipts').createSignedUrl(path, 300);
    if (e || !data) return setError(errorText(e));
    await WebBrowser.openBrowserAsync(data.signedUrl);
  }

  async function settle(amount: number) {
    if (!family || !otherParent) return;
    setError('');
    const { error: e } = await supabase.from('settlements').insert({
      family_id: family.id,
      to_user: otherParent.user_id,
      amount_cents: amount,
      note: 'Poravnava stanja',
    });
    if (e) setError(errorText(e));
    load();
  }

  const confirmed = new Set([...statuses.values()].filter((x) => x.status === 'confirmed').map((x) => x.settlement_id));
  const balance = userId ? balanceFor(userId, expenses, settlements, confirmed) : 0;
  const waitingMine = settlements.filter((s) => s.from_user === userId && !confirmed.has(s.id));
  const waitingForMe = settlements.filter((s) => s.to_user === userId && statuses.get(s.id)?.status !== 'confirmed');

  const { active: agreement, pending: proposal } = currentAgreements(agreements);

  function agreementSummary(a: ExpenseAgreement): string {
    if (!userId) return '';
    const base = a.proposed_by === userId ? a.shares.default : 100 - a.shares.default;
    const parts = [`vi ${base} %, ${otherName} ${100 - base} %`];
    for (const c of CATEGORIES) {
      const v = a.shares[c.id];
      if (v === undefined) continue;
      const my = a.proposed_by === userId ? v : 100 - v;
      parts.push(`${c.label.toLowerCase()}: vi ${my} %`);
    }
    return parts.join(' · ');
  }

  async function decideAgreement(id: string, accept: boolean) {
    setError('');
    const { error: e } = await supabase.rpc('decide_agreement', { p_id: id, p_accept: accept });
    if (e) setError(errorText(e));
    load();
  }

  async function decideSettlement(id: string, received: boolean) {
    setError('');
    const { error: e } = await supabase.rpc('decide_settlement', { p_id: id, p_received: received });
    if (e) setError(errorText(e));
    load();
  }
  const otherName = otherParent ? memberName(otherParent.user_id) : 'drugi starš';

  return (
    <Screen>
      <Eyebrow>Stroški</Eyebrow>
      <H1>Skupni stroški</H1>
      <AccessBanner />
      <ErrorText>{error}</ErrorText>

      <View style={{ backgroundColor: colors.ink, borderRadius: radius.lg, padding: 22, gap: 6 }}>
        <Text style={{ color: '#E0B497', fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' }}>Stanje med vama</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 34, fontWeight: '500', letterSpacing: -0.5 }}>{balance === 0 ? '0,00 €' : formatEur(Math.abs(balance))}</Text>
        <Text style={{ color: '#EDE7DD', fontSize: 15 }}>
          {balance > 0 ? `${otherName} vam še vrne ta znesek.` : balance < 0 ? `Ta znesek še vrnete: ${otherName}.` : 'Vse je poravnano.'}
        </Text>
        <Text style={{ color: '#BDB4A6', fontSize: 12, lineHeight: 17, marginTop: 4 }}>Šteti so samo stroški, ki sta jih potrdila oba, in vračila, katerih prejem je potrjen.</Text>
        {waitingMine.length > 0 && (
          <Text style={{ color: '#F3D9C9', fontSize: 13, lineHeight: 18, marginTop: 6 }}>
            Vračilo {formatEur(waitingMine.reduce((n, s) => n + s.amount_cents, 0))} čaka, da {otherName} potrdi prejem.
          </Text>
        )}
      </View>

      {canWrite && (
        <Row>
          <Button flex title="Dodaj strošek" onPress={() => router.push('/strosek')} />
          {balance < 0 && waitingMine.length === 0 && <Button flex variant="secondary" title={`Zabeleži vračilo ${formatEur(-balance)}`} onPress={() => settle(-balance)} />}
        </Row>
      )}

      {waitingForMe.length > 0 && (
        <Notice>
          <P small>
            {waitingForMe.length === 1 ? 'Eno vračilo čaka' : `Vračila čakajo: ${waitingForMe.length}`}, da potrdite prejem. Najdete ga spodaj pod Vračila.
          </P>
        </Notice>
      )}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>Dogovor o razdelitvi</H2>
          {agreement && <Badge label="velja" tone="ok" />}
        </Row>
        {agreement ? (
          <>
            <P small>{agreementSummary(agreement)}</P>
            <P small muted>
              Potrjeno {agreement.decided_at ? formatDay(agreement.decided_at.slice(0, 10)) : ''}. Nov strošek se razdeli po dogovoru, pri posameznem se lahko dogovorita drugače.
            </P>
          </>
        ) : (
          <P small muted>Še nimata skupnega dogovora. Brez njega pri vsakem strošku izberete delež posebej.</P>
        )}
        {proposal && (
          <View style={{ gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.bgAlt }}>
            <Badge label={proposal.proposed_by === userId ? `Predlog čaka na odgovor: ${otherName}` : 'Nov predlog čaka na vas'} tone="warn" />
            <P small>{agreementSummary(proposal)}</P>
            {proposal.note ? <P small muted>»{proposal.note}«</P> : null}
            {canWrite && proposal.proposed_by !== userId && (
              <Row>
                <Button flex title="Potrdi dogovor" onPress={() => decideAgreement(proposal.id, true)} />
                <Button flex variant="secondary" title="Ne strinjam se" onPress={() => decideAgreement(proposal.id, false)} />
              </Row>
            )}
            {proposal.proposed_by === userId && <Button variant="link" title="Umakni predlog" onPress={() => decideAgreement(proposal.id, false)} />}
          </View>
        )}
        {canWrite && !proposal && otherParent && (
          <Button variant="secondary" title={agreement ? 'Predlagaj spremembo' : 'Predlagaj dogovor'} onPress={() => router.push('/dogovor')} />
        )}
      </Card>

      <H2>Zadnji stroški</H2>
      {expenses.length === 0 && (
        <Card>
          <P>Še ni stroškov.</P>
          <P small muted>Ko kdo plača vrtec, dejavnost ali zdravila, ga vnese tukaj. Drugi starš ga potrdi, stanje se izračuna samo.</P>
        </Card>
      )}
      {expenses.map((e) => {
        const status =
          e.status === 'approved'
            ? { label: 'Potrjeno', tone: 'ok' as const }
            : e.status === 'rejected'
              ? { label: 'Zavrnjeno', tone: 'err' as const }
              : e.paid_by === userId
                ? { label: `Čaka, da potrdi: ${otherName}`, tone: 'neutral' as const }
                : { label: 'Čaka na vašo potrditev', tone: 'warn' as const };
        const child = children.find((c) => c.id === e.child_id)?.name;
        const cat = CATEGORIES.find((c) => c.id === e.category)?.label;
        return (
          <Card key={e.id}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <View style={{ flex: 1 }}>
                <P>{e.description}</P>
                <P small muted>
                  {[child, cat, formatDay(e.expense_date), e.paid_by === userId ? 'plačali ste vi' : `plačnik: ${memberName(e.paid_by)}`, `razdelitev ${splitLabel(e)}`]
                    .filter(Boolean)
                    .join(' · ')}
                </P>
              </View>
              <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                <Text style={{ fontSize: 17, fontWeight: '600', color: colors.ink }}>{formatEur(e.amount_cents)}</Text>
                {otherShareCents(e) > 0 && (
                  <Text style={{ fontSize: 12, color: colors.muted }}>
                    {e.paid_by === userId ? `${otherName}: ${formatEur(otherShareCents(e))}` : `vaš del: ${formatEur(otherShareCents(e))}`}
                  </Text>
                )}
              </View>
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Badge label={status.label} tone={status.tone} />
              {e.receipt_path ? <Button variant="link" title="Poglej račun" onPress={() => openReceipt(e.receipt_path!)} /> : null}
            </Row>
            {e.status === 'rejected' && e.reject_reason ? <P small muted>Razlog: {e.reject_reason}</P> : null}
            {e.status === 'pending' && e.paid_by !== userId && canWrite && rejecting !== e.id && (
              <Row>
                <Button flex title="Potrdi" onPress={() => decide(e.id, true)} loading={busyId === e.id} />
                <Button flex variant="secondary" title="Ne strinjam se" onPress={() => { setRejecting(e.id); setReason(''); }} />
              </Row>
            )}
            {rejecting === e.id && (
              <View style={{ gap: 10 }}>
                <Field
                  label="Zakaj ne? (neobvezno)"
                  value={reason}
                  onChangeText={setReason}
                  placeholder="npr. nisva se dogovorila vnaprej"
                  hint="Kratek razlog pomaga, da se lažje dogovorita. Viden je obema."
                />
                <Row>
                  <Button flex title="Pošlji odgovor" onPress={() => decide(e.id, false)} loading={busyId === e.id} />
                  <Button flex variant="secondary" title="Prekliči" onPress={() => setRejecting(null)} />
                </Row>
              </View>
            )}
            {e.status === 'pending' && e.paid_by === userId && (
              confirmRemove === e.id ? (
                <Row>
                  <Button flex variant="secondary" title="Da, umakni" onPress={() => remove(e.id)} />
                  <Button flex variant="link" title="Ne" onPress={() => setConfirmRemove(null)} />
                </Row>
              ) : (
                <Button variant="link" title="Umakni strošek" onPress={() => setConfirmRemove(e.id)} />
              )
            )}
          </Card>
        );
      })}

      {settlements.length > 0 && <H2>Vračila</H2>}
      {settlements.map((s) => {
        const st = statuses.get(s.id);
        const forMe = s.to_user === userId && st?.status !== 'confirmed';
        return (
          <Card key={s.id}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <P small>
                {formatDay(s.created_at.slice(0, 10))} · {s.from_user === userId ? 'vi' : memberName(s.from_user)} → {s.to_user === userId ? 'vi' : memberName(s.to_user)}
              </P>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }}>{formatEur(s.amount_cents)}</Text>
            </Row>
            <Badge
              label={
                st?.status === 'confirmed'
                  ? st.auto
                    ? 'Prejeto · potrjeno samodejno po 7 dneh'
                    : `Prejem potrjen ${formatDay(st.decided_at.slice(0, 10))}`
                  : st?.status === 'disputed'
                    ? 'Prejemnik denarja še ni prejel'
                    : 'Čaka na potrditev prejema'
              }
              tone={st?.status === 'confirmed' ? 'ok' : st?.status === 'disputed' ? 'err' : 'warn'}
            />
            {forMe && canWrite && (
              <>
                <P small muted>Ko denar prispe na vaš račun, kliknite »Prejeto«. Če ne odgovorite v 7 dneh, se vračilo šteje za prejeto.</P>
                <Row>
                  <Button flex title="Prejeto" onPress={() => decideSettlement(s.id, true)} />
                  {st?.status !== 'disputed' && <Button flex variant="secondary" title="Še ni prispelo" onPress={() => decideSettlement(s.id, false)} />}
                </Row>
              </>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
