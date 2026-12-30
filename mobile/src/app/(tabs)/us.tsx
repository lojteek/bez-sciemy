import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQuery } from '@/api/query';
import { cache } from '@/lib/store';
import { fmtDate, t, type Key } from '@/i18n';
import { useCouple } from '@/state/session';
import { Icon, type IconName } from '@/ui/icons';
import { Avatar, Card, Chip, Field, Progress, Row, Txt, tap } from '@/ui/kit';
import { PetView } from '@/ui/Pet';
import { C, R, S } from '@/ui/theme';

type Feature = { id: string; key: Key; icon: IconName; to: string; sub?: string };
type Overview = {
  memories: number;
  last_memory: { id: string; title: string; day: string; photo: string | null } | null;
  next_event: { title: string; day: string; kind: string } | null;
  dreams: number;
  coupons: number;
  later: number;
  letters_unread: number;
  capsules: number;
  secrets: number;
  pins: number;
};
type PetT = { name: string; level: { level: number; progress: number }; mood: 'happy' | 'calm'; outfit: Record<string, string> };

export const SECTIONS: { key: Key; items: Feature[] }[] = [
  {
    key: 'us.section.memories',
    items: [
      { id: 'timeline', key: 'feat.memories', icon: 'photo', to: '/us/timeline' },
      { id: 'map', key: 'feat.map', icon: 'map', to: '/us/map' },
      { id: 'duet', key: 'feat.duet', icon: 'photo', to: '/us/duet' },
      { id: 'secret', key: 'feat.secret_photo', icon: 'eye', to: '/us/secret' },
      { id: 'canvas', key: 'feat.canvas', icon: 'brush', to: '/us/canvas' },
    ],
  },
  {
    key: 'us.section.closeness',
    items: [
      { id: 'love_touch', key: 'feat.love_touch', icon: 'touch', to: '/love-touch' },
      { id: 'radio', key: 'feat.radio', icon: 'radio', to: '/us/letters?tab=voice' },
      { id: 'open_when', key: 'feat.open_when', icon: 'mail', to: '/us/letters?tab=open_when' },
      { id: 'capsule', key: 'feat.capsule', icon: 'hourglass', to: '/us/letters?tab=capsule' },
      { id: 'makeup', key: 'feat.makeup', icon: 'peace', to: '/us/makeup' },
      { id: 'manual', key: 'feat.manual', icon: 'book', to: '/us/manual' },
      { id: 'challenge30', key: 'feat.challenge30', icon: 'flame', to: '/us/challenge30' },
      { id: 'mission', key: 'feat.mission', icon: 'flag', to: '/us/mission' },
      { id: 'forbidden', key: 'feat.forbidden', icon: 'x', to: '/us/forbidden' },
      { id: 'distance', key: 'feat.distance', icon: 'map', to: '/us/distance' },
      { id: 'thought', key: 'feat.thought', icon: 'heart', to: '/thought' },
    ],
  },
  {
    key: 'us.section.plans',
    items: [
      { id: 'calendar', key: 'feat.calendar', icon: 'calendar', to: '/us/calendar' },
      { id: 'dates', key: 'feat.date_gen', icon: 'dice', to: '/us/dates' },
      { id: 'eat_history', key: 'feat.eat_history', icon: 'fork', to: '/eat/history' },
      { id: 'dreams', key: 'feat.dreams', icon: 'star', to: '/us/lists/dream' },
      { id: 'gifts', key: 'feat.gifts', icon: 'gift', to: '/us/lists/gift' },
      { id: 'coupons', key: 'feat.coupons', icon: 'ticket', to: '/us/lists/coupon' },
      { id: 'later', key: 'feat.later', icon: 'list', to: '/us/lists/later' },
      { id: 'piggy', key: 'feat.piggy', icon: 'piggy', to: '/us/piggy' },
    ],
  },
  {
    key: 'us.section.stats',
    items: [
      { id: 'stats', key: 'feat.stats', icon: 'chart', to: '/us/stats' },
      { id: 'recap', key: 'feat.recap', icon: 'sparkle', to: '/us/recap' },
      { id: 'garden', key: 'feat.garden', icon: 'leaf', to: '/us/garden' },
      { id: 'tree', key: 'feat.tree', icon: 'leaf', to: '/us/tree' },
      { id: 'pet', key: 'feat.pet', icon: 'paw', to: '/us/pet' },
      { id: 'eyes', key: 'feat.eyes', icon: 'eye', to: '/us/eyes' },
    ],
  },
];
const ALL = SECTIONS.flatMap((s) => s.items);
const PIN_KEY = 'pins.us';

export default function Us() {
  const ins = useSafeAreaInsets();
  const couple = useCouple().data;
  const ov = useQuery<Overview>('/space');
  const pet = useQuery<PetT>('/pet');
  const [q, setQ] = useState('');
  const [pins, setPins] = useState<string[]>(['timeline', 'calendar', 'love_touch']);
  useEffect(() => {
    void cache.get<string[]>(PIN_KEY).then((v) => v && setPins(v));
  }, []);
  const togglePin = (id: string) => {
    tap();
    const n = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id].slice(-6);
    setPins(n);
    void cache.set(PIN_KEY, n);
  };
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ALL.filter((f) => t(f.key).toLowerCase().includes(s)) : [];
  }, [q]);
  const badge = (id: string): string | undefined => {
    const o = ov.data;
    if (!o) return undefined;
    const m: Record<string, number> = { timeline: o.memories, dreams: o.dreams, coupons: o.coupons, later: o.later, open_when: o.letters_unread, capsule: o.capsules, secret: o.secrets, map: o.pins };
    return m[id] ? String(m[id]) : undefined;
  };
  const row = (f: Feature) => (
    <Row
      key={f.id}
      icon={f.icon}
      label={t(f.key)}
      a11y={`${t(f.key)}${pins.includes(f.id) ? ', ' + t('us.pinned') : ''}`}
      onPress={() => router.push(f.to as never)}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.s }}>
          {badge(f.id) ? (
            <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.butter, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Txt v="small">{badge(f.id)}</Txt>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pins.includes(f.id) ? t('us.unpin') : t('us.pin')}
            hitSlop={8}
            onPress={() => togglePin(f.id)}
            style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="pin" size={18} color={pins.includes(f.id) ? C.tomato : C.dim} />
          </Pressable>
        </View>
      }
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.m, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="h1" accessibilityRole="header">
            {t('us.title')}
          </Txt>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.couple')} onPress={() => router.push('/settings/couple')} style={{ flexDirection: 'row' }}>
            {couple ? <Avatar name={couple.me.name} photo={couple.me.photo} size={56} tint={C.butter} /> : null}
            {couple?.partner ? (
              <View style={{ marginLeft: -14, borderRadius: 30, borderWidth: 3, borderColor: C.cream }}>
                <Avatar name={couple.partner.name} photo={couple.partner.photo} size={56} tint={C.lavender} />
              </View>
            ) : null}
          </Pressable>
        </View>

        <Card tint="powder" onPress={() => router.push('/us/pet')} a11y={pet.data ? `${pet.data.name}, ${t('us.level', { n: pet.data.level.level })}` : t('feat.pet')} testID="pet-card">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
            <PetView size={140} mood={pet.data?.mood} outfit={pet.data?.outfit} heart />
            <View style={{ flex: 1, gap: S.s }}>
              <Txt v="h2">{pet.data?.name ?? '…'}</Txt>
              <Txt v="title">{t('us.level', { n: pet.data?.level.level ?? 1 })}</Txt>
              <View style={{ borderWidth: 2, borderColor: C.ink, borderRadius: 10, padding: 2 }}>
                <Progress value={pet.data?.level.progress ?? 0} color={C.tomato} bg="transparent" h={10} />
              </View>
            </View>
          </View>
        </Card>

        <Field value={q} onChangeText={setQ} placeholder={t('us.search')} accessibilityLabel={t('us.search')} returnKeyType="search" testID="feature-search" />
        {q ? (
          <View>{found.length ? found.map(row) : <Txt color={C.muted}>{t('games.none')}</Txt>}</View>
        ) : (
          <>
            {pins.length ? (
              <View style={{ gap: S.s }}>
                <Txt v="kicker" color={C.muted}>
                  {t('us.pinned')}
                </Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
                  {pins
                    .map((id) => ALL.find((f) => f.id === id))
                    .filter((f): f is Feature => !!f)
                    .map((f) => (
                      <Chip key={f.id} label={t(f.key)} onPress={() => router.push(f.to as never)} />
                    ))}
                </View>
              </View>
            ) : null}
            {ov.data?.last_memory ? (
              <Card tint="lavender" onPress={() => router.push('/us/timeline')} a11y={`${t('us.last_memory')}: ${ov.data.last_memory.title}`}>
                <Txt v="kicker">{t('us.last_memory')}</Txt>
                <Txt v="h3">{ov.data.last_memory.title}</Txt>
                <Txt v="small">{fmtDate(ov.data.last_memory.day, { day: 'numeric', month: 'long', year: 'numeric' })}</Txt>
              </Card>
            ) : null}
            <Txt v="h2" style={{ marginTop: S.s }}>
              {t('us.space')}
            </Txt>
            {SECTIONS.map((s) => (
              <View key={s.key} style={{ gap: 0 }}>
                <Txt v="kicker" color={C.muted} style={{ marginTop: S.m, marginBottom: S.x }}>
                  {t(s.key)}
                </Txt>
                <View style={{ borderRadius: R.card }}>{s.items.map(row)}</View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
