package expo.modules.comicformats

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// Encuentra las viñetas de una página: la corta de forma recursiva por sus separaciones, que son líneas blancas o
// negras, a veces inclinadas y a veces tapadas en parte por un globo o un personaje. Ante la duda no corta: dos
// viñetas juntas se leen igual; una partida, no.
// Sin nada de Android, para poder probarlo en la JVM. Los tamaños suponen una página de unos 800 px de lado mayor.
internal class PanelDetector(pixels: IntArray, private val w: Int, private val h: Int) {
  private class Cut(val v: Double, val slope: Double) {
    fun at(u: Double) = v + slope * u
  }

  private class Split(val score: Double, val cut: Cut, val first: DoubleArray, val second: DoubleArray)
  private class Candidate(val v: Double, val slope: Double, val color: Int, val cover: Double, val score: Double)

  // Un polígono es [x0, y0, x1, y1…] y siempre es convexo.
  private sealed interface Node
  private class Leaf(val shape: DoubleArray) : Node
  private class Columns(val nodes: List<Node>) : Node

  // Franjas de arriba abajo. Entre dos hay un corte: `left` es su tramo en el borde izquierdo y `right`, en el derecho.
  private class Rows(val bands: List<Node>, val cuts: List<RowCut>) : Node
  private class RowCut(val left: Cut, val right: Cut)

  private val colors = ByteArray(w * h)
  private val tones = ShortArray(w * h)

  init {
    for (i in colors.indices) {
      val p = pixels[i]
      val r = p shr 16 and 255
      val g = p shr 8 and 255
      val b = p and 255
      val low = min(r, min(g, b))
      val high = max(r, max(g, b))
      colors[i] = if (low >= 190 && high - low <= 45) WHITE else if (high <= 62) BLACK else OTHER
      tones[i] = ((r shr 5 shl 6) or (g shr 5 shl 3) or (b shr 5)).toShort()
    }
  }

  // Cada viñeta como [x0, y0, x1, y1], de 0 a 1, en orden de lectura; `rtl` es el del manga, de derecha a izquierda.
  fun detect(rtl: Boolean): List<DoubleArray> {
    val page = doubleArrayOf(0.0, 0.0, w.toDouble(), 0.0, w.toDouble(), h.toDouble(), 0.0, h.toDouble())
    val found = mutableListOf<DoubleArray>()
    collect(divide(page, 0), rtl, found)
    return found.map { doubleArrayOf(it.minOf(0) / w, it.minOf(1) / h, it.maxOf(0) / w, it.maxOf(1) / h) }
  }

  private fun collect(node: Node, rtl: Boolean, into: MutableList<DoubleArray>) {
    when (node) {
      is Leaf -> if (area(node.shape) > MIN_AREA * w * h) into.add(node.shape)
      is Columns -> (if (rtl) node.nodes.asReversed() else node.nodes).forEach { collect(it, rtl, into) }
      is Rows -> node.bands.forEach { collect(it, rtl, into) }
    }
  }

  private fun divide(region: DoubleArray, depth: Int): Node {
    val shape = trim(region)
    if (depth >= MAX_DEPTH) return Leaf(shape)
    val across = find(true, shape)
    val down = if (across != null && across.score > 0.97) null else find(false, shape)
    if (across != null && (down == null || across.score >= down.score - 0.03)) {
      val top = rows(divide(across.first, depth + 1))
      val bottom = rows(divide(across.second, depth + 1))
      return Rows(top.bands + bottom.bands, top.cuts + RowCut(across.cut, across.cut) + bottom.cuts)
    }
    if (down == null) return Leaf(shape)
    val gutter = down.cut.at((shape.minOf(1) + shape.maxOf(1)) / 2)
    return sideBySide(rows(divide(down.first, depth + 1)), rows(divide(down.second, depth + 1)), gutter)
  }

  private fun rows(node: Node) = node as? Rows ?: Rows(listOf(node), emptyList())

  private fun Rows.slice(from: Int, to: Int) =
    if (to - from == 1) bands[from] else Rows(bands.subList(from, to), cuts.subList(from, to - 1))

  // Dos columnas cuyos cortes coinciden son una cuadrícula: se lee por filas y no una columna entera primero.
  private fun sideBySide(a: Rows, b: Rows, x: Double): Node {
    val bands = mutableListOf<Node>()
    val cuts = mutableListOf<RowCut>()
    var i = 0
    var j = 0
    for (p in a.cuts.indices) {
      val q = (j until b.cuts.size).firstOrNull { abs(a.cuts[p].right.at(x) - b.cuts[it].left.at(x)) <= ALIGNED * h }
        ?: continue
      bands.add(Columns(listOf(a.slice(i, p + 1), b.slice(j, q + 1))))
      cuts.add(RowCut(a.cuts[p].left, b.cuts[q].right))
      i = p + 1
      j = q + 1
    }
    val rest = Columns(listOf(a.slice(i, a.bands.size), b.slice(j, b.bands.size)))
    return if (bands.isEmpty()) rest else Rows(bands + rest, cuts)
  }

  // La mejor separación de lado a lado (across) o de arriba abajo. Lo segundo es lo mismo con los ejes cambiados:
  // `u` corre a lo largo de la separación y `v` la cruza.
  private fun find(across: Boolean, shape: DoubleArray): Split? {
    val q = if (across) shape else swapAxes(shape)
    val u0 = q.minOf(0)
    val v0 = q.minOf(1)
    val v1 = q.maxOf(1)
    val length = q.maxOf(0) - u0
    val size = if (across) h else w
    val minSize = (if (across) MIN_HEIGHT else MIN_WIDTH) * size
    val maxThick = MAX_THICK * size
    if (v1 - v0 < 2 * minSize) return null

    val candidates = mutableListOf<Candidate>()
    val steps = (MAX_SLANT * length / 4).roundToInt()
    for (d in -steps..steps) {
      val slope = d * 4 / length
      var v = v0 + minSize * 0.5 - max(0.0, slope * length)
      val end = v1 - minSize * 0.5 + max(0.0, -slope * length)
      while (v <= end) {
        candidate(across, q, u0, v, slope)?.let(candidates::add)
        v++
      }
    }
    candidates.sortByDescending { it.score }

    for (c in candidates.take(MAX_TRIES)) {
      val keep = max(c.cover - 0.12, 0.6)
      var start = c.v
      var end = c.v
      while (c.v - start <= maxThick && cover(across, q, u0, start - 1, c.slope, c.color, keep) > 0) start--
      while (end - c.v <= maxThick && cover(across, q, u0, end + 1, c.slope, c.color, keep) > 0) end++
      if (end - start + 1 < (if (c.color == WHITE.toInt()) 2 else 1) || end - start > maxThick) continue
      // A los lados tiene que cambiar de color; si no, es un fondo liso y no una separación.
      val limit = c.cover - (if (c.color == WHITE.toInt()) 0.3 else 0.35)
      if (cover(across, q, u0, start - 3, c.slope, c.color, limit) > 0) continue
      if (cover(across, q, u0, end + 3, c.slope, c.color, limit) > 0) continue

      val first = clip(q, -c.slope, 1.0, start - c.slope * u0)
      val second = clip(q, c.slope, -1.0, -(end + 1 - c.slope * u0))
      if (first.size < 6 || second.size < 6) continue
      val weak = (c.color == BLACK.toInt() && end - start < 4) || c.cover < 0.88
      val needed = if (!weak) minSize else if (across) 0.13 * h else 0.15 * w
      if (thickness(first) < needed || thickness(second) < needed) continue

      val a = if (across) first else swapAxes(first)
      val b = if (across) second else swapAxes(second)
      if (across) {
        if (isCaption(a) || isCaption(b)) continue
      } else if (length < TITLE_HEIGHT * h && !(isFramed(a, c.color) && isFramed(b, c.color))) {
        continue
      }
      return Split(c.score, Cut((start + end) / 2 - c.slope * u0, c.slope), a, b)
    }
    return null
  }

  private fun thickness(q: DoubleArray) = area(q) / (q.maxOf(0) - q.minOf(0))

  // Un cuadro de texto es bajo, angosto y casi todo de uno o dos tonos: va con la viñeta de al lado.
  private fun isCaption(shape: DoubleArray): Boolean {
    val x0 = shape.minOf(0)
    val y0 = shape.minOf(1)
    val x1 = shape.maxOf(0)
    val y1 = shape.maxOf(1)
    if (y1 - y0 > 0.2 * h || x1 - x0 > 0.75 * w) return false
    val count = IntArray(512)
    var total = 0
    for (y in ceil(y0).toInt() until ceil(y1).toInt() step 2) {
      for (x in ceil(x0).toInt() until ceil(x1).toInt() step 2) {
        count[tones[y * w + x].toInt()]++
        total++
      }
    }
    count.sort()
    return count[511] + count[510] >= CAPTION_FLAT * total
  }

  // Las letras de un título también dejan huecos entre sí, pero no tienen marco arriba y abajo.
  private fun isFramed(shape: DoubleArray, color: Int): Boolean {
    val box = trim(shape)
    val from = box.minOf(0) + 2
    val to = box.maxOf(0) - 2
    for (y in doubleArrayOf(box.minOf(1) + 1, box.maxOf(1) - 2)) {
      var hits = 0
      var total = 0
      var x = from
      while (x < to) {
        total++
        if (colorAt(true, x, y) == color) hits++
        x++
      }
      if (hits > 0.25 * total) return false
    }
    return true
  }

  // Saca los márgenes lisos de los cuatro lados.
  private fun trim(region: DoubleArray): DoubleArray {
    var shape = region
    for (side in 0 until 4) {
      val across = side < 2
      val far = side % 2 == 1
      for (i in 0 until 400) {
        val q = if (across) shape else swapAxes(shape)
        val u0 = q.minOf(0)
        val v = if (far) q.maxOf(1) - 1 else q.minOf(1) + 0.5
        val plain = cover(across, q, u0, v, 0.0, WHITE.toInt(), 0.97) > 0 || cover(across, q, u0, v, 0.0, BLACK.toInt(), 0.97) > 0
        if (!plain) break
        val rest = if (far) clip(q, 0.0, 1.0, v) else clip(q, 0.0, -1.0, -(v + 0.5))
        if (rest.size < 6) break
        shape = if (across) rest else swapAxes(rest)
      }
    }
    return shape
  }

  private fun colorAt(across: Boolean, u: Double, v: Double): Int {
    val x = (if (across) u else v).toInt()
    val y = (if (across) v else u).toInt()
    return if (x < 0 || y < 0 || x >= w || y >= h) OUTSIDE else colors[y * w + x].toInt()
  }

  // Tramo de `u` en que la línea v = v0 + slope * (u - u0) pasa por dentro del polígono; queda en spanFrom y spanTo.
  private var spanFrom = 0.0
  private var spanTo = 0.0

  private fun span(q: DoubleArray, u0: Double, v0: Double, slope: Double) {
    var from = Double.POSITIVE_INFINITY
    var to = Double.NEGATIVE_INFINITY
    for (i in q.indices step 2) {
      val j = (i + 2) % q.size
      val dp = q[i + 1] - v0 - slope * (q[i] - u0)
      val dq = q[j + 1] - v0 - slope * (q[j] - u0)
      if (dp == 0.0) {
        from = min(from, q[i])
        to = max(to, q[i])
      }
      if (dp * dq < 0) {
        val u = q[i] + (q[j] - q[i]) * (dp / (dp - dq))
        from = min(from, u)
        to = max(to, u)
      }
    }
    spanFrom = from
    spanTo = to
  }

  // Muestras a lo largo del último span; 0 si es muy corto.
  private fun samples(): Int {
    val length = spanTo - spanFrom
    return if (length >= 10) (length / 2).toInt() else 0
  }

  // Qué parte de la línea es de ese color, o 0 si no llega a `needed`.
  private fun cover(across: Boolean, q: DoubleArray, u0: Double, v0: Double, slope: Double, color: Int, needed: Double): Double {
    span(q, u0, v0, slope)
    val n = samples()
    if (n == 0) return 0.0
    val allowed = (1 - needed) * n
    var misses = 0
    for (i in 0 until n) {
      val u = spanFrom + (i + 0.5) * 2
      if (colorAt(across, u, v0 + slope * (u - u0)) != color && ++misses > allowed) return 0.0
    }
    return 1 - misses.toDouble() / n
  }

  // Los dos colores en una pasada, que corta apenas ninguno puede llegar a su mínimo: se llama por cada línea posible.
  private fun candidate(across: Boolean, q: DoubleArray, u0: Double, v0: Double, slope: Double): Candidate? {
    span(q, u0, v0, slope)
    val n = samples()
    if (n == 0) return null
    val needWhite = MIN_WHITE * n
    val needBlack = MIN_BLACK * n
    var white = 0
    var black = 0
    for (i in 0 until n) {
      val u = spanFrom + i * 2 + 1
      val color = colorAt(across, u, v0 + slope * (u - u0))
      if (color == WHITE.toInt()) white++ else if (color == BLACK.toInt()) black++
      val left = n - 1 - i
      if (white + left < needWhite && black + left < needBlack) return null
    }
    val isWhite = white >= needWhite
    if (!isWhite && black < needBlack) return null
    val cover = (if (isWhite) white else black).toDouble() / n
    return Candidate(v0, slope, (if (isWhite) WHITE else BLACK).toInt(), cover, cover - abs(slope) * 0.4)
  }

  private companion object {
    const val OUTSIDE = -1
    const val OTHER: Byte = 0
    const val WHITE: Byte = 1
    const val BLACK: Byte = 2

    const val MAX_DEPTH = 12
    const val MAX_TRIES = 1500
    const val MIN_WIDTH = 0.11
    const val MIN_HEIGHT = 0.095
    const val MIN_AREA = 0.004
    const val MAX_THICK = 0.05
    const val MAX_SLANT = 0.2
    const val MIN_WHITE = 0.74
    const val MIN_BLACK = 0.88
    const val CAPTION_FLAT = 0.5
    const val TITLE_HEIGHT = 0.17
    const val ALIGNED = 0.025

    // axis: 0 para x (o u), 1 para y (o v)
    fun DoubleArray.minOf(axis: Int): Double {
      var m = this[axis]
      for (i in axis until size step 2) m = min(m, this[i])
      return m
    }

    fun DoubleArray.maxOf(axis: Int): Double {
      var m = this[axis]
      for (i in axis until size step 2) m = max(m, this[i])
      return m
    }

    fun swapAxes(shape: DoubleArray) = DoubleArray(shape.size) { shape[it xor 1] }

    fun area(shape: DoubleArray): Double {
      var sum = 0.0
      for (i in shape.indices step 2) {
        val j = (i + 2) % shape.size
        sum += shape[i] * shape[j + 1] - shape[j] * shape[i + 1]
      }
      return abs(sum) / 2
    }

    // La parte del polígono con a*x + b*y <= k.
    fun clip(shape: DoubleArray, a: Double, b: Double, k: Double): DoubleArray {
      val out = DoubleArray(shape.size * 2)
      var n = 0
      for (i in shape.indices step 2) {
        val j = (i + 2) % shape.size
        val dp = a * shape[i] + b * shape[i + 1] - k
        val dq = a * shape[j] + b * shape[j + 1] - k
        if (dp <= 0) {
          out[n++] = shape[i]
          out[n++] = shape[i + 1]
        }
        if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
          val t = dp / (dp - dq)
          out[n++] = shape[i] + (shape[j] - shape[i]) * t
          out[n++] = shape[i + 1] + (shape[j + 1] - shape[i + 1]) * t
        }
      }
      return out.copyOf(n)
    }
  }
}
