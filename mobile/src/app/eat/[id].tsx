import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { ApiError, get, post } from '@/api/client';
import { useLive } from '@/api/live';
import { invalidate, setData, useQuery } from '@/api/query';
import { call, cuisineName, km, navigate, openMaps, priceLabel, ratingLabel, site, type Card as Place, type Match, type Session } from '@/features/eat';
import { t, type Key } from '@/i18n';
import { EatMatchBurst } from '@/ui/EatMatchOverlay';
import { Eyes } from '@/ui/Eyes';
import { Icon, type IconName } from '@/ui/icons';
import { Btn, Card, errText, Header, Loading, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Choice = 'yes' | 'no' | 'super';
const haptic = (kind: 'light' | 'success') => {
  if (Platform.OS === 'web') return;
  void (kind === 'light' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)).catch(() => {});
};

/** Adresy zdjęć z backendu (klucz dostawcy nigdy nie trafia do aplikacji). Pamięć podręczna na czas działania aplikacji. */
const photoCache = new Map<string, string>();
function usePhoto(sid: string, ref?: string, w = 800) {
  const k = ref ? `${ref}:${w}` : '';
  const [, bump] = useState(0);
  useEffect(() => {
    if (!ref || photoCache.has(k)) return;
    let live = true;
    get<{ url: string }>(`/eat/sessions/${sid}/photo?ref=${encodeURIComponent(ref)}&w=${w}`)
      .then((r) => {
        photoCache.set(k, r.url);
        if (live) bump((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sid, ref, k, w]);
  return k ? (photoCache.get(k) ?? null) : null;
}

export default function EatSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery<Session>(`/eat/sessions/${id}`);
  const [match, setMatch] = useState<Match | null>(null);
  const seen = useRef(new Set<string>());
  const show = useCallback((m: Match) => {
    if (seen.current.has(m.place.id)) return;
    seen.current.add(m.place.id);
    haptic('success');
    setMatch(m);
  }, []);
  useLive((e) => {
    if (e.type !== 'eat' || e.data?.session_id !== id) return;
    invalidate(`/eat/sessions/${id}`);
    if (e.data?.what === 'match' && e.data.match) show(e.data.match as Match);
  });
  const accepted = useRef(false);
  useEffect(() => {
    const s = q.data;
    if (s && s.status === 'invited' && !s.mine && !accepted.current) {
      accepted.current = true;
      post<Session>(`/eat/sessions/${id}/accept`)
        .then((r) => setData(`/eat/sessions/${id}`, () => r))
        .catch(() => {});
    }
  }, [q.data, id]);
  return (
    <Screen header={<Header title={t('eat.where')} />} scroll={!(q.data && !q.data.my_done && ['invited', 'active'].includes(q.data.status) && !match)}>
      <QueryView q={q}>
        {(s) =>
          match ? (
            <MatchView s={s} m={match} onClose={() => setMatch(null)} />
          ) : !s.my_done && (s.status === 'active' || s.status === 'invited') ? (
            <Deck s={s} onMatch={show} />
          ) : (
            <Results s={s} onOpen={(m) => setMatch(m)} />
          )
        }
      </QueryView>
    </Screen>
  );
}

function Deck({ s, onMatch }: { s: Session; onMatch: (m: Match) => void }) {
  const dq = useQuery<{ cards: Place[]; left: number; attribution: string }>(`/eat/sessions/${s.id}/deck`);
  const [gone, setGone] = useState<string[]>([]);
  const [last, setLast] = useState<string | null>(null);
  const [details, setDetails] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const cards = (dq.data?.cards ?? []).filter((c) => !gone.includes(c.id));
  const top = cards[0];
  const { width } = useWindowDimensions();
  const W = Math.min(width, 520) - S.page * 2;
  const [pan] = useState(() => new Animated.ValueXY());
  const native = Platform.OS !== 'web';

  useEffect(() => {
    if (dq.data && cards.length < 3 && dq.data.left > cards.length) invalidate(`/eat/sessions/${s.id}/deck`);
  }, [cards.length, dq.data, s.id]);

  const vote = async (choice: Choice) => {
    if (!top || busy) return;
    setBusy(true);
    const pid = top.id;
    haptic('light');
    const to = choice === 'yes' ? { x: W * 1.4, y: 0 } : choice === 'no' ? { x: -W * 1.4, y: 0 } : { x: 0, y: -W * 1.6 };
    Animated.timing(pan, { toValue: to, duration: 220, useNativeDriver: native }).start(() => {
      setGone((g) => [...g, pid]);
      pan.setValue({ x: 0, y: 0 });
    });
    try {
      const r = await post<{ match: Match | null }>(`/eat/sessions/${s.id}/vote`, { place_id: pid, choice });
      setLast(pid);
      if (r.match) onMatch(r.match);
      if (cards.length <= 1) invalidate([`/eat/sessions/${s.id}`, `/eat/sessions/${s.id}/deck`]);
    } catch (e) {
      setGone((g) => g.filter((x) => x !== pid));
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const undo = async () => {
    if (!last) return;
    try {
      await post(`/eat/sessions/${s.id}/undo`);
      setGone((g) => g.filter((x) => x !== last));
      setLast(null);
      invalidate([`/eat/sessions/${s.id}/deck`, `/eat/sessions/${s.id}`]);
    } catch (e) {
      toast(errText(e as ApiError));
    }
  };
  const live = useRef({ vote, busy });
  useEffect(() => {
    live.current = { vote, busy };
  });
  // Handlery gestów wywoływane są wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        if (g.dx > 110) void live.current.vote('yes');
        else if (g.dx < -110) void live.current.vote('no');
        else if (g.dy < -120) void live.current.vote('super');
        else Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: native }).start();
      },
    }),
  );
  if (!dq.data) return <Loading />;
  if (!top)
    return (
      <View style={{ alignItems: 'center', gap: S.m, padding: S.l }}>
        <Eyes expression="sleepy" width={110} />
        <Txt center>{t('eat.deck_done')}</Txt>
        <Btn label={t('eat.see_results')} onPress={() => invalidate(`/eat/sessions/${s.id}`)} />
      </View>
    );
  const rot = pan.x.interpolate({ inputRange: [-W, 0, W], outputRange: ['-12deg', '0deg', '12deg'] });
  const yesO = pan.x.interpolate({ inputRange: [0, 100], outputRange: [0, 1], extrapolate: 'clamp' });
  const noO = pan.x.interpolate({ inputRange: [-100, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const supO = pan.y.interpolate({ inputRange: [-120, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <View style={{ flex: 1, gap: S.m }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt v="small" color={C.muted}>
          {t('eat.progress', { n: s.my_count + gone.length, of: Math.max(s.total, s.my_count + gone.length + cards.length) })}
        </Txt>
        {s.demo ? <Txt v="small">{t('eat.demo_badge')}</Txt> : null}
      </View>
      <View style={{ flex: 1, minHeight: W * 1.15 }}>
        {cards[1] ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 8, transform: [{ scale: 0.96 }] }}>
            <PlaceCard key={cards[1].id} sid={s.id} c={cards[1]} W={W} />
          </View>
        ) : null}
        <Animated.View {...responder.panHandlers} style={{ transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate: rot }] }} testID="eat-card-top">
          <PlaceCard key={top.id} sid={s.id} c={top} W={W} onDetails={() => setDetails(top)} />
          <Stamp label={t('eat.yes')} color="#3E8E5A" opacity={yesO} side="left" />
          <Stamp label={t('eat.no')} color={C.tomato} opacity={noO} side="right" />
          <Stamp label={t('eat.super')} color="#C9A227" opacity={supO} side="center" />
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: S.m }}>
        <Round icon="x" label={t('eat.no')} onPress={() => vote('no')} testID="eat-no" />
        <Round icon="undo" label={t('common.undo')} onPress={undo} small disabled={!last} />
        <Round icon="star" label={t('eat.super')} onPress={() => vote('super')} small testID="eat-super" />
        <Round icon="heart" label={t('eat.yes')} onPress={() => vote('yes')} tint={C.tomato} testID="eat-yes" />
      </View>
      <Txt v="small" color={C.muted} center>
        {t('eat.gestures')}
      </Txt>
      {details ? <Details sid={s.id} c={details} onClose={() => setDetails(null)} /> : null}
      {dq.data.attribution ? (
        <Txt v="small" color={C.muted} center>
          {dq.data.attribution}
        </Txt>
      ) : null}
    </View>
  );
}

function Stamp({ label, color, opacity, side }: { label: string; color: string; opacity: Animated.AnimatedInterpolation<number>; side: 'left' | 'right' | 'center' }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 24,
        ...(side === 'left' ? { left: 20 } : side === 'right' ? { right: 20 } : { alignSelf: 'center' }),
        opacity,
        borderWidth: 4,
        borderColor: color,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 4,
        transform: [{ rotate: side === 'left' ? '-12deg' : side === 'right' ? '12deg' : '0deg' }],
        backgroundColor: 'rgba(255,255,255,0.85)',
      }}
    >
      <Txt v="h3" color={color}>
        {label}
      </Txt>
    </Animated.View>
  );
}

function Round({ icon, label, onPress, small, tint, disabled, testID }: { icon: IconName; label: string; onPress: () => void; small?: boolean; tint?: string; disabled?: boolean; testID?: string }) {
  const d = small ? 52 : 68;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: d,
        height: d,
        borderRadius: d / 2,
        backgroundColor: tint ?? C.white,
        borderWidth: 2.5,
        borderColor: C.ink,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.8 : 1,
      })}
    >
      <Icon name={icon} size={small ? 22 : 28} color={tint ? C.cream : C.ink} />
    </Pressable>
  );
}

function PlaceCard({ sid, c, W, onDetails }: { sid: string; c: Place; W: number; onDetails?: () => void }) {
  // na karcie tylko pierwsze zdjęcie — każde zdjęcie to płatne zapytanie; reszta w szczegółach lokalu
  const ph = c.photos[0];
  const url = usePhoto(sid, ph?.ref);
  const H = W * 0.78;
  return (
    <View style={{ backgroundColor: C.white, borderRadius: R.card, overflow: 'hidden', borderWidth: 2, borderColor: C.ink }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('eat.details')} onPress={onDetails} disabled={!onDetails} style={{ height: H, backgroundColor: C.butter }}>
        {url ? (
          <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.s }}>
            <Icon name="fork" size={44} />
            <Txt v="small">{c.photos.length ? t('common.loading') : t('eat.no_photo')}</Txt>
          </View>
        )}
        {ph?.authors?.length ? (
          <View style={{ position: 'absolute', bottom: 6, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Txt v="small" color={C.white}>
              {t('eat.photo_by', { name: ph.authors.map((a) => a.name).join(', ') })}
            </Txt>
          </View>
        ) : null}
      </Pressable>
      <View style={{ padding: S.m, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
          <Txt v="h3" style={{ flex: 1 }} numberOfLines={2}>
            {c.name}
          </Txt>
          {onDetails ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('eat.details')} onPress={onDetails} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="info" size={24} />
            </Pressable>
          ) : null}
        </View>
        <Txt v="small">{[cuisineName(c.cuisine), priceLabel(c), km(c.distance_m)].filter(Boolean).join(' · ')}</Txt>
        <Txt v="small" color={C.muted}>
          {ratingLabel(c)}
          {c.open_now !== null ? ' · ' + (c.open_now ? t('eat.open') : t('eat.closed')) : ''}
        </Txt>
      </View>
    </View>
  );
}

// kolejne zdjęcia dopiero w szczegółach (płatne zapytania tylko, gdy ktoś chce je zobaczyć)
function DetailPhoto({ sid, p }: { sid: string; p: Place['photos'][number] }) {
  const url = usePhoto(sid, p.ref, 400);
  return (
    <View style={{ width: 160, height: 120, borderRadius: R.input, overflow: 'hidden', backgroundColor: C.butter }}>
      {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      {p.authors?.length ? (
        <View style={{ position: 'absolute', bottom: 4, left: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 6, paddingHorizontal: 4 }}>
          <Txt v="small" color={C.white} numberOfLines={1}>
            {t('eat.photo_by', { name: p.authors.map((a) => a.name).join(', ') })}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

function Details({ sid, c, onClose }: { sid: string; c: Place; onClose: () => void }) {
  const q = useQuery<Place>(`/eat/sessions/${sid}/places/${encodeURIComponent(c.id)}`);
  const d = q.data ?? c;
  const feats = (['reservable', 'outdoor', 'delivery', 'takeout', 'vegetarian', 'wheelchair'] as const).filter((k) => d[k]);
  return (
    <Card tint="white" style={{ gap: S.s, borderWidth: 2, borderColor: C.ink }} testID="eat-details">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt v="h3" style={{ flex: 1 }}>
          {d.name}
        </Txt>
        <Btn small kind="ghost" label={t('common.close')} onPress={onClose} />
      </View>
      {d.photos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.s }} accessibilityLabel={t('eat.photos')}>
          {d.photos.slice(1, 5).map((p) => (
            <DetailPhoto key={p.ref} sid={sid} p={p} />
          ))}
        </ScrollView>
      ) : null}
      {d.address ? <Txt>{d.address}</Txt> : null}
      <Txt v="small">{ratingLabel(d)}</Txt>
      {feats.length ? <Txt v="small">{feats.map((k) => t(`eat.f.${k}` as Key)).join(' · ')}</Txt> : null}
      {d.hours?.length ? (
        <View style={{ gap: 2 }}>
          <Txt v="label">{t('eat.hours')}</Txt>
          {d.hours.map((h) => (
            <Txt key={h} v="small">
              {h}
            </Txt>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        <Btn small kind="outline" icon="map" label={t('eat.on_map')} onPress={() => openMaps(d)} />
        {d.website ? <Btn small kind="outline" label={t('eat.menu')} onPress={() => site(d.website)} /> : null}
        {d.phone ? <Btn small kind="outline" icon="phone" label={t('eat.call')} onPress={() => call(d)} /> : null}
      </View>
      {d.attribution ? (
        <Txt v="small" color={C.muted}>
          {d.attribution}
        </Txt>
      ) : null}
    </Card>
  );
}

function MatchView({ s, m, onClose }: { s: Session; m: Match; onClose: () => void }) {
  const url = usePhoto(s.id, m.place.photos[0]?.ref);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await post<{ session: Session }>(`/eat/sessions/${s.id}/go`, { place_id: m.place.id });
      setData(`/eat/sessions/${s.id}`, () => r.session);
      invalidate(['/eat/visits', '/eat/sessions/current']);
      toast(t('eat.going'));
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    try {
      await post('/eat/saved', { session_id: s.id, place_id: m.place.id });
      invalidate('/eat/visits');
      toast(t('eat.saved'));
    } catch (e) {
      toast(errText(e as ApiError));
    }
  };
  const calendar = async () => {
    try {
      const day = new Date();
      const d = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      await post('/space/calendar', { kind: 'date', title: m.place.name, day: d, time: '19:00', note: m.place.address ?? '' });
      invalidate('/space/calendar');
      toast(t('eat.in_calendar'));
    } catch (e) {
      toast(errText(e as ApiError));
    }
  };
  const fg = m.super_both ? 'ink' : 'cream';
  return (
    <EatMatchBurst m={m} photo={url}>
      <Btn kind={fg} label={t('eat.go_here')} onPress={go} busy={busy} style={{ alignSelf: 'stretch' }} testID="eat-go" />
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Btn small kind="white" icon="nav" label={t('eat.navigate')} onPress={() => navigate(m.place)} />
        {m.place.phone ? <Btn small kind="white" icon="phone" label={t('eat.call')} onPress={() => call(m.place)} /> : null}
        {m.place.website ? <Btn small kind="white" label={t('eat.menu')} onPress={() => site(m.place.website)} /> : null}
        {m.place.reservation_url ? <Btn small kind="white" label={t('eat.reserve')} onPress={() => site(m.place.reservation_url)} /> : null}
        <Btn small kind="white" icon="calendar" label={t('eat.add_calendar')} onPress={calendar} />
        <Btn small kind="white" icon="star" label={t('eat.save_later')} onPress={save} />
      </View>
      <Btn kind="ghost" label={t('eat.keep_looking')} onPress={onClose} testID="eat-keep" />
    </EatMatchBurst>
  );
}

function Results({ s, onOpen }: { s: Session; onOpen: (m: Match) => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (path: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const r = await post<Session>(`/eat/sessions/${s.id}/${path}`, body);
      setData(`/eat/sessions/${s.id}`, () => r);
      invalidate(`/eat/sessions/${s.id}/deck`);
    } catch (e) {
      const er = e as ApiError;
      if (er.code === 'premium_required') return router.push('/premium');
      toast(errText(er));
    } finally {
      setBusy(false);
    }
  };
  const byId = Object.fromEntries(s.matches.map((m) => [m.place.id, m]));
  const winner = s.winner ? byId[s.winner] : s.final?.place_id ? byId[s.final.place_id] : s.duel?.winner ? byId[s.duel.winner] : null;
  const open = s.status === 'active' || s.status === 'invited';
  return (
    <View style={{ gap: S.m }}>
      {!s.partner_done && open ? (
        <Card tint="lavender" style={{ flexDirection: 'row', gap: S.m, alignItems: 'center' }}>
          <Eyes expression="side" width={64} />
          <View style={{ flex: 1 }}>
            <Txt v="title">{t('eat.wait_partner')}</Txt>
            <Txt v="small">{t('eat.wait_partner_sub')}</Txt>
          </View>
        </Card>
      ) : null}
      {winner ? (
        <Card tint="tomato" onPress={() => onOpen(winner)} a11y={winner.place.name} style={{ gap: 4 }}>
          <Txt v="kicker" color={C.cream}>
            {s.winner ? t('eat.chosen') : t('eat.drawn')}
          </Txt>
          <Txt v="h3" color={C.cream}>
            {winner.place.name}
          </Txt>
        </Card>
      ) : null}
      {s.duel && !s.duel.winner && byId[s.duel.a] && byId[s.duel.b] ? (
        <View style={{ gap: S.s }}>
          <Txt v="h3">{t('eat.duel')}</Txt>
          <Txt v="small" color={C.muted}>
            {s.duel.voted ? t('eat.duel_wait') : t('eat.duel_sub')}
          </Txt>
          {[s.duel.a, s.duel.b].map((pid) => (
            <Btn key={pid} kind="outline" label={byId[pid].place.name} disabled={s.duel!.voted || busy} onPress={() => act('duel', { place_id: pid })} />
          ))}
        </View>
      ) : null}
      <Txt v="h3">{s.matches.length ? t('eat.your_matches', { n: s.matches.length }) : t('eat.no_matches')}</Txt>
      {s.matches.map((m, i) => (
        <Pressable
          key={m.place.id}
          accessibilityRole="button"
          accessibilityLabel={m.place.name}
          onPress={() => onOpen(m)}
          style={{ backgroundColor: C.white, borderRadius: 20, padding: S.m, flexDirection: 'row', gap: S.m, alignItems: 'center', minHeight: 64 }}
        >
          <Txt v="h3" style={{ width: 28 }}>
            {i + 1}
          </Txt>
          <View style={{ flex: 1 }}>
            <Txt v="title">{m.place.name}</Txt>
            <Txt v="small" color={C.muted}>
              {[cuisineName(m.place.cuisine), km(m.place.distance_m), m.super_both ? t('eat.both_super') : ''].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          <Icon name="chevron" size={20} />
        </Pressable>
      ))}
      {open && s.matches.length >= 2 && !winner ? (
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          <Btn small icon="dice" label={t('eat.random')} onPress={() => act('final', { mode: 'random' })} busy={busy} />
          {!s.duel ? <Btn small kind="outline" label={t('eat.start_duel')} onPress={() => act('final', { mode: 'duel' })} busy={busy} /> : null}
        </View>
      ) : null}
      {open && !s.matches.length && s.partner_done ? <Txt color={C.muted}>{t('eat.no_matches_sub')}</Txt> : null}
      {open ? (
        <View style={{ gap: S.s }}>
          <Btn kind="outline" label={t('eat.new_pool')} onPress={() => act('more', {})} busy={busy} />
          {s.suggest_radius ? <Btn kind="outline" label={t('eat.expand_to', { km: s.suggest_radius / 1000 })} onPress={() => act('more', { radius_m: s.suggest_radius })} busy={busy} /> : null}
          <Btn kind="outline" icon="dice" label={t('eat.random_cuisine')} onPress={() => act('more', { random_cuisine: true })} busy={busy} />
          <Btn kind="ghost" label={t('eat.change_filters')} onPress={() => router.replace('/eat/new')} />
        </View>
      ) : (
        <Btn kind="outline" label={t('eat.new_session')} onPress={() => router.replace('/eat/new')} />
      )}
      {s.last_error ? (
        <Txt v="small" color={C.muted}>
          {errText(new ApiError(0, s.last_error))}
        </Txt>
      ) : null}
      <Txt v="small" color={C.muted}>
        {t('eat.privacy')}
      </Txt>
    </View>
  );
}
