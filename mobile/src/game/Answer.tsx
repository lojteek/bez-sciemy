// Ekran odpowiadania (wzór 02, środkowy): pełny kolor, pytanie, oczy, opcje w białych wierszach.
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, useWindowDimensions, View } from 'react-native';

import { api, upload } from '@/api/client';
import { serverNow } from '@/api/live';
import { t } from '@/i18n';
import type { Couple } from '@/state/session';
import { DateField } from '@/ui/DateField';
import { Eyes } from '@/ui/Eyes';
import { Icon } from '@/ui/icons';
import { Avatar, Btn, Field, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';
import { DrawPad, StrokesView } from './DrawPad';
import { ANSWER, type Round, type Stroke } from './types';

type Submit = (a: Record<string, unknown>) => void;

export function question(r: Round): string {
  const p = r.public;
  if (p.card?.q) return p.card.q;
  if (p.custom) return p.custom;
  if (p.q === 'when' || p.q === 'guessdate') return `${t('play.date_guess')} — ${p.title ?? ''}`;
  if (p.q === 'where') return `${p.title ?? ''}?`;
  return '';
}

export function OptionRow({ label, on, onPress, left, testID }: { label: string; on: boolean; onPress: () => void; left?: React.ReactNode; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: 64, borderRadius: R.input + 4, backgroundColor: C.white, paddingHorizontal: S.m, flexDirection: 'row', alignItems: 'center', gap: S.m, borderWidth: 3, borderColor: on ? C.ink : 'transparent', opacity: pressed ? 0.9 : 1 })}
    >
      {left}
      <Txt v="title" style={{ flex: 1 }}>
        {label}
      </Txt>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
        {on ? <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: C.ink }} /> : null}
      </View>
    </Pressable>
  );
}

function Choices({ options, value, onPick, prefix }: { options: string[]; value: number | null; onPick: (i: number) => void; prefix?: string }) {
  return (
    <View style={{ gap: S.s }} accessibilityRole="radiogroup">
      {options.map((o, i) => (
        <OptionRow key={i} testID={`${prefix ?? 'opt'}-${i}`} label={o} on={value === i} onPress={() => onPick(i)} />
      ))}
    </View>
  );
}

export function AnswerBody({ r, couple, myId, submit, busy, sid, act }: { r: Round; couple: Couple; myId: string; submit: Submit; busy: boolean; sid: string; act: (a: string, d?: Record<string, unknown>) => void }) {
  const kind = ANSWER[r.m] ?? 'choice';
  const pn = couple.partner?.name ?? '';
  const opts = r.public.options ?? r.public.card?.o ?? [];
  const [pick, setPick] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [text2, setText2] = useState('');
  const confirm = (a: Record<string, unknown>) => submit(a);

  switch (kind) {
    case 'person': {
      const people = [couple.me, couple.partner!].filter(Boolean);
      return (
        <View style={{ gap: S.s }} accessibilityRole="radiogroup">
          {people.map((p) => (
            <OptionRow key={p.id} testID={p.id === myId ? 'pick-me' : 'pick-partner'} label={p.id === myId ? `${p.name} (${t('common.you')})` : p.name} on={false} onPress={() => confirm({ pick: p.id })} left={<Avatar name={p.name} photo={p.photo} size={40} tint={p.id === myId ? C.butter : C.lavender} />} />
          ))}
        </View>
      );
    }
    case 'choice':
      return <Choices options={r.public.q === 'when' ? opts.map((d) => new Date(d + 'T12:00:00').toLocaleDateString()) : opts} value={pick} onPick={(i) => confirm({ pick: i })} />;
    case 'flag':
      return (
        <View style={{ gap: S.s }}>
          {(['green', 'beige', 'red'] as const).map((f) => (
            <OptionRow key={f} testID={'flag-' + f} label={t(`play.${f}`)} on={false} onPress={() => confirm({ pick: f })} left={<Icon name="flag" color={f === 'red' ? C.tomatoDark : f === 'green' ? C.online : C.dim} />} />
          ))}
        </View>
      );
    case 'text':
      return (
        <View style={{ gap: S.m }}>
          {r.m === 'telepathy' ? <Countdown deadline={r.deadline} /> : null}
          <Field testID="text-answer" value={text} onChangeText={setText} placeholder={t('play.write')} multiline={r.m !== 'telepathy'} maxLength={r.m === 'telepathy' ? 80 : 600} autoFocus={r.m === 'telepathy'} onSubmitEditing={() => text.trim() && confirm({ text })} />
          <Btn label={t('play.submit')} busy={busy} disabled={!text.trim()} onPress={() => confirm({ text })} testID="submit" />
        </View>
      );
    case 'own_guess':
      if (opts.length) {
        return (
          <View style={{ gap: S.m }}>
            <Txt v="kicker">{t('play.your_answer')}</Txt>
            <Choices prefix="own" options={opts} value={pick} onPick={setPick} />
            <Txt v="kicker">{t('play.what_partner', { name: pn })}</Txt>
            <Choices prefix="guess" options={opts} value={guess} onPick={setGuess} />
            <Btn label={t('play.submit')} busy={busy} disabled={pick === null || guess === null} onPress={() => confirm({ own: pick, guess })} testID="submit" />
          </View>
        );
      }
      return (
        <View style={{ gap: S.m }}>
          <Field label={t('play.your_answer')} value={text} onChangeText={setText} maxLength={200} />
          <Field label={t('play.your_guess', { name: pn })} value={text2} onChangeText={setText2} maxLength={200} />
          <Btn label={t('play.submit')} busy={busy} disabled={!text.trim() || !text2.trim()} onPress={() => confirm({ own: text, guess: text2 })} testID="submit" />
        </View>
      );
    case 'rank':
      return <Ranker options={opts} onSubmit={(order) => confirm({ order })} busy={busy} />;
    case 'like':
      return <SwipeCard r={r} onAnswer={(like) => confirm({ like })} />;
    case 'desire':
      return (
        <View style={{ gap: S.s }}>
          <Txt v="small">{t('play.desire_note')}</Txt>
          {(['yes', 'maybe', 'no'] as const).map((c) => (
            <OptionRow key={c} testID={'desire-' + c} label={t(`play.desire_${c}`)} on={false} onPress={() => confirm({ choice: c })} />
          ))}
        </View>
      );
    case 'bid':
      return <Bid onSubmit={(bid) => confirm({ bid })} busy={busy} />;
    case 'date':
      return <DateGuess onSubmit={(date) => confirm({ date })} busy={busy} />;
    case 'reflex':
      return <Reflex r={r} onAnswer={confirm} />;
    case 'draw':
    case 'twotruths':
    case 'photo':
      return <Asym r={r} myId={myId} pn={pn} submit={confirm} busy={busy} sid={sid} act={act} />;
    default:
      return null;
  }
}

function Countdown({ deadline }: { deadline: string | null }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!deadline) return;
    const end = new Date(deadline).getTime();
    const tick = () => setLeft(Math.max(0, Math.ceil((end - serverNow()) / 1000)));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [deadline]);
  if (!deadline) return null;
  return (
    <Txt v="h1" center accessibilityLiveRegion="polite" accessibilityLabel={`${left} s`}>
      {left}
    </Txt>
  );
}
export { Countdown };

function Ranker({ options, onSubmit, busy }: { options: string[]; onSubmit: (o: number[]) => void; busy: boolean }) {
  const [order, setOrder] = useState(options.map((_, i) => i));
  const move = (pos: number, d: number) => {
    const n = [...order];
    const to = pos + d;
    if (to < 0 || to >= n.length) return;
    [n[pos], n[to]] = [n[to], n[pos]];
    tap();
    setOrder(n);
  };
  return (
    <View style={{ gap: S.s }}>
      <Txt v="small">{t('play.rank_hint')}</Txt>
      {order.map((oi, pos) => (
        <View
          key={oi}
          accessible
          accessibilityLabel={`${pos + 1}. ${options[oi]}`}
          accessibilityActions={[{ name: 'increment', label: '↑' }, { name: 'decrement', label: '↓' }]}
          onAccessibilityAction={(e) => move(pos, e.nativeEvent.actionName === 'increment' ? -1 : 1)}
          style={{ minHeight: 60, backgroundColor: C.white, borderRadius: R.input, flexDirection: 'row', alignItems: 'center', paddingLeft: S.m, gap: S.s }}
        >
          <Txt v="h3" style={{ width: 28 }}>
            {pos + 1}
          </Txt>
          <Txt v="title" style={{ flex: 1 }}>
            {options[oi]}
          </Txt>
          <Pressable accessibilityLabel="↑" onPress={() => move(pos, -1)} style={{ width: 44, height: 56, alignItems: 'center', justifyContent: 'center', opacity: pos === 0 ? 0.25 : 1 }}>
            <Icon name="chevron" size={22} color={C.ink} stroke={2.5} />
          </Pressable>
          <Pressable accessibilityLabel="↓" onPress={() => move(pos, 1)} style={{ width: 44, height: 56, alignItems: 'center', justifyContent: 'center', opacity: pos === order.length - 1 ? 0.25 : 1, transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" size={22} color={C.ink} stroke={2.5} />
          </Pressable>
        </View>
      ))}
      <Btn label={t('play.submit')} busy={busy} onPress={() => onSubmit(order)} testID="submit" />
    </View>
  );
}

function SwipeCard({ r, onAnswer }: { r: Round; onAnswer: (like: boolean) => void }) {
  const [x] = useState(() => new Animated.Value(0));
  const cb = useRef(onAnswer);
  useEffect(() => {
    cb.current = onAnswer;
  });
  // Handlery gestów wywoływane są wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > 110) {
          Animated.timing(x, { toValue: Math.sign(g.dx) * 500, duration: 160, useNativeDriver: false }).start(() => cb.current(g.dx > 0));
        } else Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
      },
    }),
  );
  const label = r.public.card?.q ?? r.public.custom ?? '';
  const rot = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-12deg', '0deg', '12deg'] });
  return (
    <View style={{ gap: S.l, alignItems: 'center' }}>
      <Animated.View {...pan.panHandlers} accessible accessibilityLabel={label} style={{ width: '100%', aspectRatio: 0.85, backgroundColor: C.white, borderRadius: R.card, alignItems: 'center', justifyContent: 'center', padding: S.l, gap: S.l, transform: [{ translateX: x }, { rotate: rot }] }}>
        <Eyes expression="love" width={160} />
        <Txt v="h1" center>
          {label}
        </Txt>
      </Animated.View>
      <View style={{ flexDirection: 'row', gap: S.xl }}>
        <Pressable testID="swipe-no" accessibilityRole="button" accessibilityLabel={t('play.dislike')} onPress={() => onAnswer(false)} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={30} color={C.cream} stroke={3} />
        </Pressable>
        <Pressable testID="swipe-yes" accessibilityRole="button" accessibilityLabel={t('play.like')} onPress={() => onAnswer(true)} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.tomato, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.white }}>
          <Icon name="heartFill" size={30} color={C.white} />
        </Pressable>
      </View>
    </View>
  );
}

function Bid({ onSubmit, busy }: { onSubmit: (b: number) => void; busy: boolean }) {
  const [v, setV] = useState(5);
  const step = (d: number) => {
    tap();
    setV((x) => Math.max(0, Math.min(999, x + d)));
  };
  return (
    <View style={{ gap: S.m, alignItems: 'center' }}>
      <Txt v="kicker">{t('play.bid')}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.l }} accessible accessibilityRole="adjustable" accessibilityValue={{ now: v, min: 0, max: 999 }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        <Btn small kind="white" label="−" onPress={() => step(-1)} />
        <Txt style={{ fontFamily: F.display, fontSize: 72, lineHeight: 80 }}>{v}</Txt>
        <Btn small kind="white" label="+" onPress={() => step(1)} />
      </View>
      <Btn style={{ alignSelf: 'stretch' }} label={t('play.submit')} busy={busy} onPress={() => onSubmit(v)} testID="submit" />
    </View>
  );
}

function DateGuess({ onSubmit, busy }: { onSubmit: (d: string) => void; busy: boolean }) {
  const [iso, setIso] = useState<string | null>(null);
  return (
    <View style={{ gap: S.m }}>
      <DateField value={null} onChange={setIso} />
      <Btn label={t('play.submit')} busy={busy} disabled={!iso} onPress={() => iso && onSubmit(iso)} testID="submit" />
    </View>
  );
}

/** Refleks: sygnał po losowym czasie od startu rundy (czas serwera), pomiar lokalny w ms. */
function Reflex({ r, onAnswer }: { r: Round; onAnswer: Submit }) {
  const [phase, setPhase] = useState<'wait' | 'go' | 'done'>('wait');
  const goAt = useRef(0);
  useEffect(() => {
    const start = r.deadline ? new Date(r.deadline).getTime() - 12000 : serverNow();
    const at = start + (r.public.signal_ms ?? 2500);
    const delay = Math.max(300, at - serverNow());
    const id = setTimeout(() => {
      goAt.current = Date.now();
      setPhase('go');
    }, delay);
    return () => clearTimeout(id);
  }, [r.deadline, r.public.signal_ms]);
  const hit = () => {
    if (phase === 'done') return;
    if (phase === 'wait') {
      setPhase('done');
      return onAnswer({ falstart: true });
    }
    setPhase('done');
    onAnswer({ ms: Math.round(Date.now() - goAt.current) });
  };
  return (
    <Pressable testID="reflex-pad" accessibilityRole="button" accessibilityLabel={phase === 'go' ? t('play.reflex_go') : t('play.reflex_wait')} onPressIn={hit} style={{ height: 280, borderRadius: R.card, backgroundColor: phase === 'go' ? C.ink : C.white, alignItems: 'center', justifyContent: 'center', gap: S.m }}>
      <Eyes expression={phase === 'go' ? 'wide' : 'side'} rays={phase === 'go'} width={150} color={phase === 'go' ? C.cream : C.ink} blink={false} />
      <Txt v="h2" color={phase === 'go' ? C.cream : C.ink}>
        {phase === 'go' ? t('play.reflex_go') : t('play.reflex_wait')}
      </Txt>
    </Pressable>
  );
}

function Asym({ r, myId, pn, submit, busy, sid, act }: { r: Round; myId: string; pn: string; submit: Submit; busy: boolean; sid: string; act: (a: string, d?: Record<string, unknown>) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - 2 * S.page, 420);
  const role = r.public.roles?.[myId];
  const kind = ANSWER[r.m];
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [st, setSt] = useState(['', '', '']);
  const [lie, setLie] = useState<number | null>(null);
  const [g, setG] = useState('');
  const [photo, setPhoto] = useState<{ id: string; uri: string } | null>(null);

  if (role === 'author') {
    if (r.mine) return <Txt>{t('play.waiting', { name: pn })}</Txt>;
    if (kind === 'draw')
      return (
        <View style={{ gap: S.m, alignItems: 'center' }}>
          <Txt v="h3" testID="draw-word">
            {t('play.draw_word', { word: r.private.word ?? '' })}
          </Txt>
          <DrawPad size={size} strokes={strokes} onChange={setStrokes} label={t('play.draw_word', { word: '' })} />
          <View style={{ flexDirection: 'row', gap: S.s, alignSelf: 'stretch' }}>
            <Btn small kind="white" icon="undo" label={t('common.undo')} onPress={() => setStrokes(strokes.slice(0, -1))} disabled={!strokes.length} />
            <Btn style={{ flex: 1 }} label={t('play.draw_send')} busy={busy} disabled={!strokes.length} onPress={() => submit({ strokes })} testID="submit" />
          </View>
        </View>
      );
    if (kind === 'twotruths')
      return (
        <View style={{ gap: S.s }}>
          <Txt v="title">{t('play.two_write')}</Txt>
          {st.map((v, i) => (
            <View key={i} style={{ gap: 4 }}>
              <Field value={v} onChangeText={(x) => setSt(st.map((y, j) => (j === i ? x : y)))} maxLength={140} placeholder={`${i + 1}.`} />
              <OptionRow label={t('play.two_lie')} on={lie === i} onPress={() => setLie(i)} />
            </View>
          ))}
          <Btn label={t('play.submit')} busy={busy} disabled={st.some((x) => !x.trim()) || lie === null} onPress={() => submit({ statements: st, lie })} testID="submit" />
        </View>
      );
    // zdjęcie
    return <PhotoAuthor photo={photo} setPhoto={setPhoto} g={g} setG={setG} busy={busy} submit={submit} />;
  }
  // zgadujący
  if (r.public.stage !== 'guess') return <Txt>{kind === 'draw' ? t('play.draw_wait', { name: pn }) : t('play.waiting', { name: pn })}</Txt>;
  if (kind === 'twotruths')
    return (
      <View style={{ gap: S.s }}>
        <Txt v="title">{t('play.two_pick')}</Txt>
        <Choices options={r.public.shown?.statements ?? []} value={null} onPick={(i) => submit({ pick: i })} />
      </View>
    );
  return (
    <View style={{ gap: S.m, alignItems: 'center' }}>
      {kind === 'draw' ? <StrokesView strokes={r.public.shown?.strokes ?? []} size={size} /> : <GuessPhoto r={r} size={size} sid={sid} onMore={() => act('more')} />}
      <View style={{ alignSelf: 'stretch', gap: S.s }}>
        <Field testID="guess-input" value={g} onChangeText={setG} placeholder={t('play.guess')} maxLength={80} />
        <Btn label={t('play.submit')} busy={busy} disabled={!g.trim()} onPress={() => submit({ guess: g })} testID="submit" />
      </View>
    </View>
  );
}

function PhotoAuthor({ photo, setPhoto, g, setG, busy, submit }: { photo: { id: string; uri: string } | null; setPhoto: (p: { id: string; uri: string }) => void; g: string; setG: (s: string) => void; busy: boolean; submit: Submit }) {
  const pick = async () => {
    const IP = await import('expo-image-picker');
    const perm = await IP.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const r = await IP.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, exif: false });
    if (r.canceled) return;
    const m = await upload(r.assets[0].uri, 'photo');
    setPhoto({ id: m.id, uri: r.assets[0].uri });
  };
  return (
    <View style={{ gap: S.m }}>
      <Txt v="title">{t('play.photo_pick')}</Txt>
      {photo ? <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: 20 }} /> : null}
      <Btn kind="white" icon="photo" label={t('ob.photo.pick')} onPress={pick} />
      <Field value={g} onChangeText={setG} placeholder={t('play.guess')} maxLength={80} />
      <Btn label={t('play.submit')} busy={busy} disabled={!photo || !g.trim()} onPress={() => photo && submit({ media_id: photo.id, answer: g })} testID="submit" />
    </View>
  );
}

function GuessPhoto({ r, size, sid, onMore }: { r: Round; size: number; sid: string; onMore: () => void }) {
  const [uri, setUri] = useState<string | null>(null);
  const level = r.public.level ?? 1;
  useEffect(() => {
    let alive = true;
    // maska kafelków generowana po stronie serwera — klient nie dostaje pełnego zdjęcia przed odkryciem
    void api<{ data: string }>(`/games/${sid}/photo/${r.idx}?fmt=data`)
      .then((x) => alive && setUri(x.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sid, r.idx, level]);
  return (
    <View style={{ gap: S.s, alignItems: 'center' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: 20 }} accessibilityLabel={`${level}/16`} /> : <View style={{ width: size, height: size, borderRadius: 20, backgroundColor: C.white }} />}
      {level < 16 ? <Btn small kind="white" icon="eye" label={t('play.photo_more')} onPress={onMore} /> : null}
    </View>
  );
}
