import { router } from 'expo-router';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useQuery } from '@/api/query';
import { fmtDate, t } from '@/i18n';
import { Btn, Card, Empty, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';

type Pin = { id: string; title: string; place: string; lat: number; lng: number; day: string };

/** Mapa podróży bez zewnętrznych map: pinezki wpisane ręcznie, rzutowane w obrębie ich własnego zakresu. */
export default function MapScreen() {
  const q = useQuery<{ pins: Pin[] }>('/space/map');
  const { width } = useWindowDimensions();
  const W = Math.min(width, 600) - S.page * 2;
  const H = W * 0.7;
  return (
    <Screen header={<Header title={t('feat.map')} />}>
      <Txt color={C.muted}>{t('map.hint')}</Txt>
      <QueryView q={q}>
        {(d) =>
          d.pins.length ? (
            <>
              <Card tint="lavender" style={{ padding: 0, overflow: 'hidden' }}>
                {(() => {
                  const la = d.pins.map((p) => p.lat);
                  const lo = d.pins.map((p) => p.lng);
                  const pad = 0.5;
                  const [a0, a1] = [Math.min(...la) - pad, Math.max(...la) + pad];
                  const [o0, o1] = [Math.min(...lo) - pad, Math.max(...lo) + pad];
                  const x = (v: number) => 24 + ((v - o0) / (o1 - o0 || 1)) * (W - 48);
                  const y = (v: number) => 24 + (1 - (v - a0) / (a1 - a0 || 1)) * (H - 48);
                  const route = d.pins.map((p, i) => `${i ? 'L' : 'M'}${x(p.lng).toFixed(1)} ${y(p.lat).toFixed(1)}`).join(' ');
                  return (
                    <Svg width={W} height={H} accessibilityLabel={t('map.a11y', { n: d.pins.length })}>
                      <Rect x={0} y={0} width={W} height={H} fill={C.lavender} />
                      <Path d={route} stroke={C.ink} strokeWidth={2} strokeDasharray="6 6" fill="none" />
                      {d.pins.map((p) => (
                        <Circle key={p.id} cx={x(p.lng)} cy={y(p.lat)} r={9} fill={C.tomato} stroke={C.ink} strokeWidth={2.5} />
                      ))}
                    </Svg>
                  );
                })()}
              </Card>
              <View style={{ gap: S.s }}>
                {d.pins.map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/us/memory/${p.id}`)} style={{ minHeight: 56, borderRadius: R.input, backgroundColor: C.white, padding: S.m }}>
                    <Txt v="title">{p.place || p.title}</Txt>
                    <Txt v="small" color={C.muted}>
                      {p.title} · {fmtDate(p.day, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </Txt>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <Empty text={t('map.empty')} expression="side" />
          )
        }
      </QueryView>
      <Btn label={t('memory.add')} icon="pin" onPress={() => router.push('/us/memory/new')} />
    </Screen>
  );
}
