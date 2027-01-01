import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { Card, Eyebrow, H1, H2, P, Screen, Button } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { subscriptionText } from '@/lib/subscription-text';
import { unregisterPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';

function LinkRow({ title, detail, href }: { title: string; detail?: string; href: '/otroci' | '/sola' | '/druzina' | '/narocnina' | '/izvoz' | '/urnik' | '/nastavitve' | '/zasebnost' | '/izbris' }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(href)} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.bgAlt }}>
      <Text style={{ fontSize: 16, color: colors.ink, fontWeight: '500' }}>{title} ›</Text>
      {detail ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{detail}</Text> : null}
    </Pressable>
  );
}

export default function Vec() {
  const { session, family, myRole, subscription, canWrite } = useApp();
  return (
    <Screen>
      <Eyebrow>Več</Eyebrow>
      <H1>{family?.name ?? 'Družina'}</H1>
      <P muted small>Prijavljeni kot {session?.user.email}</P>
      <Card>
        <H2>Nastavitve</H2>
        <LinkRow title="Otroci" detail="Kartoteka: zdravje, zdravila, velikosti, kaj spakirati" href="/otroci" />
        <LinkRow title="Šola in dejavnosti" detail="Ocenjevanja s pripravo, nastopi, tedenske dejavnosti, prevoz in drugo" href="/sola" />
        <LinkRow title="Družina in povabila" detail="Člani, povabilo drugega starša, skrbnika, varuške ali strokovnjaka" href="/druzina" />
        <LinkRow title="Obvestila in AI pomoč" detail="Tihi čas, sporočila enkrat na dan, AI pomoč" href="/nastavitve" />
        <LinkRow title="Politika zasebnosti" detail="Kateri podatki, kje se hranijo, vaše pravice" href="/zasebnost" />
        {myRole === 'parent' && <LinkRow title="Naročnina" detail={subscriptionText(subscription)} href="/narocnina" />}
        {myRole !== 'caregiver' && <LinkRow title="Izvoz sporočil" detail="PDF s kontrolnimi vsotami za preverjanje" href="/izvoz" />}
        {canWrite && <LinkRow title="Urnik bivanja" detail="Vzorec in začetek urnika" href="/urnik" />}
      </Card>
      <Button variant="secondary" title="Odjava" onPress={async () => {
          await unregisterPush();
          await supabase.auth.signOut();
        }} />
      <Card>
        <LinkRow title="Izbris računa" detail="Trajno izbriše vaš račun in osebne podatke" href="/izbris" />
      </Card>
      <P small muted>Nestalong · podatki so shranjeni v EU.</P>
    </Screen>
  );
}
