package cards.psy.app.ui.card

import androidx.compose.foundation.layout.Spacer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.sp
import kotlin.math.min

/**
 * Packs a substance's other names into the free part of the card header (web
 * `buildHeaderWordCloud` in `CardFront.astro`): four lanes, five when the type
 * gets small, filled from the middle, at the largest size that fits the most
 * names.
 */
internal object WordCloud {
    /** [x] is the word's centre in the same unit as the widths, [y] the lane centre as a fraction. */
    data class Placed(val index: Int, val x: Float, val y: Float, val size: Float)

    private class Item(val index: Int, val size: Float, val width: Float)

    private val scales = listOf(0.72f, 0.67f, 0.62f, 0.58f, 0.54f)
    private val laneOrder = listOf(1, 2, 0, 3, 4)
    private const val GAP = 0.55f

    /** Names worth floating: trimmed, unique and not the title again. */
    fun words(title: String, aliases: List<String>): List<String> {
        val own = title.trim().lowercase()
        return aliases.map { it.trim() }.distinct().filter { it.isNotEmpty() && it.lowercase() != own }
    }

    /** [widths] are the words' widths at a type size of 1 em; [available] is in em too. */
    fun layout(widths: List<Float>, available: Float): List<Placed> {
        if (available < 2.2f || widths.isEmpty()) return emptyList()

        fun pack(scale: Float): Array<MutableList<Item>> {
            val lanes = Array(if (scale < 0.6f) 5 else 4) { mutableListOf<Item>() }
            val used = FloatArray(lanes.size)
            widths.forEachIndexed { index, unit ->
                val size = scale * when (index % 3) { 0 -> 1.08f; 1 -> 0.96f; else -> 1f }
                val width = unit * size + 0.12f
                fun cost(lane: Int) = (if (lanes[lane].isEmpty()) 0f else GAP) + width
                val lane = laneOrder
                    .filter { it < lanes.size && used[it] + cost(it) <= available }
                    .minByOrNull { used[it] } ?: return@forEachIndexed
                used[lane] += cost(lane)
                lanes[lane] += Item(index, size, width)
            }
            return lanes
        }

        var best = pack(scales.first())
        for (scale in scales.drop(1)) {
            if (best.sumOf { it.size } == widths.size) break
            val next = pack(scale)
            if (next.sumOf { it.size } > best.sumOf { it.size }) best = next
        }

        val active = best.filter { it.isNotEmpty() }
        val step = min(0.27f, 1f / active.size)
        return active.flatMapIndexed { row, items ->
            val slack = available - items.sumOf { it.width.toDouble() }.toFloat() - GAP * (items.size - 1)
            // Lanes lean left and right in turn, so the words float instead of forming columns.
            val lead = slack * if (items.size == 1) (if (row % 2 == 1) 0.72f else 0.24f) else (if (row % 2 == 1) 0.34f else 0.1f)
            val gap = GAP + if (items.size > 1) slack * 0.56f / (items.size - 1) else 0f
            var cursor = lead
            items.map { item ->
                val x = cursor + item.width / 2
                cursor += item.width + gap
                Placed(item.index, x, 0.5f + (row - (active.size - 1) / 2f) * step, item.size)
            }
        }
    }
}

private val CloudWeights = listOf(760, 640, 700, 600).map { FontWeight(it) }
private val CloudOpacities = listOf(0.96f, 0.8f, 0.88f, 0.76f)

/** Draws the packed names in one node; [emSp] is the card's own em. */
@Composable
internal fun HeaderWordCloud(title: String, aliases: List<String>, emSp: Float, modifier: Modifier = Modifier) {
    val words = remember(title, aliases) { WordCloud.words(title, aliases) }
    val measurer = rememberTextMeasurer(cacheSize = 48)
    Spacer(
        modifier.clearAndSetSemantics {}.drawWithCache {
            val em = emSp.sp.toPx()
            fun style(index: Int, size: Float) = TextStyle(
                fontSize = (emSp * size).sp,
                fontWeight = CloudWeights[index % CloudWeights.size],
                color = Color.White.copy(alpha = CloudOpacities[index % CloudOpacities.size]),
            )
            val widths = words.mapIndexed { index, word -> measurer.measure(word, style(index, 1f), softWrap = false).size.width / em }
            val placed = WordCloud.layout(widths, size.width / em).map { word ->
                val text = measurer.measure(words[word.index], style(word.index, word.size), softWrap = false)
                text to Offset(word.x * em - text.size.width / 2f, size.height * word.y - text.size.height / 2f)
            }
            onDrawBehind { placed.forEach { (text, topLeft) -> drawText(text, topLeft = topLeft) } }
        },
    )
}
