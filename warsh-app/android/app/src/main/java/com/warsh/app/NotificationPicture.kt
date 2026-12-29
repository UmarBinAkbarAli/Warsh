package com.warsh.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.graphics.PathParser
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Draws the approved notification pictures (Figma: Components > "Notification
 * picture, rich/…"). They are drawn when the notification appears, because they
 * show the learner's own word, streak, goal or milestone and must work offline.
 * All measurements are the design's, on its 347 × 174 frame.
 */
class NotificationPicture(private val context: Context) {
  private lateinit var canvas: Canvas

  /** Null when the kind is unknown, so the notification simply shows as text. */
  fun draw(picture: JSONObject): Bitmap? {
    val bitmap = Bitmap.createBitmap((WIDTH * SCALE).toInt(), (HEIGHT * SCALE).toInt(), Bitmap.Config.ARGB_8888)
    canvas = Canvas(bitmap)
    canvas.scale(SCALE, SCALE)
    when (picture.optString("kind")) {
      "lesson" -> lesson(picture)
      "word" -> word(picture)
      "streak" -> streak(picture)
      "goal" -> goal(picture)
      "milestone" -> milestone(picture)
      else -> return null
    }
    return bitmap
  }

  // ---- The five pictures ----

  private fun lesson(picture: JSONObject) {
    fill(LinearGradient(0f, 0f, 0f, HEIGHT, intArrayOf(NAVY_LIT, NAVY_DEEP), null, Shader.TileMode.CLAMP))
    fill(glow(235f, 184f, 180f, 180f, floatArrayOf(0f, .22f, 1f), alpha(CREAM, .95f), alpha(PARCHMENT, .5f), alpha(GOLD, 0f)))
    val rays = stroke(1f).apply {
      strokeCap = Paint.Cap.ROUND
      shader = glow(235f, 181f, 230f, 230f, floatArrayOf(0f, .3f, 1f), alpha(PARCHMENT_DEEP, .9f), alpha(PARCHMENT, .45f), alpha(PARCHMENT, 0f))
    }
    for (ray in RAYS) {
      rays.strokeWidth = ray[4]
      canvas.drawLine(ray[0], ray[1], ray[2], ray[3], rays)
    }
    arabic(picture.optString("arabic"), 325f, 10f, 100f, 68f, 180f, PARCHMENT)
    val reference = picture.optString("reference")
    if (reference.isNotEmpty()) pill(reference, 16f, 16f, 30f, inter(MEDIUM, 12f), alpha(Color.WHITE, .12f), Color.WHITE, shadow = false)
    hiddenMeaning(picture.optString("means"), 16f, 126f, 84f)
  }

  private fun word(picture: JSONObject) {
    fill(diagonal(intArrayOf(CREAM_LIT, PARCHMENT_DEEP), null))
    // A warm light in the top right corner.
    fill(glow(329f, -10f, 250f, 250f, floatArrayOf(0f, .45f, 1f), alpha(PARCHMENT, .95f), alpha(CREAM, .7f), alpha(PARCHMENT_DEEP, 0f)))
    dots(picture.optInt("count"))
    arabic(picture.optString("arabic"), 323f, 2f, 100f, 68f, 150f, NAVY)
    pill(picture.optString("label"), 16f, 16f, 30f, inter(MEDIUM, 12f), NAVY, PARCHMENT, shadow = false)
    hiddenMeaning(picture.optString("means"), 16f, 54f, 64f)
  }

  /** One dot for each time the word is in the Quran, filled from the bottom row up. */
  private fun dots(count: Int) {
    if (count <= 0) return
    // The design's grid holds 114 dots; more of them shrink to fit the same space.
    val shrink = min(1f, sqrt(114f / count))
    val columns = ceil(19 / shrink).toInt()
    val stepX = 314.6f / (columns - 1)
    val stepY = 10.4f * shrink
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    for (i in 0 until count) {
      val row = i / columns
      val x = 16f + (i % columns) * stepX
      val lift = row * stepY
      paint.color = mix(PARCHMENT, GOLD_TEXT, x / WIDTH)
      val radius = (3.4f - lift * .0404f + x * .00144f) * shrink
      canvas.drawCircle(x, 160f - lift, max(.35f, radius), paint)
    }
  }

  private fun streak(picture: JSONObject) {
    val days = picture.optInt("days")
    fill(diagonal(intArrayOf(COPPER, COPPER_MID, COPPER_DEEP), floatArrayOf(0f, .55f, 1f)))
    fill(glow(246f, 87f, 170f, 170f, floatArrayOf(0f, .5f, 1f), alpha(PARCHMENT, .75f), alpha(CLAY, .3f), alpha(CLAY, 0f)))
    val cx = 246f
    val cy = 87f
    val ring = 66f
    for (radius in floatArrayOf(44f, 90f, 116f)) canvas.drawCircle(cx, cy, radius, stroke(1f, alpha(Color.WHITE, .13f)))
    canvas.drawCircle(cx, cy, ring, stroke(1f, alpha(Color.WHITE, .3f)))

    // One mark per day, at most 30, and tonight's place left open at the top.
    val marks = min(days, 29)
    val step = 360f / (marks + 1)
    val box = RectF(cx - ring, cy - ring, cx + ring, cy + ring)
    canvas.drawArc(box, -90f + step / 2, 360f - step, true, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = glow(cx, cy, ring, ring, floatArrayOf(0f, 1f), alpha(PARCHMENT, .55f), alpha(PARCHMENT, .14f))
    })
    canvas.drawArc(box, -90f + step / 2, 360f - step, false, stroke(2f, CREAM).apply { strokeCap = Paint.Cap.ROUND })
    canvas.drawCircle(cx, cy - ring, 6f, solid(COPPER_OPEN))
    canvas.drawCircle(cx, cy - ring, 6f, stroke(2f, Color.WHITE))
    for (i in 1..marks) {
      val angle = Math.toRadians((i * step).toDouble())
      val x = cx + ring * sin(angle).toFloat()
      val y = cy - ring * cos(angle).toFloat()
      canvas.drawCircle(x, y, if (marks > 20) 3.2f else 4.5f, solid(CREAM_LIT))
    }

    canvas.drawCircle(cx, cy, 37f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = LinearGradient(0f, 50f, 0f, 124f, COPPER_DEEP, COPPER_INK, Shader.TileMode.CLAMP)
    })
    canvas.drawCircle(cx, cy, 36.5f, stroke(1f, alpha(PARCHMENT, .6f)))
    val number = inter(BOLD, 28f).apply { fit("$days", 60f) }
    centred("$days", cx, 62f, 32f, number.apply { color = Color.WHITE })
    centred(picture.optString("unit"), cx, 93f, 16f, inter(MEDIUM, 12f).apply { color = alpha(Color.WHITE, .8f) })

    picture.optString("headline").split("\n").forEachIndexed { index, line ->
      text(line, 20f, 30f + index * 28f, 28f, inter(BOLD, 24f).apply { color = Color.WHITE; fit(line, 146f) })
    }
    val label = inter(SEMI_BOLD, 13f)
    val tonight = picture.optString("tonight")
    capsule(20f, 112f, 42f + label.measureText(tonight), 32f, Color.WHITE)
    canvas.drawCircle(37f, 128f, 4f, stroke(2f, CLAY_TEXT))
    text(tonight, 50f, 119f, 18f, label.apply { color = NAVY })
  }

  private fun goal(picture: JSONObject) {
    val days = picture.optInt("days")
    val goal = max(2, picture.optInt("goal"))
    fill(diagonal(intArrayOf(SAGE_DEEP, SAGE_INK), null))
    fill(glow(310f, 40f, 210f, 210f, floatArrayOf(0f, 1f), alpha(PARCHMENT, .5f), alpha(SAGE_SOFT, 0f)))
    for (i in 0..4) {
      val rise = 146f - 8f * i
      val sweep = Path().apply {
        moveTo(0f, rise)
        cubicTo(130f, rise * .918f, 240f, rise * .644f + 6f * i / 4f, 370f, 0f)
        offset(-10f, -80f + 30f * i)
      }
      canvas.drawPath(sweep, stroke(1f, alpha(Color.WHITE, .06f + .0175f * i)))
    }

    // One bar per day: the days done in gold, tonight in white, the rest open.
    val width = min(28f, 307f / (goal * 1.73f))
    val step = (307f - width) / (goal - 1)
    val gold = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = LinearGradient(0f, 66f, 0f, 158f, CREAM, alpha(GOLD, .55f), Shader.TileMode.CLAMP)
    }
    for (i in 0 until goal) {
      val height = 12f + 80f * (i / (goal - 1f)).pow(1.6f)
      val bar = RectF(20f + i * step, 158f - height, 20f + i * step + width, 158f)
      val radius = min(6f, width / 2)
      when {
        i < days -> canvas.drawRoundRect(bar, radius, radius, gold)
        i == days -> canvas.drawRoundRect(bar, radius, radius, solid(Color.WHITE))
        else -> {
          bar.inset(.5f, .5f)
          canvas.drawRoundRect(bar, radius, radius, stroke(1f, alpha(Color.WHITE, .55f)))
        }
      }
    }

    val number = inter(BOLD, 44f).apply { color = Color.WHITE }
    text("$days", 20f, 18f, 48f, number)
    text(picture.optString("unit"), 28f + number.measureText("$days"), 39f, 20f, inter(MEDIUM, 14f).apply { color = alpha(Color.WHITE, .85f) })
    val label = inter(SEMI_BOLD, 13f)
    pill(picture.optString("tonight"), 331f - 24f - label.measureText(picture.optString("tonight")), 16f, 32f, label, Color.WHITE, NAVY)
  }

  private fun milestone(picture: JSONObject) {
    fill(diagonal(intArrayOf(PARCHMENT_DEEP, GOLD_LEAF, GOLD), floatArrayOf(0f, .5f, 1f)))
    fill(glow(60f, 20f, 190f, 190f, floatArrayOf(0f, 1f), alpha(Color.WHITE, .85f), alpha(Color.WHITE, 0f)))
    canvas.save()
    canvas.rotate(-14f, 78f, 92f)
    for (i in 1..15) {
      canvas.drawOval(RectF(78f - 22f * i, 92f - 13f * i, 78f + 22f * i, 92f + 13f * i), stroke(1f, alpha(CONTOUR, .264f - .0136f * i)))
    }
    canvas.restore()
    seal(picture)

    arabic(picture.optString("arabic"), 327f, 36f, 52f, 27f, 206f, NAVY)
    val label = inter(SEMI_BOLD, 13f)
    val points = picture.optString("points")
    pill(points, 327f - 24f - label.measureText(points), 100f, 32f, label, NAVY, PARCHMENT)
  }

  private fun seal(picture: JSONObject) {
    val tile = RectF(38.8f, 42.2f, 106.8f, 110.2f)
    fun drawTile(edit: Paint.() -> Unit) {
      canvas.save()
      canvas.rotate(14f, tile.centerX(), tile.centerY())
      canvas.drawRoundRect(tile, 20f, 20f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = LinearGradient(tile.left + 9.7f, tile.top + 9.7f, tile.right - 9.7f, tile.bottom - 9.7f, TILE_BLUE, NAVY, Shader.TileMode.CLAMP)
        edit()
      })
      canvas.restore()
    }
    drawTile { setShadowLayer(10f, 0f, 8f, alpha(NAVY_DEEP, .3f)) }

    val glass = RectF(20f, 56f, 92f, 128f)
    val shape = Path().apply { addRoundRect(glass, 20f, 20f, Path.Direction.CW) }
    // The glass casts a shadow around itself, not through itself.
    canvas.save()
    canvas.clipOutPathCompat(shape)
    canvas.drawPath(shape, solid(Color.WHITE).apply { setShadowLayer(10f, 0f, 8f, alpha(NAVY_DEEP, .18f)) })
    canvas.restore()
    // Frosted: the gold and the tile again, blurred, behind a white tint.
    canvas.save()
    canvas.clipPath(shape)
    canvas.drawRect(glass, solid(CREAM_LIT))
    drawTile { maskFilter = BlurMaskFilter(7f, BlurMaskFilter.Blur.NORMAL) }
    canvas.drawRect(glass, solid(alpha(Color.WHITE, .52f)))
    canvas.restore()
    glass.inset(.625f, .625f)
    canvas.drawRoundRect(glass, 19.4f, 19.4f, stroke(1.25f, alpha(Color.WHITE, .85f)))

    val icon = picture.optJSONArray("icon") ?: return
    canvas.save()
    canvas.translate(38f, 74f)
    canvas.scale(1.5f, 1.5f)
    val line = stroke(1f, NAVY).apply { strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    for (i in 0 until icon.length()) {
      PathParser.createPathFromPathData(icon.optString(i))?.let { canvas.drawPath(it, line) }
    }
    canvas.restore()
  }

  // ---- Shared parts ----

  /** "It means" followed by a blurred answer: the lesson gives it, not the picture. */
  private fun hiddenMeaning(label: String, x: Float, y: Float, hidden: Float) {
    val paint = inter(MEDIUM, 13f)
    val after = 12f + paint.measureText(label) + 8f
    capsule(x, y, after + hidden + 12f, 32f, Color.WHITE)
    text(label, x + 12f, y + 7f, 18f, paint.apply { color = NAVY })
    val blurred = solid(alpha(NAVY, .55f)).apply { maskFilter = BlurMaskFilter(2.5f, BlurMaskFilter.Blur.NORMAL) }
    val split = hidden * .38f
    for ((from, to) in listOf(0f to split, split + hidden * .08f to hidden)) {
      canvas.drawRoundRect(RectF(x + after + from, y + 11.5f, x + after + to, y + 20.5f), 4.5f, 4.5f, blurred)
    }
  }

  private fun pill(label: String, x: Float, y: Float, height: Float, paint: Paint, background: Int, color: Int, shadow: Boolean = true) {
    capsule(x, y, paint.measureText(label) + 24f, height, background, shadow)
    text(label, x + 12f, y + 7f, height - 14f, paint.apply { this.color = color })
  }

  private fun capsule(x: Float, y: Float, width: Float, height: Float, color: Int, shadow: Boolean = true) {
    val paint = solid(color)
    if (shadow) paint.setShadowLayer(10f, 0f, 8f, alpha(NAVY_DEEP, .22f))
    canvas.drawRoundRect(RectF(x, y, x + width, y + height), height / 2, height / 2, paint)
  }

  /** Arabic set from its right edge, smaller when the word is long. */
  private fun arabic(word: String, right: Float, top: Float, lineHeight: Float, size: Float, room: Float, color: Int) {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = font("scheherazadenewregular")
      textSize = size
      textAlign = Paint.Align.RIGHT
      this.color = color
      fit(word, room)
    }
    canvas.drawText(word, right, baseline(top, lineHeight, paint), paint)
  }

  private fun text(value: String, x: Float, top: Float, lineHeight: Float, paint: Paint) =
    canvas.drawText(value, x, baseline(top, lineHeight, paint), paint)

  private fun centred(value: String, x: Float, top: Float, lineHeight: Float, paint: Paint) =
    text(value, x, top, lineHeight, paint.apply { textAlign = Paint.Align.CENTER })

  private fun baseline(top: Float, lineHeight: Float, paint: Paint): Float {
    val metrics = paint.fontMetrics
    return top + (lineHeight - metrics.ascent - metrics.descent) / 2
  }

  private fun Paint.fit(value: String, room: Float) {
    val width = measureText(value)
    if (width > room) textSize *= room / width
  }

  private fun inter(weight: String, size: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    typeface = font(weight)
    textSize = size
  }

  /** The app's own fonts, which React Native packs as raw resources in release builds. */
  private fun font(name: String): Typeface = fonts.getOrPut(name) {
    val id = context.resources.getIdentifier("assets_fonts_$name", "raw", context.packageName)
    if (id == 0) return@getOrPut Typeface.DEFAULT
    runCatching {
      val file = java.io.File.createTempFile("font", ".ttf", context.cacheDir)
      try {
        context.resources.openRawResource(id).use { input -> file.outputStream().use { input.copyTo(it) } }
        Typeface.createFromFile(file)
      } finally {
        file.delete()
      }
    }.getOrDefault(Typeface.DEFAULT)
  }

  private fun fill(shader: Shader) =
    canvas.drawRect(0f, 0f, WIDTH, HEIGHT, Paint(Paint.ANTI_ALIAS_FLAG or Paint.DITHER_FLAG).apply { this.shader = shader })

  private fun solid(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }

  private fun stroke(width: Float, color: Int = Color.WHITE) = solid(color).apply {
    style = Paint.Style.STROKE
    strokeWidth = width
  }

  private fun diagonal(colors: IntArray, stops: FloatArray?) =
    LinearGradient(0f, 0f, WIDTH, HEIGHT, colors, stops, Shader.TileMode.CLAMP)

  private fun glow(cx: Float, cy: Float, rx: Float, ry: Float, stops: FloatArray, vararg colors: Int) =
    RadialGradient(0f, 0f, 1f, colors, stops, Shader.TileMode.CLAMP).apply {
      setLocalMatrix(Matrix().apply { setScale(rx, ry); postTranslate(cx, cy) })
    }

  private fun Canvas.clipOutPathCompat(path: Path) {
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      clipOutPath(path)
    } else {
      @Suppress("DEPRECATION")
      clipPath(path, android.graphics.Region.Op.DIFFERENCE)
    }
  }

  private fun alpha(color: Int, amount: Float) =
    Color.argb((amount * 255).toInt(), Color.red(color), Color.green(color), Color.blue(color))

  private fun mix(from: Int, to: Int, amount: Float): Int {
    fun channel(a: Int, b: Int) = (a + (b - a) * amount.coerceIn(0f, 1f)).toInt()
    return Color.rgb(
      channel(Color.red(from), Color.red(to)),
      channel(Color.green(from), Color.green(to)),
      channel(Color.blue(from), Color.blue(to))
    )
  }

  private companion object {
    const val WIDTH = 347f
    const val HEIGHT = 174f
    const val SCALE = 3f

    const val MEDIUM = "intermedium"
    const val SEMI_BOLD = "intersemibold"
    const val BOLD = "interbold"
    val fonts = java.util.concurrent.ConcurrentHashMap<String, Typeface>()

    // The palette of constants/theme.ts, which native code cannot read.
    val NAVY = Color.parseColor("#071B44")
    val NAVY_LIT = Color.parseColor("#0B2658")
    val NAVY_DEEP = Color.parseColor("#04122E")
    val TILE_BLUE = Color.parseColor("#1D3F86")
    val GOLD = Color.parseColor("#C49B4D")
    val GOLD_TEXT = Color.parseColor("#85672C")
    val GOLD_LEAF = Color.parseColor("#DFC27F")
    val PARCHMENT = Color.parseColor("#D4B06A")
    val PARCHMENT_DEEP = Color.parseColor("#F4EBD0")
    val CREAM = Color.parseColor("#EDDFAF")
    val CREAM_LIT = Color.parseColor("#FDF8EA")
    val COPPER = Color.parseColor("#A85A35")
    val COPPER_MID = Color.parseColor("#82401F")
    val COPPER_DEEP = Color.parseColor("#4A2010")
    val COPPER_INK = Color.parseColor("#2A1108")
    val COPPER_OPEN = Color.parseColor("#7A3D22")
    val CLAY = Color.parseColor("#C8744A")
    val CLAY_TEXT = Color.parseColor("#9C5432")
    val SAGE_DEEP = Color.parseColor("#5A6953")
    val SAGE_SOFT = Color.parseColor("#9DAB94")
    val SAGE_INK = Color.parseColor("#232B20")
    val CONTOUR = Color.parseColor("#5F4A1F")

    /** Rays of light behind tonight's word: x1, y1, x2, y2, width. */
    val RAYS: List<FloatArray> = (
      "230,183.9,32.1,179.8,1 230,183.7,39.2,171.8,1 230,183.5,66.6,166.5,1.1 230.1,183.3,151.4,171.8,1 230.1,183.1,-1.1,139.6,1.1 " +
        "230.1,182.9,126.5,158.9,1.2 230.2,182.7,91.5,144.5,0.8 230.2,182.5,36.9,120.6,0.9 230.3,182.3,23.5,106.5,0.7 230.4,182.1,126.3,139,0.7 " +
        "230.5,181.9,51.1,98.8,0.7 230.6,181.7,77.7,103.1,0.9 230.7,181.5,87.3,100.1,1 230.8,181.4,80.7,87.7,1.1 230.9,181.2,66.4,68.8,1.1 " +
        "231,181,98.9,82.5,0.9 231.1,180.8,146.9,112.5,0.6 231.3,180.7,157.9,115.9,0.9 231.4,180.5,129.5,82.8,0.8 231.5,180.4,148.1,93.5,1.1 " +
        "231.7,180.3,181.5,123.4,0.7 231.8,180.1,158.1,89.3,0.9 232,180,142.9,60.5,1.2 232.2,179.9,180.2,103.8,0.8 232.4,179.8,142.7,36.1,1.1 " +
        "232.5,179.7,191.3,107,0.6 232.7,179.6,166.9,51.7,0.7 232.9,179.5,191.2,89.4,1.1 233.1,179.4,178.1,46.6,1 233.3,179.3,176.6,24.8,1.1 " +
        "233.5,179.2,209.4,104.2,1 233.7,179.2,208.2,86.7,0.7 233.9,179.1,207.1,63.2,1 234.1,179.1,210.1,51.8,0.6 234.3,179.1,214.3,42.2,0.9 " +
        "234.5,179,226,96.9,0.8 234.7,179,228.6,81.1,0.7 234.9,179,232.7,70.9,0.8 235.1,179,237.5,64.2,0.8 235.3,179,241.1,86,1.2 " +
        "235.5,179,244.9,88.5,0.7 235.7,179.1,252,67.5,0.9 235.9,179.1,256.3,70.9,0.8 236.1,179.1,254.1,101.4,1.1 236.3,179.2,263,82.2,0.8 " +
        "236.5,179.2,258.8,109.6,0.7 236.7,179.3,267.9,94.1,0.9 236.9,179.4,267.4,105.7,0.8 237.1,179.5,302.6,38.1,0.7 237.3,179.6,314.7,29.2,0.7 " +
        "237.5,179.7,307,57.2,0.7 237.6,179.8,320.6,46.8,0.6 237.8,179.9,298.7,90.8,1 238,180,318.1,72.5,1 238.2,180.1,287.5,119.4,0.7 " +
        "238.3,180.3,325.5,81.5,0.7 238.5,180.4,296.5,119.9,0.9 238.6,180.5,371.3,53.3,1.1 238.7,180.7,317,111.6,0.8 238.9,180.8,368.9,75.3,0.8 " +
        "239,181,327.6,115,1.1 239.1,181.2,301.1,138.8,1 239.2,181.4,360.6,105.6,0.7 239.3,181.5,356,115.2,0.8 239.4,181.7,313.2,143.7,1 " +
        "239.5,181.9,317.7,145.7,1 239.6,182.1,401.9,114.9,0.7 239.7,182.3,305.5,158.2,1.1 239.8,182.5,311.4,159.5,0.9 239.8,182.7,375.3,145.4,0.8 " +
        "239.9,182.9,373.3,152,0.9 239.9,183.1,382,156.3,0.9 239.9,183.3,381.7,162.6,0.8 240,183.5,353.2,171.7,0.8 240,183.7,415,172.8,0.8 " +
        "240,183.9,354.4,181.5,1"
    ).split(" ").map { ray -> ray.split(",").map(String::toFloat).toFloatArray() }
  }
}
