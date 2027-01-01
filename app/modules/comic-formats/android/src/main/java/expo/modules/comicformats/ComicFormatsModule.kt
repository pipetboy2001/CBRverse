package expo.modules.comicformats

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.facebook.common.memory.PooledByteBufferInputStream
import com.facebook.common.references.CloseableReference
import com.facebook.datasource.DataSources
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.imagepipeline.request.ImageRequest
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import io.legere.pdfiumandroid.PdfiumCore
import net.sf.sevenzipjbinding.ExtractAskMode
import net.sf.sevenzipjbinding.ExtractOperationResult
import net.sf.sevenzipjbinding.IArchiveExtractCallback
import net.sf.sevenzipjbinding.IArchiveOpenCallback
import net.sf.sevenzipjbinding.ICryptoGetTextPassword
import net.sf.sevenzipjbinding.IInArchive
import net.sf.sevenzipjbinding.ISequentialOutStream
import net.sf.sevenzipjbinding.PropID
import net.sf.sevenzipjbinding.SevenZip
import net.sf.sevenzipjbinding.impl.RandomAccessFileInStream
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile

private val IMAGE = Regex("\\.(jpe?g|png|webp|gif|bmp)$", RegexOption.IGNORE_CASE)
private const val MAX_PAGE_BYTES = 150L * 1024 * 1024
private const val INFO_NAME = "ComicInfo.xml"
private const val MAX_INFO_BYTES = 1024L * 1024
private const val PDF_WIDTH = 1600
private const val DETECTION_SIZE = 800

// code: "password" (falta o es incorrecta) | "empty" | "damaged"
private class ComicFailure(code: String, cause: Throwable? = null) : CodedException(code, code, cause)

class ComicFormatsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ComicFormats")

    // Deja las páginas en `dest` como 0001.ext, 0002.ext… y devuelve esos nombres. Si el archivo trae un
    // ComicInfo.xml, también lo deja ahí, con ese nombre.
    AsyncFunction("extract") { source: String, dest: String, password: String? ->
      val context = appContext.reactContext ?: throw ComicFailure("damaged")
      val dir = File(Uri.parse(dest).path!!).apply { mkdirs() }
      val uri = Uri.parse(source)
      // Las librerías necesitan un archivo con acceso aleatorio, no un content://.
      val copy = if (uri.scheme == "content") copyToCache(context, uri) else null
      try {
        val file = copy ?: File(uri.path!!)
        if (isPdf(file)) renderPdf(context, file, dir, password) else unpack(file, dir, password)
      } finally {
        copy?.delete()
      }
    }

    // Viñetas de una página en orden de lectura, cada una como [x0, y0, x1, y1] de 0 a 1.
    AsyncFunction("detectPanels") { source: String, rtl: Boolean ->
      val bitmap = loadSmall(source)
      val pixels = IntArray(bitmap.width * bitmap.height)
      bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
      val detector = PanelDetector(pixels, bitmap.width, bitmap.height)
      bitmap.recycle()
      detector.detect(rtl)
    }
  }

  // Por Fresco, que ya tiene en caché las páginas que se están mostrando: no se bajan dos veces.
  private fun loadSmall(source: String): Bitmap {
    val request = ImageRequest.fromUri(source) ?: throw ComicFailure("damaged")
    val data = Fresco.getImagePipeline().fetchEncodedImage(request, null)
    val bytes = try {
      val buffer = DataSources.waitForFinalResult(data) ?: throw ComicFailure("damaged")
      try {
        PooledByteBufferInputStream(buffer.get()).use { it.readBytes() }
      } finally {
        CloseableReference.closeSafely(buffer)
      }
    } finally {
      data.close()
    }
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    val longest = maxOf(options.outWidth, options.outHeight)
    options.inJustDecodeBounds = false
    options.inSampleSize = 1
    while (longest / (options.inSampleSize * 2) >= DETECTION_SIZE) options.inSampleSize *= 2
    val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: throw ComicFailure("damaged")
    val scale = DETECTION_SIZE.toFloat() / maxOf(decoded.width, decoded.height)
    if (scale >= 1) return decoded
    val width = (decoded.width * scale).toInt().coerceAtLeast(1)
    val height = (decoded.height * scale).toInt().coerceAtLeast(1)
    return Bitmap.createScaledBitmap(decoded, width, height, true).also { decoded.recycle() }
  }

  private fun copyToCache(context: Context, uri: Uri): File {
    val file = File.createTempFile("comic", null, context.cacheDir)
    context.contentResolver.openInputStream(uri)!!.use { input -> file.outputStream().use { input.copyTo(it) } }
    return file
  }

  private fun isPdf(file: File) = file.inputStream().use { input ->
    val head = ByteArray(4)
    input.read(head) == 4 && String(head) == "%PDF"
  }

  private fun pageName(i: Int, extension: String) = "%04d.%s".format(java.util.Locale.US, i + 1, extension)

  private fun renderPdf(context: Context, file: File, dir: File, password: String?): List<String> {
    ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
      val document = try {
        PdfiumCore(context).newDocument(fd, password)
      } catch (e: Exception) {
        throw ComicFailure(if (e.javaClass.simpleName.contains("Password")) "password" else "damaged", e)
      }
      document.use {
        val count = document.getPageCount()
        if (count == 0) throw ComicFailure("empty")
        // Una página a la vez, para que un PDF grande no agote la memoria.
        return (0 until count).map { i ->
          document.openPage(i).use { page ->
            val width = page.getPageWidthPoint().coerceAtLeast(1)
            val height = (PDF_WIDTH.toLong() * page.getPageHeightPoint() / width).toInt().coerceIn(1, 4 * PDF_WIDTH)
            val bitmap = Bitmap.createBitmap(PDF_WIDTH, height, Bitmap.Config.ARGB_8888)
            bitmap.eraseColor(Color.WHITE)
            page.renderPageBitmap(bitmap, 0, 0, PDF_WIDTH, height)
            val name = pageName(i, "jpg")
            File(dir, name).outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 90, it) }
            bitmap.recycle()
            name
          }
        }
      }
    }
  }

  private fun unpack(file: File, dir: File, password: String?): List<String> {
    val opener = object : IArchiveOpenCallback, ICryptoGetTextPassword {
      var asked = false
      override fun setTotal(files: Long?, bytes: Long?) {}
      override fun setCompleted(files: Long?, bytes: Long?) {}
      override fun cryptoGetTextPassword(): String {
        asked = true
        return password ?: ""
      }
    }
    RandomAccessFile(file, "r").use { raf ->
      val archive: IInArchive = try {
        SevenZip.openInArchive(null, RandomAccessFileInStream(raf), opener)
      } catch (e: Exception) {
        throw ComicFailure(if (opener.asked) "password" else "damaged", e)
      }
      archive.use {
        val pages = (0 until archive.numberOfItems).mapNotNull { i ->
          val path = (archive.getStringProperty(i, PropID.PATH) ?: "").replace('\\', '/')
          val base = path.substringAfterLast('/')
          val folder = archive.getProperty(i, PropID.IS_FOLDER) == true
          if (folder || base.startsWith(".") || path.startsWith("__MACOSX/") || !IMAGE.containsMatchIn(base)) null
          else i to path
        }.sortedBy { (_, path) -> path.lowercase().replace(Regex("\\d+")) { it.value.padStart(12, '0') } }
        if (pages.isEmpty()) {
          throw ComicFailure(if (opener.asked && password == null) "password" else "empty")
        }
        val encrypted = pages.any { (i, _) -> archive.getProperty(i, PropID.ENCRYPTED) == true }
        if (encrypted && password == null) throw ComicFailure("password")
        if (pages.any { (i, _) -> ((archive.getProperty(i, PropID.SIZE) as? Long) ?: 0L) > MAX_PAGE_BYTES }) {
          throw ComicFailure("damaged")
        }

        val info = (0 until archive.numberOfItems).firstOrNull { i ->
          val path = (archive.getStringProperty(i, PropID.PATH) ?: "").replace('\\', '/')
          val size = (archive.getProperty(i, PropID.SIZE) as? Long) ?: 0L
          path.substringAfterLast('/').equals(INFO_NAME, ignoreCase = true) && !path.startsWith("__MACOSX/") &&
            size in 1..MAX_INFO_BYTES
        }

        // Los nombres de salida son propios: nada de las rutas del archivo llega al disco.
        val names = pages.mapIndexed { order, (i, path) ->
          i to pageName(order, path.substringAfterLast('.').lowercase())
        }.toMap() + listOfNotNull(info?.let { it to INFO_NAME })
        val extraction = Extraction(dir, names, password)
        try {
          // De una sola pasada: en un RAR sólido cada página depende de las anteriores.
          archive.extract(names.keys.sorted().toIntArray(), false, extraction)
        } catch (e: Exception) {
          throw ComicFailure(if (encrypted) "password" else "damaged", e)
        } finally {
          extraction.close()
        }
        if (extraction.failed) throw ComicFailure(if (encrypted) "password" else "damaged")
        return pages.indices.map { names.getValue(pages[it].first) }
      }
    }
  }

  private class Extraction(
    private val dir: File,
    private val names: Map<Int, String>,
    private val password: String?
  ) : IArchiveExtractCallback, ICryptoGetTextPassword {
    var failed = false
    private var output: FileOutputStream? = null
    private var written = 0L

    override fun getStream(index: Int, mode: ExtractAskMode): ISequentialOutStream? {
      close()
      val name = names[index]
      if (mode != ExtractAskMode.EXTRACT || name == null) return null
      val stream = FileOutputStream(File(dir, name))
      output = stream
      written = 0
      return ISequentialOutStream { data ->
        written += data.size
        // El tamaño declarado puede mentir; se corta también al escribir.
        if (written > MAX_PAGE_BYTES) throw net.sf.sevenzipjbinding.SevenZipException("page too large")
        stream.write(data)
        data.size
      }
    }

    override fun prepareOperation(mode: ExtractAskMode) {}
    override fun setOperationResult(result: ExtractOperationResult) {
      if (result != ExtractOperationResult.OK) failed = true
      close()
    }
    override fun setTotal(total: Long) {}
    override fun setCompleted(complete: Long) {}
    override fun cryptoGetTextPassword() = password ?: ""

    fun close() {
      output?.close()
      output = null
    }
  }
}
