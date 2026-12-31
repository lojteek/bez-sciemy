// Adopcja: pies i kot chodzą po pokoju i reagują na dotyk; para wspólnie wybiera gatunek, wygląd,
// charakter i imię. Każda osoba składa propozycję; przy różnych propozycjach można przyjąć propozycję
// drugiej osoby albo losować między nimi. Po adopcji: animowana karta adopcyjna (eksport 9:16).
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { ApiError } from '@/api/client';
import { t, type Key, lang } from '@/i18n';
import { Btn, Field, Txt, errText, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { accept, PERSONALITIES, propose, type PetGame } from './api';
import { PetBrain, usePetPose } from './brain';
import { DEFAULT_LOOK, LOOK_OPTIONS } from './looks';
import { FUR, INK, IRIS, NOSE } from './palette';
import { PetStage } from './PetStage';
import { PetRig } from './PetRig';
import { BASE_POSE, type Look, type Species } from './types';

const SWATCH: Record<string, (v: string) => string | undefined> = {
  fur: (v) => FUR[v]?.fill,
  eyes: (v) => (v === 'odd' ? IRIS.blue : IRIS[v]),
  nose: (v) => NOSE[v],
  whiskers: (v) => (v === 'white' ? '#FFFFFF' : v === 'ink' ? INK : undefined),
};

export function Adopt({ g, me, names }: { g: PetGame; me: string; names: { me: string; partner?: string } }) {
  const ins = useSafeAreaInsets();
  const mine = g.proposals[me];
  const theirs = Object.entries(g.proposals).find(([k]) => k !== me)?.[1];
  const [species, setSpecies] = useState<Species>(mine?.species ?? theirs?.species ?? 'dog');
  const [looks, setLooks] = useState<Record<Species, Look>>({ dog: { ...DEFAULT_LOOK.dog, ...(mine?.species === 'dog' ? mine.look : {}) }, cat: { ...DEFAULT_LOOK.cat, ...(mine?.species === 'cat' ? mine.look : {}) } });
  const [personality, setPersonality] = useState(mine?.personality ?? 'cuddly');
  const [name, setName] = useState(mine?.name ?? '');
  const [busy, setBusy] = useState(false);
  const look = looks[species];

  const send = async () => {
    if (!name.trim()) return toast(t('pg.name_needed'));
    setBusy(true);
    try {
      await propose({ species, name: name.trim(), personality, look });
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const take = async (of: 'partner' | 'random') => {
    setBusy(true);
    try {
      await accept(of);
    } catch (e) {
      toast(errText(e as ApiError));
    } finally {
      setBusy(false);
    }
  };
  const same = !!(mine && theirs && mine.species === theirs.species && mine.name === theirs.name);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.cream }} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 40, gap: 14 }}>
      <View style={{ paddingHorizontal: 20, gap: 4 }}>
        <Txt v="h2">{t('pg.adopt_title')}</Txt>
        <Txt color={C.muted}>{t('pg.adopt_sub')}</Txt>
      </View>
      <Playground species={species} look={look} personality={personality} onPick={setSpecies} looks={looks} />
      {theirs ? (
        <View style={{ marginHorizontal: 20, padding: 14, borderRadius: 22, borderWidth: 3, borderColor: INK, backgroundColor: C.lavender, flexDirection: 'row', gap: 12, alignItems: 'center' }} testID="adopt-partner-proposal">
          <View style={{ width: 84, height: 84 }}><PetRig species={theirs.species} pose={STILL} look={theirs.look} stage="baby" size={84} /></View>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt v="title">{t('pg.partner_proposes', { name: names.partner ?? '', pet: theirs.name })}</Txt>
            <Txt v="small" color={C.muted}>{t(`pg.species.${theirs.species}` as Key)} · {t(`pg.pers.${theirs.personality}` as Key)}</Txt>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn small label={t('pg.accept')} busy={busy} onPress={() => void take('partner')} testID="adopt-accept" />
              {mine && !same ? <Btn small kind="outline" label={t('pg.random')} onPress={() => void take('random')} testID="adopt-random" /> : null}
            </View>
          </View>
        </View>
      ) : mine ? (
        <View style={{ marginHorizontal: 20, padding: 14, borderRadius: 22, borderWidth: 3, borderColor: INK, backgroundColor: C.butter }} testID="adopt-waiting">
          <Txt v="title">{t('pg.waiting', { pet: mine.name })}</Txt>
          <Txt v="small" color={C.muted}>{t('pg.waiting_sub')}</Txt>
        </View>
      ) : null}
      {/* wygląd */}
      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        <Txt v="kicker" color={C.muted}>{t('pg.look')}</Txt>
        {Object.entries(LOOK_OPTIONS[species]).map(([part, opts]) => (
          <View key={species + part} style={{ gap: 6 }}>
            <Txt v="label">{t(`pg.part.${part}` as Key)}</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {opts.map((o) => {
                const sel = look[part] === o;
                const sw = SWATCH[part]?.(o);
                return (
                  <Pressable key={o} onPress={() => setLooks((l) => ({ ...l, [species]: { ...l[species], [part]: o } }))} testID={`look-${part}-${o}`} accessibilityRole="radio" accessibilityState={{ selected: sel }} accessibilityLabel={t(`pg.opt.${o}` as Key)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: sel ? C.ink : C.white }}>
                    {sw ? <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: sw, borderWidth: 2, borderColor: sel ? C.white : INK }} /> : null}
                    <Txt v="small" color={sel ? C.white : C.ink}>{t(`pg.opt.${o}` as Key)}</Txt>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ))}
        <Txt v="kicker" color={C.muted}>{t('pg.personality')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PERSONALITIES.map((p) => (
            <Pressable key={p} onPress={() => setPersonality(p)} testID={`pers-${p}`} accessibilityRole="radio" accessibilityState={{ selected: personality === p }}
              style={{ width: '48%', padding: 10, borderRadius: 18, borderWidth: 2.6, borderColor: INK, backgroundColor: personality === p ? C.powder : C.white, gap: 2 }}>
              <Txt v="title">{t(`pg.pers.${p}` as Key)}</Txt>
              <Txt v="small" color={C.muted}>{t(`pg.pers.${p}_sub` as Key)}</Txt>
            </Pressable>
          ))}
        </View>
        <Field label={t('pg.name')} value={name} onChangeText={setName} maxLength={24} placeholder={species === 'dog' ? 'Pestka' : 'Mruczek'} testID="adopt-name" />
        <Btn label={mine ? t('pg.update_proposal') : t('pg.propose')} busy={busy} onPress={() => void send()} testID="adopt-propose" />
        <Txt v="small" color={C.muted} center>{t('pg.both_free')}</Txt>
      </View>
    </ScrollView>
  );
}

const STILL = BASE_POSE;

/** Pokój adopcyjny: oba zwierzaki żyją, chodzą i reagują na dotyk; stuknięcie wybiera gatunek. */
function Playground({ species, looks, personality, onPick }: { species: Species; look: Look; looks: Record<Species, Look>; personality: string; onPick: (s: Species) => void }) {
  const dog = useMemo(() => new PetBrain('dog', personality, 'adopt', 7, 'baby'), [personality]);
  const cat = useMemo(() => new PetBrain('cat', personality, 'adopt', 13, 'baby'), [personality]);
  const dp = usePetPose(dog);
  const cp = usePetPose(cat);
  const W = 360;
  const size = 190;
  return (
    <View style={{ height: 250, marginHorizontal: 20, borderRadius: 26, borderWidth: 3, borderColor: INK, backgroundColor: C.powder, overflow: 'hidden' }} testID="adopt-room">
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 58, backgroundColor: '#E8C48C', borderTopWidth: 3, borderColor: INK }} />
      {(['dog', 'cat'] as const).map((s, i) => (
        <View key={s} style={{ position: 'absolute', left: i === 0 ? 0 : undefined, right: i === 1 ? 0 : undefined, bottom: 6, width: W / 2 }}>
          <PetStage brain={s === 'dog' ? dog : cat} pose={s === 'dog' ? dp : cp} species={s} look={looks[s]} stage="baby" size={size} left={0} top={-size} liftable={false} onTap={() => onPick(s)} />
          <Pressable onPress={() => onPick(s)} testID={`adopt-pick-${s}`} accessibilityRole="radio" accessibilityState={{ selected: species === s }}
            style={{ alignSelf: 'center', marginTop: 2, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: species === s ? C.ink : C.white }}>
            <Txt v="label" color={species === s ? C.white : C.ink}>{t(`pg.species.${s}` as Key)}</Txt>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Karta adopcyjna 9:16 — animowane wejście, zapis/udostępnienie jako obraz 1080×1920. */
export function AdoptionCard({ g, names, onDone }: { g: PetGame; names: { me: string; partner?: string }; onDone: () => void }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [inA] = useState(() => new Animated.Value(0));
  const brain = useMemo(() => new PetBrain(g.species!, g.personality, 'adopt'), [g.species, g.personality]);
  useEffect(() => brain.set({ stage: g.stage }), [brain, g.stage]);
  const pose = usePetPose(brain);
  const [busy, setBusy] = useState(false);
  useState(() => Animated.spring(inA, { toValue: 1, friction: 6, useNativeDriver: Platform.OS !== 'web' }).start());
  const date = g.adopted_at ? new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(g.adopted_at)) : '';
  const share = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1920 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png' });
      else toast(t('recap.saved'));
    } catch {
      toast(t('recap.export_failed'));
    } finally {
      setBusy(false);
    }
  };
  const owners = [names.me, names.partner].filter(Boolean).join(' & ');
  return (
    <View style={{ flex: 1, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 }}>
      <Animated.View style={{ opacity: inA, transform: [{ scale: inA.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <View ref={ref} collapsable={false} testID="adoption-card" style={{ width: 300, height: 534, borderRadius: 30, backgroundColor: C.butter, borderWidth: 4, borderColor: INK, padding: 22, justifyContent: 'space-between' }}>
          <View style={{ gap: 4 }}>
            <Txt v="kicker" color={C.muted}>{t('pg.card_kicker')}</Txt>
            <Txt v="h1">{g.name}</Txt>
          </View>
          <View style={{ height: 250, borderRadius: 24, backgroundColor: C.powder, borderWidth: 3, borderColor: INK, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 44, backgroundColor: '#E8C48C', borderTopWidth: 3, borderColor: INK }} />
            <View style={{ position: 'absolute', bottom: 22 }}><PetRig species={g.species!} pose={pose} look={g.look} stage={g.stage} size={268} /></View>
          </View>
          <View style={{ gap: 6 }}>
            <Row k={t('pg.card_species')} v={t(`pg.species.${g.species}` as Key)} />
            <Row k={t('pg.personality')} v={t(`pg.pers.${g.personality}` as Key)} />
            <Row k={t('pg.card_date')} v={date} />
            <Row k={t('pg.card_owners')} v={owners} />
          </View>
          <Txt v="small" color={C.muted} center>Bez Ściemy</Txt>
        </View>
      </Animated.View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn kind="white" label={t('pg.card_share')} busy={busy} onPress={() => void share()} testID="card-share" />
        <Btn kind="tomato" label={t('pg.card_go')} onPress={onDone} testID="card-go" />
      </View>
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 2, borderColor: '#14141422', paddingBottom: 4 }}>
      <Txt v="small" color={C.muted}>{k}</Txt>
      <Txt v="label">{v}</Txt>
    </View>
  );
}
