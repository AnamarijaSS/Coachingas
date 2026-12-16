import { useCallback, useEffect, useState } from 'react';
import { Share } from 'react-native';
import { Badge, Button, Card, Chip, ErrorText, Field, H2, KeyValue, Notice, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { errorText, supabase } from '@/lib/supabase';
import type { Role } from '@/lib/types';

type Invitation = { id: string; code: string; role: Role; label: string; accepted_at: string | null; expires_at: string };

const ROLE_LABEL: Record<Role, string> = { parent: 'Starš', caregiver: 'Skrbnik (babica, varuška)', observer: 'Strokovnjak (samo branje)' };

export default function Druzina() {
  const { family, members, userId, myRole, canWrite, refresh } = useApp();
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [role, setRole] = useState<Role>('parent');
  const [label, setLabel] = useState('Oče');
  const [myLabel, setMyLabel] = useState(members.find((m) => m.user_id === userId)?.label ?? '');
  const [error, setError] = useState('');
  const [created, setCreated] = useState<Invitation | null>(null);

  const load = useCallback(async () => {
    if (!family || myRole !== 'parent') return;
    const { data } = await supabase.from('invitations').select('*').eq('family_id', family.id).is('accepted_at', null).order('created_at', { ascending: false });
    setInvites((data ?? []) as Invitation[]);
  }, [family, myRole]);

  useEffect(() => {
    load();
  }, [load]);

  async function invite() {
    setError('');
    if (!family || !userId) return;
    if (role === 'parent' && members.filter((m) => m.role === 'parent').length >= 2) return setError('Družina že ima dva starša.');
    const { data, error: e } = await supabase
      .from('invitations')
      .insert({ family_id: family.id, role, label: label.trim(), created_by: userId })
      .select('*')
      .single();
    if (e) return setError(errorText(e));
    setCreated(data as Invitation);
    load();
  }

  async function share(inv: Invitation) {
    await Share.share({
      message: `Povabilo v aplikacijo Nestalong za družino ${family?.name}. Namestite aplikacijo, ustvarite račun in vpišite kodo: ${inv.code}`,
    });
  }

  async function revoke(id: string) {
    const { error: e } = await supabase.from('invitations').delete().eq('id', id);
    if (e) setError(errorText(e));
    load();
  }

  async function saveMyLabel() {
    if (!family || !userId) return;
    const { error: e } = await supabase.from('family_members').update({ label: myLabel.trim() }).eq('family_id', family.id).eq('user_id', userId);
    if (e) return setError(errorText(e));
    refresh();
  }

  return (
    <Screen>
      <Card>
        <H2>Člani</H2>
        {members.map((m) => (
          <KeyValue key={m.user_id} k={`${m.label || m.profile?.display_name || 'Član'}${m.user_id === userId ? ' (jaz)' : ''}`} v={ROLE_LABEL[m.role]} />
        ))}
      </Card>
      <Card>
        <H2>Moje ime v družini</H2>
        <Field label="Kako me vidijo drugi" value={myLabel} onChangeText={setMyLabel} />
        <Button variant="secondary" title="Shrani" onPress={saveMyLabel} />
      </Card>
      <ErrorText>{error}</ErrorText>

      {canWrite && (
        <Card>
          <H2>Novo povabilo</H2>
          <Row>
            {(['parent', 'caregiver', 'observer'] as Role[]).map((r) => (
              <Chip key={r} label={r === 'parent' ? 'Starš' : r === 'caregiver' ? 'Skrbnik' : 'Strokovnjak'} selected={role === r} onPress={() => setRole(r)} />
            ))}
          </Row>
          <P small muted>
            {role === 'parent'
              ? 'Drugi starš ima enake pravice kot vi in plača svojo naročnino.'
              : role === 'caregiver'
                ? 'Skrbnik vidi koledar in kartoteko otrok, ne vidi pa sporočil in stroškov. Ne plača ničesar.'
                : 'Strokovnjak (coach, mediator, odvetnik) vse samo bere. Ne more pisati. Ne plača ničesar.'}
          </P>
          <Field label="Ime v družini" value={label} onChangeText={setLabel} placeholder="npr. Oče, Babica, Mediatorka" />
          <Button title="Ustvari povabilo" onPress={invite} />
        </Card>
      )}

      {created && (
        <Notice tone="ok">
          <P>Koda povabila: {created.code}</P>
          <P small>Velja 14 dni. Pošljite jo osebi, ki jo vabite.</P>
          <Button title="Deli kodo" onPress={() => share(created)} />
        </Notice>
      )}

      {invites.length > 0 && <H2>Odprta povabila</H2>}
      {invites.map((i) => (
        <Card key={i.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <P>
              {i.label || ROLE_LABEL[i.role]} · {i.code}
            </P>
            <Badge label={new Date(i.expires_at) < new Date() ? 'Poteklo' : 'Odprto'} tone={new Date(i.expires_at) < new Date() ? 'err' : 'neutral'} />
          </Row>
          <Row>
            <Button flex variant="secondary" title="Deli" onPress={() => share(i)} />
            {canWrite && <Button flex variant="link" title="Prekliči" onPress={() => revoke(i.id)} />}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
