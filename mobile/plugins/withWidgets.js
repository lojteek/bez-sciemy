// Konfiguracja natywnych widżetów (iOS WidgetKit + Android Glance). Szczegóły: native/README.md
// Na etapie prebuild kopiuje źródła z native/ios-widget i native/android-widget do projektów natywnych.
const { withDangerousMod, withEntitlementsPlist, withAndroidManifest } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const APP_GROUP = 'group.app.bezsciemy.shared';

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f);
    const d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

module.exports = function withWidgets(config) {
  config = withEntitlementsPlist(config, (c) => {
    c.modResults['com.apple.security.application-groups'] = [APP_GROUP];
    return c;
  });
  config = withDangerousMod(config, [
    'ios',
    async (c) => {
      copyDir(path.join(c.modRequest.projectRoot, 'native/ios-widget'), path.join(c.modRequest.platformProjectRoot, 'BezSciemyWidget'));
      return c;
    },
  ]);
  config = withDangerousMod(config, [
    'android',
    async (c) => {
      const dst = path.join(c.modRequest.platformProjectRoot, 'app/src/main/java/app/bezsciemy/android/widget');
      copyDir(path.join(c.modRequest.projectRoot, 'native/android-widget/kotlin'), dst);
      copyDir(path.join(c.modRequest.projectRoot, 'native/android-widget/res'), path.join(c.modRequest.platformProjectRoot, 'app/src/main/res'));
      return c;
    },
  ]);
  config = withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application[0];
    app.receiver = app.receiver || [];
    const kinds = ['Counter', 'Mood', 'Question', 'Heart', 'Countdown', 'Streak', 'Photo', 'Note', 'Battery', 'Eyes', 'Distance', 'Memories', 'Drawing'];
    for (const k of kinds) {
      const name = `.widget.${k}WidgetReceiver`;
      if (app.receiver.some((r) => r.$['android:name'] === name)) continue;
      app.receiver.push({
        $: { 'android:name': name, 'android:exported': 'false' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': `@xml/widget_${k.toLowerCase()}_info` } }],
      });
    }
    return c;
  });
  return config;
};
