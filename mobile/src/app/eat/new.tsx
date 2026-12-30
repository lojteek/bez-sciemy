import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { ApiError, post, put, uuid } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { cuisineName, type Config, type Session } from '@/features/eat';
import { t, type Key } from '@/i18n';
import { Icon } from '@/ui/icons';
import { Btn, Card, Chip, errText, Field, Header, QueryView, Screen, Toggle, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Src = 'gps' | 'partner' | 'midpoint' | 'city' | 'address' | 'map';
type Center = { source: Src; lat?: number; lng?: number; label?: string; radius_m?: number | null; viewport?: unknown };
const BOOL_FILTERS = ['reservable', 'outdoor', 'delivery', 'takeout', 'vegetarian', 'wheelchair', 'not_visited'] as const;

export default function EatNew() {
  const q = useQuery<Config>('/eat/config');
  return (
    <Screen header={<Header title={t('eat.where')} />}>
      <QueryView q={q}>{(cfg) => <Setup cfg={cfg} />}</QueryView>
    </Screen>
  );
}

function Setup({ cfg }: { cfg: Config }) {
  const [src, setSrc] = useState<Src>('gps');
  const [center, setCenter] = useState<Center | null>(null);
  const [base, setBase] = useState<Center | null>(null); // punkt odniesienia dla wskazania na schemacie
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [radius, setRadius] = useState<number | null>(5000);
  const [city, setCity] = useState(false);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [minReviews, setMinReviews] = useState<number | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [openNow, setOpenNow] = useState(false);
  const [openAt, setOpenAt] = useState<{ weekday: number; hour: number } | null>(null);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [size, setSize] = useState(cfg.sizes[0]);
  const [idem] = useState(uuid);
  const [suggest, setSuggest] = useState<number | null>(null);
  const prefs = useQuery<{ exclude_cuisines: string[] }>('/eat/prefs');
  const [exclEdit, setExcl] = useState<string[] | null>(null);
  const excl = exclEdit ?? prefs.data?.exclude_cuisines ?? null;

  const lockAdv = (k: string) => cfg.advanced_locked && cfg.advanced.includes(k);
  const premiumGate = (k: string, fn: () => void) => (lockAdv(k) ? router.push('/premium') : fn());

  const gps = async () => {
    setBusy(true);
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) {
        setGpsDenied(true);
        setSrc('city');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { source: 'gps' as const, lat: pos.coords.latitude, lng: pos.coords.longitude, label: t('eat.src.gps') };
      setCenter(c);
      setBase(c);
    } catch {
      setGpsDenied(true);
      setSrc('city');
    } finally {
      setBusy(false);
    }
  };
  const geocode = async (asSrc: 'city' | 'address') => {
    if (query.trim().length < 2) return;
    setBusy(true);
    try {
      const a = await post<{ lat: number; lng: number; label: string; radius_m: number; viewport: unknown }>('/eat/geocode', { query: query.trim() });
      const c = { source: asSrc, lat: a.lat, lng: a.lng, label: a.label, radius_m: asSrc === 'city' ? a.radius_m : null, viewport: a.viewport };
      setCenter(c);
      setBase(c);
      if (asSrc === 'city') setCity(true);
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const shareMine = async () => {
    setBusy(true);
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) return toast(t('common.permission_denied'));
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      await post('/distance', { consent: true });
      await post('/distance', { lat: pos.coords.latitude, lng: pos.coords.longitude });
      invalidate('/eat/config');
      toast(t('eat.shared'));
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const pick = (s: Src) => {
    setSrc(s);
    setSuggest(null);
    if (s === 'partner' || s === 'midpoint') setCenter({ source: s });
    else if (s === 'gps') void gps();
    else if (s === 'map') setCenter(base ? { ...base, source: 'map', label: t('eat.src.map') } : null);
    else setCenter(null);
    if (s !== 'city') setCity(false);
  };
  const ready = !!center && (center.source === 'partner' ? cfg.locations.partner : center.source === 'midpoint' ? cfg.locations.midpoint : center.lat !== undefined);
  const start = async (radiusOverride?: number) => {
    if (!center || busy) return;
    setBusy(true);
    try {
      if (excl && prefs.data && excl.join() !== prefs.data.exclude_cuisines.join()) await put('/eat/prefs', { exclude_cuisines: excl, exclude_places: [] });
      const filters: Record<string, unknown> = {
        radius_m: city ? null : (radiusOverride ?? radius),
        city,
        min_rating: minRating,
        min_reviews: minReviews,
        budget,
        cuisines,
        open_now: openNow,
        open_at: openAt,
        ...flags,
      };
      const s = await post<Session>('/eat/sessions', { center, filters, size, idem: radiusOverride ? uuid() : idem });
      invalidate(['/eat/sessions/current', '/eat/config']);
      router.replace(`/eat/${s.id}`);
    } catch (e) {
      const er = e as ApiError;
      if (er.code === 'no_places') setSuggest((er.extra?.suggest_radius as number | null) ?? null);
      if (er.code === 'premium_required' || er.code === 'eat_session_limit') return router.push('/premium');
      toast(errText(er));
    } finally {
      setBusy(false);
    }
  };
  const budgets = cfg.budgets;
  const bandLabel = (i: number) => (i === 0 ? t('eat.b.upto', { a: budgets[0], cur: cfg.currency }) : i === 4 ? t('eat.b.over', { a: budgets[3], cur: cfg.currency }) : `${budgets[i - 1]}–${budgets[i]} ${cfg.currency}`);

  if (!cfg.available)
    return (
      <Card tint="white">
        <Txt>{t('eat.unavailable')}</Txt>
      </Card>
    );
  return (
    <>
      {cfg.demo ? (
        <View style={{ backgroundColor: C.butter, borderRadius: R.tile, padding: S.m, borderWidth: 2, borderColor: C.ink }} testID="eat-demo">
          <Txt v="title">{t('eat.demo_title')}</Txt>
          <Txt v="small">{t('eat.demo_body')}</Txt>
        </View>
      ) : null}
      <Txt v="small" color={C.muted}>
        {t(cfg.period === 'week' ? 'eat.left_week' : 'eat.left_month', { n: cfg.left })}
      </Txt>

      <Section title={t('eat.where_from')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {(['gps', 'partner', 'midpoint', 'city', 'address', 'map'] as Src[]).map((s) => (
            <Chip key={s} label={t(`eat.src.${s}` as Key)} on={src === s} onPress={() => pick(s)} />
          ))}
        </View>
        {src === 'gps' ? gpsDenied ? <Txt v="small">{t('eat.gps_denied')}</Txt> : center?.lat ? <Txt v="small">{t('eat.gps_ok')}</Txt> : <Btn small icon="nav" label={t('eat.use_gps')} onPress={gps} busy={busy} /> : null}
        {src === 'partner' || src === 'midpoint' ? (
          <View style={{ gap: S.s }}>
            <Txt v="small">{(src === 'partner' ? cfg.locations.partner : cfg.locations.midpoint) ? t(`eat.${src}_ok` as Key) : t(`eat.${src}_need` as Key)}</Txt>
            {!cfg.locations.mine_shared && src === 'midpoint' ? <Btn small kind="outline" label={t('eat.share_mine')} onPress={shareMine} busy={busy} /> : null}
          </View>
        ) : null}
        {src === 'city' || src === 'address' ? (
          <View style={{ gap: S.s }}>
            <Field label={t(src === 'city' ? 'eat.city' : 'eat.address')} value={query} onChangeText={setQuery} onSubmitEditing={() => geocode(src)} returnKeyType="search" testID="eat-query" />
            <Btn small label={t('common.search')} onPress={() => geocode(src)} busy={busy} disabled={query.trim().length < 2} testID="eat-geocode" />
            {center?.label ? <Txt v="small">{t('eat.found', { label: center.label })}</Txt> : null}
          </View>
        ) : null}
        {src === 'map' ? base?.lat !== undefined ? <MapPad base={base} radius={radius ?? 5000} value={center} onChange={(c) => setCenter(c)} /> : <Txt v="small">{t('eat.map_need_base')}</Txt> : null}
      </Section>

      <Section title={t('eat.radius')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {cfg.radii.map((r) => (
            <Chip
              key={r}
              label={`${r / 1000} km`}
              on={!city && radius === r}
              onPress={() => {
                setCity(false);
                setRadius(r);
              }}
            />
          ))}
          <Chip label={t('eat.whole_city')} on={city} onPress={() => setCity(true)} />
        </View>
        {city && src !== 'city' ? (
          <Txt v="small" color={C.muted}>
            {t('eat.city_hint')}
          </Txt>
        ) : null}
      </Section>

      <Section title={t('eat.min_rating')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          <Chip label={t('eat.any')} on={minRating === null} onPress={() => setMinRating(null)} />
          {cfg.min_ratings.map((r) => (
            <Chip key={r} label={`${r.toFixed(1)}+`} on={minRating === r} onPress={() => setMinRating(r)} />
          ))}
        </View>
      </Section>

      <Section title={t('eat.min_reviews')} locked={lockAdv('min_reviews')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          <Chip label={t('eat.any')} on={minReviews === null} onPress={() => setMinReviews(null)} />
          {cfg.min_reviews.map((r) => (
            <Chip key={r} label={`${r}+`} on={minReviews === r} onPress={() => premiumGate('min_reviews', () => setMinReviews(r))} />
          ))}
        </View>
      </Section>

      <Section title={t('eat.budget')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Chip key={i} label={bandLabel(i)} on={budget === i} onPress={() => setBudget(budget === i ? null : i)} />
          ))}
          <Chip label={t('eat.no_limit')} on={budget === null} onPress={() => setBudget(null)} />
        </View>
        <Txt v="small" color={C.muted}>
          {t('eat.budget_hint')}
        </Txt>
      </Section>

      <Section title={t('eat.cuisine')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          <Chip label={t('eat.c.all')} on={!cuisines.length} onPress={() => setCuisines([])} />
          {cfg.cuisines.map((c) => (
            <Chip key={c} label={cuisineName(c)} on={cuisines.includes(c)} onPress={() => setCuisines(cuisines.includes(c) ? cuisines.filter((x) => x !== c) : [...cuisines, c])} />
          ))}
        </View>
      </Section>

      <Section title={t('eat.more')}>
        <Toggle
          label={t('eat.f.open_now')}
          value={openNow}
          onChange={(v) => {
            setOpenNow(v);
            if (v) setOpenAt(null);
          }}
        />
        <Toggle
          label={t('eat.f.open_at')}
          value={!!openAt}
          onChange={(v) =>
            premiumGate('open_at', () => {
              setOpenAt(v ? { weekday: new Date().getDay(), hour: 19 } : null);
              if (v) setOpenNow(false);
            })
          }
        />
        {openAt ? (
          <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Chip key={d} label={t(`eat.wd.${d}` as Key)} on={openAt.weekday === d} onPress={() => setOpenAt({ ...openAt, weekday: d })} />
            ))}
            {[12, 14, 17, 19, 21].map((h) => (
              <Chip key={h} label={`${h}:00`} on={openAt.hour === h} onPress={() => setOpenAt({ ...openAt, hour: h })} />
            ))}
          </View>
        ) : null}
        {BOOL_FILTERS.map((k) => (
          <Toggle key={k} label={`${t(`eat.f.${k}` as Key)}${lockAdv(k) ? ' · ' + t('common.premium') : ''}`} value={!!flags[k]} onChange={(v) => premiumGate(k, () => setFlags({ ...flags, [k]: v }))} />
        ))}
        <Txt v="small" color={C.muted}>
          {t('eat.filters_hint')}
        </Txt>
      </Section>

      <Section title={t('eat.exclude')}>
        <Txt v="small" color={C.muted}>
          {t('eat.exclude_hint')}
        </Txt>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {cfg.cuisines.map((c) => (
            <Chip key={c} label={cuisineName(c)} on={!!excl?.includes(c)} onPress={() => setExcl(excl?.includes(c) ? excl.filter((x) => x !== c) : [...(excl ?? []), c])} />
          ))}
        </View>
      </Section>

      <Section title={t('eat.size')}>
        <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
          {[10, 20, 40].map((n) => (
            <Chip key={n} label={t(`eat.size.${n}` as Key)} on={size === n} onPress={() => (cfg.sizes.includes(n) ? setSize(n) : router.push('/premium'))} />
          ))}
        </View>
      </Section>

      {suggest !== undefined && suggest !== null ? (
        <Card tint="butter" style={{ gap: S.s }}>
          <Txt>{t('eat.too_few', { km: suggest / 1000 })}</Txt>
          <Btn
            small
            label={t('eat.expand_to', { km: suggest / 1000 })}
            onPress={() => {
              setRadius(suggest);
              void start(suggest);
            }}
          />
        </Card>
      ) : null}
      <Btn label={t('eat.start')} arrow onPress={() => start()} busy={busy} disabled={!ready || cfg.left <= 0} testID="eat-start" />
      {cfg.left <= 0 && !cfg.premium ? <Btn kind="outline" label={t('eat.more_sessions')} onPress={() => router.push('/premium')} /> : null}
      {cfg.left <= 0 && cfg.premium ? (
        <Txt v="small" color={C.muted} center>
          {t('eat.day_limit')}
        </Txt>
      ) : null}
      {cfg.attribution ? (
        <Txt v="small" color={C.muted}>
          {cfg.attribution}
        </Txt>
      ) : null}
    </>
  );
}

function Section({ title, children, locked }: { title: string; children: React.ReactNode; locked?: boolean }) {
  return (
    <View style={{ gap: S.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Txt v="title">{title}</Txt>
        {locked ? <Icon name="lock" size={16} /> : null}
      </View>
      {children}
    </View>
  );
}

/** Wskazanie punktu na schemacie wokół wybranego miejsca (bez kafelków mapy — patrz raport). */
function MapPad({ base, radius, value, onChange }: { base: Center; radius: number; value: Center | null; onChange: (c: Center) => void }) {
  const W = 260;
  const span = Math.max(2000, radius) * 2;
  const pos = useMemo(() => {
    if (!value?.lat || !base.lat) return [W / 2, W / 2];
    const dy = ((value.lat - base.lat) * 111320) / span;
    const dx = ((value.lng! - base.lng!) * 111320 * Math.cos((base.lat * Math.PI) / 180)) / span;
    return [W / 2 + dx * W, W / 2 - dy * W];
  }, [value, base, span]);
  const set = (x: number, y: number) => {
    const dx = ((x - W / 2) / W) * span;
    const dy = ((W / 2 - y) / W) * span;
    const lat = base.lat! + dy / 111320;
    const lng = base.lng! + dx / (111320 * Math.cos((base.lat! * Math.PI) / 180));
    const km = Math.hypot(dx, dy) / 1000;
    onChange({ source: 'map', lat, lng, label: t('eat.map_label', { km: km.toFixed(1), base: base.label ?? '' }) });
  };
  return (
    <View style={{ gap: S.s, alignItems: 'center' }}>
      <Pressable
        onPress={(e) => set(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        accessibilityRole="adjustable"
        accessibilityLabel={t('eat.map_a11y')}
        style={{ width: W, height: W, borderRadius: R.tile, overflow: 'hidden', borderWidth: 2, borderColor: C.ink }}
      >
        <Svg width={W} height={W}>
          <Rect width={W} height={W} fill="#EEF3E6" />
          {[1, 2, 3].map((i) => (
            <Line key={'v' + i} x1={(W / 4) * i} y1={0} x2={(W / 4) * i} y2={W} stroke="rgba(20,20,20,0.15)" />
          ))}
          {[1, 2, 3].map((i) => (
            <Line key={'h' + i} x1={0} y1={(W / 4) * i} x2={W} y2={(W / 4) * i} stroke="rgba(20,20,20,0.15)" />
          ))}
          <Circle cx={W / 2} cy={W / 2} r={6} fill={C.ink} />
          <Circle cx={pos[0]} cy={pos[1]} r={11} fill={C.tomato} stroke={C.ink} strokeWidth={2.5} />
        </Svg>
      </Pressable>
      <Txt v="small" color={C.muted} center>
        {t('eat.map_hint', { km: (span / 2000).toFixed(0) })}
      </Txt>
      {value?.label ? <Txt v="small">{value.label}</Txt> : null}
    </View>
  );
}
