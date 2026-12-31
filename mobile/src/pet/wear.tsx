// Garderoba: ilustracje ubrań nakładane na postać (pies i kot, widok z przodu i z profilu).
// Każdy element rysuje się w warstwie właściwej części ciała, więc rusza się razem z głową, tułowiem i łapami
// we wszystkich pozach i etapach rozwoju. Id = backend/app/petgame/shop.py.
import { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { INK } from './palette';
import { SW } from './parts';

export type Outfit = Record<string, string | undefined>;
export type WearGeo = {
  profile: boolean;
  head: { cx: number; cy: number; top: number; w: number }; // środek głowy, szczyt czaszki, pół szerokości
  eyes: { pts: [number, number][]; r: number };
  neck: { cx: number; cy: number; w: number; rot?: number }; // pół długości opaski
  body: { x1: number; x2: number; top: number; bot: number }; // obrys tułowia (z profilu przód = x2)
  back: { x: number; y: number; w: number }; // przód: barki; profil: grzbiet
  initial?: string; // pierwsza litera imienia na zawieszce
};

const W = '#FFFFFF';
const S2 = SW - 1.2;
const f1 = (n: number) => n.toFixed(1);

// ------------------------------------------------------------------ czapki (lokalnie: (0,0) = szczyt głowy, pół szerokości 60)
function hatArt(id: string, profile: boolean) {
  const fx = profile ? 26 : 0; // daszek/rondo do przodu z profilu
  switch (id) {
    case 'hat_beret':
      return (
        <G transform="rotate(-10)">
          <Ellipse cx={-6} cy={0} rx={54} ry={17} fill="#D64545" stroke={INK} strokeWidth={SW} />
          <Path d="M -48 4 Q -6 16 40 6" stroke="#A8322F" strokeWidth={4} fill="none" strokeLinecap="round" />
          <Path d="M -4 -16 l 2 -10 l 5 2 Z" fill="#D64545" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
        </G>
      );
    case 'hat_beanie':
    case 'hat_winter': {
      const red = id === 'hat_winter';
      const c = red ? '#E0463A' : '#4C8FD6';
      return (
        <G>
          {red && !profile ? (
            <G>
              <Path d="M -50 10 L -56 44 Q -48 50 -40 44 L -36 14 Z" fill={c} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
              <Path d="M 50 10 L 56 44 Q 48 50 40 44 L 36 14 Z" fill={c} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
              <Path d="M -48 47 v 12 M 48 47 v 12" stroke={W} strokeWidth={4} strokeLinecap="round" />
            </G>
          ) : null}
          <Path d="M -48 14 C -50 -34 50 -34 48 14 Z" fill={c} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {red ? <Path d="M -44 -6 l 11 -9 l 11 9 l 11 -9 l 11 9 l 11 -9 l 11 9 l 11 -9" stroke={W} strokeWidth={3.4} fill="none" strokeLinejoin="round" /> : (
            <Path d="M -26 -16 v 26 M -8 -24 v 34 M 10 -24 v 34 M 28 -16 v 26" stroke="#3A74B8" strokeWidth={3} strokeLinecap="round" />
          )}
          <Rect x={-52} y={6} width={104} height={16} rx={8} fill={red ? W : '#9ED3F2'} stroke={INK} strokeWidth={SW} />
          <Circle cx={0} cy={-34} r={11} fill={red ? W : '#F6C945'} stroke={INK} strokeWidth={S2} />
        </G>
      );
    }
    case 'hat_cap':
      return (
        <G>
          <Ellipse cx={fx ? 40 : 0} cy={12} rx={fx ? 34 : 52} ry={9} fill="#2F6FB0" stroke={INK} strokeWidth={SW} />
          <Path d="M -46 12 C -48 -36 48 -36 46 12 Z" fill="#4C8FD6" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M 0 -24 V 12" stroke="#2F6FB0" strokeWidth={3} />
          <Circle cx={0} cy={-25} r={4} fill="#2F6FB0" stroke={INK} strokeWidth={2} />
          <Circle cx={fx ? 10 : 0} cy={-4} r={9} fill={W} stroke={INK} strokeWidth={2.4} />
          <Circle cx={fx ? 10 : 0} cy={-4} r={3.4} fill={INK} />
        </G>
      );
    case 'hat_crown':
      return (
        <G>
          <Path d="M -42 14 L -46 -30 L -24 -10 L 0 -40 L 24 -10 L 46 -30 L 42 14 Z" fill="#F6C945" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Rect x={-42} y={4} width={84} height={10} fill="#E0A82E" />
          <Path d="M -42 14 L 42 14" stroke={INK} strokeWidth={SW} />
          <Circle cx={0} cy={-4} r={6} fill="#E0463A" stroke={INK} strokeWidth={2.2} />
          <Circle cx={-26} cy={0} r={4.5} fill="#4C8FD6" stroke={INK} strokeWidth={2} />
          <Circle cx={26} cy={0} r={4.5} fill="#5DAA4E" stroke={INK} strokeWidth={2} />
          <Circle cx={0} cy={-40} r={4} fill={W} stroke={INK} strokeWidth={2} />
        </G>
      );
    case 'hat_tophat':
      return (
        <G>
          <Ellipse cx={0} cy={8} rx={50} ry={10} fill="#2B2B33" stroke={INK} strokeWidth={SW} />
          <Path d="M -30 8 L -28 -60 Q 0 -66 28 -60 L 30 8 Z" fill="#2B2B33" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -30 -6 L 30 -6 L 30 -18 L -30 -18 Z" fill="#D64545" />
          <Ellipse cx={0} cy={-60} rx={28} ry={6} fill="#3A3A44" stroke={INK} strokeWidth={S2} />
          <Path d="M -18 -50 v 30" stroke="#55555F" strokeWidth={4} strokeLinecap="round" />
        </G>
      );
    case 'hat_party':
      return (
        <G transform="rotate(8)">
          <Path d="M -28 12 L 0 -64 L 28 12 Q 0 20 -28 12 Z" fill="#C77DFF" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -18 -14 L 16 -4 M -10 -38 L 9 -32 M -24 2 L 24 10" stroke="#F6C945" strokeWidth={5} strokeLinecap="round" />
          <Circle cx={0} cy={-66} r={8} fill="#FF8C7A" stroke={INK} strokeWidth={S2} />
          <Path d="M -24 16 Q -30 30 -22 40 M 24 16 Q 30 30 22 40" stroke={INK} strokeWidth={1.8} fill="none" />
        </G>
      );
    case 'flower_crown':
      return (
        <G>
          <Path d="M -54 16 Q 0 -10 54 16" stroke="#5DAA4E" strokeWidth={5} fill="none" strokeLinecap="round" />
          {[-44, -22, 0, 22, 44].map((x, i) => {
            const y = 12 + ((x / 54) ** 2) * 6 - 10;
            const c = ['#FF9EB5', '#F6C945', '#FF8C7A', '#C77DFF', '#9ED3F2'][i];
            return (
              <G key={x} transform={`translate(${x} ${y})`}>
                {[0, 72, 144, 216, 288].map((a) => (
                  <Ellipse key={a} cx={0} cy={-7} rx={5} ry={7} fill={c} stroke={INK} strokeWidth={1.8} transform={`rotate(${a})`} />
                ))}
                <Circle r={4} fill="#FFD43B" stroke={INK} strokeWidth={1.6} />
              </G>
            );
          })}
          <Path d="M -33 4 q -4 -10 4 -12 q 2 8 -4 12 M 33 4 q 4 -10 -4 -12 q -2 8 4 12" fill="#7FC36B" stroke={INK} strokeWidth={1.6} />
        </G>
      );
    case 'sunhat':
      return (
        <G>
          <Ellipse cx={0} cy={8} rx={80} ry={16} fill="#F4D58D" stroke={INK} strokeWidth={SW} />
          <Path d="M -36 8 C -38 -34 38 -34 36 8 Z" fill="#F4D58D" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -36 0 C -10 6 10 6 36 0 L 36 -8 C 10 -2 -10 -2 -36 -8 Z" fill="#FF8C7A" />
          <Path d="M 36 -4 q 18 2 24 14 q -16 2 -22 -8" fill="#FF8C7A" stroke={INK} strokeWidth={2} />
          <Path d="M -64 10 Q -40 18 -20 14 M 20 14 Q 40 18 64 10" stroke="#D9B46A" strokeWidth={3} fill="none" />
        </G>
      );
    case 'hat_cowboy':
      return (
        <G>
          <Path d="M -76 0 Q -70 18 -40 14 Q 0 22 40 14 Q 70 18 76 0 Q 60 8 40 6 L -40 6 Q -60 8 -76 0 Z" fill="#A66A3F" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -36 8 C -40 -30 -30 -40 -14 -34 Q 0 -26 14 -34 C 30 -40 40 -30 36 8 Z" fill="#B87A4B" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -36 0 Q 0 6 36 0 L 36 -8 Q 0 -2 -36 -8 Z" fill="#5A3A24" />
          <Path d="M 0 -26 v 18" stroke="#8E5A36" strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'hat_wizard':
      return (
        <G>
          <Ellipse cx={0} cy={8} rx={62} ry={12} fill="#5B3FA8" stroke={INK} strokeWidth={SW} />
          <Path d="M -34 8 L -6 -66 Q 6 -84 26 -78 Q 8 -70 8 -58 L 34 8 Z" fill="#6E52C2" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -10 -20 l 3 6 l 7 1 l -5 5 l 1 7 l -6 -3 l -6 3 l 1 -7 l -5 -5 l 7 -1 Z" fill="#F6C945" stroke={INK} strokeWidth={1.6} />
          <Circle cx={14} cy={-36} r={3} fill="#F6C945" />
          <Circle cx={-4} cy={-48} r={2.4} fill="#F6C945" />
        </G>
      );
    case 'hat_chef':
      return (
        <G>
          <Circle cx={-24} cy={-26} r={20} fill={W} stroke={INK} strokeWidth={SW} />
          <Circle cx={24} cy={-26} r={20} fill={W} stroke={INK} strokeWidth={SW} />
          <Circle cx={0} cy={-38} r={24} fill={W} stroke={INK} strokeWidth={SW} />
          <Rect x={-36} y={-20} width={72} height={34} rx={6} fill={W} stroke={INK} strokeWidth={SW} />
          <Path d="M -18 -14 v 22 M 0 -14 v 22 M 18 -14 v 22" stroke="#E3DCCD" strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'hat_pirate':
      return (
        <G>
          <Path d="M -66 8 Q -40 -50 0 -42 Q 40 -50 66 8 Q 0 -6 -66 8 Z" fill="#2B2B33" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -60 4 Q 0 -10 60 4" stroke="#F6C945" strokeWidth={3.4} fill="none" />
          <Circle cx={0} cy={-22} r={9} fill={W} stroke={INK} strokeWidth={2} />
          <Circle cx={-3} cy={-23} r={2} fill={INK} />
          <Circle cx={3} cy={-23} r={2} fill={INK} />
          <Path d="M -12 -8 l 24 -6 M -12 -14 l 24 6" stroke={W} strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'hat_bunny':
      return (
        <G>
          {[-1, 1].map((sd) => (
            <G key={sd} transform={`translate(${sd * 22} 4) rotate(${sd * 12})`}>
              <Path d="M -10 0 C -16 -40 -10 -70 0 -72 C 10 -70 16 -40 10 0 Z" fill={W} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
              <Path d="M -5 -4 C -8 -36 -5 -58 0 -60 C 5 -58 8 -36 5 -4 Z" fill="#FFC2D1" />
            </G>
          ))}
          <Path d="M -50 14 Q 0 -18 50 14" stroke="#FF9EB5" strokeWidth={8} fill="none" strokeLinecap="round" />
          <Path d="M -50 14 Q 0 -18 50 14" stroke={INK} strokeWidth={1.6} fill="none" />
        </G>
      );
    case 'hat_helmet':
      return (
        <G>
          <Path d="M -54 24 C -60 -38 60 -38 54 24 Q 0 14 -54 24 Z" fill="#E0463A" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -8 -28 C -10 -10 -10 6 -8 18 L 8 18 C 10 6 10 -10 8 -28 Z" fill={W} />
          <Path d="M -40 -4 l 10 -6 M 40 -4 l -10 -6" stroke="#A8322F" strokeWidth={4} strokeLinecap="round" />
          <Path d="M -54 24 Q 0 14 54 24" stroke={INK} strokeWidth={SW} fill="none" />
        </G>
      );
    case 'hat_bucket':
      return (
        <G>
          <Path d="M -64 16 L -40 2 L 40 2 L 64 16 Q 0 28 -64 16 Z" fill="#E8D3A2" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -38 4 L -32 -30 Q 0 -38 32 -30 L 38 4 Z" fill="#F2DFB3" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -36 -6 Q 0 0 36 -6" stroke="#5DAA4E" strokeWidth={5} fill="none" />
          <Path d="M -50 14 Q 0 22 50 14" stroke="#CDB37E" strokeWidth={2.4} fill="none" strokeDasharray="4 5" />
        </G>
      );
    case 'hat_headband':
      return (
        <G>
          <Path d="M -56 22 Q 0 -14 56 22" stroke="#5DAA4E" strokeWidth={14} fill="none" strokeLinecap="round" />
          <Path d="M -56 22 Q 0 -14 56 22" stroke={W} strokeWidth={3.4} fill="none" strokeLinecap="round" />
          <Path d="M -60 16 Q 0 -22 60 16 M -52 30 Q 0 -6 52 30" stroke={INK} strokeWidth={1.8} fill="none" />
        </G>
      );
    case 'hat_tiara':
      return (
        <G>
          <Path d="M -44 14 Q 0 -6 44 14" stroke="#C9CFD8" strokeWidth={6} fill="none" strokeLinecap="round" />
          <Path d="M -30 6 L -22 -12 L -12 4 L 0 -26 L 12 4 L 22 -12 L 30 6" stroke="#C9CFD8" strokeWidth={4.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Path d="M -30 6 L -22 -12 L -12 4 L 0 -26 L 12 4 L 22 -12 L 30 6" stroke={INK} strokeWidth={1.4} fill="none" strokeLinejoin="round" />
          <Path d="M 0 -20 l 6 8 l -6 8 l -6 -8 Z" fill="#9ED3F2" stroke={INK} strokeWidth={1.8} />
          <Circle cx={-22} cy={-10} r={3.6} fill="#FF9EB5" stroke={INK} strokeWidth={1.4} />
          <Circle cx={22} cy={-10} r={3.6} fill="#FF9EB5" stroke={INK} strokeWidth={1.4} />
        </G>
      );
    case 'hat_viking':
      return (
        <G>
          {[-1, 1].map((sd) => (
            <Path key={sd} transform={`scale(${sd} 1)`} d="M 34 -4 C 56 -10 70 -30 66 -58 C 60 -38 48 -26 30 -20 Z" fill="#F4ECDC" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          ))}
          <Path d="M -44 14 C -48 -34 48 -34 44 14 Z" fill="#9AA3AF" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -44 8 Q 0 16 44 8 L 44 -2 Q 0 6 -44 -2 Z" fill="#B87A4B" stroke={INK} strokeWidth={S2} />
          <Path d="M 0 -28 V 4" stroke="#B87A4B" strokeWidth={8} />
          {[-30, -14, 14, 30].map((x) => <Circle key={x} cx={x} cy={4} r={2.4} fill="#F6C945" />)}
        </G>
      );
    case 'hat_propeller':
      return (
        <G>
          <Path d="M -44 12 C -46 -30 46 -30 44 12 Z" fill="#F6C945" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M -44 12 C -40 -12 -20 -22 0 -22 L 0 12 Z" fill="#E0463A" />
          <Path d="M 0 -22 C 20 -22 40 -12 44 12 L 22 12 Z" fill="#4C8FD6" />
          <Path d="M -44 12 C -46 -30 46 -30 44 12 Z" fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Ellipse cx={0} cy={12} rx={50} ry={6} fill="#5DAA4E" stroke={INK} strokeWidth={S2} />
          <Line x1={0} y1={-22} x2={0} y2={-34} stroke={INK} strokeWidth={3} />
          <Path d="M -30 -36 Q 0 -44 0 -36 Q 0 -28 -30 -36 Z M 30 -36 Q 0 -28 0 -36 Q 0 -44 30 -36 Z" fill="#E0463A" stroke={INK} strokeWidth={2} />
        </G>
      );
    default:
      return null;
  }
}

// ------------------------------------------------------------------ okulary
function lens(id: string, x: number, y: number, r: number, k: number) {
  switch (id) {
    case 'gl_heart':
      return <Path key={k} d={`M ${x} ${y + r} C ${x - r * 1.5} ${y} ${x - r} ${y - r * 1.2} ${x} ${y - r * 0.4} C ${x + r} ${y - r * 1.2} ${x + r * 1.5} ${y} ${x} ${y + r} Z`} fill="#FF6B8B" fillOpacity={0.55} stroke="#D6335A" strokeWidth={SW} strokeLinejoin="round" />;
    case 'gl_star': {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 ? r * 0.55 : r * 1.2;
        return `${f1(x + Math.cos(a) * rr)} ${f1(y + Math.sin(a) * rr)}`;
      }).join(' L ');
      return <Path key={k} d={`M ${pts} Z`} fill="#F6C945" fillOpacity={0.45} stroke="#E0A82E" strokeWidth={SW - 0.6} strokeLinejoin="round" />;
    }
    case 'gl_square':
    case 'gl_nerd':
      return <Rect key={k} x={x - r * 1.1} y={y - r * 0.9} width={r * 2.2} height={r * 1.8} rx={r * 0.35} fill="#DDF0F7" fillOpacity={0.3} stroke={id === 'gl_nerd' ? INK : '#8E5A36'} strokeWidth={id === 'gl_nerd' ? SW + 1.4 : SW} />;
    case 'gl_aviator':
      return <Path key={k} d={`M ${x - r * 1.1} ${y - r * 0.7} L ${x + r * 1.1} ${y - r * 0.7} C ${x + r * 1.2} ${y + r * 0.6} ${x + r * 0.3} ${y + r * 1.2} ${x} ${y + r * 1.1} C ${x - r * 0.8} ${y + r} ${x - r * 1.2} ${y + r * 0.4} ${x - r * 1.1} ${y - r * 0.7} Z`} fill="#3A4A5A" fillOpacity={0.78} stroke="#D9B44A" strokeWidth={SW - 0.8} strokeLinejoin="round" />;
    case 'gl_cateye':
      return <Path key={k} d={`M ${x - r * 1.1} ${y - r * 0.2} Q ${x - r * 1.2} ${y - r * 1.1} ${x} ${y - r * 0.9} L ${x + r * 1.5} ${y - r * 1.3} Q ${x + r * 1.3} ${y + r} ${x} ${y + r} Q ${x - r * 1.1} ${y + r * 0.9} ${x - r * 1.1} ${y - r * 0.2} Z`} fill="#FFC2D1" fillOpacity={0.35} stroke="#D6335A" strokeWidth={SW} strokeLinejoin="round" />;
    case 'gl_3d':
      return <Rect key={k} x={x - r * 1.05} y={y - r * 0.75} width={r * 2.1} height={r * 1.5} fill={k === 0 ? '#E0463A' : '#4C8FD6'} fillOpacity={0.55} stroke={W} strokeWidth={SW} />;
    case 'gl_goggles':
      return (
        <G key={k}>
          <Circle cx={x} cy={y} r={r * 1.15} fill="#9ED3F2" fillOpacity={0.4} stroke="#5A5F6A" strokeWidth={SW + 2} />
          <Circle cx={x} cy={y} r={r * 1.15} fill="none" stroke={INK} strokeWidth={1.4} />
        </G>
      );
    case 'gl_shades':
      return <Rect key={k} x={x - r * 1.15} y={y - r * 0.75} width={r * 2.3} height={r * 1.55} rx={r * 0.7} fill="#1E1E24" fillOpacity={0.85} stroke={INK} strokeWidth={SW} />;
    case 'gl_tiny':
      return <Circle key={k} cx={x} cy={y + r * 0.7} r={r * 0.62} fill="#DDF0F7" fillOpacity={0.35} stroke="#B8902E" strokeWidth={SW - 1.4} />;
    case 'gl_flower':
      return (
        <G key={k}>
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <Ellipse key={a} cx={x} cy={y - r * 1.15} rx={r * 0.42} ry={r * 0.5} fill="#FF9EB5" stroke={INK} strokeWidth={1.6} transform={`rotate(${a} ${f1(x)} ${f1(y)})`} />
          ))}
          <Circle cx={x} cy={y} r={r * 0.95} fill="#FFF6C9" fillOpacity={0.35} stroke="#F6C945" strokeWidth={SW - 0.6} />
        </G>
      );
    default: // okrągłe, monokl
      return <Circle key={k} cx={x} cy={y} r={r} fill="#DDF0F7" fillOpacity={0.28} stroke={INK} strokeWidth={SW - 0.8} />;
  }
}

function FaceWear({ id, g }: { id: string; g: WearGeo }) {
  const r = g.eyes.r * 1.3;
  const pts = g.eyes.pts;
  if (id === 'gl_pixel') {
    const px = r * 0.42;
    const row = (x: number, y: number) => (
      <G>
        <Rect x={x - r * 1.2} y={y - px * 1.4} width={r * 2.4} height={px * 2} fill={INK} />
        <Rect x={x - r * 0.9} y={y + px * 0.6} width={r * 1.8} height={px} fill={INK} />
        <Rect x={x - r * 0.9} y={y - px * 1.0} width={px} height={px} fill={W} />
      </G>
    );
    return (
      <G>
        {pts.map(([x, y], i) => <G key={i}>{row(x, y)}</G>)}
        {pts.length === 2 ? <Rect x={pts[0][0]} y={pts[0][1] - px * 1.4} width={pts[1][0] - pts[0][0]} height={px} fill={INK} /> : null}
      </G>
    );
  }
  if (id === 'gl_visor') {
    const [a, b2] = [pts[0], pts[pts.length - 1]];
    const x0 = Math.min(a[0], b2[0]) - r * 1.3;
    const x1 = Math.max(a[0], b2[0]) + r * 1.3;
    return <Path d={`M ${x0} ${a[1] - r * 0.8} L ${x1} ${a[1] - r * 0.8} Q ${x1 + 6} ${a[1] + r * 0.9} ${x1 - 10} ${a[1] + r * 0.8} L ${x0 + 10} ${a[1] + r * 0.8} Q ${x0 - 6} ${a[1] + r * 0.9} ${x0} ${a[1] - r * 0.8} Z`} fill="#5BD1E0" fillOpacity={0.55} stroke={INK} strokeWidth={SW - 0.6} strokeLinejoin="round" />;
  }
  if (id === 'gl_monocle') {
    const [x, y] = pts[pts.length - 1];
    return (
      <G>
        <Path d={`M ${x + r * 0.3} ${y + r} Q ${x + r * 1.3} ${y + r * 3} ${x + r * 0.2} ${y + r * 4}`} stroke="#D9B44A" strokeWidth={2} fill="none" />
        <Circle cx={x} cy={y} r={r * 1.05} fill="#DDF0F7" fillOpacity={0.3} stroke="#D9B44A" strokeWidth={SW} />
      </G>
    );
  }
  const frame = id === 'gl_aviator' ? '#D9B44A' : id === 'gl_nerd' || id === 'gl_shades' ? INK : id === 'gl_square' ? '#8E5A36' : id === 'gl_heart' || id === 'gl_cateye' ? '#D6335A' : id === 'gl_3d' ? W : id === 'gl_goggles' ? '#5A5F6A' : id === 'gl_star' ? '#E0A82E' : id === 'gl_tiny' ? '#B8902E' : INK;
  const ty = id === 'gl_tiny' ? r * 0.7 : 0;
  return (
    <G>
      {pts.length === 2 ? (
        <Path d={`M ${pts[0][0] + r * 0.8} ${pts[0][1] - r * 0.15 + ty} Q ${(pts[0][0] + pts[1][0]) / 2} ${pts[0][1] - r * 0.6 + ty} ${pts[1][0] - r * 0.8} ${pts[1][1] - r * 0.15 + ty}`} stroke={frame} strokeWidth={SW - 1} fill="none" strokeLinecap="round" />
      ) : (
        // z profilu: zausznik do ucha
        <Path d={`M ${pts[0][0] - r * 0.9} ${pts[0][1] - r * 0.1 + ty} L ${g.head.cx - g.head.w * 0.35} ${pts[0][1] - r * 0.4}`} stroke={frame} strokeWidth={SW - 1} strokeLinecap="round" />
      )}
      {id === 'gl_goggles' && pts.length === 2 ? <Path d={`M ${pts[0][0] - r * 1.2} ${pts[0][1]} L ${g.head.cx - g.head.w} ${pts[0][1] - 4} M ${pts[1][0] + r * 1.2} ${pts[1][1]} L ${g.head.cx + g.head.w} ${pts[1][1] - 4}`} stroke="#5A5F6A" strokeWidth={6} strokeLinecap="round" /> : null}
      {pts.map(([x, y], i) => lens(id, x, y, r, i))}
      {id === 'gl_nerd' && pts.length === 2 ? <Rect x={(pts[0][0] + pts[1][0]) / 2 - 5} y={pts[0][1] - r * 0.5} width={10} height={r * 0.8} fill={W} stroke={INK} strokeWidth={1.4} /> : null}
      {id === 'gl_shades' || id === 'gl_aviator' ? pts.map(([x, y], i) => <Path key={'g' + i} d={`M ${x - r * 0.6} ${y - r * 0.3} l ${r * 0.5} ${-r * 0.2}`} stroke={W} strokeWidth={2.6} strokeLinecap="round" opacity={0.7} />) : null}
    </G>
  );
}

// ------------------------------------------------------------------ szyja
function NeckWear({ id, g }: { id: string; g: WearGeo }) {
  const { cx, cy, w } = g.neck;
  const prof = g.profile;
  const band = (color: string, hgt = 10, extra?: React.ReactNode) => (
    <G>
      <Path d={prof ? `M ${cx - hgt / 2} ${cy - w} h ${hgt} v ${w * 2} h ${-hgt} Z` : `M ${cx - w} ${cy - hgt / 2} Q ${cx} ${cy + hgt * 0.4} ${cx + w} ${cy - hgt / 2} L ${cx + w} ${cy + hgt / 2} Q ${cx} ${cy + hgt * 1.4} ${cx - w} ${cy + hgt / 2} Z`} fill={color} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
      {extra}
    </G>
  );
  const hang = prof ? { x: cx + 4, y: cy + w + 6 } : { x: cx, y: cy + 14 }; // punkt zawieszki
  const tag = (shape: 'circle' | 'bone' | 'heart', color: string) => (
    <G>
      <Line x1={hang.x} y1={hang.y - 8} x2={hang.x} y2={hang.y - 2} stroke={INK} strokeWidth={2} />
      {shape === 'bone' ? (
        <Path d={`M ${hang.x - 11} ${hang.y + 1} a 4 4 0 1 1 4 -4 h 14 a 4 4 0 1 1 4 4 a 4 4 0 1 1 -4 4 h -14 a 4 4 0 1 1 -4 -4 Z`} fill={color} stroke={INK} strokeWidth={2} />
      ) : shape === 'heart' ? (
        <Path d={`M ${hang.x} ${hang.y + 10} C ${hang.x - 12} ${hang.y + 2} ${hang.x - 8} ${hang.y - 8} ${hang.x} ${hang.y - 2} C ${hang.x + 8} ${hang.y - 8} ${hang.x + 12} ${hang.y + 2} ${hang.x} ${hang.y + 10} Z`} fill={color} stroke={INK} strokeWidth={2} />
      ) : (
        <Circle cx={hang.x} cy={hang.y + 3} r={7.5} fill={color} stroke={INK} strokeWidth={2} />
      )}
      {g.initial && shape !== 'heart' ? (
        <SvgText x={hang.x} y={hang.y + (shape === 'bone' ? 4.4 : 6.6)} fontSize={shape === 'bone' ? 8 : 9} fontWeight="700" fill={INK} textAnchor="middle">{g.initial}</SvgText>
      ) : null}
    </G>
  );
  switch (id) {
    case 'scarf_red':
    case 'scarf_leaf': {
      const c = id === 'scarf_red' ? '#E0463A' : '#E8893A';
      const c2 = id === 'scarf_red' ? W : '#5DAA4E';
      return (
        <G>
          {band(c, 16, null)}
          <Path d={prof ? `M ${cx + 2} ${cy + w - 4} L ${cx - 6} ${cy + w + 34} L ${cx + 12} ${cy + w + 36} L ${cx + 14} ${cy + w - 2} Z` : `M ${cx + w * 0.35} ${cy + 4} L ${cx + w * 0.45} ${cy + 46} L ${cx + w * 0.85} ${cy + 44} L ${cx + w * 0.7} ${cy + 2} Z`} fill={c} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
          <Path d={prof ? `M ${cx - 4} ${cy + w + 22} l 15 1` : `M ${cx + w * 0.45} ${cy + 30} L ${cx + w * 0.82} ${cy + 29}`} stroke={c2} strokeWidth={4} strokeLinecap="round" />
          {!prof ? <Path d={`M ${cx - w * 0.6} ${cy - 2} v 10 M ${cx - w * 0.2} ${cy + 1} v 10 M ${cx + w * 0.2} ${cy + 1} v 10`} stroke={c2} strokeWidth={3} strokeLinecap="round" /> : null}
          <Path d={prof ? `M ${cx - 6} ${cy + w + 36} l -2 6 M ${cx + 3} ${cy + w + 37} l 0 6 M ${cx + 11} ${cy + w + 37} l 2 6` : `M ${cx + w * 0.5} ${cy + 46} l -1 6 M ${cx + w * 0.65} ${cy + 46} l 0 6 M ${cx + w * 0.8} ${cy + 45} l 1 6`} stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </G>
      );
    }
    case 'collar_leather':
      return <G>{band('#8E5A36', 10, <Rect x={prof ? cx - 6 : cx - w * 0.55} y={prof ? cy - w * 0.4 : cy - 6} width={10} height={10} fill="none" stroke="#D9B44A" strokeWidth={2.4} />)}{tag('bone', '#F6C945')}</G>;
    case 'collar_studs':
      return (
        <G>
          {band('#2B2B33', 11)}
          {[-0.75, -0.4, 0, 0.4, 0.75].map((k) => (
            <Circle key={k} cx={prof ? cx : cx + k * w} cy={prof ? cy + k * w : cy + 1 + (1 - k * k) * 4} r={2.8} fill="#C9CFD8" stroke={INK} strokeWidth={1.2} />
          ))}
        </G>
      );
    case 'collar_bell':
      return (
        <G>
          {band('#E0463A', 9)}
          <Path d={`M ${hang.x - 8} ${hang.y + 6} Q ${hang.x - 8} ${hang.y - 6} ${hang.x} ${hang.y - 6} Q ${hang.x + 8} ${hang.y - 6} ${hang.x + 8} ${hang.y + 6} Z`} fill="#F6C945" stroke={INK} strokeWidth={2} />
          <Path d={`M ${hang.x - 9} ${hang.y + 6} h 18`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
          <Circle cx={hang.x} cy={hang.y + 8} r={2} fill={INK} />
        </G>
      );
    case 'bandana_red':
      return (
        <G>
          <Path d={prof ? `M ${cx - 4} ${cy - w} L ${cx + 30} ${cy + w * 0.4} L ${cx - 4} ${cy + w} Z` : `M ${cx - w} ${cy - 4} L ${cx + w} ${cy - 4} L ${cx} ${cy + w * 0.9} Z`} fill="#E0463A" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
          {(prof ? [[cx + 6, cy - 4], [cx + 14, cy + 6], [cx + 4, cy + 12]] : [[cx - w * 0.4, cy + 4], [cx + w * 0.3, cy + 6], [cx, cy + 20], [cx - w * 0.1, cy + 10]]).map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.6} fill={W} />)}
        </G>
      );
    case 'bowtie':
      return (
        <G transform={prof ? `translate(${cx + 6} ${cy + w - 6}) scale(0.7)` : `translate(${cx} ${cy + 4})`}>
          <Path d="M 0 0 L -20 -12 L -20 12 Z M 0 0 L 20 -12 L 20 12 Z" fill="#E0463A" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
          <Rect x={-5} y={-6} width={10} height={12} rx={3} fill="#A8322F" stroke={INK} strokeWidth={2} />
          <Circle cx={-12} cy={-2} r={2} fill={W} />
          <Circle cx={12} cy={3} r={2} fill={W} />
        </G>
      );
    case 'neck_pearls': {
      const n = 9;
      return (
        <G>
          {Array.from({ length: n }, (_, i) => {
            const k = i / (n - 1) * 2 - 1;
            const x = prof ? cx + Math.sin(k) * 3 : cx + k * w;
            const y = prof ? cy + k * w : cy + 4 + (1 - k * k) * 10;
            return <Circle key={i} cx={x} cy={y} r={4.6} fill="#FFF8EE" stroke={INK} strokeWidth={1.6} />;
          })}
        </G>
      );
    }
    case 'neck_heart':
      return (
        <G>
          <Path d={prof ? `M ${cx} ${cy - w} L ${cx} ${cy + w}` : `M ${cx - w} ${cy - 2} Q ${cx} ${cy + 12} ${cx + w} ${cy - 2}`} stroke="#D9B44A" strokeWidth={2.6} fill="none" />
          {tag('heart', '#FF6B8B')}
        </G>
      );
    case 'neck_bone':
      return <G>{band('#4C8FD6', 10)}{tag('bone', W)}</G>;
    default:
      return null;
  }
}

// ------------------------------------------------------------------ tułów: ubrania i kostiumy
type Garment = { base: string; trim: string; cover: number; pattern?: string; hood?: string; extra?: string };
const GARMENTS: Record<string, Garment> = {
  tee_stripe: { base: W, trim: '#4C8FD6', cover: 0.62, pattern: 'stripe' },
  tee_heart: { base: '#FFC2D1', trim: '#FF6B8B', cover: 0.62, pattern: 'heart' },
  tee_mint: { base: '#A8E6CF', trim: '#5DAA4E', cover: 0.6 },
  tee_star: { base: '#2F6FB0', trim: '#F6C945', cover: 0.62, pattern: 'star' },
  tee_dots: { base: '#F6C945', trim: W, cover: 0.62, pattern: 'dots' },
  tee_eye: { base: '#2B2B33', trim: '#FF402D', cover: 0.62, pattern: 'eye' },
  hoodie_grey: { base: '#A9AFB8', trim: '#8A919C', cover: 0.86, pattern: 'pocket', hood: '#A9AFB8' },
  hoodie_pink: { base: '#FF9EB5', trim: '#E87A96', cover: 0.86, pattern: 'pocket', hood: '#FF9EB5' },
  hoodie_bear: { base: '#B87A4B', trim: '#8E5A36', cover: 0.86, pattern: 'pocket', hood: '#B87A4B', extra: 'bear' },
  hoodie_black: { base: '#33333C', trim: '#FF402D', cover: 0.86, pattern: 'pocket', hood: '#33333C' },
  sweater_knit: { base: '#E8D3A2', trim: '#CDB37E', cover: 0.8, pattern: 'knit' },
  sweater_xmas: { base: '#D64545', trim: W, cover: 0.8, pattern: 'xmas' },
  sweater_turtle: { base: '#5B3FA8', trim: '#45308A', cover: 0.8, pattern: 'rib', extra: 'turtle' },
  raincoat: { base: '#F6C945', trim: '#E0A82E', cover: 0.92, pattern: 'buttons', hood: '#F6C945' },
  tutu: { base: '#FFC2D1', trim: '#FF9EB5', cover: 0.55, extra: 'tutu' },
  dress_flower: { base: '#9ED3F2', trim: '#4C8FD6', cover: 0.75, pattern: 'flowers', extra: 'skirt' },
  costume_bee: { base: '#F6C945', trim: INK, cover: 1, pattern: 'bee', extra: 'bee' },
  costume_dino: { base: '#7FC36B', trim: '#5DAA4E', cover: 1, pattern: 'belly', hood: '#7FC36B', extra: 'dino' },
  costume_hero: { base: '#4C8FD6', trim: '#E0463A', cover: 1, pattern: 'emblem', extra: 'hero' },
  costume_lion: { base: '#E8B04A', trim: '#B8772E', cover: 1, pattern: 'belly', extra: 'lion' },
  costume_pumpkin: { base: '#F28C28', trim: '#C9661A', cover: 1, pattern: 'ribs', extra: 'pumpkin' },
};

function star(x: number, y: number, r: number, fill: string) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${f1(x + Math.cos(a) * rr)} ${f1(y + Math.sin(a) * rr)}`;
  }).join(' L ');
  return <Path d={`M ${pts} Z`} fill={fill} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />;
}

function BodyWear({ id, g, clip }: { id: string; g: WearGeo; clip: string }) {
  const gm = GARMENTS[id];
  if (!gm) return null;
  const { x1, x2, top, bot } = g.body;
  const H = bot - top;
  const L = x2 - x1;
  // obszar ubrania: z przodu od szyi w dół, z profilu od piersi (x2) do tyłu
  const region = g.profile
    ? { x: x2 - L * gm.cover - 4, y: top - 30, w: L * gm.cover + 40, h: H + 60 }
    : { x: x1 - 30, y: top - 30, w: L + 60, h: 30 + H * gm.cover };
  const hemD = g.profile
    ? `M ${region.x} ${top - 30} L ${region.x} ${bot + 30}`
    : `M ${x1 - 30} ${region.y + region.h} L ${x2 + 30} ${region.y + region.h}`;
  const cx = g.profile ? x2 - L * 0.22 : (x1 + x2) / 2; // pierś
  const cyc = g.profile ? top + H * 0.5 : top + H * 0.34;
  const pat = () => {
    switch (gm.pattern) {
      case 'stripe':
        return Array.from({ length: 7 }, (_, i) => g.profile
          ? <Rect key={i} x={region.x + i * 18} y={top - 30} width={8} height={H + 60} fill={gm.trim} />
          : <Rect key={i} x={x1 - 30} y={top + i * 16} width={L + 60} height={7} fill={gm.trim} />);
      case 'heart':
        return <Path d={`M ${cx} ${cyc + 14} C ${cx - 20} ${cyc} ${cx - 12} ${cyc - 16} ${cx} ${cyc - 6} C ${cx + 12} ${cyc - 16} ${cx + 20} ${cyc} ${cx} ${cyc + 14} Z`} fill={gm.trim} stroke={INK} strokeWidth={1.8} />;
      case 'star':
        return star(cx, cyc, 15, gm.trim);
      case 'emblem':
        return <G><Circle cx={cx} cy={cyc} r={17} fill={W} stroke={INK} strokeWidth={2} />{star(cx, cyc, 12, '#F6C945')}<Rect x={x1 - 30} y={g.profile ? top - 30 : bot - H * 0.28} width={g.profile ? 0 : L + 60} height={8} fill="#F6C945" /></G>;
      case 'dots':
        return Array.from({ length: 24 }, (_, i) => <Circle key={i} cx={region.x + 10 + (i % 6) * 22 + (Math.floor(i / 6) % 2) * 11} cy={top - 10 + Math.floor(i / 6) * 20} r={4.2} fill={gm.trim} />);
      case 'eye':
        // znak Bez Ściemy: oko z brwią
        return (
          <G>
            <Ellipse cx={cx} cy={cyc + 2} rx={15} ry={11} fill={W} stroke={W} strokeWidth={1} />
            <Circle cx={cx + 3} cy={cyc + 3} r={6} fill={INK} />
            <Circle cx={cx + 5} cy={cyc + 1} r={2} fill={W} />
            <Path d={`M ${cx - 16} ${cyc - 14} Q ${cx} ${cyc - 22} ${cx + 16} ${cyc - 12}`} stroke={gm.trim} strokeWidth={5} fill="none" strokeLinecap="round" />
          </G>
        );
      case 'pocket':
        return g.profile
          ? <Path d={`M ${cx - 20} ${cyc + 4} L ${cx + 10} ${cyc + 4} L ${cx + 6} ${bot} L ${cx - 24} ${bot} Z`} fill={gm.trim} stroke={INK} strokeWidth={1.8} />
          : (
            <G>
              <Path d={`M ${cx - 26} ${bot - H * 0.36} L ${cx + 26} ${bot - H * 0.36} L ${cx + 32} ${bot - H * 0.14} L ${cx - 32} ${bot - H * 0.14} Z`} fill={gm.trim} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
              <Path d={`M ${cx - 6} ${top + 4} l -3 22 M ${cx + 6} ${top + 4} l 3 22`} stroke={W} strokeWidth={2.4} strokeLinecap="round" />
            </G>
          );
      case 'knit':
        return Array.from({ length: 8 }, (_, i) => {
          const x = region.x + 8 + i * (g.profile ? 16 : (L + 40) / 8);
          return <Path key={i} d={`M ${x} ${top - 20} q 5 8 0 16 q -5 8 0 16 q 5 8 0 16 q -5 8 0 16 q 5 8 0 16 q -5 8 0 16`} stroke={gm.trim} strokeWidth={3} fill="none" />;
        });
      case 'rib':
        return Array.from({ length: 12 }, (_, i) => <Line key={i} x1={region.x + 6 + i * 12} y1={top - 20} x2={region.x + 6 + i * 12} y2={bot + 20} stroke={gm.trim} strokeWidth={3} />);
      case 'xmas':
        return (
          <G>
            <Path d={g.profile ? '' : `M ${x1 - 30} ${top + H * 0.36} l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10 l 10 -10 l 10 10`} stroke={gm.trim} strokeWidth={4} fill="none" strokeLinejoin="round" />
            {g.profile ? <Path d={`M ${x2 - L * 0.5} ${top - 20} l 10 10 l -10 10 l 10 10 l -10 10 l 10 10 l -10 10 l 10 10`} stroke={gm.trim} strokeWidth={4} fill="none" /> : null}
            {[[cx - 22, cyc - 8], [cx + 22, cyc - 4], [cx, cyc + 26]].map(([x, y], i) => (
              <Path key={i} d={`M ${x - 6} ${y} h 12 M ${x} ${y - 6} v 12 M ${x - 4} ${y - 4} l 8 8 M ${x + 4} ${y - 4} l -8 8`} stroke={W} strokeWidth={2} strokeLinecap="round" />
            ))}
            <Circle cx={cx} cy={top + 6} r={6} fill="#5DAA4E" stroke={INK} strokeWidth={1.6} />
          </G>
        );
      case 'buttons':
        return [0.2, 0.42, 0.64].map((k) => <Circle key={k} cx={g.profile ? x2 - 10 : cx} cy={g.profile ? top + H * (0.2 + k) : top + H * k} r={4} fill="#E0A82E" stroke={INK} strokeWidth={1.6} />);
      case 'flowers':
        return [[cx - 24, cyc], [cx + 20, cyc - 10], [cx + 4, cyc + 22], [cx - 34, cyc + 30], [cx + 34, cyc + 26]].map(([x, y], i) => (
          <G key={i} transform={`translate(${x} ${y})`}>
            {[0, 90, 180, 270].map((a) => <Circle key={a} cx={0} cy={-5} r={4} fill={W} transform={`rotate(${a})`} />)}
            <Circle r={2.6} fill="#F6C945" />
          </G>
        ));
      case 'bee':
        return Array.from({ length: 6 }, (_, i) => g.profile
          ? <Rect key={i} x={x1 - 20 + i * 26} y={top - 30} width={12} height={H + 60} fill={INK} />
          : <Rect key={i} x={x1 - 30} y={top + 8 + i * 22} width={L + 60} height={11} fill={INK} />);
      case 'belly':
        return <Ellipse cx={cx} cy={g.profile ? bot - 4 : top + H * 0.58} rx={g.profile ? L * 0.32 : L * 0.28} ry={g.profile ? H * 0.3 : H * 0.38} fill={id === 'costume_lion' ? '#F6DFA4' : '#C9EAB6'} />;
      case 'ribs':
        return Array.from({ length: 5 }, (_, i) => g.profile
          ? <Path key={i} d={`M ${x1 + L * (0.15 + i * 0.18)} ${top - 4} Q ${x1 + L * (0.1 + i * 0.18)} ${(top + bot) / 2} ${x1 + L * (0.15 + i * 0.18)} ${bot + 4}`} stroke={gm.trim} strokeWidth={3} fill="none" />
          : <Path key={i} d={`M ${x1 + L * (0.1 + i * 0.2)} ${top} Q ${x1 + L * (0.1 + i * 0.2) + (i - 2) * 6} ${(top + bot) / 2} ${x1 + L * (0.1 + i * 0.2)} ${bot}`} stroke={gm.trim} strokeWidth={3} fill="none" />);
      default:
        return null;
    }
  };
  const cid = clip + 'w';
  return (
    <G clipPath={`url(#${clip})`}>
      <Defs>
        <ClipPath id={cid}>
          <Rect x={region.x} y={region.y} width={region.w} height={region.h} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${cid})`}>
        <Rect x={region.x} y={region.y} width={region.w} height={region.h} fill={gm.base} />
        {pat()}
        {/* delikatny cień fałdy pod szyją */}
        <Path d={g.profile ? `M ${x2 - 6} ${top - 10} Q ${x2 - 18} ${(top + bot) / 2} ${x2 - 6} ${bot + 10}` : `M ${x1 - 20} ${top + 6} Q ${(x1 + x2) / 2} ${top + 18} ${x2 + 20} ${top + 6}`} stroke={INK} strokeWidth={10} opacity={0.07} fill="none" />
      </G>
      {gm.cover < 1 ? <Path d={hemD} stroke={INK} strokeWidth={S2} /> : null}
      {gm.cover < 1 ? <Path d={hemD} transform={g.profile ? 'translate(5 0)' : 'translate(0 -5)'} stroke={gm.trim} strokeWidth={4} /> : null}
    </G>
  );
}

// elementy poza obrysem tułowia: spódniczki, golf, szelki plecaka
function BodyTrim({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  const gm = outfit.body ? GARMENTS[outfit.body] : undefined;
  const { x1, x2, top, bot } = g.body;
  const H = bot - top;
  const L = x2 - x1;
  const out: React.ReactNode[] = [];
  if (gm?.extra === 'tutu' || gm?.extra === 'skirt') {
    const y = g.profile ? top + H * 0.75 : top + H * gm.cover;
    const n = gm.extra === 'tutu' ? 9 : 6;
    const xa = g.profile ? x2 - L * 0.8 : x1 - 14;
    const xb = g.profile ? x2 + 6 : x2 + 14;
    const d = Array.from({ length: n }, (_, i) => {
      const a = xa + ((xb - xa) * i) / n;
      const b2 = xa + ((xb - xa) * (i + 1)) / n;
      return `Q ${f1((a + b2) / 2)} ${f1(y + (gm.extra === 'tutu' ? 18 : 22))} ${f1(b2)} ${f1(y)}`;
    }).join(' ');
    out.push(
      <G key="skirt">
        <Path d={`M ${xa + 6} ${y - 10} L ${xb - 6} ${y - 10} L ${xb} ${y} ${d.replace(/^Q/, 'Q')} Z`} fill={gm.extra === 'tutu' ? gm.base : gm.trim} fillOpacity={gm.extra === 'tutu' ? 0.92 : 1} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
        <Path d={`M ${xa} ${y} ${d}`} fill="none" stroke={gm.extra === 'tutu' ? gm.trim : W} strokeWidth={2} transform="translate(0 -4)" />
      </G>,
    );
  }
  if (gm?.extra === 'turtle') {
    const { cx, cy, w } = g.neck;
    out.push(<Path key="turtle" d={g.profile ? `M ${cx - 9} ${cy - w - 2} h 18 v ${w * 2 + 4} h -18 Z` : `M ${cx - w * 1.05} ${cy - 10} Q ${cx} ${cy - 2} ${cx + w * 1.05} ${cy - 10} L ${cx + w * 1.05} ${cy + 10} Q ${cx} ${cy + 20} ${cx - w * 1.05} ${cy + 10} Z`} fill={gm.base} stroke={INK} strokeWidth={S2} strokeLinejoin="round" />);
  }
  if (gm?.hood && !g.profile) {
    // kaptur zsunięty na kark: wałek wokół szyi
    const { cx, cy, w } = g.neck;
    out.push(<Path key="hoodroll" d={`M ${cx - w * 1.1} ${cy - 4} Q ${cx} ${cy + 16} ${cx + w * 1.1} ${cy - 4}`} stroke={gm.trim} strokeWidth={8} fill="none" strokeLinecap="round" />);
  }
  if (outfit.back && outfit.back.startsWith('back_') && outfit.back !== 'back_wings' && !g.profile) {
    // szelki plecaka na piersi
    const c = outfit.back === 'back_red' ? '#B8322F' : outfit.back === 'back_bear' ? '#8E5A36' : '#5A5F6A';
    const { x: bx, w: bwid } = g.back;
    out.push(
      <G key="straps">
        <Path d={`M ${bx - bwid * 0.55} ${top - 2} Q ${bx - bwid * 0.5} ${top + H * 0.4} ${bx - bwid * 0.78} ${top + H * 0.62}`} stroke={c} strokeWidth={9} fill="none" strokeLinecap="round" />
        <Path d={`M ${bx + bwid * 0.55} ${top - 2} Q ${bx + bwid * 0.5} ${top + H * 0.4} ${bx + bwid * 0.78} ${top + H * 0.62}`} stroke={c} strokeWidth={9} fill="none" strokeLinecap="round" />
        <Rect x={bx - bwid * 0.62} y={top + H * 0.24} width={bwid * 1.24} height={6} rx={3} fill={c} stroke={INK} strokeWidth={1.4} />
      </G>,
    );
  }
  return <G>{out}</G>;
}

// ------------------------------------------------------------------ plecy: plecaki, peleryna, skrzydła (za tułowiem)
function wing(x: number, y: number, s: number, color: string, flip: number) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
      <Path d="M 0 0 C 20 -30 60 -46 84 -34 C 70 -26 74 -16 86 -10 C 70 -4 72 6 80 14 C 56 18 26 18 0 10 Z" fill={color} stroke={INK} strokeWidth={SW / s} strokeLinejoin="round" />
      <Path d="M 14 -6 C 34 -16 52 -22 70 -22 M 16 4 C 36 0 54 0 68 2" stroke={INK} strokeWidth={1.6 / s} fill="none" opacity={0.4} />
    </G>
  );
}

export function WearBehind({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  const { x: bx, y: by, w } = g.back;
  const { x1, x2, top, bot } = g.body;
  const parts: React.ReactNode[] = [];
  const costume = outfit.body;
  if (costume === 'costume_hero') {
    parts.push(g.profile
      ? <Path key="cape" d={`M ${x2 - 20} ${top - 6} C ${x2 - 50} ${top - 14} ${x1 - 10} ${top - 4} ${x1 - 36} ${bot + 8} L ${x1 + 10} ${bot - 4} C ${x1 + 30} ${top + 10} ${x2 - 40} ${top + 6} ${x2 - 20} ${top - 6} Z`} fill="#E0463A" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      : <Path key="cape" d={`M ${bx - w * 0.8} ${by} C ${bx - w * 1.6} ${by + 40} ${bx - w * 1.8} ${bot - 10} ${bx - w * 1.7} ${bot + 6} Q ${bx} ${bot + 20} ${bx + w * 1.7} ${bot + 6} C ${bx + w * 1.8} ${bot - 10} ${bx + w * 1.6} ${by + 40} ${bx + w * 0.8} ${by} Z`} fill="#E0463A" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />);
  }
  if (outfit.back === 'back_wings' || costume === 'costume_bee') {
    const bee = costume === 'costume_bee' && outfit.back !== 'back_wings';
    const c = bee ? '#DDF0F7' : W;
    const s = bee ? 0.6 : 0.95;
    parts.push(g.profile
      ? <G key="wfar">{wing(bx + 8, by + 4, s * 0.9, bee ? '#C7E4F0' : '#EFEFF4', -1)}</G>
      : <G key="w">{wing(bx + w * 0.4, by + 14, s, c, 1)}{wing(bx - w * 0.4, by + 14, s, c, -1)}</G>);
  }
  if (outfit.back && outfit.back !== 'back_wings' && !g.profile) {
    const c = outfit.back === 'back_red' ? '#E0463A' : outfit.back === 'back_bear' ? '#B87A4B' : '#C9CFD8';
    parts.push(
      <G key="pack">
        <Rect x={bx - w * 1.15} y={by + 4} width={w * 2.3} height={(bot - top) * 0.62} rx={18} fill={c} stroke={INK} strokeWidth={SW} />
        {outfit.back === 'back_bear' ? (
          <G>
            <Circle cx={bx - w * 0.8} cy={by + 4} r={11} fill={c} stroke={INK} strokeWidth={SW} />
            <Circle cx={bx + w * 0.8} cy={by + 4} r={11} fill={c} stroke={INK} strokeWidth={SW} />
          </G>
        ) : null}
        {outfit.back === 'back_rocket' ? (
          <G>
            <Path d={`M ${bx - w * 1.0} ${by + (bot - top) * 0.62} l 8 26 l 8 -26 Z M ${bx + w * 1.0} ${by + (bot - top) * 0.62} l -8 26 l -8 -26 Z`} fill="#FF8C2D" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
            <Path d={`M ${bx - w * 1.15} ${by + 4} q ${w * 0.15} -18 ${w * 0.3} 0 M ${bx + w * 0.85} ${by + 4} q ${w * 0.15} -18 ${w * 0.3} 0`} fill="#E0463A" stroke={INK} strokeWidth={2} />
          </G>
        ) : null}
      </G>,
    );
  }
  return <G>{parts}</G>;
}

// plecak i bliższe skrzydło z profilu — na grzbiecie, nad tułowiem
export function WearOver({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  if (!g.profile) return null;
  const { x: bx, y: by } = g.back;
  const parts: React.ReactNode[] = [];
  if (outfit.back && outfit.back !== 'back_wings') {
    const c = outfit.back === 'back_red' ? '#E0463A' : outfit.back === 'back_bear' ? '#B87A4B' : '#C9CFD8';
    parts.push(
      <G key="pack">
        {outfit.back === 'back_rocket' ? <Path d={`M ${bx - 26} ${by + 4} l -18 6 l 18 6 Z`} fill="#FF8C2D" stroke={INK} strokeWidth={2} strokeLinejoin="round" /> : null}
        <Rect x={bx - 26} y={by - 26} width={46} height={34} rx={12} fill={c} stroke={INK} strokeWidth={SW} />
        {outfit.back === 'back_bear' ? <Circle cx={bx - 18} cy={by - 26} r={9} fill={c} stroke={INK} strokeWidth={SW} /> : null}
        <Rect x={bx - 18} y={by - 14} width={30} height={12} rx={5} fill={INK} opacity={0.15} />
        <Path d={`M ${bx + 10} ${by + 6} q 4 10 -2 18`} stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
      </G>,
    );
  }
  if (outfit.back === 'back_wings' || outfit.body === 'costume_bee') {
    const bee = outfit.body === 'costume_bee' && outfit.back !== 'back_wings';
    parts.push(<G key="wnear">{wing(bx - 6, by + 2, bee ? 0.55 : 0.85, bee ? '#DDF0F7' : W, -1)}</G>);
  }
  if (outfit.body === 'costume_dino') {
    const { x1, x2, top } = g.body;
    parts.push(
      <Path key="spikes" d={Array.from({ length: 5 }, (_, i) => {
        const x = x1 + (x2 - x1) * (0.12 + i * 0.17);
        return `M ${f1(x - 9)} ${f1(top + 4)} L ${f1(x)} ${f1(top - 14)} L ${f1(x + 9)} ${f1(top + 4)} Z`;
      }).join(' ')} fill="#5DAA4E" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />,
    );
  }
  return <G>{parts}</G>;
}

// ------------------------------------------------------------------ głowa: za głową (kaptur, grzywa) i na głowie
export function WearHeadBack({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  const gm = outfit.body ? GARMENTS[outfit.body] : undefined;
  if (!gm) return null;
  const { cx, cy, w } = g.head;
  if (gm.extra === 'lion') {
    const n = 14;
    const d = Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n;
      const a2 = (Math.PI * 2 * (i + 0.5)) / n;
      return `${i ? 'L' : 'M'} ${f1(cx + Math.cos(a) * w * 1.18)} ${f1(cy + Math.sin(a) * w * 1.08)} L ${f1(cx + Math.cos(a2) * w * 1.5)} ${f1(cy + Math.sin(a2) * w * 1.36)}`;
    }).join(' ') + ' Z';
    return (
      <G>
        <Path d={d} fill="#B8772E" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        <Circle cx={cx} cy={cy} r={w * 1.16} fill="#D08A36" />
      </G>
    );
  }
  if (!gm.hood || g.profile) {
    return null;
  }
  return (
    <G>
      <Path d={`M ${cx - w * 1.22} ${cy + w * 0.7} C ${cx - w * 1.42} ${cy - w * 0.4} ${cx - w * 0.9} ${cy - w * 1.32} ${cx} ${cy - w * 1.32} C ${cx + w * 0.9} ${cy - w * 1.32} ${cx + w * 1.42} ${cy - w * 0.4} ${cx + w * 1.22} ${cy + w * 0.7} Q ${cx} ${cy + w * 1.1} ${cx - w * 1.22} ${cy + w * 0.7} Z`} fill={gm.hood} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      {gm.extra === 'bear' ? (
        <G>
          <Circle cx={cx - w * 0.92} cy={cy - w * 1.02} r={w * 0.28} fill={gm.hood} stroke={INK} strokeWidth={SW} />
          <Circle cx={cx + w * 0.92} cy={cy - w * 1.02} r={w * 0.28} fill={gm.hood} stroke={INK} strokeWidth={SW} />
          <Circle cx={cx - w * 0.92} cy={cy - w * 1.02} r={w * 0.13} fill="#F4A9A0" />
          <Circle cx={cx + w * 0.92} cy={cy - w * 1.02} r={w * 0.13} fill="#F4A9A0" />
        </G>
      ) : null}
      {gm.extra === 'dino'
        ? <Path d={Array.from({ length: 5 }, (_, i) => {
          const a = Math.PI * (1.18 + i * 0.16);
          const x = cx + Math.cos(a) * w * 1.3;
          const y = cy + Math.sin(a) * w * 1.3;
          const nx = Math.cos(a);
          const ny = Math.sin(a);
          return `M ${f1(x - ny * 9)} ${f1(y + nx * 9)} L ${f1(x + nx * 18)} ${f1(y + ny * 18)} L ${f1(x + ny * 9)} ${f1(y - nx * 9)} Z`;
        }).join(' ')} fill="#5DAA4E" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
        : null}
    </G>
  );
}

export function WearHead({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  const { cx, top, w } = g.head;
  const s = w / 60;
  const costume = outfit.body;
  return (
    <G>
      {costume === 'costume_bee' ? (
        <G transform={`translate(${cx} ${top}) scale(${s})`}>
          <Path d="M -18 6 Q -26 -30 -36 -40 M 18 6 Q 26 -30 36 -40" stroke={INK} strokeWidth={3.4 / s} fill="none" strokeLinecap="round" />
          <Circle cx={-36} cy={-42} r={7} fill={INK} />
          <Circle cx={36} cy={-42} r={7} fill={INK} />
        </G>
      ) : null}
      {costume === 'costume_pumpkin' && !outfit.head ? (
        <G transform={`translate(${cx} ${top}) scale(${s})`}>
          <Path d="M -4 4 L -2 -16 L 6 -16 L 6 4 Z" fill="#6B8E3A" stroke={INK} strokeWidth={SW / s} strokeLinejoin="round" />
          <Path d="M 6 -10 C 20 -24 34 -14 30 -4 C 20 -2 12 -4 6 -10 Z" fill="#7FC36B" stroke={INK} strokeWidth={2.4 / s} />
        </G>
      ) : null}
      {costume === 'costume_lion' && !outfit.head ? (
        <G transform={`translate(${cx} ${top}) scale(${s})`}>
          <Circle cx={-40} cy={6} r={12} fill="#E8B04A" stroke={INK} strokeWidth={SW / s} />
          <Circle cx={40} cy={6} r={12} fill="#E8B04A" stroke={INK} strokeWidth={SW / s} />
        </G>
      ) : null}
      {outfit.head ? <G transform={`translate(${cx} ${top}) scale(${s})`}>{hatArt(outfit.head, g.profile)}</G> : null}
    </G>
  );
}

function heroMask(g: WearGeo) {
  const [a, b2] = [g.eyes.pts[0], g.eyes.pts[g.eyes.pts.length - 1]];
  const r = g.eyes.r;
  const outer = g.eyes.pts.length === 2
    ? `M ${f1(a[0] - r * 2)} ${f1(a[1] - r * 0.5)} Q ${f1((a[0] + b2[0]) / 2)} ${f1(a[1] - r * 1.5)} ${f1(b2[0] + r * 2)} ${f1(b2[1] - r * 0.5)} L ${f1(b2[0] + r * 1.6)} ${f1(b2[1] + r * 1.1)} Q ${f1((a[0] + b2[0]) / 2)} ${f1(a[1] + r * 0.5)} ${f1(a[0] - r * 1.6)} ${f1(a[1] + r * 1.1)} Z`
    : `M ${f1(a[0] - r * 2.6)} ${f1(a[1] - r * 0.6)} L ${f1(a[0] + r * 1.7)} ${f1(a[1] - r * 1.4)} L ${f1(a[0] + r * 1.6)} ${f1(a[1] + r * 1.1)} L ${f1(a[0] - r * 2.6)} ${f1(a[1] + r * 0.7)} Z`;
  const holes = g.eyes.pts.map(([x, y]) => `M ${f1(x - r * 1.05)} ${f1(y)} a ${f1(r * 1.05)} ${f1(r * 1.15)} 0 1 0 ${f1(r * 2.1)} 0 a ${f1(r * 1.05)} ${f1(r * 1.15)} 0 1 0 ${f1(-r * 2.1)} 0 Z`).join(' ');
  return outer + ' ' + holes;
}

export function WearFace({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  return (
    <G>
      {outfit.body === 'costume_hero' && !outfit.face ? (
        <G>
          <Path fillRule="evenodd" d={heroMask(g)} fill="#E0463A" stroke={INK} strokeWidth={S2} strokeLinejoin="round" />
        </G>
      ) : null}
      {outfit.face ? <FaceWear id={outfit.face} g={g} /> : null}
    </G>
  );
}

export function WearNeck({ outfit, g }: { outfit: Outfit; g: WearGeo }) {
  return outfit.neck ? <NeckWear id={outfit.neck} g={g} /> : null;
}

export function WearBody({ outfit, g, clip }: { outfit: Outfit; g: WearGeo; clip: string }) {
  return outfit.body ? <BodyWear id={outfit.body} g={g} clip={clip} /> : null;
}

export { BodyTrim };

// ------------------------------------------------------------------ kokardki
export function WearBow({ id, x, y, s }: { id: string; x: number; y: number; s: number }) {
  const big = id === 'bow_big';
  const c = id === 'bow_polka' ? '#E0463A' : big ? '#C77DFF' : '#FF9EB5';
  const k = s * (big ? 1.45 : 1);
  return (
    <G transform={`translate(${x} ${y}) scale(${k}) rotate(-12)`}>
      <Path d="M 0 0 C -6 -12 -22 -14 -22 -2 C -22 10 -6 10 0 0 Z M 0 0 C 6 -12 22 -14 22 -2 C 22 10 6 10 0 0 Z" fill={c} stroke={INK} strokeWidth={SW / k} strokeLinejoin="round" />
      {id === 'bow_polka' ? <G fill={W}><Circle cx={-13} cy={-4} r={2.2} /><Circle cx={-8} cy={3} r={1.8} /><Circle cx={13} cy={-4} r={2.2} /><Circle cx={9} cy={3} r={1.8} /></G> : null}
      {big ? <Path d="M -3 4 L -10 18 M 3 4 L 10 18" stroke={c} strokeWidth={5 / k} strokeLinecap="round" /> : null}
      <Circle cx={0} cy={0} r={4.6} fill={c} stroke={INK} strokeWidth={(SW - 1) / k} />
    </G>
  );
}

// ------------------------------------------------------------------ buty (zamiast łapki)
export function Shoe({ id, x, y, w, profile }: { id: string; x: number; y: number; w: number; profile?: boolean }) {
  const rx = w * (profile ? 1.35 : 1.15);
  const ry = w * 0.72;
  const ox = profile ? w * 0.35 : 0;
  const cx = x + ox;
  if (id === 'shoes_socks') {
    return (
      <G>
        <Ellipse cx={cx} cy={y} rx={w * 1.02} ry={w * 0.62} fill={W} stroke={INK} strokeWidth={SW} />
        <Path d={`M ${cx - w * 0.9} ${y - w * 0.2} h ${w * 1.8} M ${cx - w * 0.95} ${y + w * 0.12} h ${w * 1.9}`} stroke="#E0463A" strokeWidth={3} />
      </G>
    );
  }
  const C: Record<string, [string, string]> = {
    shoes_sneakers: [W, '#E0463A'], shoes_boots: ['#8E5A36', '#5A3A24'], shoes_rain: ['#F6C945', '#E0A82E'], shoes_slippers: ['#FFC2D1', '#FF9EB5'],
  };
  const [base, acc] = C[id] ?? [W, INK];
  const boot = id === 'shoes_boots' || id === 'shoes_rain';
  return (
    <G>
      {boot ? <Rect x={x - w * 0.85} y={y - w * 1.6} width={w * 1.7} height={w * 1.4} rx={w * 0.3} fill={base} stroke={INK} strokeWidth={SW} /> : null}
      <Path d={`M ${cx - rx} ${y + ry * 0.55} C ${cx - rx} ${y - ry * 1.1} ${cx + rx} ${y - ry * 1.1} ${cx + rx} ${y + ry * 0.55} Z`} fill={base} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <Path d={`M ${cx - rx} ${y + ry * 0.55} L ${cx + rx} ${y + ry * 0.55}`} stroke={id === 'shoes_sneakers' ? '#C9CFD8' : acc} strokeWidth={4} strokeLinecap="round" />
      {id === 'shoes_sneakers' ? <Path d={`M ${cx - rx * 0.5} ${y - ry * 0.1} q ${rx * 0.5} ${ry * 0.6} ${rx} 0`} stroke={acc} strokeWidth={3.4} fill="none" strokeLinecap="round" /> : null}
      {id === 'shoes_slippers' ? <Circle cx={cx + (profile ? rx * 0.4 : 0)} cy={y - ry * 0.55} r={w * 0.36} fill={W} stroke={INK} strokeWidth={1.8} /> : null}
      {boot ? <Rect x={x - w * 0.95} y={y - w * 1.7} width={w * 1.9} height={w * 0.34} rx={w * 0.16} fill={acc} stroke={INK} strokeWidth={1.6} /> : null}
    </G>
  );
}
