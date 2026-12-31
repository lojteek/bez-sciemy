// Widżety Androida w Jetpack Glance. Każdy rodzaj ma własny receiver (rejestrowany w manifeście przez plugins/withWidgets.js).
package app.bezsciemy.android.widget

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.layout.ContentScale
import androidx.glance.layout.fillMaxWidth
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider

private val PALETTE = mapOf(
    "cream" to Color(0xFFFAF7ED), "ink" to Color(0xFF141414), "tomato" to Color(0xFFFF402D),
    "powder" to Color(0xFFFFD3D1), "butter" to Color(0xFFFCE699), "lavender" to Color(0xFFDCCDF2),
)

fun tr(ctx: Context, key: String): String {
    val id = ctx.resources.getIdentifier("bz_" + key.replace('.', '_'), "string", ctx.packageName)
    return if (id != 0) ctx.getString(id) else key
}

open class BzWidget(private val kind: Kind) : GlanceAppWidget() {
    override val sizeMode = SizeMode.Responsive(setOf(DpSize(110.dp, 110.dp), DpSize(250.dp, 110.dp), DpSize(250.dp, 250.dp)))

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val stored = context.getSharedPreferences(WidgetData.PREFS, Context.MODE_PRIVATE).getString(WidgetData.KEY, null)
        val bmp = kind.image?.let { WidgetImages.load(context, it) }
        provideContent { Content(context, stored, bmp) }
    }

    @Composable
    private fun Content(ctx: Context, stored: String?, bmp: Bitmap?) {
        val size = LocalSize.current
        // Android nie ma osobnej blokady dla widżetów aplikacji (poza AOD w niektórych nakładkach) — wariant `home`
        val r = WidgetData.render(stored, kind, lock = false, t = { tr(ctx, it) })
        val fg = ColorProvider(PALETTE[r.fg] ?: Color.Black)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(r.link)).setPackage(ctx.packageName)
        Column(
            modifier = GlanceModifier.fillMaxSize().background(PALETTE[r.bg] ?: Color.White).cornerRadius(24.dp).padding(16.dp)
                .clickable(actionStartActivity(intent)).semantics { contentDescription = tr(ctx, "widget." + kind.id) + ": " + r.big },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (bmp != null && !r.locked) Image(ImageProvider(bmp), contentDescription = null, modifier = GlanceModifier.defaultWeight().fillMaxWidth(), contentScale = ContentScale.Fit)
            if (r.big.isNotEmpty()) Text(r.big, style = TextStyle(color = fg, fontSize = if (size.width < 200.dp) 22.sp else 32.sp, fontWeight = FontWeight.Bold), maxLines = 4)
            if (r.sub.isNotEmpty()) Text(r.sub, style = TextStyle(color = fg, fontSize = 13.sp), maxLines = 3)
        }
    }
}

class CounterWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.COUNTER) }
class MoodWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.MOOD) }
class QuestionWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.QUESTION) }
class HeartWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.HEART) }
class CountdownWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.COUNTDOWN) }
class StreakWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.STREAK) }
class PhotoWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PHOTO) }
class NoteWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.NOTE) }
class BatteryWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.BATTERY) }
class EyesWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.EYES) }
class DistanceWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.DISTANCE) }
class MemoriesWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.MEMORIES) }
class DrawingWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.DRAWING) }
class ThoughtWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.THOUGHT) }
class GardenWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.GARDEN) }
class PlantWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PLANT) }
class TreeWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.TREE) }
class GardenPetWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.GARDEN_PET) }
class PetWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PET) }
class PetMoodWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PET_MOOD) }
class PetRoomWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PET_ROOM) }
class PetNamesWidgetReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget: GlanceAppWidget = BzWidget(Kind.PET_NAMES) }

/** PNG zwierzaka zapisane przez aplikację (src/pet/WidgetImages.tsx) w katalogu prywatnym aplikacji. */
object WidgetImages {
    val NAMES = setOf("pet_plain", "pet_room", "pet_garden")
    fun file(ctx: Context, name: String) = java.io.File(ctx.filesDir, "widgets").apply { mkdirs() }.resolve("$name.png")
    fun load(ctx: Context, name: String): Bitmap? = file(ctx, name).takeIf { it.exists() }?.let { android.graphics.BitmapFactory.decodeFile(it.path) }
}
