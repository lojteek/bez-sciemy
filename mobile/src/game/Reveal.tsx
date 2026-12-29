// Odkrycie (wzór 02, prawy): kremowe tło, nagłówek z czerwonym podkreśleniem, polaroidy z imionami, pytanie do rozmowy.
import { useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { fmtDate, t } from '@/i18n';
import { brush, quad } from '@/lib/brush';
import type { Couple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { Icon } from '@/ui/icons';
import { Avatar, Btn, Card, Txt } from '@/ui/kit';
import { C, F, S } from '@/ui/theme';
import { StrokesView } from './DrawPad';
import { ANSWER, type Round } from './types';

export function Underlined({ text }: { text: string }) {
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <Txt v="h1" accessibilityRole="header">
        {text}
      </Txt>
      <Svg width="100%" height={14} viewBox="0 0 300 14" preserveAspectRatio="none" style={{ marginTop: -4 }}>
        <Path d={brush(quad([4, 9], [150, 3], [296, 8], 24), 6, 11, 0.5, 0.15)} fill={C.tomato} />
      </Svg>
    </View>
  );
}

function Polaroid({ name, photo, caption, tilt, tint }: { name: string; photo: string | null; caption: string; tilt: number; tint: string }) {
  return (
    <View accessible accessibilityLabel={`${name}: ${caption}`} style={{ flex: 1, backgroundColor: C.white, padding: 10, paddingBottom: 14, borderRadius: 6, transform: [{ rotate: `${tilt}deg` }], gap: 8, borderWidth: 1, borderColor: C.line }}>
      <View style={{ aspectRatio: 1, backgroundColor: tint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 2 }}>
        <Avatar name={name} photo={photo} size={110} tint={tint} />
      </View>
      <Txt style={{ fontFamily: F.semi, fontSize: 20, transform: [{ rotate: `${-tilt / 2}deg` }] }} center>
        {name}
      </Txt>
      <Txt v="small" center numberOfLines={3}>
        {caption}
      </Txt>
    </View>
  );
}

export function RevealBody({ r, couple, myId, onResolve }: { r: Round; couple: Couple; myId: string; onResolve: (ok: boolean) => void }) {
  const { width } = useWindowDimensions();
  const kind = ANSWER[r.m] ?? 'choice';
  const res = r.result ?? {};
  const me = couple.me;
  const p = couple.partner!;
  const name = (id?: string) => (id === me.id ? me.name : p.name);
  const opts = r.public.options ?? r.public.card?.o ?? [];
  const ans = (id: string) => (res.answers?.[id] ?? {}) as Record<string, unknown>;
  const talk = r.public.card?.talk;

  if (r.status !== 'revealed' || res.skipped) {
    return (
      <View style={{ gap: S.m, alignItems: 'center', paddingVertical: S.xl }}>
        <Eyes expression="closed" width={140} />
        <Txt v="h3">{r.status === 'timed_out' ? t('play.timeout') : t('play.skipped')}</Txt>
      </View>
    );
  }

  const pair = (capt: (id: string) => string) => (
    <View style={{ flexDirection: 'row', gap: S.m, paddingVertical: S.s }}>
      <Polaroid name={p.name} photo={p.photo} caption={capt(p.id)} tilt={-3} tint={C.lavender} />
      <Polaroid name={me.name} photo={me.photo} caption={capt(me.id)} tilt={3} tint={C.butter} />
    </View>
  );

  let head = '';
  let body: React.ReactNode = null;
  switch (kind) {
    case 'person': {
      head = res.pattern === 'same' ? t('play.who.same_self', { name: name(String(ans(me.id).pick)) }) : res.pattern === 'both_self' ? t('play.who.both_self') : t('play.who.both_partner');
      // polaroid pokazuje wskazaną osobę, podpis — kto ją wskazał
      const picked = (id: string) => (String(ans(id).pick) === me.id ? me : p);
      body = (
        <View style={{ flexDirection: 'row', gap: S.m, paddingVertical: S.s }}>
          {[p.id, me.id].map((id, i) => {
            const x = picked(id);
            return <Polaroid key={id} name={x.name} photo={x.photo} caption={t('play.choice_of', { name: name(id) })} tilt={i ? 3 : -3} tint={x.id === me.id ? C.butter : C.lavender} />;
          })}
        </View>
      );
      break;
    }
    case 'choice':
    case 'flag': {
      const lab = (id: string) => {
        const v = ans(id).pick;
        return kind === 'flag' ? t(`play.${v as 'red'}`) : r.public.q === 'when' ? fmtDate(String(opts[Number(v)])) : String(opts[Number(v)] ?? '');
      };
      head = res.truth !== undefined ? (res.correct?.[myId] ? t('play.guess_hit') : t('play.guess_miss')) : res.match ? t('play.match') : t('play.nomatch');
      body = pair(lab);
      break;
    }
    case 'text': {
      head = r.m === 'telepathy' ? (res.match ? t('play.match') : t('play.nomatch')) : t('play.talk');
      body = pair((id) => String(ans(id).text ?? ''));
      break;
    }
    case 'own_guess': {
      const auto = res.auto;
      const show = (v: unknown) => (auto ? String(opts[Number(v)] ?? '') : String(v ?? ''));
      head = res.same ? t('play.match') : t('play.nomatch');
      body = (
        <View style={{ gap: S.m }}>
          {pair((id) => show(ans(id).own))}
          {[me.id, p.id].map((id) => {
            const other = id === me.id ? p.id : me.id;
            const ok = res.correct?.[id];
            return (
              <View key={id} style={{ flexDirection: 'row', gap: S.s, alignItems: 'center' }}>
                <Icon name={ok === true ? 'check' : ok === false ? 'x' : 'clock'} color={ok ? C.online : ok === false ? C.tomatoDark : C.muted} />
                <Txt style={{ flex: 1 }}>
                  {name(id)} → {name(other)}: „{show(ans(id).guess)}”
                </Txt>
              </View>
            );
          })}
          {!auto && res.correct?.[p.id] == null ? (
            // osoba, której odpowiedź zgadywano, rozstrzyga trafność (tekst swobodny)
            <Card tint="butter" style={{ gap: S.s }}>
              <Txt v="title">{t('play.judge_q')}</Txt>
              <Txt>„{show(ans(p.id).guess)}”</Txt>
              <View style={{ flexDirection: 'row', gap: S.s }}>
                <Btn style={{ flex: 1 }} small label={t('common.yes')} onPress={() => onResolve(true)} testID="judge-yes" />
                <Btn style={{ flex: 1 }} small kind="outline" label={t('common.no')} onPress={() => onResolve(false)} testID="judge-no" />
              </View>
            </Card>
          ) : null}
        </View>
      );
      break;
    }
    case 'rank':
      head = t('play.rank_sim', { n: res.similarity ?? 0 });
      body = pair((id) => ((ans(id).order as number[] | undefined) ?? []).map((i, k) => `${k + 1}. ${opts[i]}`).join('\n'));
      break;
    case 'like':
      head = res.match ? t('play.swipe_match') : t('play.nomatch');
      body = <Eyes expression={res.match ? 'love' : 'side'} heart={res.match} width={180} style={{ alignSelf: 'center' }} />;
      break;
    case 'desire':
      head = t('common.done');
      body = <Txt color={C.muted}>{t('play.desire_note')}</Txt>;
      break;
    case 'bid':
      head = res.winner ? t('play.bid_win', { name: name(res.winner), bid: String(ans(res.winner).bid) }) : t('play.bid_tie');
      body = pair((id) => String(ans(id).bid ?? ''));
      break;
    case 'date':
      head = res.winner ? t('play.reflex_win', { name: name(res.winner) }) : t('play.reflex_tie');
      body = (
        <>
          <Txt v="title">{fmtDate(res.truth, { day: 'numeric', month: 'long', year: 'numeric' })}</Txt>
          {pair((id) => `${fmtDate(String(ans(id).date), { day: 'numeric', month: 'short', year: 'numeric' })} (±${res.off?.[id] ?? 0})`)}
        </>
      );
      break;
    case 'reflex':
      head = res.winner ? t('play.reflex_win', { name: name(res.winner) }) : t('play.reflex_tie');
      body = pair((id) => (ans(id).falstart ? t('play.reflex_false') : `${ans(id).ms} ms`));
      break;
    case 'draw':
      head = res.correct ? t('play.guess_hit') : t('play.guess_miss');
      body = (
        <View style={{ gap: S.s, alignItems: 'center' }}>
          <StrokesView strokes={res.strokes ?? []} size={Math.min(width - 40, 300)} />
          <Txt v="h3">{res.word}</Txt>
          <Txt>
            {name(res.guesser)}: „{res.guess}”
          </Txt>
        </View>
      );
      break;
    case 'twotruths':
      head = res.correct ? t('play.guess_hit') : t('play.guess_miss');
      body = (
        <View style={{ gap: S.s }}>
          {(res.statements as string[]).map((s, i) => (
            <Card key={i} tint={i === res.lie ? 'tomato' : 'cream'} border style={{ padding: S.m }}>
              <Txt v="title">{s}</Txt>
              {i === res.pick ? <Txt v="small">← {name(res.guesser)}</Txt> : null}
            </Card>
          ))}
        </View>
      );
      break;
    case 'photo':
      head = res.correct ? t('play.guess_hit') : t('play.guess_miss');
      body = (
        <Txt v="title">
          {res.answer} · {name(res.guesser)}: „{res.guess}” {res.points ? `(+${res.points})` : ''}
        </Txt>
      );
      break;
    default:
      head = t('common.done');
  }
  return (
    <View style={{ gap: S.l }}>
      <Underlined text={head} />
      {body}
      {talk ? (
        <View style={{ gap: 4 }}>
          <Txt v="kicker" color={C.muted}>
            {t('play.talk')}
          </Txt>
          <Txt v="h3">{talk}</Txt>
        </View>
      ) : null}
    </View>
  );
}
