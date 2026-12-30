import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, ErrorText, H2, Notice, P, Screen } from '@/components/ui';
import { useApp } from '@/lib/app-state';
import { formatDateTime } from '@/lib/dates';
import { errorText, supabase } from '@/lib/supabase';
import { topicLabel } from '@/lib/topics';
import type { Message, MessageRead } from '@/lib/types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default function Izvoz() {
  const { family, memberName, session, myRole } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [reads, setReads] = useState<MessageRead[]>([]);
  const [broken, setBroken] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      if (!family) return;
      const { data, error: e } = await supabase.from('messages').select('*').eq('family_id', family.id).order('seq');
      if (e) return setError(errorText(e));
      const list = (data ?? []) as Message[];
      setMessages(list);
      const { data: r } = await supabase.rpc('read_status', { p_ids: list.map((m) => m.id) });
      setReads((r ?? []) as MessageRead[]);
      const { data: v, error: ve } = await supabase.rpc('verify_message_chain', { p_family: family.id });
      if (ve) setError(errorText(ve));
      else setBroken(v as number | null);
    })();
  }, [family]);

  function buildHtml(): string {
    const last = messages[messages.length - 1];
    const timeHidden = reads.some((r) => !r.read_at);
    const rows = messages
      .map((m) => {
        const read = reads.find((r) => r.message_id === m.id && r.user_id !== m.sender_id);
        return `<tr>
          <td>${m.seq}</td>
          <td>${esc(formatDateTime(m.created_at))}<br><small>${read ? (read.read_at ? `prebrano ${esc(formatDateTime(read.read_at))}` : 'prebrano') : 'ni prebrano'}</small></td>
          <td>${esc(memberName(m.sender_id) === 'Jaz' ? (session?.user.email ?? 'Jaz') : memberName(m.sender_id))}</td>
          <td>${esc(topicLabel(m.topic))}</td>
          <td style="white-space:pre-wrap">${esc(m.body)}</td>
          <td class="h">${m.hash.slice(0, 16)}…</td>
        </tr>`;
      })
      .join('');
    return `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>Izvoz sporočil</title>
      <style>
        body{font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#222;margin:24px}
        h1{font-size:18px;margin:0 0 4px} p{margin:2px 0}
        table{border-collapse:collapse;width:100%;margin-top:12px}
        th,td{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}
        th{background:#eee} .h{font-family:monospace;font-size:9px}
      </style></head><body>
      <h1>Izvoz sporočil: družina ${esc(family?.name ?? '')}</h1>
      <p>Izvoženo: ${esc(formatDateTime(new Date().toISOString()))}, izvozil(a): ${esc(session?.user.email ?? '')}</p>
      <p>Število sporočil: ${messages.length}. Preverjanje verige kontrolnih vsot: ${
        broken === null ? 'nepoškodovana' : `NESKLADJE pri sporočilu ${broken}`
      }.</p>
      <p>Končna kontrolna vsota (SHA-256): <span class="h">${last ? last.hash : '—'}</span></p>
      <p>Časi so zabeleženi na strežniku. Vsako sporočilo vsebuje kontrolno vsoto prejšnjega, zato bi se vsaka naknadna sprememba pokazala.</p>
      ${timeHidden ? '<p>Oznaka »prebrano« brez časa pomeni, da je prejemnik sporočilo odprl, a ima vklopljen način, ki čas branja skrije. Točen čas je zabeležen na strežniku; v izvozu ga vidita prejemnik sam in strokovnjak, ki ima dostop do družine.</p>' : ''}
      <table><thead><tr><th>#</th><th>Čas</th><th>Pošiljatelj</th><th>Tema</th><th>Sporočilo</th><th>Kontrolna vsota</th></tr></thead>
      <tbody>${rows}</tbody></table></body></html>`;
  }

  async function exportPdf() {
    setError('');
    setBusy(true);
    try {
      const html = buildHtml();
      if (Platform.OS === 'web') {
        const w = window.open('', '_blank');
        if (!w) throw new Error('Brskalnik je blokiral novo okno. Dovolite pojavna okna.');
        w.document.write(html);
        w.document.close();
        w.focus();
        w.print();
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (myRole === 'caregiver') {
    return (
      <Screen>
        <P>Izvoz sporočil je na voljo staršema in strokovnjakom. Sporočil med staršema ne vidite.</P>
      </Screen>
    );
  }

  return (
    <Screen>
      <P muted>
        Izvoz vsebuje vsa sporočila s časom pošiljanja, časom branja in kontrolnimi vsotami. Ali bo izvoz sprejet kot dokaz, presodi sodišče
        ali center za socialno delo.
      </P>
      <ErrorText>{error}</ErrorText>
      <Card>
        <H2>Sporočil: {messages.length}</H2>
        {broken === undefined ? (
          <P small muted>Preverjam verigo…</P>
        ) : broken === null ? (
          <Notice tone="ok">
            <P small>Veriga kontrolnih vsot je nepoškodovana. Nobeno sporočilo ni bilo spremenjeno.</P>
          </Notice>
        ) : (
          <Notice>
            <P small>Neskladje pri sporočilu {broken}. Obvestite podporo.</P>
          </Notice>
        )}
      </Card>
      <Button title={Platform.OS === 'web' ? 'Natisni ali shrani kot PDF' : 'Ustvari PDF'} onPress={exportPdf} loading={busy} disabled={!messages.length} />
    </Screen>
  );
}
