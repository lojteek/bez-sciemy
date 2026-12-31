// Konfiguracja natywnych widżetów (iOS WidgetKit + Android Glance). Szczegóły: native/README.md
// Na etapie prebuild kopiuje źródła z native/ios-widget i native/android-widget do projektów natywnych.
const { withDangerousMod, withEntitlementsPlist, withAndroidManifest, withMainApplication, withAppBuildGradle, withProjectBuildGradle } = require('@expo/config-plugins');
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
      // źródła rozszerzenia WidgetKit (cel „BezSciemyWidget” dodaje @bacons/apple-targets — patrz docs/WIDGETS.md)
      copyDir(path.join(c.modRequest.projectRoot, 'native/ios-widget'), path.join(c.modRequest.platformProjectRoot, 'BezSciemyWidget'));
      // moduł mostu w aplikacji głównej
      copyDir(path.join(c.modRequest.projectRoot, 'native/ios-app'), path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName));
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
  // Glance wymaga kompilatora Compose (wersje sprawdzone w native/android-widget/compile-check)
  config = withProjectBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes('compose-compiler-gradle-plugin')) {
      c.modResults.contents = c.modResults.contents.replace(
        /(classpath\(kotlinVersion \? [^\n]+\n)/,
        "$1    classpath(kotlinVersion ? \"org.jetbrains.kotlin:compose-compiler-gradle-plugin:$kotlinVersion\" : 'org.jetbrains.kotlin:compose-compiler-gradle-plugin')\n",
      );
    }
    return c;
  });
  config = withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (!g.includes('glance-appwidget')) {
      g = g.replace('apply plugin: "org.jetbrains.kotlin.android"', 'apply plugin: "org.jetbrains.kotlin.android"\napply plugin: "org.jetbrains.kotlin.plugin.compose"');
      g = g.replace(/\nandroid \{/, '\nandroid {\n    buildFeatures { compose true }');
      g = g.replace(/\ndependencies \{/, '\ndependencies {\n    implementation("androidx.glance:glance-appwidget:1.1.1")\n    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")');
      c.modResults.contents = g;
    }
    return c;
  });
  config = withMainApplication(config, (c) => {
    const src = c.modResults.contents;
    if (!src.includes('BezSciemyWidgetsPackage')) {
      c.modResults.contents = src
        .replace(/^(package [^\n]+\n)/, '$1\nimport app.bezsciemy.android.widget.BezSciemyWidgetsPackage\n')
        .replace(/(PackageList\(this\)\.packages\.apply \{)/, '$1\n              add(BezSciemyWidgetsPackage())');
    }
    return c;
  });
  config = withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application[0];
    app.receiver = app.receiver || [];
    const kinds = ['Counter', 'Mood', 'Question', 'Heart', 'Countdown', 'Streak', 'Photo', 'Note', 'Battery', 'Eyes', 'Distance', 'Memories', 'Drawing', 'Thought', 'Garden', 'Plant', 'Tree', 'GardenPet', 'Pet', 'PetMood', 'PetRoom', 'PetNames'];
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
