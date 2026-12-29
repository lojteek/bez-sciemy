// Prawda czy wyzwanie i Ruletka zadań — tryby turowe sterowane akcjami.
import { View } from 'react-native';

import { t } from '@/i18n';
import type { Couple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { Btn, Card, Txt } from '@/ui/kit';
import { S } from '@/ui/theme';
import type { Round } from './types';

export function TurnBody({ r, couple, myId, act, busy, mode }: { r: Round; couple: Couple; myId: string; act: (a: string, d?: Record<string, unknown>) => void; busy: boolean; mode: string }) {
  const mine = mode === 'roulette' || r.public.active === myId;
  const pn = couple.partner?.name ?? '';
  const st = r.public.state;
  if (!mine && mode === 'truthdare') {
    return (
      <View style={{ gap: S.m, alignItems: 'center' }}>
        <Eyes expression="side" width={160} />
        <Txt v="h3" center>
          {t('play.partner_turn', { name: pn })}
        </Txt>
        {st === 'card' && r.public.card ? (
          <Card tint="cream" style={{ alignSelf: 'stretch' }}>
            <Txt v="kicker">{r.public.kind === 'truth' ? t('play.truth') : t('play.dare')}</Txt>
            <Txt v="h3">{r.public.card.q}</Txt>
          </Card>
        ) : null}
      </View>
    );
  }
  if (st === 'choose')
    return (
      <View style={{ gap: S.m }}>
        <Txt v="h3">{t('play.your_turn')}</Txt>
        <View style={{ flexDirection: 'row', gap: S.m }}>
          <Btn style={{ flex: 1 }} kind="white" label={t('play.truth')} busy={busy} onPress={() => act('choose', { kind: 'truth' })} testID="td-truth" />
          <Btn style={{ flex: 1 }} label={t('play.dare')} busy={busy} onPress={() => act('choose', { kind: 'dare' })} testID="td-dare" />
        </View>
      </View>
    );
  if (st === 'spin')
    return (
      <View style={{ gap: S.m, alignItems: 'center' }}>
        <Eyes expression="excited" rays width={160} />
        <Btn style={{ alignSelf: 'stretch' }} label={t('play.spin')} busy={busy} onPress={() => act('spin')} testID="spin" />
      </View>
    );
  if (st === 'card' || st === 'result')
    return (
      <View style={{ gap: S.m }}>
        <Card tint="cream" style={{ gap: S.s }}>
          {r.public.kind ? <Txt v="kicker">{r.public.kind === 'truth' ? t('play.truth') : t('play.dare')}</Txt> : null}
          <Txt v="h2">{r.public.card?.q}</Txt>
        </Card>
        <Btn label={t('play.did_it')} busy={busy} onPress={() => act('done')} testID="td-done" />
        <View style={{ flexDirection: 'row', gap: S.s }}>
          {mode === 'truthdare' && (r.public.swaps ?? 0) < 1 ? <Btn style={{ flex: 1 }} small kind="white" label={t('play.swap')} onPress={() => act('swap')} /> : null}
          <Btn style={{ flex: 1 }} small kind="outline" label={t('common.skip')} onPress={() => act('skip')} />
        </View>
      </View>
    );
  return null;
}
