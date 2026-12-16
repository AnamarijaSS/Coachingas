import { Card, H2, Notice, P } from '@/components/ui';
import { PRIVACY_DRAFT, PRIVACY_SECTIONS } from '@/lib/zasebnost';

export default function Politika() {
  return (
    <>
      {PRIVACY_DRAFT && (
        <Notice>
          <P small>Osnutek politike zasebnosti. Pred javnim zagonom ga pregleda pravnik.</P>
        </Notice>
      )}
      {PRIVACY_SECTIONS.map((s, i) => (
        <Card key={s.title}>
          <H2>{`${i + 1}. ${s.title}`}</H2>
          {s.items.map((x) => (
            <P key={x} small>
              {s.items.length > 1 ? `• ${x}` : x}
            </P>
          ))}
        </Card>
      ))}
    </>
  );
}
