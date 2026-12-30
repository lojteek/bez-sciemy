// Podgląd widżetu w aplikacji — ten sam układ, który renderują widżety natywne (SwiftUI / Glance) z migawki.
import { Image, View } from 'react-native';

import { fmtNum, t, type Key } from '@/i18n';
import { StrokesView } from '@/game/DrawPad';
import { Eyes, MOOD_EYES } from './Eyes';
import { Icon } from './icons';
import { Txt } from './kit';
import { C, TINT_BG, type Tint } from './theme';

export type Snapshot = {
  premium: boolean;
  names: { me: string; partner: string | null };
  counter: { start: string | null; mode: 'days' | 'ymd' };
  mood: { me: { expression: string; active: boolean } | null; partner: { expression: string; active: boolean; message?: string } | null };
  question: { q: string | null; state: string; partner_answered: boolean };
  heart: { kind: string; at: string } | null;
  countdown: { title: string; day: string; kind?: string } | null;
  streak: { current: number; best: number };
  photo: { url: string | null; title: string } | null;
  note: { text: string } | null;
  battery: { me: { level: number } | null; partner: { level: number } | null };
  eyes: { me: Record<string, string>; partner: Record<string, string> };
  distance: { km: number | string } | null;
  memories: { title: string; year: number }[];
  drawing: { pts: number[]; c?: string; w?: number }[] | null;
};
export type Size = 'small' | 'medium' | 'large' | 'lock';
export const DIM: Record<Size, [number, number]> = { small: [158, 158], medium: [338, 158], large: [338, 354], lock: [158, 72] };

const days = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso + 'T00:00:00').getTime()) / 864e5));

export function WidgetPreview({ kind, size, bg, names, s, now }: { kind: string; size: Size; bg: Tint; names: boolean; s?: Snapshot; now: number }) {
  const [w, h] = DIM[size];
  const lock = size === 'lock';
  const dark = bg === 'ink' || bg === 'tomato';
  const fg = lock ? C.cream : dark ? C.cream : C.ink;
  const nm = s ? (s.names.partner ? t('widget.names', { a: s.names.me, b: s.names.partner }) : s.names.me) : '';
  const pm = s?.mood.partner;
  let body: React.ReactNode = null;
  const big = size === 'small' || lock ? 28 : 40;
  switch (kind) {
    case 'counter': {
      const n = s?.counter.start ? days(s.counter.start, now) : null;
      body = (
        <Row>
          <View style={{ flex: 1 }}>
            <Txt v="h1" color={fg} style={{ fontSize: big, lineHeight: big + 4 }}>
              {n !== null ? `${fmtNum(n)} ${t('widget.days')}` : '—'}
            </Txt>
            {names && !lock ? <Txt color={fg}>{nm}</Txt> : null}
          </View>
          {size !== 'small' && !lock ? <Eyes expression="side" width={120} color={fg} heart /> : null}
        </Row>
      );
      break;
    }
    case 'mood':
      body = (
        <Row>
          <Eyes expression={pm?.active ? (MOOD_EYES[pm.expression]?.ex ?? 'open') : 'sleepy'} width={lock ? 60 : 96} color={fg} rays={pm?.active && MOOD_EYES[pm.expression]?.rays} />
          <View style={{ flex: 1 }}>
            {names && s?.names.partner ? (
              <Txt v="small" color={fg}>
                {s.names.partner}
              </Txt>
            ) : null}
            <Txt v="title" color={fg}>
              {pm?.active ? t(`mood.${pm.expression}` as Key) : t('widget.no_mood')}
            </Txt>
          </View>
        </Row>
      );
      break;
    case 'question':
      body = (
        <View style={{ gap: 6 }}>
          <Txt v="kicker" color={fg}>
            {t('today.question_kicker')}
          </Txt>
          <Txt v="title" color={fg} numberOfLines={size === 'large' ? 6 : 3}>
            {s?.question.q ?? '…'}
          </Txt>
          {s?.question.partner_answered ? (
            <Txt v="small" color={fg}>
              {t('widget.partner_answered')}
            </Txt>
          ) : null}
        </View>
      );
      break;
    case 'heart':
      body = (
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Icon name="heart" size={lock ? 28 : 48} color={dark ? C.cream : C.tomato} />
          {!lock ? (
            <Txt v="small" color={fg}>
              {t('widget.tap_heart')}
            </Txt>
          ) : null}
        </View>
      );
      break;
    case 'countdown':
      body = s?.countdown ? (
        <View>
          <Txt v="h1" color={fg} style={{ fontSize: big, lineHeight: big + 4 }}>
            {fmtNum(Math.max(0, -days(s.countdown.day, now)))}
          </Txt>
          <Txt v="small" color={fg} numberOfLines={1}>
            {t('widget.days_to', { what: s.countdown.title || t('cal.anniversary') })}
          </Txt>
        </View>
      ) : (
        <Txt color={fg}>{t('cal.none')}</Txt>
      );
      break;
    case 'streak':
      body = (
        <Row>
          <Icon name="flame" size={lock ? 24 : 40} color={dark ? C.cream : C.tomato} />
          <Txt v="h1" color={fg} style={{ fontSize: big, lineHeight: big + 4 }}>
            {fmtNum(s?.streak.current ?? 0)}
          </Txt>
        </Row>
      );
      break;
    case 'photo':
      body = s?.photo?.url ? (
        <Image source={{ uri: s.photo.url }} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} accessibilityLabel={s.photo.title} />
      ) : (
        <Txt color={fg}>{t('widget.no_photo')}</Txt>
      );
      break;
    case 'note':
      body = (
        <Txt v="title" color={fg} numberOfLines={4}>
          {s?.note?.text ? `„${s.note.text}”` : t('widget.no_note')}
        </Txt>
      );
      break;
    case 'battery': {
      const lv = s?.battery.partner?.level;
      body = (
        <View style={{ gap: 6 }}>
          <Txt v="small" color={fg}>
            {t('widget.battery')}
          </Txt>
          <View style={{ height: 22, borderRadius: 8, borderWidth: 2.5, borderColor: fg, padding: 2 }}>
            <View style={{ width: `${lv ?? 0}%`, height: '100%', borderRadius: 4, backgroundColor: dark || lock ? C.cream : C.tomato }} />
          </View>
          <Txt v="title" color={fg}>
            {lv !== undefined ? `${lv}%` : '—'}
          </Txt>
        </View>
      );
      break;
    }
    case 'eyes':
      body = (
        <Row>
          <Eyes expression="side" width={size === 'small' ? 120 : 130} color={fg} config={s?.eyes.me} />
          {size !== 'small' ? <Eyes expression="side" width={130} color={fg} config={s?.eyes.partner} /> : null}
        </Row>
      );
      break;
    case 'distance':
      body = (
        <View>
          <Txt v="h1" color={fg} style={{ fontSize: big, lineHeight: big + 4 }}>
            {s?.distance ? (s.distance.km === '<2' ? t('distance.close') : `${s.distance.km} km`) : '—'}
          </Txt>
          {!lock ? (
            <Txt v="small" color={fg}>
              {s?.distance ? t('widget.apart') : t('widget.distance_off')}
            </Txt>
          ) : null}
        </View>
      );
      break;
    case 'memories':
      body = (
        <View style={{ gap: 4 }}>
          <Txt v="kicker" color={fg}>
            {t('memory.on_this_day')}
          </Txt>
          {s?.memories.length ? s.memories.map((m) => <Txt key={m.title + m.year} v="title" color={fg} numberOfLines={1}>{`${m.year} · ${m.title}`}</Txt>) : <Txt color={fg}>{t('widget.no_memories')}</Txt>}
        </View>
      );
      break;
    case 'drawing':
      body = s?.drawing?.length ? <StrokesView strokes={s.drawing} size={Math.min(w, h) - 24} bg="transparent" /> : <Txt color={fg}>{t('widget.no_drawing')}</Txt>;
      break;
  }
  return (
    <View
      accessibilityLabel={t('widgets.preview_a11y', { kind: t(`widget.${kind}` as Key) })}
      style={{
        width: w,
        height: h,
        borderRadius: lock ? 20 : 24,
        backgroundColor: lock ? 'rgba(20,20,20,0.55)' : TINT_BG[bg],
        padding: lock ? 10 : 16,
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: bg === 'cream' && !lock ? 1 : 0,
        borderColor: C.line,
      }}
    >
      {body}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>{children}</View>;
}
