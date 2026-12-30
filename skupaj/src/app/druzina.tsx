import { useCallback, useEffect, useState } from 'react';
import { Platform, Share } from 'react-native';
import { Badge, Button, Card, Chip, ErrorText, Field, H2, KeyValue, Notice, P, Row, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { inviteLink, inviteMessage } from '@/lib/povabilo';
import { errorText, supabase } from '@/lib/supabase';
import type { Role } from '@/lib/types';

type Invitation = { id: string; code: string; role: Role; label: string; accepted_at: string | null; expires_at: string };

const ROLE_LABEL: Record<Role, string> = { parent: 'Starš', caregiver: 'Drug skrbnik (varuška, sorodnik)', observer: 'Strokovnjak (samo branje)' };
const ROLE_CHIP: Record<Role, string> = { parent: 'Drugi starš', caregiver: 'Drug skrbnik ali varuška', observer: 'Strokovnjak' };
const ROLE_INFO: Record<Role, string> = {
  parent: 'Drugi starš ima enake pravice kot vi. Naročnino plača sam, lahko pa jo plačate vi za oba.',
  caregiver: 'Vidi urnik in pomembne podatke o otrocih, na primer alergije in kontakte. Sporočil in stroškov ne vidi. Zanj je brezplačno.',
  observer: 'Coach, mediator ali odvetnik lahko vse prebere, spreminjati pa ne more. Zanj je brezplačno.',
};

export default function Druzina() {
  const { family, members, userId, myRole, canWrite, refresh } = useApp();
  const me = members.find((m) => m.user_id === userId);
  const mine = me?.label ?? '';
  // Ime pošiljatelja v povabilu: Maja (mama). Drugemu staršu zadošča ime.
  const senderName = (r: Role) => {
    const name = me?.profile?.display_name?.trim() || mine.trim();
    return r !== 'parent' && name && mine.trim() && name !== mine.trim() ? `${name} (${mine.trim().toLowerCase()})` : name;
  };
  const otherParentLabel = mine.trim().toLowerCase() === 'oče' ? 'Mama' : 'Oče';
  const defaultLabel = (r: Role) => (r === 'parent' ? otherParentLabel : r === 'caregiver' ? 'Varuška' : 'Mediator');

  const [invites, setInvites] = useState<Invitation[]>([]);
  const [role, setRole] = useState<Role>('parent');
  const [label, setLabel] = useState(defaultLabel('parent'));
  const [myLabel, setMyLabel] = useState(mine);
  const [familyName, setFamilyName] = useState(family?.name ?? '');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [created, setCreated] = useState<Invitation | null>(null);

  const load = useCallback(async () => {
    if (!family || myRole !== 'parent') return;
    const { data } = await supabase.from('invitations').select('*').eq('family_id', family.id).is('accepted_at', null).order('created_at', { ascending: false });
    setInvites((data ?? []) as Invitation[]);
  }, [family, myRole]);

  useEffect(() => {
    load();
  }, [load]);

  function pickRole(r: Role) {
    setRole(r);
    setLabel(defaultLabel(r));
  }

  async function invite() {
    setError('');
    setInfo('');
    if (!family || !userId) return;
    if (role === 'parent' && members.filter((m) => m.role === 'parent').length >= 2) return setError('V družini sta že oba starša.');
    const { data, error: e } = await supabase
      .from('invitations')
      .insert({ family_id: family.id, role, label: label.trim(), created_by: userId })
      .select('*')
      .single();
    if (e) return setError(errorText(e));
    setCreated(data as Invitation);
    load();
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setInfo(done);
    } catch {
      setInfo('Kopiranje ni uspelo. Označite besedilo zgoraj in ga kopirajte sami.');
    }
  }

  async function share(inv: Invitation) {
    setInfo('');
    const message = inviteMessage(senderName(inv.role), inv.role, inv.code);
    // Na računalniku brskalnik pogosto nima okna za deljenje, zato besedilo kopiramo.
    if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) {
      return copy(message, 'Povabilo je kopirano. Prilepite ga v SMS, WhatsApp ali e-pošto.');
    }
    try {
      await Share.share({ message });
    } catch {
      if (Platform.OS === 'web') copy(message, 'Povabilo je kopirano. Prilepite ga v SMS, WhatsApp ali e-pošto.');
    }
  }

  async function revoke(id: string) {
    const { error: e } = await supabase.from('invitations').delete().eq('id', id);
    if (e) setError(errorText(e));
    if (created?.id === id) setCreated(null);
    load();
  }

  async function saveMyLabel() {
    if (!family || !userId) return;
    const { error: e } = await supabase.from('family_members').update({ label: myLabel.trim() }).eq('family_id', family.id).eq('user_id', userId);
    if (e) return setError(errorText(e));
    setInfo('Shranjeno.');
    refresh();
  }

  async function saveFamilyName() {
    if (!family) return;
    const name = familyName.trim();
    if (name.length < 1 || name.length > 80) return setError('Vpišite ime družine, na primer Novakovi.');
    setError('');
    const { error: e } = await supabase.from('families').update({ name }).eq('id', family.id);
    if (e) return setError(errorText(e));
    setInfo('Ime družine je shranjeno. Vidijo ga vsi v družini.');
    refresh();
  }

  const expired = (i: Invitation) => new Date(i.expires_at) < new Date();

  return (
    <Screen>
      <Card>
        <H2>Kdo je v družini</H2>
        {members.map((m) => (
          <KeyValue key={m.user_id} k={`${m.label || m.profile?.display_name || 'Član'}${m.user_id === userId ? ' (vi)' : ''}`} v={ROLE_LABEL[m.role]} />
        ))}
      </Card>
      {canWrite && (
        <Card>
          <H2>Ime družine</H2>
          <Field label="Tako jo vidijo vsi člani" value={familyName} onChangeText={setFamilyName} placeholder="npr. Novakovi" />
          <Button variant="secondary" title="Shrani ime družine" onPress={saveFamilyName} />
        </Card>
      )}
      <Card>
        <H2>Vaše ime v družini</H2>
        <Field label="Tako vas vidijo drugi" value={myLabel} onChangeText={setMyLabel} placeholder="npr. Mama" />
        <Button variant="secondary" title="Shrani" onPress={saveMyLabel} />
      </Card>
      <ErrorText>{error}</ErrorText>

      {canWrite && (
        <Card>
          <H2>Povabite nekoga</H2>
          <Row>
            {(['parent', 'caregiver', 'observer'] as Role[]).map((r) => (
              <Chip key={r} label={ROLE_CHIP[r]} selected={role === r} onPress={() => pickRole(r)} />
            ))}
          </Row>
          <P small muted>{ROLE_INFO[role]}</P>
          <Field label="Kako ga bodo videli drugi" value={label} onChangeText={setLabel} placeholder="npr. Oče, Varuška, Mediatorka" />
          <Button title="Pripravi povabilo" onPress={invite} />
        </Card>
      )}

      {created && (
        <Notice tone="ok">
          <H2>Povabilo je pripravljeno</H2>
          <P small>Pošljite ga po SMS, WhatsAppu ali e-pošti. Ko ga {created.label || 'povabljeni'} odpre, ustvari račun in je takoj v vaši družini.</P>
          <P small selectable>{inviteLink(created.code)}</P>
          <P small>Koda: {created.code} · velja 14 dni</P>
          <Button title="Pošlji povabilo" onPress={() => share(created)} />
          {Platform.OS === 'web' && (
            <Button variant="link" title="Kopiraj povezavo" onPress={() => copy(inviteLink(created.code), 'Povezava je kopirana.')} />
          )}
        </Notice>
      )}
      {info ? <P small muted>{info}</P> : null}

      {invites.length > 0 && <H2>Čakajo na odgovor</H2>}
      {invites.map((i) => (
        <Card key={i.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <P>
              {i.label || ROLE_LABEL[i.role]} · {i.code}
            </P>
            <Badge label={expired(i) ? 'Poteklo' : 'Čaka'} tone={expired(i) ? 'err' : 'neutral'} />
          </Row>
          {expired(i) && <P small muted>Povabilo je poteklo. Prekličite ga in pripravite novo.</P>}
          <Row>
            {!expired(i) && <Button flex variant="secondary" title="Pošlji znova" onPress={() => share(i)} />}
            {canWrite && <Button flex variant="link" title="Prekliči" onPress={() => revoke(i.id)} />}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
