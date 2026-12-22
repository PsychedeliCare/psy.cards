package cards.psy.app.ui.components

import android.content.res.Resources
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The hologram and molecule artwork (1024 × 1024 PNGs), decoded at the size it
 * is shown and away from the main thread, then kept in a bounded cache. A miss
 * draws nothing for a frame or two instead of blocking the one being drawn.
 */
object ArtBitmaps {
    private const val SOURCE_SIZE = 1024
    private const val MAX_BYTES = 32 * 1024 * 1024

    /** [variant] tells recoloured copies of the same drawable apart. */
    data class Key(val resId: Int, val size: Int, val variant: Any? = null)

    private val cache = object : LruCache<Key, ImageBitmap>(MAX_BYTES) {
        override fun sizeOf(key: Key, value: ImageBitmap) = value.width * value.height * 4
    }

    /** The smallest half-step of the source (128, 256, 512, 1024) that still covers [px]. */
    fun bucket(px: Int): Int {
        var size = SOURCE_SIZE
        while (size > 128 && size / 2 >= px) size /= 2
        return size
    }

    fun peek(key: Key): ImageBitmap? = cache.get(key)

    suspend fun load(resources: Resources, key: Key, recolour: ((ImageBitmap) -> ImageBitmap)? = null): ImageBitmap? =
        peek(key) ?: withContext(Dispatchers.Default) {
            val options = BitmapFactory.Options().apply {
                inScaled = false
                inSampleSize = SOURCE_SIZE / key.size
            }
            val decoded = BitmapFactory.decodeResource(resources, key.resId, options)?.asImageBitmap() ?: return@withContext null
            (recolour?.invoke(decoded) ?: decoded).also {
                it.prepareToDraw()
                cache.put(key, it)
            }
        }
}

@Composable
fun rememberArt(resId: Int?, sizePx: Int, variant: Any? = null, recolour: ((ImageBitmap) -> ImageBitmap)? = null): ImageBitmap? {
    if (resId == null) return null
    val resources = LocalContext.current.resources
    val key = ArtBitmaps.Key(resId, ArtBitmaps.bucket(sizePx), variant)
    var bitmap by remember(key) { mutableStateOf(ArtBitmaps.peek(key)) }
    LaunchedEffect(key) {
        if (bitmap == null) bitmap = ArtBitmaps.load(resources, key, recolour)
    }
    return bitmap
}
