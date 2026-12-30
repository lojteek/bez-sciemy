import app.bezsciemy.android.widget.Kind
import app.bezsciemy.android.widget.WidgetData
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WidgetDataTest {
    private val t: (String) -> String = { it }
    private val today = LocalDate.parse("2027-02-14")
    private fun stored(premium: Boolean, hidden: Boolean = true) = """
    {"home":{"premium":$premium,"names":{"me":"Wojtek","partner":"Ola"},"counter":{"start":"2026-01-01","mode":"days"},
      "mood":{"me":null,"partner":{"expression":"joy","active":true}},"question":{"q":"Co nas rozbawiło?","state":"answered","partner_answered":true},
      "note":{"text":"Tęsknię"},"streak":{"current":7,"best":9},"battery":{"me":null,"partner":{"level":64}},"distance":{"km":"<2"},
      "memories":[{"title":"Pierwsza randka","year":2026}],"drawing":[]},
     "lock":{"premium":$premium,"names":{"me":"Wojtek","partner":"Ola"},"counter":{"start":"2026-01-01","mode":"days"},
      "mood":{"me":null,"partner":null},"question":{"q":${if (hidden) "null" else "\"Co nas rozbawiło?\""},"state":"answered","partner_answered":true},
      "note":null,"streak":{"current":7,"best":9},"battery":{"me":null,"partner":null},"distance":null,"memories":[],"drawing":null},
     "designs":[{"id":"1","kind":"counter","config":{"bg":"tomato","names":false}}],"saved_at":"2027-02-14T10:00:00Z"}
    """.trimIndent()

    @Test fun counterUsesDaysAndDesign() {
        val r = WidgetData.render(stored(false), Kind.COUNTER, lock = false, t = t, today = today)
        assertEquals("409 widget.days", r.big)
        assertEquals("tomato", r.bg); assertEquals("cream", r.fg)
        assertEquals("", r.sub) // names=false w projekcie
    }

    @Test fun premiumKindsLockedWithoutPremium() {
        val r = WidgetData.render(stored(false), Kind.NOTE, lock = false, t = t, today = today)
        assertTrue(r.locked); assertEquals("bezsciemy:///premium", r.link)
        assertEquals("„Tęsknię”", WidgetData.render(stored(true), Kind.NOTE, false, t, today).big)
    }

    @Test fun lockVariantHidesPrivate() {
        val r = WidgetData.render(stored(true), Kind.QUESTION, lock = true, t = t, today = today)
        assertEquals("widget.private_hidden", r.big)
        assertEquals("widget.partner_answered", r.sub)
        assertEquals("widget.no_note", WidgetData.render(stored(true), Kind.NOTE, true, t, today).big)
    }

    @Test fun moodDistanceBatteryStreak() {
        val s = stored(true)
        assertEquals("mood.joy", WidgetData.render(s, Kind.MOOD, false, t, today).big)
        assertEquals("distance.close", WidgetData.render(s, Kind.DISTANCE, false, t, today).big)
        assertEquals("64%", WidgetData.render(s, Kind.BATTERY, false, t, today).big)
        assertEquals("7", WidgetData.render(s, Kind.STREAK, false, t, today).big)
        assertEquals("2026 · Pierwsza randka", WidgetData.render(s, Kind.MEMORIES, false, t, today).big)
    }

    @Test fun missingSnapshotAsksToOpenApp() {
        assertEquals("widget.open_app", WidgetData.render(null, Kind.COUNTER, false, t, today).big)
        assertEquals("widget.open_app", WidgetData.render("{broken", Kind.MOOD, false, t, today).big)
    }

    @Test fun thirteenKindsWithDeepLinks() {
        assertEquals(13, Kind.values().size)
        Kind.values().forEach { assertTrue(it.deepLink.startsWith("bezsciemy:///")) }
        assertEquals(3, Kind.values().count { it.free })
    }
}
