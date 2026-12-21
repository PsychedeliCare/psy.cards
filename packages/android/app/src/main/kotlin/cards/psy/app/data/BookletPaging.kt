package cards.psy.app.data

import kotlin.math.abs
import kotlin.math.sign

/**
 * Pure booklet paging logic for the two-sided substance cards.
 * Mirrors `packages/web/src/lib/card-paging.ts`.
 */
enum class CardSide { Front, Back }

/** -1 travels forward (swipe left); +1 travels back (swipe right). */
enum class PageDirection(val delta: Int) {
    Forward(-1),
    Backward(1),
}

sealed interface PageStep {
    data class Flip(val side: CardSide) : PageStep
    data class Page(val key: String, val index: Int, val side: CardSide) : PageStep
    data object None : PageStep
}

data class BookletState(
    val keys: List<String>,
    val key: String,
    val side: CardSide,
    val spread: Boolean = false,
    val wrap: Boolean = false,
)

object BookletPaging {
    const val SWIPE_COMMIT_DP = 48f

    private fun neighbour(state: BookletState, direction: PageDirection, side: CardSide): PageStep {
        val count = state.keys.size
        val index = state.keys.indexOf(state.key)
        if (index < 0 || count < 2) return PageStep.None
        var next = index - direction.delta
        if (state.wrap) next = ((next % count) + count) % count
        val nextKey = state.keys.getOrNull(next) ?: return PageStep.None
        return PageStep.Page(nextKey, next, side)
    }

    fun step(state: BookletState, direction: PageDirection): PageStep {
        if (state.spread) return neighbour(state, direction, CardSide.Front)
        return if (direction == PageDirection.Forward) {
            if (state.side == CardSide.Front) PageStep.Flip(CardSide.Back)
            else neighbour(state, direction, CardSide.Front)
        } else {
            if (state.side == CardSide.Back) PageStep.Flip(CardSide.Front)
            else neighbour(state, direction, CardSide.Back)
        }
    }

    fun neighbours(keys: List<String>, key: String, wrap: Boolean = false): Pair<String?, String?> {
        val base = BookletState(keys = keys, key = key, side = CardSide.Front, spread = false, wrap = wrap)
        val prev = (neighbour(base, PageDirection.Backward, CardSide.Back) as? PageStep.Page)?.key
        val next = (neighbour(base, PageDirection.Forward, CardSide.Front) as? PageStep.Page)?.key
        return prev to next
    }

    fun dragOffset(dx: Float, step: PageStep, width: Float): Float {
        if (step is PageStep.Flip || !dx.isFinite()) return 0f
        if (step is PageStep.Page) return dx
        val limit = width.coerceAtLeast(0f) / 6f
        if (limit == 0f) return 0f
        return sign(dx) * limit * (1f - 1f / (abs(dx) / limit + 1f))
    }

    fun commits(dx: Float, thresholdPx: Float = SWIPE_COMMIT_DP): Boolean = abs(dx) >= thresholdPx

    fun direction(dx: Float): PageDirection = if (dx < 0f) PageDirection.Forward else PageDirection.Backward
}
