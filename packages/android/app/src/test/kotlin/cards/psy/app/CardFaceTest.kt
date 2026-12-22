package cards.psy.app

import cards.psy.app.data.SupportedLocales
import cards.psy.app.ui.card.WordCloud
import cards.psy.app.ui.card.shownUpTo
import cards.psy.app.ui.components.ArtBitmaps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CardFaceTest {
    @Test fun everyCardLeadsWithATakeawayInEveryLanguage() {
        for (locale in SupportedLocales) {
            for (card in loadTestPack(locale).cardsPack.cards.values) {
                assertFalse("$locale/${card.key} has no takeaway", card.content.key.isNullOrBlank())
            }
        }
    }

    @Test fun wordCloudKeepsWordsInsideAndApart() {
        val pack = loadTestPack()
        for (card in pack.cardsPack.cards.values) {
            val words = WordCloud.words(card.displayName, card.aliases)
            val widths = words.map { it.length * 0.55f }
            for (available in listOf(4f, 7f, 12f)) {
                val placed = WordCloud.layout(widths, available)
                assertEquals(placed.size, placed.map { it.index }.distinct().size)
                for (word in placed) {
                    val half = widths[word.index] * word.size / 2
                    assertTrue(word.x - half >= -0.01f && word.x + half <= available + 0.01f)
                    assertTrue(word.y in 0f..1f)
                }
                for (lane in placed.groupBy { it.y }.values) {
                    lane.sortedBy { it.x }.zipWithNext { a, b ->
                        assertTrue(a.x + widths[a.index] * a.size / 2 < b.x - widths[b.index] * b.size / 2)
                    }
                }
            }
        }
    }

    @Test fun wordCloudSkipsTheTitleAndGivesUpWithoutRoom() {
        assertEquals(listOf("molly", "XTC"), WordCloud.words("MDMA", listOf(" molly ", "mdma", "XTC", "molly", "")))
        assertTrue(WordCloud.layout(listOf(1f), available = 2f).isEmpty())
        assertEquals(1, WordCloud.layout(listOf(3f, 40f), available = 6f).size)
    }

    @Test fun longListsHideAtLeastTwo() {
        assertEquals(8, List(8) { it }.shownUpTo(7).size)
        assertEquals(7, List(9) { it }.shownUpTo(7).size)
    }

    @Test fun artworkIsDecodedNoSmallerThanShown() {
        assertEquals(128, ArtBitmaps.bucket(60))
        assertEquals(256, ArtBitmaps.bucket(129))
        assertEquals(512, ArtBitmaps.bucket(512))
        assertEquals(1024, ArtBitmaps.bucket(900))
    }
}
