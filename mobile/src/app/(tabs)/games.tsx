import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { del, post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import type { CatalogMode, Today } from '@/api/types';
import { t } from '@/i18n';
import { modeName, modeRules } from '@/i18n/modes';
import { COVER_EYES } from '@/ui/covers';
import { Eyes } from '@/ui/Eyes';
import { Icon } from '@/ui/icons';
import { Chip, Field, QueryView, Txt, tap } from '@/ui/kit';
import { C, R, S, TINT_BG, TINT_FG, type Tint } from '@/ui/theme';

type Cat = { modes: CatalogMode[]; premium: boolean; adult: boolean; rounds_left: number | null };
const FILTERS = ['all', 'fav', 'live', 'async', 'short'] as const;
const TOPICS = ['fun', 'deep', 'trust', 'conflict', 'intimacy', 'memories', 'choice'] as const;

export default function Games() {
  const ins = useSafeAreaInsets();
  const q = useQuery<Cat>('/games/catalog');
  const today = useQuery<Today>('/today');
  const [f, setF] = useState<(typeof FILTERS)[number]>('all');
  const [topic, setTopic] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const resume = today.data?.active_games[0];
  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.m, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled">
        <Txt v="h1" accessibilityRole="header">
          {t('games.title')}
        </Txt>
        <QueryView q={q}>
          {(d) => (
            <>
              {resume ? (
                <BigCard
                  tint="tomato"
                  title={t('games.resume')}
                  sub={`${modeName(resume.mode)} · ${t('games.resume_sub', { n: resume.current + 1, of: resume.length })}`}
                  onPress={() => router.push(`/game/${resume.id}`)}
                  ex="side"
                />
              ) : null}
              <BigCard tint="butter" title={t('eat.where')} sub={t('eat.games_sub')} onPress={() => router.push('/eat')} ex="side" testID="eat-card" />
              <BigCard tint="ink" title={t('games.quick')} sub={t('games.quick_sub')} onPress={() => router.push('/games/setup/quick')} ex="side" testID="quick-game" />
              {d.rounds_left !== null ? (
                <Txt v="small" color={C.muted}>
                  {t('games.rounds_left', { n: d.rounds_left })}
                </Txt>
              ) : null}
              <Field value={search} onChangeText={setSearch} placeholder={t('games.search')} accessibilityLabel={t('games.search')} returnKeyType="search" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.page }} contentContainerStyle={{ gap: S.s, paddingHorizontal: S.page }}>
                {FILTERS.map((x) => (
                  <Chip key={x} label={t(`games.filter.${x}`)} on={f === x} onPress={() => setF(x)} />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.page }} contentContainerStyle={{ gap: S.s, paddingHorizontal: S.page }}>
                {TOPICS.map((x) => (
                  <Chip key={x} label={t(`games.topic.${x}`)} on={topic === x} onPress={() => setTopic(topic === x ? null : x)} />
                ))}
              </ScrollView>
              <Txt v="h3" style={{ marginTop: S.s }}>
                {t('games.pick')}
              </Txt>
              <Grid modes={d.modes} f={f} topic={topic} search={search} />
            </>
          )}
        </QueryView>
      </ScrollView>
    </View>
  );
}

function Grid({ modes, f, topic, search }: { modes: CatalogMode[]; f: string; topic: string | null; search: string }) {
  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return modes
      .filter((m) => m.id !== 'quick')
      .filter((m) => (f === 'fav' ? m.favorite : f === 'live' ? m.live && !m.async : f === 'async' ? m.async : f === 'short' ? m.minutes <= 5 : true))
      .filter((m) => !topic || m.topic === topic)
      .filter((m) => !s || modeName(m.id).toLowerCase().includes(s) || modeRules(m.id).toLowerCase().includes(s))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || Number(a.locked) - Number(b.locked));
  }, [modes, f, topic, search]);
  if (!list.length)
    return (
      <View style={{ alignItems: 'center', padding: S.l, gap: S.m }}>
        <Eyes expression="side" width={100} />
        <Txt color={C.muted}>{t('games.none')}</Txt>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.m }}>
      {list.map((m) => (
        <Tile key={m.id} m={m} />
      ))}
    </View>
  );
}

function Tile({ m }: { m: CatalogMode }) {
  const tint = (m.cover as Tint) in TINT_BG ? (m.cover as Tint) : 'powder';
  const e = COVER_EYES[m.id] ?? { ex: 'open' as const };
  const fgc = TINT_FG[tint];
  const toggleFav = async () => {
    setData<Cat>('/games/catalog', (d) => (d ? { ...d, modes: d.modes.map((x) => (x.id === m.id ? { ...x, favorite: !x.favorite } : x)) } : d));
    try {
      if (m.favorite) await del(`/games/favorites/${m.id}`);
      else await post(`/games/favorites/${m.id}`);
    } catch {
      setData<Cat>('/games/catalog', (d) => (d ? { ...d, modes: d.modes.map((x) => (x.id === m.id ? { ...x, favorite: m.favorite } : x)) } : d));
    }
  };
  const dur = m.minutes >= 60 ? t('common.all_day') : t('common.min', { n: m.minutes });
  return (
    <Pressable
      testID={'mode-' + m.id}
      accessibilityRole="button"
      accessibilityLabel={`${modeName(m.id)}, ${dur}${m.locked ? ', ' + t('common.locked') : ''}`}
      onPress={() => {
        tap();
        router.push(`/games/setup/${m.id}`);
      }}
      style={({ pressed }) => ({ width: '47.5%', aspectRatio: 0.92, backgroundColor: TINT_BG[tint], borderRadius: R.tile, padding: S.m, justifyContent: 'space-between', opacity: pressed ? 0.9 : 1 })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Txt v="title" color={fgc} style={{ flex: 1 }} numberOfLines={3}>
          {modeName(m.id)}
        </Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={m.favorite ? t('games.fav_remove') : t('games.fav_add')} hitSlop={10} onPress={toggleFav} style={{ width: 32, height: 32, alignItems: 'flex-end' }}>
          <Icon name={m.favorite ? 'heartFill' : 'heart'} size={20} color={m.favorite ? (tint === 'tomato' ? C.ink : C.tomato) : fgc} />
        </Pressable>
      </View>
      <Eyes expression={e.ex} heart={e.heart} rays={e.rays} width={110} color={fgc} seed={m.id.length} style={{ alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {m.locked ? <Icon name="lock" size={14} color={fgc} /> : null}
        <Txt v="small" color={fgc}>
          {m.locked ? (m.lock_reason === 'adult' ? '18+' : t('common.premium')) : dur}
        </Txt>
      </View>
    </Pressable>
  );
}

function BigCard({ tint, title, sub, onPress, ex, testID }: { tint: Tint; title: string; sub: string; onPress: () => void; ex: 'side'; testID?: string }) {
  const fgc = TINT_FG[tint];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({
        backgroundColor: TINT_BG[tint],
        borderRadius: R.card,
        padding: S.page,
        minHeight: 150,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        opacity: pressed ? 0.92 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="h2" color={fgc}>
          {title}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt v="label" color={fgc}>
            {sub}
          </Txt>
          <Icon name="arrow" size={18} color={fgc} />
        </View>
      </View>
      <Eyes expression={ex} width={110} color={tint === 'ink' ? C.cream : C.ink} />
    </Pressable>
  );
}
