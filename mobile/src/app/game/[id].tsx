import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ApiError, post, uuid } from '@/api/client';
import { useLiveStatus } from '@/api/live';
import { invalidate, setData, useQuery } from '@/api/query';
import { AnswerBody, Countdown, question } from '@/game/Answer';
import { RevealBody } from '@/game/Reveal';
import { SummaryBody } from '@/game/Summary';
import { TurnBody } from '@/game/Turn';
import type { CatalogMode } from '@/api/types';
import { ANSWER, type Session } from '@/game/types';
import { t } from '@/i18n';
import { modeName } from '@/i18n/modes';
import { useCouple } from '@/state/session';
import { COVER_EYES } from '@/ui/covers';
import { Eyes } from '@/ui/Eyes';
import { Btn, ErrorView, errText, IconBtn, Loading, Segments, Txt, toast } from '@/ui/kit';
import { C, S, TINT_BG, TINT_FG, type Tint } from '@/ui/theme';

export default function Game() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ins = useSafeAreaInsets();
  const key = `/games/${id}`;
  const q = useQuery<Session>(key, { pollMs: 6000 }); // WS odświeża natychmiast; polling = zapas i lazy timeout
  const c = useCouple();
  const live = useLiveStatus();
  const cat = useQuery<{ modes: CatalogMode[] }>('/games/catalog');
  const [busy, setBusy] = useState(false);

  const call = useCallback(
    async (path: string, body: Record<string, unknown> = {}) => {
      setBusy(true);
      try {
        const s = await post<Session>(`${key}/${path}`, body);
        if (s && typeof s === 'object' && 'rounds' in s) setData<Session>(key, () => s);
        else invalidate(key);
        return s;
      } catch (e) {
        const err = e as ApiError;
        toast(errText(err));
        invalidate(key);
      } finally {
        setBusy(false);
      }
    },
    [key],
  );

  const s = q.data;
  const couple = c.data;
  if (!s || !couple) return q.error ? <ErrorView error={q.error} onRetry={q.refetch} /> : <Loading />;
  const myId = couple.me.id;
  const pn = couple.partner?.name ?? '';
  const cover = cat.data?.modes.find((m) => m.id === s.mode)?.cover;
  const tint: Tint = cover && cover in TINT_BG ? (cover as Tint) : 'tomato';
  const r = s.rounds.find((x) => x.idx === s.current);

  const exit = () => {
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/games'));
    if (s.status === 'finished' || s.status === 'cancelled') return leave();
    if (Platform.OS === 'web') return leave();
    Alert.alert(t('play.exit'), t('play.exit_confirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('play.cancel_game'), style: 'destructive', onPress: () => void call('cancel').then(leave) },
      { text: t('play.exit'), onPress: leave },
    ]);
  };

  // ---------- etapy ----------
  let bg: string = C.cream;
  let content: React.ReactNode;
  let footer: React.ReactNode = null;
  let showProgress = false;

  if (s.status === 'cancelled') {
    content = (
      <Center>
        <Eyes expression="closed" width={160} />
        <Txt v="h2">{t('play.cancelled')}</Txt>
      </Center>
    );
    footer = <Btn label={t('play.back_games')} onPress={() => router.replace('/games')} />;
  } else if (s.status === 'lobby') {
    const joined = s.joined.includes(myId);
    content = (
      <Center>
        <Eyes expression="side" width={200} track />
        <Txt v="h2" center>
          {joined ? t('play.lobby', { name: pn }) : modeName(s.mode)}
        </Txt>
        {joined ? <Txt color={C.muted}>{t('play.lobby_sub')}</Txt> : null}
      </Center>
    );
    footer = joined ? <Btn kind="outline" label={t('play.cancel_game')} onPress={() => void call('cancel').then(() => router.replace('/games'))} /> : <Btn kind="tomato" label={t('play.join')} arrow busy={busy} onPress={() => void call('join')} testID="join-game" />;
  } else if (s.status === 'finished') {
    content = <SummaryBody s={s} couple={couple} />;
    footer = (
      <>
        {s.summary?.limit_reached ? <Btn kind="tomato" label={t('play.limit_cta')} onPress={() => router.push('/premium')} /> : <Btn kind="tomato" icon="refresh" label={t('play.rematch')} busy={busy} onPress={() => void call('rematch').then((n) => n && router.replace(`/game/${(n as Session).id}`))} testID="rematch" />}
        <Btn kind="ghost" label={t('play.back_games')} onPress={() => router.replace('/games')} />
      </>
    );
  } else if (r) {
    showProgress = true;
    const kind = ANSWER[r.m] ?? 'choice';
    const revealed = ['revealed', 'skipped', 'timed_out'].includes(r.status);
    if (revealed) {
      content = <RevealBody r={r} couple={couple} myId={myId} onResolve={(ok) => void call('resolve', { idx: r.idx, correct: ok })} />;
      const last = s.current >= s.length - 1;
      footer = <Btn label={last ? t('play.finish') : t('play.next')} arrow busy={busy} onPress={() => void call('next', { idx: r.idx })} testID="next-round" />;
    } else if (kind === 'turn') {
      bg = TINT_BG[tint];
      content = (
        <View style={{ gap: S.l }}>
          <Txt v="game">{modeName(s.mode)}</Txt>
          <TurnBody r={r} couple={couple} myId={myId} busy={busy} mode={s.mode} act={(a, d) => void call('action', { idx: r.idx, act: a, data: d ?? {}, idem: uuid() })} />
        </View>
      );
    } else if (r.mine && !r.mine.skip) {
      bg = TINT_BG[tint];
      content = (
        <Center>
          <Eyes expression="side" width={200} color={TINT_FG[tint]} />
          <Txt v="h2" center color={TINT_FG[tint]}>
            {t('play.waiting', { name: pn })}
          </Txt>
          {s.sync === 'async' ? (
            <Txt color={TINT_FG[tint]} center>
              {t('setup.async_sub')}
            </Txt>
          ) : null}
        </Center>
      );
      footer = <Btn kind="ghost" label={t('play.skip')} onPress={() => void call('skip', { idx: r.idx })} />;
    } else {
      bg = TINT_BG[tint];
      const qtext = question(r);
      const big = kind !== 'like' && kind !== 'reflex';
      content = (
        <View style={{ gap: S.l }}>
          {s.mode === 'rapid' ? <Countdown deadline={r.deadline} /> : null}
          {big && qtext ? (
            <Txt v="game" color={TINT_FG[tint]} accessibilityRole="header" testID="question">
              {qtext}
            </Txt>
          ) : null}
          {big && kind !== 'draw' && kind !== 'twotruths' && kind !== 'photo' ? <Eyes expression={COVER_EYES[s.mode]?.ex ?? 'side'} width={130} color={TINT_FG[tint]} style={{ alignSelf: 'flex-end', marginTop: -S.m }} /> : null}
          <AnswerBody key={`${s.id}:${r.idx}`} r={r} couple={couple} myId={myId} busy={busy} sid={s.id} submit={(a) => void call('answer', { idx: r.idx, answer: a, idem: uuid() })} act={(a, d) => void call('action', { idx: r.idx, act: a, data: d ?? {}, idem: uuid() })} />
        </View>
      );
      footer = (
        <View style={{ alignItems: 'center', gap: S.s }}>
          <Txt v="small" color={TINT_FG[tint]} testID="secret-note">
            {r.partner_answered ? t('play.partner_ready', { name: pn }) : t('play.secret', { name: pn })}
          </Txt>
          <Btn small kind="ghost" label={t('play.skip')} onPress={() => void call('skip', { idx: r.idx })} />
        </View>
      );
    }
    bg = revealed ? C.cream : bg;
  } else content = <Loading />;

  const fgc = bg === C.ink ? C.cream : C.ink;
  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: ins.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.s, gap: S.s }}>
        <IconBtn name="close" label={t('play.exit')} color={fgc} onPress={exit} />
        <Txt v="title" color={fgc} style={{ flex: 1 }} numberOfLines={1}>
          {modeName(s.mode)}
        </Txt>
        {live !== 'on' && live !== 'partner' ? (
          <Txt v="small" color={fgc} accessibilityLiveRegion="polite">
            {t('play.reconnecting')}
          </Txt>
        ) : null}
        {showProgress ? (
          <Txt v="title" color={fgc} style={{ marginRight: S.m }} accessibilityLabel={`${s.current + 1} / ${s.length}`}>
            {String(s.current + 1).padStart(2, '0')}/{String(s.length).padStart(2, '0')}
          </Txt>
        ) : null}
      </View>
      {showProgress ? (
        <View style={{ paddingHorizontal: S.page, paddingBottom: S.s }}>
          <Segments n={s.length} at={s.current} color={fgc} dim={bg === C.cream ? C.line : 'rgba(20,20,20,0.2)'} />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.l, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {content}
      </ScrollView>
      {footer ? <View style={{ padding: S.page, paddingTop: S.s, paddingBottom: ins.bottom + S.m, gap: S.s }}>{footer}</View> : null}
    </View>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.l, paddingVertical: S.xl }}>{children}</View>;
}

