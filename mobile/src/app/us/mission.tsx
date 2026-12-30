import { View } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { act } from '@/ui/forms';
import { Btn, Card, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { OptionRow } from '@/game/Answer';
import { C, S } from '@/ui/theme';

type Card_ = { id: string; q: string };
type M = {
  my_mission: Card_;
  evening: boolean;
  my_done: boolean;
  my_guess: string | null;
  partner_guessed: boolean;
  guess_options?: Card_[];
  reveal?: { partner_mission: Card_; partner_done: boolean; i_guessed_right: boolean; partner_guessed_right: boolean };
};

export default function Mission() {
  const q = useQuery<M>('/mission');
  const pn = partnerName(useCouple().data);
  const run = async (body: unknown) => {
    const r = await act(() => post<M>('/mission', body));
    if (r) setData('/mission', () => r);
  };
  return (
    <Screen header={<Header title={t('feat.mission')} />}>
      <QueryView q={q}>
        {(d) => (
          <>
            <Card tint="ink" style={{ gap: S.s }}>
              <Txt v="kicker" color={C.cream}>
                {t('mission.yours')}
              </Txt>
              <Txt v="h3" color={C.cream}>
                {d.my_mission.q}
              </Txt>
              <Eyes expression="side" width={90} color={C.cream} style={{ alignSelf: 'flex-end' }} />
            </Card>
            <Txt v="small" color={C.muted}>
              {t('mission.hint', { name: pn })}
            </Txt>
            {!d.my_done ? <Btn label={t('mission.done')} onPress={() => void run({ act: 'done' })} /> : <Txt>{t('mission.marked_done')}</Txt>}
            {d.reveal ? (
              <Card tint="powder" style={{ gap: S.s }}>
                <Txt v="kicker">{t('mission.partner_was', { name: pn })}</Txt>
                <Txt v="title">{d.reveal.partner_mission.q}</Txt>
                <Txt>{d.reveal.i_guessed_right ? t('mission.you_right') : t('mission.you_wrong')}</Txt>
                <Txt>{d.reveal.partner_guessed_right ? t('mission.partner_right', { name: pn }) : t('mission.partner_wrong', { name: pn })}</Txt>
              </Card>
            ) : !d.evening ? (
              <Txt color={C.muted}>{t('mission.evening')}</Txt>
            ) : d.my_guess ? (
              <Txt color={C.muted}>{t('mission.wait_guess', { name: pn })}</Txt>
            ) : d.guess_options ? (
              <View style={{ gap: S.s }}>
                <Txt v="title">{t('mission.guess', { name: pn })}</Txt>
                {d.guess_options.map((o) => (
                  <OptionRow key={o.id} label={o.q} on={false} onPress={() => void run({ act: 'guess', card_id: o.id })} />
                ))}
              </View>
            ) : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
