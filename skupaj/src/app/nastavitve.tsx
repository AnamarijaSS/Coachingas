import { useEffect, useState } from 'react';
import { Platform, Switch, Text, View } from 'react-native';
import { Button, Card, Chip, ErrorText, H2, Notice, P, Row, Screen } from '@/components/ui';
import { RelationOptions } from '@/components/RelationCard';
import { useApp } from '@/lib/app-state';
import { IOS_NEEDS_HOME_SCREEN, PUSH_DEVICE_WORD, PUSH_SUPPORTED, pushEnabledHere, registerPush, unregisterPush } from '@/lib/push';
import { errorText, supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import type { NotificationPrefs } from '@/lib/types';

const DEFAULTS: Omit<NotificationPrefs, 'user_id'> = {
  messages_mode: 'takoj',
  email_mode: 'dnevno',
  digest_hour: 18,
  quiet_hours: true,
  quiet_start: 21,
  quiet_end: 7,
  ai_enabled: false,
  manj_stika: false,
  teme_obvezne: false,
  odnos: null,
  preveri_ton: true,
};

const MODES: { id: NotificationPrefs['messages_mode']; label: string; hint: string }[] = [
  { id: 'takoj', label: 'Takoj', hint: 'Obvestilo ob vsakem novem sporočilu (zunaj tihega časa).' },
  { id: 'dnevno', label: 'Enkrat na dan', hint: 'Eno obvestilo na dan ob izbrani uri. Sporočila preberete, ko ste pripravljeni.' },
  { id: 'izklop', label: 'Brez obvestil', hint: 'Nova sporočila vidite samo, ko odprete aplikacijo.' },
];

const EMAIL_MODES: { id: NotificationPrefs['email_mode']; label: string; hint: string }[] = [
  { id: 'dnevno', label: 'Povzetek enkrat na dan', hint: 'En e-mail na dan ob izbrani uri, samo če je kaj novega in tega še niste videli v aplikaciji.' },
  { id: 'takoj', label: 'Takoj', hint: 'E-mail ob vsaki novosti, zunaj tihega časa. Kar ste že videli v aplikaciji, ne pride še po e-pošti.' },
  { id: 'izklop', label: 'Izklopljeno', hint: 'Novosti vidite samo v aplikaciji. Opomnik pred koncem preizkusa in pred podaljšanjem naročnine vseeno dobite.' },
];

export default function Nastavitve() {
  const { userId, myRole, refresh, peerAi, otherParent } = useApp();
  const [prefs, setPrefs] = useState<Omit<NotificationPrefs, 'user_id'>>(DEFAULTS);
  const [used, setUsed] = useState<number | null>(null);
  const [limit, setLimit] = useState(150);
  const [pushInfo, setPushInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    Promise.all([
      supabase.from('notification_prefs').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', monthStart.toISOString()),
      supabase.from('app_settings').select('value').eq('key', 'ai_monthly_limit').maybeSingle(),
    ]).then(([p, u, l]) => {
      if (p.data) {
        const { user_id: _u, ai_consent_at: _c, updated_at: _t, ...rest } = p.data as NotificationPrefs & { updated_at?: string };
        setPrefs({ ...DEFAULTS, ...rest });
      }
      setUsed(u.count ?? 0);
      if (l.data?.value) setLimit(Number(l.data.value));
    });
  }, [userId]);

  function change(patch: Partial<NotificationPrefs>) {
    setSaved(false);
    setPrefs((p) => ({ ...p, ...patch }));
  }

  async function save() {
    setError('');
    setBusy(true);
    const { error: e } = await supabase
      .from('notification_prefs')
      .upsert({ ...prefs, user_id: userId, updated_at: new Date().toISOString() });
    setBusy(false);
    if (e) return setError(errorText(e));
    setSaved(true);
    await refresh();
  }

  const [pushOn, setPushOn] = useState(false);
  useEffect(() => {
    pushEnabledHere().then(setPushOn);
  }, []);

  async function enablePush() {
    setPushInfo('');
    let err: string | null;
    try {
      err = await registerPush();
    } catch (e) {
      console.error(e);
      err = 'Obvestil zdaj ni bilo mogoče vklopiti. Preverite povezavo in poskusite znova čez nekaj minut.';
    }
    if (!err) setPushOn(Platform.OS === 'web' ? await pushEnabledHere() : true);
    setPushInfo(err ?? `Obvestila so vklopljena ${PUSH_DEVICE_WORD}.`);
  }

  async function disablePush() {
    await unregisterPush();
    setPushOn(false);
    setPushInfo(`Obvestila ${PUSH_DEVICE_WORD} so izklopljena. Še vedno jih vidite na zaslonu Danes.`);
  }

  function toggleLowContact(v: boolean) {
    change(
      v
        ? { manj_stika: true, messages_mode: 'dnevno', quiet_hours: true, quiet_start: 21, quiet_end: 7, teme_obvezne: true }
        : { manj_stika: false, messages_mode: 'takoj', teme_obvezne: false },
    );
  }

  return (
    <Screen>
      {myRole === 'parent' && (
        <Card>
          <H2>Vajin odnos</H2>
          <P small muted>Vidite samo vi. Izbira nastavi opozorilo na ton; vse lahko spremenite tudi posebej.</P>
          <RelationOptions value={prefs.odnos ?? null} onChange={(o) => change({ odnos: o, preveri_ton: o !== 'sodelujeva' })} />
          <ToggleRow
            title="Opozorilo na oster ton"
            detail="Pred pošiljanjem vas opozorimo, če bi sporočilo lahko zvenelo ostreje, kot želite. Pregled poteka na telefonu, brez AI."
            value={prefs.preveri_ton !== false}
            onChange={(v) => change({ preveri_ton: v })}
          />
        </Card>
      )}
      {myRole === 'parent' && (
        <Card>
          <ToggleRow
            title="Način Manj stika"
            detail="Za čas, ko potrebujete razdaljo od nekdanjega partnerja, o otrocih pa se morata še vedno dogovarjati."
            value={prefs.manj_stika}
            onChange={toggleLowContact}
          />
          <P small muted>
            Ko je vklopljen: sporočila drugega starša dobite v enem obvestilu na dan, ponoči je tiho, drugi starš vidi samo, da ste sporočilo prebrali, ne pa kdaj, in mora vsakemu sporočilu izbrati temo, ki zadeva otroke. Če vklopite AI pomoč, lahko ob vsakem sporočilu odprete tudi njegovo bistvo: kaj drugi starš sprašuje in do kdaj.
          </P>
          <P small muted>Imena tega načina drugi starš v aplikaciji ne vidi. Vidi pa, da mora izbrati temo in da pri vaših branjih piše samo »prebrano«, zato lahko sklepa, da potrebujete več razdalje.</P>
        </Card>
      )}

      {myRole === 'parent' && (
        <Card>
          <H2>Pogovor o otrocih</H2>
          <ToggleRow
            title="Vsako sporočilo naj ima temo"
            detail="Drugi starš mora pri vsakem sporočilu izbrati temo, na primer zdravje, šola ali urnik. Pogovor ostane pri otrocih."
            value={prefs.teme_obvezne}
            onChange={(v) => change({ teme_obvezne: v, ...(v ? {} : { manj_stika: false }) })}
          />
        </Card>
      )}

      <Card>
        <H2>Obvestila na telefon</H2>
        {IOS_NEEDS_HOME_SCREEN ? (
          <P small muted>
            Na iPhonu obvestila delujejo, ko Nestalong dodate na začetni zaslon: v Safariju tapnite Deli in nato Dodaj na začetni zaslon. Aplikacijo odprite od tam in tukaj vklopite obvestila.
          </P>
        ) : PUSH_SUPPORTED ? (
          pushOn ? (
            <>
              <P small>Obvestila so vklopljena {PUSH_DEVICE_WORD}.</P>
              <Button variant="link" title={`Izklopi obvestila ${PUSH_DEVICE_WORD}`} onPress={disablePush} />
            </>
          ) : (
            <Button variant="secondary" title={`Vklopi obvestila ${PUSH_DEVICE_WORD}`} onPress={enablePush} />
          )
        ) : (
          <P small muted>Ta brskalnik ne podpira obvestil. Obvestila vidite na zaslonu Danes in po e-pošti.</P>
        )}
        {pushInfo ? <P small>{pushInfo}</P> : null}
        <P small muted>Obvestila nikoli ne vsebujejo besedila sporočila, zato jih nihče ne prebere z zaklenjenega zaslona.</P>
      </Card>

      {myRole !== 'caregiver' && (
        <Card>
          <H2>Sporočila drugega starša</H2>
          <Row>
            {MODES.map((m) => (
              <Chip key={m.id} label={m.label} selected={prefs.messages_mode === m.id} onPress={() => change({ messages_mode: m.id })} />
            ))}
          </Row>
          <P small muted>{MODES.find((m) => m.id === prefs.messages_mode)?.hint}</P>
          {prefs.messages_mode === 'dnevno' && (
            <Row>
              {[8, 12, 18, 20].map((h) => (
                <Chip key={h} label={`ob ${h}.00`} selected={prefs.digest_hour === h} onPress={() => change({ digest_hour: h })} />
              ))}
            </Row>
          )}
        </Card>
      )}

      <Card>
        <H2>Obvestila po e-pošti</H2>
        <Row>
          {EMAIL_MODES.map((m) => (
            <Chip key={m.id} label={m.label} selected={prefs.email_mode === m.id} onPress={() => change({ email_mode: m.id })} />
          ))}
        </Row>
        <P small muted>{(EMAIL_MODES.find((m) => m.id === prefs.email_mode)?.hint ?? '').replace(myRole === 'parent' ? /$^/ : / Opomnik pred koncem preizkusa in pred podaljšanjem naročnine vseeno dobite\./, '')}</P>
        {prefs.email_mode === 'dnevno' && (
          <Row>
            {[8, 12, 18, 20].map((h) => (
              <Chip key={h} label={`ob ${h}.00`} selected={prefs.digest_hour === h} onPress={() => change({ digest_hour: h })} />
            ))}
          </Row>
        )}
        <P small muted>E-pošta pove samo, da je kaj novega, na primer »Novo sporočilo« ali »Strošek čaka na potrditev«. Besedila sporočil nikoli ne pošljemo po e-pošti.</P>
      </Card>

      <Card>
        <ToggleRow
          title="Tihi čas od 21.00 do 7.00"
          detail="Ponoči obvestila počakajo do jutra. Opomniki in prošnje pridejo zjutraj."
          value={prefs.quiet_hours}
          onChange={(v) => change({ quiet_hours: v, quiet_start: 21, quiet_end: 7 })}
        />
      </Card>

      {myRole === 'parent' && (
        <Card>
          <ToggleRow
            title="AI pomoč"
            detail="Predlog mirnejšega sporočila, bistvo prejetega sporočila, branje računov ter obvestil šole in vrtca. AI samo predlaga; pošljete vedno vi. Z vklopom dovolite obdelavo pri ponudniku v ZDA."
            value={prefs.ai_enabled}
            onChange={(v) => change({ ai_enabled: v })}
          />
          {used !== null && (
            <P small muted>
              Ta mesec: {used} od {limit} AI pomoči. Vključeno v naročnino.
            </P>
          )}
          <P small muted>
            Ko AI pomoč uporabite, pošljemo ponudniku Anthropic (ZDA) samo besedilo, ki ga obdelujemo (osnutek, sporočilo, obvestilo ali fotografijo računa), brez imen staršev in e-naslovov. Ponudnik podatkov ne uporablja za učenje modelov in jih izbriše v 30 dneh.
          </P>
          {otherParent && (
            <P small muted>
              {peerAi
                ? `Drugi starš uporablja AI pomoč.${prefs.ai_enabled ? '' : ' Bistvo sporočil drugega starša je na voljo, ko jo vklopite tudi vi.'}`
                : 'Drugi starš AI pomoči ne uporablja, zato bistvo sporočil drugega starša ni na voljo. Ostala AI pomoč deluje.'}
            </P>
          )}
        </Card>
      )}

      <ErrorText>{error}</ErrorText>
      {saved && (
        <Notice tone="ok">
          <P small>Nastavitve so shranjene.</P>
        </Notice>
      )}
      <Button title="Shrani nastavitve" onPress={save} loading={busy} />
    </Screen>
  );
}

function ToggleRow({ title, detail, value, onChange }: { title: string; detail: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>{title}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>{detail}</Text>
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.borderStrong }} thumbColor="#FFFFFF" {...({ activeThumbColor: "#FFFFFF" } as object)} />
    </View>
  );
}
