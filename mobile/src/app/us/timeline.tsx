import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { useQuery } from '@/api/query';
import { fmtDate, t } from '@/i18n';
import { Icon } from '@/ui/icons';
import { Btn, Card, Chip, Empty, Header, IconBtn, QueryView, Screen, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

export type Memory = {
  id: string;
  title: string;
  body: string;
  day: string;
  album: string;
  photo: string | null;
  media_id: string | null;
  milestone: boolean;
  place_label: string;
  lat: number | null;
  lng: number | null;
  in_quiz: boolean;
  mine: boolean;
};
type TItem = (Memory & { type: 'memory' }) | { type: 'start'; day: string; title: string };
type TL = { years: { year: string; items: TItem[] }[]; on_this_day: Memory[] };
type Albums = { albums: { name: string; count: number; last: string; cover: string | null }[] };

export function MemoryRow({ m }: { m: Memory }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.title}, ${fmtDate(m.day, { day: 'numeric', month: 'long', year: 'numeric' })}`}
      onPress={() => router.push(`/us/memory/${m.id}`)}
      style={{ flexDirection: 'row', gap: S.m, alignItems: 'center', minHeight: 64 }}
    >
      {m.photo ? (
        <Image source={{ uri: m.photo }} style={{ width: 64, height: 64, borderRadius: R.input, backgroundColor: C.line }} accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ width: 64, height: 64, borderRadius: R.input, backgroundColor: m.milestone ? C.butter : C.powder, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={m.milestone ? 'star' : 'heart'} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Txt v="title" numberOfLines={2}>
          {m.title}
        </Txt>
        <Txt v="small" color={C.muted}>
          {fmtDate(m.day, { day: 'numeric', month: 'long' })}
          {m.place_label ? ` · ${m.place_label}` : ''}
          {m.album ? ` · ${m.album}` : ''}
        </Txt>
      </View>
    </Pressable>
  );
}

export default function Timeline() {
  const q = useQuery<TL>('/space/timeline');
  const al = useQuery<Albums>('/space/albums');
  const [album, setAlbum] = useState<string | null>(null);
  const [milestones, setMilestones] = useState(false);
  return (
    <Screen header={<Header title={t('feat.memories')} right={<IconBtn name="plus" label={t('memory.add')} onPress={() => router.push('/us/memory/new')} />} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
        <Chip label={t('memory.all')} on={!album && !milestones} onPress={() => (setAlbum(null), setMilestones(false))} />
        <Chip label={t('memory.milestones')} on={milestones} tint="butter" onPress={() => setMilestones((v) => !v)} />
        {(al.data?.albums ?? [])
          .filter((a) => a.name)
          .map((a) => (
            <Chip key={a.name} label={`${a.name} · ${a.count}`} on={album === a.name} tint="lavender" onPress={() => setAlbum(album === a.name ? null : a.name)} />
          ))}
        <Chip label={t('feat.map')} onPress={() => router.push('/us/map')} />
      </View>
      <QueryView q={q}>
        {(d) => {
          const filt = (i: TItem) => (i.type === 'start' ? !album && !milestones : (!album || i.album === album) && (!milestones || i.milestone));
          const years = d.years.map((y) => ({ ...y, items: y.items.filter(filt) })).filter((y) => y.items.length);
          return (
            <>
              {d.on_this_day.length ? (
                <Card tint="butter" style={{ gap: S.s }}>
                  <Txt v="kicker">{t('memory.on_this_day')}</Txt>
                  {d.on_this_day.map((m) => (
                    <MemoryRow key={m.id} m={m} />
                  ))}
                </Card>
              ) : null}
              {years.length ? (
                years.map((y) => (
                  <View key={y.year} style={{ gap: S.s }}>
                    <Txt v="h2">{y.year}</Txt>
                    {y.items.map((i) =>
                      i.type === 'start' ? (
                        <Card key="start" tint="tomato">
                          <Txt v="title" color={C.cream}>
                            {t('memory.start', { date: fmtDate(i.day, { day: 'numeric', month: 'long', year: 'numeric' }) })}
                          </Txt>
                        </Card>
                      ) : (
                        <MemoryRow key={i.id} m={i} />
                      ),
                    )}
                  </View>
                ))
              ) : d.years.some((y) => y.items.some((i) => i.type === 'memory')) ? (
                <Txt color={C.muted}>{t('common.empty')}</Txt>
              ) : (
                <Empty text={t('memory.empty')} expression="open" />
              )}
            </>
          );
        }}
      </QueryView>
      <Btn label={t('memory.add')} icon="plus" onPress={() => router.push('/us/memory/new')} testID="memory-add" />
    </Screen>
  );
}
