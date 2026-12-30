import { router } from 'expo-router';

import { LANG_NAMES, LANGS, setLang, t, useLang } from '@/i18n';
import { Btn, Row } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { Shell } from '@/ui/Shell';

export default function Lang() {
  const cur = useLang();
  return (
    <Shell title={t('ob.lang.title')} eyes="side" back={false} footer={<Btn label={t('common.continue')} arrow onPress={() => router.push('/onboarding/auth')} testID="lang-ok" />}>
      {LANGS.map((l) => (
        <Row key={l} label={LANG_NAMES[l]} onPress={() => setLang(l)} chevron={false} right={l === cur ? <Icon name="check" /> : null} a11y={LANG_NAMES[l] + (l === cur ? ' ✓' : '')} />
      ))}
    </Shell>
  );
}
