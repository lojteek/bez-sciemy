import { Redirect, Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useAccent } from '@/state/accent';
import { useSession } from '@/state/session';
import { Icon, type IconName } from '@/ui/icons';
import { tap, Txt } from '@/ui/kit';
import { C, F, S } from '@/ui/theme';

const TABS: { name: string; icon: IconName; key: 'tab.today' | 'tab.games' | 'tab.widgets' | 'tab.us' }[] = [
  { name: 'today', icon: 'home', key: 'tab.today' },
  { name: 'games', icon: 'games', key: 'tab.games' },
  { name: 'widgets', icon: 'widgets', key: 'tab.widgets' },
  { name: 'us', icon: 'heart', key: 'tab.us' },
];

export default function TabsLayout() {
  const s = useSession();
  const ins = useSafeAreaInsets();
  const accent = useAccent();
  if (s.status === 'out') return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.cream } }}
      tabBar={(props) => (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: C.cream, borderTopWidth: 1, borderTopColor: C.line, paddingBottom: Math.max(ins.bottom, S.s), paddingTop: S.s }}>
          {props.state.routes.map((r, i) => {
            const tab = TABS.find((x) => x.name === r.name);
            if (!tab) return null;
            const on = props.state.index === i;
            const color = on ? accent.tab : C.ink;
            return (
              <Pressable
                key={r.key}
                testID={'tab-' + tab.name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t(tab.key)}
                onPress={() => {
                  tap();
                  if (!on) props.navigateToTab(r.key);
                }}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, gap: 2 }}
              >
                <Icon name={tab.icon} size={26} color={color} />
                <Txt v="small" color={color} style={{ fontFamily: on ? F.bodySemi : F.bodyMed }} numberOfLines={1}>
                  {t(tab.key)}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      )}
    >
      {TABS.map((x) => (
        <Tabs.Screen key={x.name} name={x.name} />
      ))}
    </Tabs>
  );
}
