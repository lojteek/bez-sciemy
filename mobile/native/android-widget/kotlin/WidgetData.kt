// Czysta warstwa danych widżetów (bez zależności od Androida poza org.json) — testowana na JVM: native/android-widget/test.
package app.bezsciemy.android.widget

import org.json.JSONObject
import java.time.LocalDate
import java.time.temporal.ChronoUnit

enum class Kind(val id: String, val free: Boolean, val sizes: List<String>, val link: String, val image: String? = null) {
    COUNTER("counter", true, listOf("small", "medium", "lock"), "today"),
    MOOD("mood", true, listOf("small", "medium", "lock"), "mood"),
    QUESTION("question", true, listOf("medium", "large"), "daily/question"),
    HEART("heart", false, listOf("small", "lock"), "react"),
    COUNTDOWN("countdown", false, listOf("small", "medium", "lock"), "us/calendar"),
    STREAK("streak", false, listOf("small", "lock"), "us/stats"),
    PHOTO("photo", false, listOf("small", "medium", "large"), "us/timeline"),
    NOTE("note", false, listOf("small", "medium"), "us/letters?tab=note"),
    BATTERY("battery", false, listOf("small", "lock"), "today"),
    EYES("eyes", false, listOf("small", "medium"), "us/eyes"),
    DISTANCE("distance", false, listOf("small", "lock"), "us/distance"),
    MEMORIES("memories", false, listOf("medium", "large"), "us/timeline"),
    DRAWING("drawing", false, listOf("small", "medium", "large"), "us/canvas"),
    // tap=1 / water=1: aplikacja po otwarciu sama wykonuje gest (token nie trafia do widżetu)
    THOUGHT("thought", true, listOf("small", "lock"), "thought?tap=1"),
    GARDEN("garden", true, listOf("medium", "large"), "us/garden"),
    PLANT("plant", true, listOf("small", "lock"), "us/garden?water=1"),
    TREE("tree", true, listOf("small", "medium"), "us/tree"),
    GARDEN_PET("garden_pet", true, listOf("small", "medium"), "us/pet?room=garden", "pet_garden"),
    // zwierzak: obraz (PNG z aplikacji, ten sam rysunek co podgląd) + imię i stan z migawki
    PET("pet", true, listOf("small", "medium"), "us/pet", "pet_plain"),
    PET_MOOD("pet_mood", true, listOf("small", "lock"), "us/pet", "pet_plain"),
    PET_ROOM("pet_room", false, listOf("medium", "large"), "us/pet?room=living", "pet_room"),
    PET_NAMES("pet_names", false, listOf("small", "medium"), "us/pet", "pet_plain");

    val deepLink: String get() = "bezsciemy:///$link"
}

/** Wynik do narysowania: tytuł (duży tekst), podpis, zablokowany (Premium), tło. */
data class Render(val big: String, val sub: String, val locked: Boolean, val bg: String, val fg: String, val link: String)

object WidgetData {
    const val PREFS = "bezsciemy.widgets"
    const val KEY = "bz.widgets"

    fun daysSince(iso: String?, today: LocalDate = LocalDate.now()): Int? =
        iso?.let { runCatching { maxOf(0, ChronoUnit.DAYS.between(LocalDate.parse(it), today).toInt()) }.getOrNull() }

    private fun plantName(p: JSONObject, t: (String) -> String) =
        p.optString("name").takeIf { it.isNotEmpty() && it != "null" } ?: t("plant." + p.optString("species"))

    fun fg(bg: String) = if (bg == "ink" || bg == "tomato") "cream" else "ink"

    /**
     * Buduje treść widżetu z zapisanej migawki. [lock] = wariant dla ekranu blokady/AOD (bez prywatnych treści,
     * jeśli użytkownik je ukrył). [t] tłumaczy klucze i18n (strings.xml generowane z src/i18n).
     */
    fun render(stored: String?, kind: Kind, lock: Boolean, t: (String) -> String, today: LocalDate = LocalDate.now()): Render {
        val root = stored?.let { runCatching { JSONObject(it) }.getOrNull() }
        val design = root?.optJSONArray("designs")?.let { arr -> (0 until arr.length()).map { arr.getJSONObject(it) }.firstOrNull { it.optString("kind") == kind.id } }
        val cfg = design?.optJSONObject("config")
        val bg = cfg?.optString("bg")?.takeIf { it.isNotEmpty() } ?: "cream"
        val names = cfg?.optBoolean("names", true) ?: true
        val s = root?.optJSONObject(if (lock) "lock" else "home") ?: return Render(t("widget.open_app"), "", false, bg, fg(bg), kind.deepLink)
        if (!kind.free && !s.optBoolean("premium")) return Render(t("widgets.premium_kind"), "", true, bg, fg(bg), "bezsciemy:///premium")
        val n = s.optJSONObject("names")
        val pair = listOfNotNull(n?.optString("me"), n?.optString("partner")?.takeIf { it.isNotEmpty() && it != "null" }).joinToString(" · ")
        fun obj(k: String) = s.optJSONObject(k)
        val (big, sub) = when (kind) {
            Kind.COUNTER -> (daysSince(obj("counter")?.optString("start")?.takeIf { it != "null" }, today)?.let { "$it ${t("widget.days")}" } ?: "—") to (if (names && !lock) pair else "")
            Kind.MOOD -> obj("mood")?.optJSONObject("partner")?.takeIf { it.optBoolean("active") }?.let { t("mood." + it.optString("expression")) to (if (names) n?.optString("partner").orEmpty() else "") } ?: (t("widget.no_mood") to "")
            // pytanie i stan — nigdy treść odpowiedzi drugiej osoby
            Kind.QUESTION -> (obj("question")?.optString("q")?.takeIf { it.isNotEmpty() && it != "null" } ?: t("widget.private_hidden")) to (if (obj("question")?.optBoolean("partner_answered") == true) t("widget.partner_answered") else "")
            Kind.HEART -> "♥" to t("widget.tap_heart")
            Kind.COUNTDOWN -> obj("countdown")?.let { c -> "${maxOf(0, -(daysSince(c.optString("day"), today) ?: 0))}" to c.optString("title") } ?: (t("cal.none") to "")
            Kind.STREAK -> "${obj("streak")?.optInt("current") ?: 0}" to t("stats.streak")
            Kind.PHOTO -> (obj("photo")?.optString("title") ?: t("widget.no_photo")) to ""
            Kind.NOTE -> (obj("note")?.optString("text")?.let { "„$it”" } ?: t("widget.no_note")) to ""
            Kind.BATTERY -> (obj("battery")?.optJSONObject("partner")?.let { "${it.optInt("level")}%" } ?: "—") to t("widget.battery")
            Kind.EYES -> "" to ""
            Kind.DISTANCE -> (obj("distance")?.opt("km")?.let { if (it.toString() == "<2") t("distance.close") else "$it km" } ?: "—") to (if (obj("distance") == null) t("widget.distance_off") else t("widget.apart"))
            Kind.MEMORIES -> s.optJSONArray("memories")?.let { a -> (0 until a.length()).joinToString("\n") { val m = a.getJSONObject(it); "${m.optInt("year")} · ${m.optString("title")}" } }?.takeIf { it.isNotEmpty() }.let { (it ?: t("widget.no_memories")) to t("memory.on_this_day") }
            Kind.DRAWING -> (if ((s.optJSONArray("drawing")?.length() ?: 0) > 0) "" else t("widget.no_drawing")) to ""
            // tylko własny stan oczekiwania — migawka nigdy nie zawiera oczekującego gestu drugiej osoby
            Kind.THOUGHT -> "♥" to t(if (obj("thought")?.optBoolean("waiting") == true) "widget.thought.waiting" else "widget.thought.tap")
            Kind.GARDEN -> obj("garden")?.let { g ->
                val pl = g.optJSONArray("plants")
                "💧 ${g.optInt("water")}/${g.optInt("water_cap")}" to (if ((pl?.length() ?: 0) == 0) t("widget.garden.empty")
                else (0 until minOf(3, pl!!.length())).joinToString("\n") { val p = pl.getJSONObject(it); "${plantName(p, t)} · ${(p.optDouble("progress") * 100).toInt()}%" })
            } ?: (t("widget.garden.empty") to "")
            Kind.PLANT -> obj("garden")?.optJSONArray("plants")?.let { pl ->
                val all = (0 until pl.length()).map { pl.getJSONObject(it) }
                (all.firstOrNull { it.optBoolean("needs_water") } ?: all.firstOrNull())?.let { p ->
                    plantName(p, t) to "${t("garden.stage." + p.optString("stage_name"))} · ${t(if (p.optBoolean("bloom")) "widget.plant.bloom" else if (p.optBoolean("needs_water")) "widget.plant.thirsty" else "widget.plant.ok")}"
                }
            } ?: (t("widget.garden.empty") to "")
            Kind.TREE -> obj("tree")?.let { t("tree.stage." + it.optString("stage")) to "${it.optInt("days")} ${t("widget.days")}" } ?: ("—" to "")
            Kind.GARDEN_PET, Kind.PET, Kind.PET_MOOD, Kind.PET_ROOM, Kind.PET_NAMES -> obj("pet")?.let { p ->
                val state = t("widget.pet.now").replace("{state}", t("widget.pet.mood." + p.optString("mood")))
                p.optString("name") to when (kind) {
                    Kind.PET_NAMES -> pair
                    Kind.GARDEN_PET -> t("widget.garden_pet.sub")
                    else -> state
                }
            } ?: (obj("garden_pet")?.optString("name")?.let { it to t("widget.garden_pet.sub") } ?: (t("widget.pet.none") to ""))
        }
        return Render(big, sub, false, bg, fg(bg), kind.deepLink)
    }
}
