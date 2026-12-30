import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { post, uuid } from '@/api/client';
import { useQuery } from '@/api/query';
import type { Mood, Today } from '@/api/types';
import { ago, fmtDate, t, tn, type Key } from '@/i18n';
import { modeName } from '@/i18n/modes';
import { useAccent } from '@/state/accent';
import { partnerName } from '@/state/session';
import { sendThought, tierTitle, type ThoughtState } from '@/features/thought';
import { Eyes, MOOD_EYES } from '@/ui/Eyes';
import { ThoughtHeart } from '@/ui/ThoughtHeart';
import { presentThoughtMatch } from '@/ui/ThoughtMatchOverlay';
import { Icon, type IconName } from '@/ui/icons';
import { Btn, Card, errText, IconBtn, Logo, QueryView, Txt, tap, toast } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

export default function TodayScreen() {
  const q = useQuery<Today>('/today');
  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <TopBar />
      <Scroll>
        <QueryView q={q}>{(d) => <Body d={d} />}</QueryView>
      </Scroll>
    </View>
  );
}

function TopBar() {
  const ins = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: ins.top, paddingHorizontal: S.page, height: ins.top + 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Logo />
      <IconBtn name="gear" label={t('common.settings')} onPress={() => router.push('/settings')} />
    </View>
  );
}

function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: S.page, paddingBottom: S.xxl, gap: S.m }} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

function counterText(d: Today) {
  const tg = d.couple.together;
  if (!tg) return t('today.together_set');
  if (d.couple.counter_mode === 'ymd') return t('today.together_ymd', { y: tg.y, m: tg.m, d: tg.d });
  return tn('today.together_days', tg.days);
}

function Body({ d }: { d: Today }) {
  const solo = !d.couple.partner;
  const me = d.couple.me;
  const pn = partnerName(d.couple);
  return (
    <>
      <View style={{ gap: 2 }} accessible accessibilityLabel={`${solo ? me.name : t('today.names', { a: me.name, b: pn })}. ${counterText(d)}`}>
        <Txt v="h2">{solo ? me.name : t('today.names', { a: me.name, b: pn })}</Txt>
        <Pressable onPress={() => router.push('/settings/couple')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 }}>
          <Txt v="label" color={C.muted}>
            {counterText(d)}
          </Txt>
          {d.couple.together ? <Icon name="heart" size={16} color={C.tomato} /> : null}
        </Pressable>
      </View>

      {solo ? (
        <Card tint="lavender" style={{ gap: S.m }}>
          <Eyes expression="side" width={120} />
          <Txt v="h3">{t('today.solo_title')}</Txt>
          <Txt>{t('today.solo_body')}</Txt>
          <Btn label={t('today.solo_cta')} arrow onPress={() => router.push('/onboarding/pair')} testID="solo-pair" />
        </Card>
      ) : (
        <MoodCard d={d} />
      )}

      {!solo ? <KissButton /> : null}
      {!solo ? <ThoughtCard /> : null}

      {d.active_games[0] ? (
        <Card
          tint="ink"
          onPress={() => router.push(`/game/${d.active_games[0].id}`)}
          a11y={t('today.resume_game', { mode: modeName(d.active_games[0].mode) })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}
        >
          <Eyes expression="side" width={64} color={C.cream} />
          <View style={{ flex: 1 }}>
            <Txt v="title" color={C.cream}>
              {t('today.resume_game', { mode: modeName(d.active_games[0].mode) })}
            </Txt>
            <Txt v="small" color={C.cream}>
              {t('games.resume_sub', { n: d.active_games[0].current + 1, of: d.active_games[0].length })}
            </Txt>
          </View>
          <Icon name="arrow" color={C.cream} />
        </Card>
      ) : null}

      {d.question && !solo ? <QuestionCard d={d} /> : null}
      {!solo ? <SeasonBanner /> : null}

      <View style={{ gap: S.s }}>
        <Shortcut icon="leaf" label={t('feat.garden')} sub={t('today.garden_sub')} onPress={() => router.push('/us/garden')} />
        {!solo ? <Shortcut icon="fork" label={t('eat.where')} sub={t('today.eat_sub')} onPress={() => router.push('/eat')} /> : null}
        <Shortcut icon="dice" label={t('today.shortcut.date')} sub={d.limits ? `${d.limits.date_draws_left}/3` : undefined} onPress={() => router.push('/us/dates')} />
        {!solo && d.challenge ? <Shortcut icon="star" label={t('today.shortcut.challenge')} sub={d.challenge.card.q} onPress={() => router.push('/daily/challenge')} done={d.challenge.state !== 'open'} /> : null}
        {!solo ? <Shortcut icon="games" label={t('today.shortcut.quick')} sub={t('games.quick_sub')} onPress={() => router.push('/games/setup/quick')} /> : null}
        <Shortcut
          icon="calendar"
          label={d.next_event ? (d.next_event.kind === 'anniversary' ? t('today.anniversary') : d.next_event.title) : t('today.no_event')}
          sub={d.next_event ? `${fmtDate(d.next_event.date)} · ${d.next_event.in_days === 0 ? t('today.event_today') : t('today.event_in', { n: d.next_event.in_days })}` : undefined}
          onPress={() => router.push('/us/calendar')}
        />
        {!solo ? <Shortcut icon="flame" label={t('today.shortcut.streak')} sub={t('today.streak_days', { n: d.streak.current })} onPress={() => router.push('/us/stats')} /> : null}
        {!solo ? <Shortcut icon="touch" label={t('react.love_touch')} onPress={() => router.push('/love-touch')} /> : null}
      </View>
    </>
  );
}

function MoodHalf({ who, name, mood, onPress, mine }: { who: string; name: string; mood: Mood | null; onPress?: () => void; mine?: boolean }) {
  const ex = mood?.active ? (MOOD_EYES[mood.expression] ?? MOOD_EYES.calm) : { ex: 'open' as const };
  const label = mood ? t(`mood.${mood.expression}` as 'mood.joy') : t('today.mood_none');
  return (
    <Pressable
      testID={mine ? 'mood-mine' : 'mood-partner'}
      accessibilityRole={onPress ? 'button' : 'summary'}
      accessibilityLabel={`${name}: ${mood?.active ? label : t('today.mood_none')}${mood?.message ? ', ' + mood.message : ''}`}
      onPress={onPress}
      style={{ flex: 1, padding: S.m, gap: 4 }}
    >
      <Eyes expression={ex.ex} heart={'heart' in ex ? ex.heart : undefined} rays={'rays' in ex ? ex.rays : undefined} width={120} seed={mine ? 5 : 9} style={{ alignSelf: 'center', marginBottom: S.s }} />
      <Txt v="small" color={C.muted}>
        {who}
      </Txt>
      <Txt v="h3" numberOfLines={2}>
        {mood?.active ? label : t('today.mood_none')}
      </Txt>
      {mood?.active && mood.message ? (
        <Txt v="small" numberOfLines={2}>
          „{mood.message}”
        </Txt>
      ) : null}
      {mine ? (
        <Txt v="label" style={{ textDecorationLine: 'underline', marginTop: 2 }}>
          {mood?.active ? t('today.mood_change') : t('today.mood_set')}
        </Txt>
      ) : (
        <Txt v="small" color={C.muted}>
          {mood ? (mood.active ? ago(mood.set_at) : t('today.mood_stale', { ago: ago(mood.set_at) })) : ''}
        </Txt>
      )}
    </Pressable>
  );
}

function MoodCard({ d }: { d: Today }) {
  return (
    <View style={{ backgroundColor: C.powder, borderRadius: R.card, flexDirection: 'row', overflow: 'hidden' }}>
      <MoodHalf who={partnerName(d.couple)} name={partnerName(d.couple)} mood={d.moods.partner} />
      <View style={{ width: 1.5, backgroundColor: 'rgba(20,20,20,0.12)', marginVertical: S.m }} />
      <MoodHalf who={t('common.you')} name={t('common.you')} mood={d.moods.me} onPress={() => router.push('/mood')} mine />
    </View>
  );
}

/** Myślę o Tobie: jedno dotknięcie serca. Nadawca nigdy nie dowiaduje się o braku odpowiedzi. */
function ThoughtCard() {
  const q = useQuery<ThoughtState>('/thought', { pollMs: 30000 });
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const d = q.data;
  const go = async () => {
    if (busy) return;
    setBusy(true);
    setClosed(true);
    try {
      const r = await sendThought();
      if (r.state === 'matched' && r.match) presentThoughtMatch(r.match);
      else if (r.state === 'waiting') toast(t('thought.sent'));
    } catch (e) {
      toast(errText(e as never));
    } finally {
      setBusy(false);
      setTimeout(() => setClosed(false), 900);
    }
  };
  const name = d?.partner?.name ?? '';
  return (
    <View style={{ backgroundColor: C.white, borderRadius: R.card, padding: S.m, flexDirection: 'row', alignItems: 'center', gap: S.m }}>
      <ThoughtHeart
        size={88}
        style={d?.style ?? 'classic'}
        expression={closed ? 'closed' : d?.state === 'waiting' ? 'sleepy' : 'open'}
        pulsing={d?.state === 'waiting'}
        onPress={go}
        disabled={busy}
        label={t('thought.tap_a11y', { name })}
        testID="today-thought"
      />
      <Pressable style={{ flex: 1, gap: 2, minHeight: 64, justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={t('thought.title')} onPress={() => router.push('/thought')}>
        <Txt v="title">{t('thought.title')}</Txt>
        <Txt v="small" color={C.muted} numberOfLines={2}>
          {d?.state === 'waiting' ? t('thought.waiting') : d?.last_match ? `${tierTitle(d.last_match.tier)} · ${ago(d.last_match.at)}` : t('thought.today_sub', { name })}
        </Txt>
      </Pressable>
      <Icon name="chevron" size={20} />
    </View>
  );
}

function KissButton() {
  const [sent, setSent] = useState(false);
  const send = async () => {
    setSent(true);
    try {
      await post('/reactions', { kind: 'kiss', idem: uuid() });
      toast(t('today.kiss_sent'));
    } catch (e) {
      toast(errText(e as never));
    } finally {
      setTimeout(() => setSent(false), 1500);
    }
  };
  return (
    <View style={{ flexDirection: 'row', gap: S.s }}>
      <Btn style={{ flex: 1 }} kind="outline" icon="kiss" label={sent ? t('today.kiss_sent') : t('today.send_kiss')} onPress={send} testID="send-kiss" />
      <IconBtn name="plus" label={t('react.title')} bg={C.white} onPress={() => router.push('/react')} style={{ width: 56, height: 56, borderRadius: 28 }} />
    </View>
  );
}

function QuestionCard({ d }: { d: Today }) {
  const q = d.question!;
  const pn = partnerName(d.couple);
  const a = useAccent();
  return (
    <Card tint={a.tint} style={{ gap: S.m, overflow: 'hidden' }} onPress={() => router.push('/daily/question')} a11y={`${t('today.question_kicker')}: ${q.card.q}`}>
      <Txt v="kicker" color={a.onTint}>
        {t('today.question_kicker')}
      </Txt>
      <Txt v="h2" color={a.onTint} style={{ maxWidth: '80%' }}>
        {q.card.q}
      </Txt>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        {q.state === 'open' ? (
          <View style={{ backgroundColor: a.tint === 'ink' ? C.cream : C.ink, borderRadius: R.pill, paddingHorizontal: S.l, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: S.s }}>
            <Txt v="title" color={a.tint === 'ink' ? C.ink : C.cream} style={{ fontFamily: F.heavy }}>
              {t('today.answer')}
            </Txt>
            <Icon name="arrow" size={18} color={a.tint === 'ink' ? C.ink : C.cream} />
          </View>
        ) : (
          <Txt v="label" color={a.onTint} style={{ fontFamily: F.bodySemi, flex: 1 }}>
            {q.state === 'waiting' ? t('today.waiting', { name: pn }) : t('today.reveal')}
          </Txt>
        )}
        <Eyes expression={q.state === 'reveal' ? 'excited' : q.partner_answered ? 'side' : 'open'} width={96} seed={4} color={a.onTint} />
      </View>
    </Card>
  );
}

/** Baner trwającego wydarzenia sezonowego: motyw do odebrania za darmo (tylko wizualny). */
function SeasonBanner() {
  const q = useQuery<{ active: { id: string; ends: string; claimed: boolean }[] }>('/seasons');
  const ev = q.data?.active[0];
  if (!ev) return null;
  return (
    <Card tint="powder" style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }} onPress={() => router.push('/settings/theme')} a11y={t(`season.${ev.id}` as Key)}>
      <Icon name="sparkle" color={C.tomato} />
      <View style={{ flex: 1 }}>
        <Txt v="title">{t(`season.${ev.id}` as Key)}</Txt>
        <Txt v="small">{ev.claimed ? t('season.claimed') : t('season.claim_hint', { date: fmtDate(ev.ends, { day: 'numeric', month: 'long' }) })}</Txt>
      </View>
      <Icon name="chevron" />
    </Card>
  );
}

function Shortcut({ icon, label, sub, onPress, done }: { icon: IconName; label: string; sub?: string; onPress: () => void; done?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.m, backgroundColor: C.white, borderRadius: 20, padding: S.m, minHeight: 64, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: done ? C.butter : C.cream, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={done ? 'check' : icon} size={22} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="title" numberOfLines={1}>
          {label}
        </Txt>
        {sub ? (
          <Txt v="small" color={C.muted} numberOfLines={1}>
            {sub}
          </Txt>
        ) : null}
      </View>
      <Icon name="arrow" size={20} />
    </Pressable>
  );
}
