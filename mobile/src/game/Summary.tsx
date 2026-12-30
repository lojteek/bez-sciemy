import { View } from 'react-native';

import { t } from '@/i18n';
import type { Couple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { Card, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import { Underlined } from './Reveal';
import type { Session } from './types';

/** Podsumowanie: liczby z mianownikami, bez „diagnozowania związku”. */
export function SummaryBody({ s, couple }: { s: Session; couple: Couple }) {
  const sm = s.summary ?? {};
  const me = couple.me;
  const p = couple.partner;
  const name = (id: string) => (id === me.id ? me.name : (p?.name ?? ''));
  const lines: string[] = [];
  if (sm.patterns) {
    lines.push(t('play.pattern_same', { n: sm.patterns.same ?? 0 }), t('play.pattern_self', { n: sm.patterns.both_self ?? 0 }), t('play.pattern_partner', { n: sm.patterns.both_partner ?? 0 }));
  } else if (sm.compared) lines.push(t('play.matches', { n: sm.matches ?? 0, of: sm.compared }));
  if (sm.guess) {
    for (const [uid, g] of Object.entries(sm.guess as Record<string, { hits: number; resolved: number }>)) {
      lines.push(g.resolved ? t('play.guess_score', { name: name(uid), hits: g.hits, of: g.resolved }) : t('play.guess_zero', { name: name(uid) }));
    }
  }
  if (sm.same && sm.same.of) lines.push(t('play.same_score', { hits: sm.same.hits, of: sm.same.of }));
  if (sm.similarity != null) lines.push(t('play.rank_sim', { n: sm.similarity }));
  if (sm.wins) for (const [uid, n] of Object.entries(sm.wins as Record<string, number>)) lines.push(t('play.wins', { name: name(uid), n }));
  const cards = s.summary_cards ?? {};
  const mutual: string[] = sm.mutual ?? [];
  const matched: string[] = sm.matched_cards ?? [];
  return (
    <View style={{ gap: S.l }}>
      <Underlined text={t('play.summary')} />
      <Eyes expression={sm.limit_reached ? 'sleepy' : 'happy'} rays={!sm.limit_reached} width={180} style={{ alignSelf: 'center' }} />
      {lines.length ? (
        <Card tint="white" style={{ paddingVertical: S.s }}>
          {lines.map((l, i) => (
            <View key={l} style={{ paddingVertical: S.m, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Txt v="title">{l}</Txt>
            </View>
          ))}
        </Card>
      ) : null}
      {s.mode === 'desire' ? (
        <Card tint="lavender" style={{ gap: S.s }}>
          <Txt v="title">{t('play.mutual', { n: mutual.length })}</Txt>
          {mutual.map((id) => (
            <Txt key={id}>• {cards[id]?.q ?? '—'}</Txt>
          ))}
          <Txt v="small">{t('play.desire_note')}</Txt>
        </Card>
      ) : null}
      {matched.length || sm.tiebreak ? (
        <Card tint="butter" style={{ gap: S.s }}>
          <Txt v="title">{matched.length ? t('play.swipe_match') : t('play.tiebreak')}</Txt>
          {matched.map((id) => (
            <Txt key={id}>• {cards[id]?.q ?? '—'}</Txt>
          ))}
        </Card>
      ) : null}
      {sm.limit_reached ? (
        <Card tint="powder">
          <Txt>{t('play.limit')}</Txt>
        </Card>
      ) : null}
      <Txt v="small" color={C.muted} center>
        {sm.played ?? 0}/{sm.total ?? s.length} · {t('common.skip')}: {sm.skipped ?? 0}
      </Txt>
    </View>
  );
}
