// Kompilacja kontrolna kodu widżetów Glance i modułu mostu jako biblioteka Androida (bez całej aplikacji RN).
// Wymaga Android SDK (platforms;android-35, build-tools;35.0.0). Uruchom: ANDROID_HOME=... gradle compileDebugKotlin
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); maven("https://repo1.maven.org/maven2"); mavenCentral() } }
rootProject.name = "bz-widgets-compile-check"
