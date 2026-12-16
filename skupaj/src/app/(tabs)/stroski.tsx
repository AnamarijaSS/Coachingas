import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import AccessBanner from '@/components/AccessBanner';
import { Badge, Button, Card, ErrorText, Eyebrow, H1, H2, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatDay } from '@/lib/dates';
import { CATEGORIES, balanceFor, formatEur } from '@/lib/money';
import { markSeen } from '@/lib/seen';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { Expense, Settlement } from '@/lib/types';

export default function Stroski() {
  const { family, userId, canWrite, memberName, otherParent, children } = useApp();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!family) return;
    const [e, s] = await Promise.all([
      supabase.from('expenses').select('*').eq('family_id', family.id).order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(300),
      supabase.from('settlements').select('*').eq('family_id', family.id).order('created_at', { ascending: false }),
    ]);
    if (e.error || s.error) setError(errorText(e.error || s.error));
    setExpenses((e.data ?? []) as Expense[]);
    markSeen(['expense', 'expense_decided', 'expense_wait']);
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
    const { error: e } = await supabase.rpc('decide_expense', { p_id: id, p_approve: approve, p_reason: approve ? null : 'Zavrnjeno v aplikaciji' });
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

  const balance = userId ? balanceFor(userId, expenses, settlements) : 0;
  const otherName = otherParent ? memberName(otherParent.user_id) : 'drugi starš';

  return (
    <Screen>
      <Eyebrow>Stroški</Eyebrow>
      <H1>Skupni stroški</H1>
      <AccessBanner />
      <ErrorText>{error}</ErrorText>

      <View style={{ backgroundColor: colors.ink, borderRadius: 8, padding: 16, gap: 4 }}>
        <Text style={{ color: '#D8A88C', fontSize: 12, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase' }}>Stanje</Text>
        <Text style={{ color: colors.bg, fontSize: 30 }}>{formatEur(Math.abs(balance))}</Text>
        <Text style={{ color: '#E3DDD1', fontSize: 14 }}>
          {balance > 0 ? `${otherName} dolguje meni` : balance < 0 ? `Dolgujem: ${otherName}` : 'Poravnano'}
        </Text>
        <Text style={{ color: '#C2B9A9', fontSize: 12, marginTop: 6 }}>Upoštevani so samo potrjeni stroški in zabeležena plačila.</Text>
      </View>

      {canWrite && (
        <Row>
          <Button flex title="Dodaj strošek" onPress={() => router.push('/strosek')} />
          {balance < 0 && <Button flex variant="secondary" title={`Plačal(a) sem ${formatEur(-balance)}`} onPress={() => settle(-balance)} />}
        </Row>
      )}

      <H2>Zadnji stroški</H2>
      {expenses.length === 0 && <P muted small>Še ni vnesenih stroškov.</P>}
      {expenses.map((e) => {
        const status =
          e.status === 'approved'
            ? { label: 'Potrjeno', tone: 'ok' as const }
            : e.status === 'rejected'
              ? { label: 'Zavrnjeno', tone: 'err' as const }
              : e.paid_by === userId
                ? { label: `Čaka na potrditev: ${otherName}`, tone: 'neutral' as const }
                : { label: 'Čaka na vašo potrditev', tone: 'warn' as const };
        const child = children.find((c) => c.id === e.child_id)?.name;
        const cat = CATEGORIES.find((c) => c.id === e.category)?.label;
        return (
          <Card key={e.id}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <View style={{ flex: 1 }}>
                <P>{e.description}</P>
                <P small muted>
                  {[child, cat, formatDay(e.expense_date), `plačal(a) ${memberName(e.paid_by)}`, `delež ${e.payer_share_pct} / ${100 - e.payer_share_pct}`]
                    .filter(Boolean)
                    .join(' · ')}
                </P>
              </View>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 0 }}>{formatEur(e.amount_cents)}</Text>
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Badge label={status.label} tone={status.tone} />
              {e.receipt_path ? <Button variant="link" title="Račun" onPress={() => openReceipt(e.receipt_path!)} /> : null}
            </Row>
            {e.status === 'pending' && e.paid_by !== userId && canWrite && (
              <Row>
                <Button flex title="Potrdi" onPress={() => decide(e.id, true)} loading={busyId === e.id} />
                <Button flex variant="secondary" title="Zavrni" onPress={() => decide(e.id, false)} />
              </Row>
            )}
            {e.status === 'pending' && e.paid_by === userId && <Button variant="link" title="Umakni strošek" onPress={() => remove(e.id)} />}
          </Card>
        );
      })}

      {settlements.length > 0 && <H2>Plačila</H2>}
      {settlements.map((s) => (
        <Card key={s.id}>
          <P small>
            {formatDay(s.created_at.slice(0, 10))} · {memberName(s.from_user)} je plačal(a) {formatEur(s.amount_cents)} · prejemnik {memberName(s.to_user)}
          </P>
        </Card>
      ))}
    </Screen>
  );
}
