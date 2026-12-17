package cards.psy.app

import cards.psy.app.data.SearchHit
import cards.psy.app.data.UniversalSearchEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UniversalSearchTest {
    @Test fun emptyQueryReturnsElevenDefaultSubstances() {
        val pack = loadTestPack()
        val defaults = UniversalSearchEngine.search(pack, "", showUnreviewed = true)
        assertEquals(11, defaults.size)
        assertTrue(defaults.all { it is SearchHit.SubstanceHit })
        assertTrue(defaults.any { (it as SearchHit.SubstanceHit).substance.key == "caffeine" })
    }

    @Test fun findsWikipediaComboSlangNames() {
        val pack = loadTestPack()
        val candy = UniversalSearchEngine.search(pack, "candy flip", showUnreviewed = true)
        val firstCombo = candy.filterIsInstance<SearchHit.ComboHit>().firstOrNull()
        assertTrue("Expected Candy flip combo hit", firstCombo != null)
        assertEquals(setOf("lsd", "mdma"), setOf(firstCombo!!.pair.a, firstCombo.pair.b))
        assertEquals("Candy flip", firstCombo.matchedSlang)

        val speedball = UniversalSearchEngine.search(pack, "speedball", showUnreviewed = true)
        assertTrue(speedball.filterIsInstance<SearchHit.ComboHit>().any { setOf(it.pair.a, it.pair.b) == setOf("cocaine", "opioids") })
    }

    @Test fun respectsShowUnreviewedPreference() {
        val pack = loadTestPack()
        val withUnreviewed = UniversalSearchEngine.search(pack, "kratom", showUnreviewed = true)
        assertTrue(withUnreviewed.any { it is SearchHit.SubstanceHit && it.substance.key == "kratom" })

        val withoutUnreviewed = UniversalSearchEngine.search(pack, "kratom", showUnreviewed = false)
        assertTrue(withoutUnreviewed.none { it.isUnreviewed })
    }
}
