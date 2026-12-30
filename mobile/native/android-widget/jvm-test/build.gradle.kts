// Test JVM czystej warstwy danych widżetów Androida (WidgetData.kt) — bez Android SDK.
// Uruchom: cd mobile/native/android-widget/jvm-test && gradle test
plugins { kotlin("jvm") version "2.1.0" }
repositories { mavenCentral() }
dependencies {
    implementation("org.json:json:20240303")
    testImplementation(kotlin("test"))
}
sourceSets { main { kotlin.srcDir("../kotlin").include("**/WidgetData.kt") } }
tasks.test { useJUnitPlatform(); testLogging { events("passed", "failed"); showStandardStreams = true } }
