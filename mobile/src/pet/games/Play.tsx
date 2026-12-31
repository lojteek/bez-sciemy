// Ramka jednej rozgrywki (pełny ekran nad grą zwierzaka): instrukcja z ilustracją → odliczanie → gra z paskiem
// (wynik, poziom, serca, rekord) → ekran końca (wynik, rekord, rekord drugiej osoby, monety, „Jeszcze raz”).
// W grze wspólnej czeka na dołączenie drugiej osoby, a ruchy przekazuje kanałem na żywo.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { onLive } from '@/api/live';
import { t, tn, type Key } from '@/i18n';
import { Btn, Txt, tap } from '@/ui/kit';
import { C } from '@/ui/theme';

import type { PetGame } from '../api';
import { NeedIcon } from '../icons';
import { INK } from '../palette';
import { Heart } from './art';
import { Bubbles } from './Bubbles';
import { Cook } from './Cook';
import { Course } from './Course';
import { GamePet } from './GamePet';
import { Hide } from './Hide';
import { Jump } from './Jump';
import { Keepy } from './Keepy';
import { finishRun, sendMove, startRun, type Best, type Coop, type Finish, type GameId, type GameProps, type Run } from './kit';
import { Memory } from './Memory';
import { Runner } from './Runner';
import { Snack } from './Snack';
import { Tower } from './Tower';

const GAMES: Record<GameId, (p: GameProps) => React.ReactNode> = { snack: Snack, jump: Jump, runner: Runner, memory: Memory, bubbles: Bubbles, hide: Hide, cook: Cook, course: Course, keepy: Keepy, tower: Tower };
const LIVES: GameId[] = ['snack', 'runner', 'bubbles', 'hide', 'cook', 'course'];
type Phase = 'wait' | 'intro' | 'count' | 'play' | 'end';

export function GamePlay({ g, me, partnerName, first, best, onClose }: { g: PetGame; me: string; partnerName?: string; first: Run; best?: Best; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  const [run, setRun] = useState<Run>(first);
  const isCoop = run.coop;
  const starter = run.starter === me;
  const [phase, setPhase] = useState<Phase>(isCoop && starter ? 'wait' : 'intro');
  const [count, setCount] = useState(3);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState(3);
  const [res, setRes] = useState<Finish | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [box, setBox] = useState({ w: 360, h: 600 });
  const scoreRef = useRef(0);
  const ended = useRef(false);
  const name = partnerName ?? '';

  const go = () => {
    tap();
    setCount(3);
    setPhase('count');
  };
  // druga osoba dołączyła albo wyszła
  useEffect(
    () =>
      onLive((e) => {
        const d = e.data;
        if (e.type === 'pet.game.join' && d.run === run.run) setPhase((p) => (p === 'wait' ? 'intro' : p));
        if (e.type === 'pet.game' && d.run === run.run && d.act === 'leave') setLeft(true);
      }),
    [run.run],
  );
  useEffect(() => {
    if (phase !== 'count') return;
    const id = setTimeout(() => (count > 0 ? setCount(count - 1) : setPhase('play')), count > 0 ? 700 : 450);
    return () => clearTimeout(id);
  }, [phase, count]);
  // gra wspólna sama przechodzi przez instrukcję po kilku sekundach, żeby oba telefony ruszyły razem
  useEffect(() => {
    if (!isCoop || phase !== 'intro') return;
    const id = setTimeout(() => go(), 3200);
    return () => clearTimeout(id);
  }, [isCoop, phase]);

  const coop: Coop | undefined = useMemo(
    () =>
      isCoop
        ? {
            run: run.run,
            me,
            mineFirst: starter,
            partner: name,
            send: (act, data = {}, n) => sendMove(run.run, act, data, n),
            on: (f) =>
              onLive((e) => {
                const d = e.data as { run?: string; act?: string; data?: Record<string, unknown>; n?: number | null; from?: string };
                if (e.type === 'pet.game' && d.run === run.run && d.from !== me) f(String(d.act), d.data ?? {}, d.n ?? null);
              }),
          }
        : undefined,
    [isCoop, run.run, me, starter, name],
  );

  const end = async (s: number) => {
    if (ended.current) return;
    ended.current = true;
    setPhase('end');
    try {
      setRes(await finishRun(run.run, s));
    } catch (e) {
      setErr(e instanceof ApiError && e.offline ? t('pg.mg.offline') : t('pg.mg.saveErr'));
    }
  };
  const again = async () => {
    try {
      const r = await startRun(run.game, run.coop);
      ended.current = false;
      scoreRef.current = 0;
      setScore(0);
      setLevel(1);
      setLives(3);
      setRes(null);
      setErr(null);
      setLeft(false);
      setRun(r);
      setPhase(r.coop ? 'wait' : 'intro');
    } catch {
      setErr(t('pg.mg.saveErr'));
    }
  };
  const close = () => {
    if (isCoop) sendMove(run.run, 'leave');
    if (phase === 'play' && !ended.current) void end(scoreRef.current); // wyjście w trakcie zapisuje wynik
    onClose();
  };
  const Game = GAMES[run.game];
  const hudBest = isCoop ? best?.coop : best?.me;
  const gw = box.w;
  const gh = box.h;
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: C.cream, zIndex: 50, paddingTop: ins.top }} testID="minigame">
      {/* pasek */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 3, borderColor: INK }}>
        <Pressable onPress={close} testID="mg-close" accessibilityRole="button" accessibilityLabel={t('pg.mg.quit')} hitSlop={8}
          style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2.6, borderColor: INK, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={16} height={16} viewBox="0 0 16 16">
            <Path d="M 3 3 L 13 13 M 13 3 L 3 13" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt v="label" numberOfLines={1}>{t(`pg.mg.${run.game}.name` as Key, { name: g.name })}</Txt>
          <Txt v="small" color={C.muted} numberOfLines={1}>
            {t('pg.mg.level', { n: level })}
            {hudBest != null ? ` · ${t('pg.mg.best', { n: hudBest })}` : ''}
          </Txt>
        </View>
        {LIVES.includes(run.game) && phase === 'play' ? (
          <View style={{ flexDirection: 'row', gap: 2 }} accessibilityLabel={t('pg.mg.lives', { n: lives })} testID="mg-lives">
            {[0, 1, 2].map((i) => (
              <Heart key={i} size={18} empty={i >= lives} />
            ))}
          </View>
        ) : null}
        <View style={{ minWidth: 58, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: C.butter }}>
          <Txt v="label" testID="mg-score">{score}</Txt>
        </View>
      </View>
      <View style={{ flex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {phase === 'play' || phase === 'count' || (phase === 'end' && !res && !err) ? (
          <Game
            key={run.run}
            w={gw}
            h={gh}
            seed={run.seed}
            species={g.species ?? 'dog'}
            pet={g}
            on={phase === 'play'}
            coop={coop}
            onScore={(n) => {
              scoreRef.current = n;
              setScore(n);
            }}
            onLevel={setLevel}
            onLives={setLives}
            onEnd={(s) => void end(s)}
          />
        ) : null}
        {left && phase === 'play' ? (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: 12, alignSelf: 'center', backgroundColor: C.white, borderWidth: 2.6, borderColor: INK, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
            <Txt v="small" testID="mg-left">{t('pg.mg.left', { name })}</Txt>
          </View>
        ) : null}
        {phase === 'count' ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(250,247,237,0.55)' }}>
            <Txt v="game" testID="mg-count" style={{ fontSize: 96, lineHeight: 104 }}>{count || t('pg.mg.go')}</Txt>
          </View>
        ) : null}
        {phase === 'wait' ? (
          <Panel>
            <GamePet pet={g} mood="look" size={140} />
            <Txt v="title" center testID="mg-wait">{t('pg.mg.wait', { name })}</Txt>
            <Txt v="body" center color={C.muted}>{t('pg.mg.waitHint')}</Txt>
            <Btn label={t('pg.mg.cancel')} kind="ghost" onPress={close} />
          </Panel>
        ) : null}
        {phase === 'intro' ? (
          <Panel>
            <GamePet pet={g} mood="happy" size={140} />
            <Txt v="title" center>{t(`pg.mg.${run.game}.name` as Key, { name: g.name })}</Txt>
            <Txt v="body" center testID="mg-how" style={{ maxWidth: 320 }}>{t(`pg.mg.${run.game}.how` as Key, { name: g.name })}</Txt>
            {isCoop ? <Txt v="small" center color={C.muted}>{t(starter ? 'pg.mg.coopFirst' : 'pg.mg.coopSecond', { name })}</Txt> : null}
            {best?.partner != null && !isCoop ? <Txt v="small" center color={C.tomato} testID="mg-beat">{t('pg.mg.beat', { name, n: best.partner })}</Txt> : null}
            <Btn label={t('pg.mg.start')} onPress={go} testID="mg-start" />
          </Panel>
        ) : null}
        {phase === 'end' && (res || err) ? (
          <Panel>
            <GamePet pet={g} mood={res?.record ? 'happy' : res && res.score > 0 ? 'idle' : 'sad'} size={130} />
            <Txt v="small" color={C.muted}>{t('pg.mg.score')}</Txt>
            <Txt v="game" testID="mg-final" style={{ fontSize: 64, lineHeight: 70 }}>{res?.score ?? score}</Txt>
            {res?.record ? <Txt v="label" color={C.tomato} testID="mg-record">{t(isCoop ? 'pg.mg.recordCoop' : 'pg.mg.record')}</Txt> : null}
            {res && !res.record && res.best != null ? <Txt v="small" color={C.muted}>{t('pg.mg.best', { n: res.best })}</Txt> : null}
            {res && !isCoop && res.partner_best != null ? (
              <Txt v="small" color={C.muted} testID="mg-rival">{res.score > res.partner_best ? t('pg.mg.beatDone', { name }) : t('pg.mg.rival', { name, n: res.partner_best })}</Txt>
            ) : null}
            {res?.status === 'rejected' ? <Txt v="small" color={C.tomato} center>{t('pg.mg.rejected')}</Txt> : null}
            {res && res.status === 'done' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} testID="mg-coins">
                <NeedIcon k="coin" size={20} />
                <Txt v="label">{res.coins > 0 ? tn('pg.mg.coins', res.coins) : res.coins_left <= 0 ? t('pg.mg.limit') : t('pg.mg.noCoins')}</Txt>
              </View>
            ) : null}
            {err ? <Txt v="small" color={C.tomato} center testID="mg-err">{err}</Txt> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Btn label={t('pg.mg.other')} kind="ghost" onPress={close} testID="mg-other" />
              <Btn label={t('pg.mg.again')} onPress={() => void again()} testID="mg-again" />
            </View>
          </Panel>
        ) : null}
      </View>
    </View>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10, backgroundColor: C.cream }}>
      {children}
    </View>
  );
}
