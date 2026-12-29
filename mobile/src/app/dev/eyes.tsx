import { ScrollView, Text, View } from 'react-native';

import { Eyes, type Expression } from '@/ui/Eyes';
import { C, T } from '@/ui/theme';

const ALL: Expression[] = ['open', 'happy', 'excited', 'side', 'sleepy', 'laugh', 'sad', 'angry', 'closed', 'love', 'worried', 'wide'];

export default function DevEyes() {
  return (
    <ScrollView contentContainerStyle={{ padding: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 16, backgroundColor: C.cream }}>
      {ALL.map((e, i) => (
        <View key={e} style={{ width: 170, backgroundColor: i % 3 === 0 ? C.powder : i % 3 === 1 ? C.butter : C.lavender, borderRadius: 22, padding: 8 }}>
          <Eyes expression={e} width={150} blink={false} seed={i + 1} />
          <Text style={T.label}>{e}</Text>
        </View>
      ))}
      <View style={{ width: 170, backgroundColor: C.ink, borderRadius: 22, padding: 8 }}>
        <Eyes expression="sleepy" width={150} color={C.cream} blink={false} />
      </View>
      <View style={{ width: 170, backgroundColor: C.cream, borderRadius: 22, padding: 8 }}>
        <Eyes expression="open" width={150} blink={false} config={{ lashes: 'long', glasses: 'round', accessory: 'blush', brows: 'arched' }} />
      </View>
      <View style={{ width: 170, backgroundColor: C.cream, borderRadius: 22, padding: 8 }}>
        <Eyes expression="open" width={150} blink={false} config={{ lashes: 'short', glasses: 'square', accessory: 'freckles', brows: 'bold', pupil: 'big' }} />
      </View>
    </ScrollView>
  );
}
