import { router } from 'expo-router';
import { View } from 'react-native';

import { post } from '@/api/client';
import { useLive } from '@/api/live';
import { invalidate, useQuery } from '@/api/query';
import type { Session } from '@/features/eat';
import { t } from '@/i18n';
import { Eyes } from '@/ui/Eyes';
import { Btn, Card, errText, Header, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function EatHome() {
  const q = useQuery<{ session: Session | null; last_done?: Session | null }>('/eat/sessions/current');
  useLive((e) => {
    if (e.type === 'eat') invalidate('/eat/sessions/current');
  });
  return (
    <Screen header={<Header title={t('eat.title')} />}>
      <Txt color={C.muted}>{t('eat.intro')}</Txt>
      <Card tint="butter" onPress={() => router.push('/games/setup/food')} a11y={t('eat.order')} style={{ gap: 4 }} testID="eat-order">
        <Txt v="h3">{t('eat.order')}</Txt>
        <Txt v="small">{t('eat.order_sub')}</Txt>
      </Card>
      <QueryView q={q}>
        {(d) =>
          d.session ? (
            <Current s={d.session} />
          ) : (
            <Card tint="tomato" onPress={() => router.push('/eat/new')} a11y={t('eat.where')} style={{ gap: 4 }} testID="eat-where">
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt v="h3" color={C.cream}>
                    {t('eat.where')}
                  </Txt>
                  <Txt v="small" color={C.cream}>
                    {t('eat.where_sub')}
                  </Txt>
                </View>
                <Eyes expression="side" width={72} color={C.cream} />
              </View>
            </Card>
          )
        }
      </QueryView>
      {q.data?.last_done ? (
        <Card tint="white" onPress={() => router.push(`/eat/${q.data!.last_done!.id}`)} a11y={t('eat.last_result')}>
          <Txt v="title">{t('eat.last_result')}</Txt>
          <Txt v="small" color={C.muted}>
            {t('eat.matches_n', { n: q.data.last_done.matches.length })}
          </Txt>
        </Card>
      ) : null}
      <Btn kind="outline" icon="fork" label={t('feat.eat_history')} onPress={() => router.push('/eat/history')} />
    </Screen>
  );
}

function Current({ s }: { s: Session }) {
  const invitedMe = s.status === 'invited' && !s.mine;
  const decline = async () => {
    try {
      await post(`/eat/sessions/${s.id}/decline`);
      invalidate('/eat/sessions/current');
    } catch (e) {
      toast(errText(e as never));
    }
  };
  return (
    <Card tint="tomato" style={{ gap: S.s }} testID="eat-current">
      <Txt v="kicker" color={C.cream}>
        {invitedMe ? t('eat.invited') : t('eat.in_progress')}
      </Txt>
      <Txt v="h3" color={C.cream}>
        {s.center.label || t(`eat.src.${s.center.source}` as never)}
      </Txt>
      <Txt v="small" color={C.cream}>
        {t('eat.progress', { n: s.my_count, of: s.total })}
        {s.partner_done ? ' · ' + t('eat.partner_done') : ''}
        {s.matches.length ? ' · ' + t('eat.matches_n', { n: s.matches.length }) : ''}
      </Txt>
      <Btn kind="cream" label={invitedMe ? t('eat.join') : t('eat.continue')} onPress={() => router.push(`/eat/${s.id}`)} testID="eat-open" />
      <Btn kind="ghost" label={invitedMe ? t('eat.not_now') : t('eat.end')} onPress={decline} />
    </Card>
  );
}
