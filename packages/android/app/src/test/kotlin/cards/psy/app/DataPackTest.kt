package cards.psy.app

import cards.psy.app.data.BodyProfileStore
import cards.psy.app.data.BookletPaging
import cards.psy.app.data.BookletState
import cards.psy.app.data.BrowseMode
import cards.psy.app.data.CardSide
import cards.psy.app.data.ComboGrouping
import cards.psy.app.data.CountryInfo
import cards.psy.app.data.DataPack
import cards.psy.app.data.DataPackManifest
import cards.psy.app.data.DataPackUpdater
import cards.psy.app.data.LegalStatus
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Organisation
import cards.psy.app.data.PageDirection
import cards.psy.app.data.PageStep
import cards.psy.app.data.PersonalDose
import cards.psy.app.data.PersonalDoseMath
import cards.psy.app.data.PreferencesStore
import cards.psy.app.data.Sex
import cards.psy.app.data.SupportedLocales
import cards.psy.app.data.WeightUnit
import cards.psy.app.ui.card.CardFlipGeometry
import cards.psy.app.ui.card.SvgPathParser
import cards.psy.app.ui.components.LabelLayout
import cards.psy.app.ui.list.sortCategoryStack
import cards.psy.app.ui.wheel.buildDial
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.Locale

/** Reads the generated data pack straight from the app's assets. */
internal fun loadTestPack(locale: String = "en"): DataPack {
    fun read(path: String) = File("src/main/assets/datapack/$path").readText()
    return DataPack.fromJson(
        locale = locale,
        substances = read("$locale/substances.json"),
        combos = read("$locale/combos.json"),
        cards = read("$locale/cards.json"),
        meta = read("$locale/meta.json"),
        ui = read("$locale/ui.json"),
        effects = read("$locale/effects.json"),
        illustrations = read("effect-illustrations.json"),
        timezoneCoords = read("timezone-coords.json"),
    )
}

class DataPackTest {
    @Test fun everyLocaleDecodesWithAllCardsEffectsAndMetadata() {
        val basePack = loadTestPack("en")
        assertEquals(37, basePack.substances.size)
        assertEquals(2, basePack.specialSubstances.size)
        assertEquals(39, basePack.allSubstances.size)
        assertEquals(48, basePack.illustrationsPack.illustrations.size)
        assertEquals(518, basePack.timezoneCoords.size)
        assertEquals(10, basePack.meta.commonSubstanceKeys.size)
        assertEquals(11, basePack.meta.defaultSearchKeys.size)
        assertEquals(8, basePack.effectCategoryOrder.size)

        SupportedLocales.forEach { locale ->
            val pack = loadTestPack(locale)
            assertEquals(locale, pack.allSubstances.size, pack.cardsPack.cards.size)
            assertEquals(locale, 147, pack.effectsPack.effects.size)
            assertTrue(locale, pack.cardsPack.cards.values.all { it.content.overdose != null || it.content.risks != null })
        }
    }

    @Test fun mdmaCardMatchesTheWeb() {
        val pack = loadTestPack()
        val card = pack.card("mdma")!!
        assertEquals("mg", card.primary?.unit)
        assertEquals(listOf("tramadol", "maois", "dxm"), card.avoid.filter { it.origin == "tripsit" }.map { it.key })
        assertTrue(card.caution.isNotEmpty())
        assertEquals(PersonalDose.MgPerKg(male = 1.5, female = 1.3), card.personal)
        assertNotNull(card.plasticity)
        assertEquals(14.0, card.plasticity!!.window!!.openDays, 0.0)
        assertEquals(21.0, card.plasticity!!.window!!.closedByDays!!, 0.0)
        assertNotNull(card.reagents)
        assertEquals(5, card.reagents!!.reactions.size)
        assertEquals(listOf("fentanyl"), card.reagents!!.strips)
        assertTrue(card.aftercare.size >= 3)
        assertTrue(card.sources.any { it.id == "silins2007" })

        val ketamine = pack.card("ketamine")!!
        assertTrue(ketamine.aftercare.size >= 2)
        assertTrue(ketamine.sources.any { it.id == "jang2015" })
    }

    @Test fun plasticityPresentOnSevenCards() {
        val pack = loadTestPack()
        val withPlasticity = pack.cardsPack.cards.values.filter { it.plasticity != null }.map { it.key }.toSet()
        assertEquals(setOf("mdma", "lsd", "mushrooms", "dmt", "dox", "5-meo-xxt", "ketamine"), withPlasticity)
    }

    @Test fun unreviewedExtensionsDecodeWithLastUpdated() {
        val pack = loadTestPack()
        val unreviewed = pack.substances.filter { it.isUnreviewed }
        assertEquals(12, unreviewed.size)
        assertTrue(unreviewed.all { !it.lastUpdated.isNullOrBlank() })
        val kratomCard = pack.card("kratom")!!
        assertTrue(kratomCard.isUnreviewed)
        assertFalse(kratomCard.lastUpdated.isNullOrBlank())
        val salviaCard = pack.card("salvia")!!
        assertTrue(salviaCard.isUnreviewed)
        assertFalse(salviaCard.lastUpdated.isNullOrBlank())
    }

    @Test fun effectsCatalogAndAll48IllustrationsParseCleanly() {
        val pack = loadTestPack()
        assertEquals(147, pack.effectsPack.effects.size)
        val lsdCard = pack.card("lsd")!!
        assertTrue(lsdCard.details.pwEffects.isNotEmpty())
        assertTrue(lsdCard.details.pwEffects.all { it.id.isNotBlank() && !it.illustrationKey.isNullOrBlank() })

        // Verify every single motif resolves and parses every SVG path cleanly on the JVM
        assertEquals(48, pack.illustrationsPack.illustrations.size)
        pack.illustrationsPack.illustrations.forEach { (key, prims) ->
            assertTrue("Motif $key should have primitives", prims.isNotEmpty())
            prims.filter { it.type == "path" && !it.d.isNullOrBlank() }.forEach { prim ->
                val ops = SvgPathParser.parseOps(prim.d!!)
                assertTrue("Path in $key should produce ops", ops.isNotEmpty())
            }
        }
    }

    @Test fun cardEffectsKeepTheirIconsInEveryLocale() {
        val icons = loadTestPack().card("mdma")!!.content.effects!!.map { it.icon }
        assertEquals(4, icons.size)
        SupportedLocales.forEach { locale ->
            assertEquals(locale, icons, loadTestPack(locale).card("mdma")!!.content.effects!!.map { it.icon })
        }
        assertTrue(loadTestPack("fr").card("mdma")!!.content.effects!!.none { it.label == "Love of music" })
    }

    @Test fun comboMatrixResolvesAliasedKeysAndGhbSlug() {
        val pack = loadTestPack()
        assertEquals("dangerous", pack.interaction("mdma", "dxm")?.statusKey)
        assertEquals(10, pack.combosPack.columns.count { it.common })
        // GHB/GBL slug resolution fix (e56e0e5)
        val ghbAlcohol = pack.pair("ghb-gbl", "alcohol")
        assertNotNull(ghbAlcohol)
        assertEquals("dangerous", ghbAlcohol!!.statusKey)
        assertTrue(
            pack.combosPack.matrix.values
                .flatMap { it.values }
                .none { it.statusKey == "unknown" && it.origin == "tripsit" },
        )
        // Slang is populated from combos-extended.json entriesById
        val candyFlip = pack.pair("lsd", "mdma")!!
        assertEquals("Candy flip", candyFlip.primarySlang)
        assertTrue(candyFlip.slang.contains("Candy flip"))
    }

    @Test fun comboGroupsFollowRiskOrder() {
        val pack = loadTestPack()
        val groups = pack.comboGroups("lsd")
        val ranks = groups.map { ComboGrouping.riskOrder.indexOf(it.statusKey) }
        assertEquals(ranks.sorted(), ranks)
        assertEquals(pack.substances.size - 1, groups.sumOf { it.partners.size })
    }

    @Test fun dialSupportsFivePerCategoryAndExcludesAntidepressants() {
        val pack = loadTestPack()
        val withUnreviewed = buildDial(pack, maxPerCategory = 5, showUnreviewed = true)
        assertTrue(withUnreviewed.none { it.group == "antidepressant" })
        assertEquals(7, withUnreviewed.size)
        assertTrue(withUnreviewed.flatMap { it.substances }.any { it.isUnreviewed })

        val reviewedOnly = buildDial(pack, maxPerCategory = 5, showUnreviewed = false)
        assertTrue(reviewedOnly.flatMap { it.substances }.none { it.isUnreviewed })
    }

    @Test fun preferencesStoreCommonDefaultAndFilterUnblocking() {
        val pack = loadTestPack()
        val cols = pack.combosPack.columns
        val prefs = PreferencesStore(null)
        assertTrue(prefs.showUnreviewed)
        assertEquals(BrowseMode.categories, prefs.browseMode)
        assertEquals(10, prefs.visibleComboColumns(cols).size)

        prefs.setShowUnreviewed(false)
        val kratom = cols.first { it.key == "kratom" }
        prefs.toggleComboSubstance(kratom, cols)
        // Picking an unreviewed substance automatically lifts the unreviewed filter
        assertTrue(prefs.showUnreviewed)
        assertTrue(prefs.visibleComboColumns(cols).any { it.key == "kratom" })
    }

    @Test fun cardsPackIncludesKnowdrugsDosewikiMushroomStrainsAndEightBrowseGroups() {
        val pack = loadTestPack()
        assertNotNull(pack.card("mdma")?.details?.knowdrugsUrl)
        assertEquals("https://dose.wiki/mdma", pack.card("mdma")?.details?.dosewikiUrl)
        assertEquals("https://dose.wiki/articles/dmt", pack.card("dmt")?.details?.dosewikiArticleUrl)
        assertEquals("https://dose.wiki/category/opioid", pack.card("opioids")?.details?.dosewikiUrl)
        assertEquals("https://dose.wiki/effects/geometry", pack.effect("geometry")?.dosewikiUrl)
        assertEquals("https://dose.wiki/effects/visual-acuity-enhancement", pack.effect("acuity-enhancement")?.dosewikiUrl)
        assertTrue(pack.mushroomStrains.isNotEmpty())
        assertEquals(8, pack.browseGroups.size)
        assertTrue("antidepressant" in pack.browseGroups)
    }

    @Test fun categoryStacksLeadWithCommonSubstances() {
        SupportedLocales.forEach { locale ->
            val pack = loadTestPack(locale)
            fun stack(group: String) = sortCategoryStack(
                pack.substances.filter { it.group == group },
                group,
                pack.javaLocale,
            ).map { it.key }

            assertEquals(locale, listOf("lsd", "mushrooms", "2c-x"), stack("psychedelic").take(3))
            assertEquals(locale, "ketamine", stack("dissociative").first())
            assertEquals(locale, "amphetamines", stack("stimulant").first())
            assertEquals(locale, "mdma", stack("empathogen").first())
            assertEquals(locale, "alcohol", stack("depressant").first())
            assertEquals(locale, "opioids", stack("opioid").first())
            assertEquals(locale, "cannabis", stack("cannabinoid").first())
            assertEquals(locale, "ssris", stack("antidepressant").first())
        }
    }

    @Test fun namedPlaceholdersSurviveReordering() {
        assertEquals("112 anrufen", loadTestPack("de").t("card.call", "number" to "112"))
        assertEquals("Call 112", loadTestPack().t("card.call", "number" to "112"))
        assertTrue(loadTestPack().t("country.noSubstanceData", "country" to "Switzerland").contains("Switzerland"))
    }

    @Test fun localeAwareNumbers() {
        assertEquals("1,5", loadTestPack("fr").number(1.5, 1))
        assertEquals("1.5", loadTestPack().number(1.5, 1))
    }

    @Test fun specialCardsExcludedFromMatrixAndHaveContraindications() {
        SupportedLocales.forEach { locale ->
            val pack = loadTestPack(locale)
            assertTrue(locale, pack.combosPack.columns.none { it.key == "tusi" || it.key == "kambo" })
            assertNull(locale, pack.combosPack.matrix["tusi"])
            assertNull(locale, pack.combosPack.matrix["kambo"])

            val tusi = pack.card("tusi")!!
            assertEquals(locale, "mixture", tusi.cardKind)
            assertTrue(locale, tusi.excludeFromMatrix)
            assertTrue(locale, !tusi.content.breakdown.isNullOrEmpty())
            assertTrue(locale, tusi.content.contraindications?.avoid?.isNotEmpty() == true)

            val kambo = pack.card("kambo")!!
            assertEquals(locale, "non-psychoactive", kambo.cardKind)
            assertTrue(locale, kambo.excludeFromMatrix)
            assertTrue(locale, !kambo.content.breakdown.isNullOrEmpty())
            assertTrue(locale, kambo.content.contraindications?.avoid?.isNotEmpty() == true)
        }
    }

    @Test fun otaManifestChecksumsAndTourStringsResolveAcrossAllLocales() {
        val manifestFile = File("src/main/assets/datapack/manifest.json")
        val manifest = DataPackUpdater.readManifestFile(manifestFile)!!
        assertEquals(DataPackUpdater.SUPPORTED_SCHEMA_VERSION, manifest.version)
        assertEquals(64, manifest.contentHash?.length)
        assertEquals(51, manifest.files.size)

        manifest.files.forEach { (logicalPath, meta) ->
            val bytes = File("src/main/assets/datapack/$logicalPath").readBytes()
            assertEquals(logicalPath, meta.sha256, DataPackUpdater.sha256Hex(bytes))
            assertEquals(logicalPath, meta.size, bytes.size)
        }

        val older = DataPackManifest(contentHash = "aaa", generatedAt = "2026-12-01T00:00:00Z")
        val newer = DataPackManifest(contentHash = "bbb", generatedAt = "2026-12-22T00:00:00Z")
        assertTrue(DataPackUpdater.isNewer(newer, older.contentHash, older.generatedAt))
        assertFalse(DataPackUpdater.isNewer(newer, newer.contentHash, newer.generatedAt))

        SupportedLocales.forEach { locale ->
            val pack = loadTestPack(locale)
            assertNotEquals("tour.step1Title", pack.t("tour.step1Title"))
            assertNotEquals("datapack.offlineReadyTitle", pack.t("datapack.offlineReadyTitle"))
        }

        val prefs = PreferencesStore(null)
        assertFalse(prefs.hasCompletedTour)
        prefs.replayTour()
        assertTrue(prefs.isShowingTour)
        prefs.completeTour()
        assertTrue(prefs.hasCompletedTour)
        assertFalse(prefs.isShowingTour)
    }
}

class LocalInfoTest {
    private val countries = LocalInfoStore.decode(File("src/main/assets/datapack/local.json").readText()).countries

    @Test fun decodesEveryCountry() {
        assertTrue(countries.size >= 40)
        val ch = countries.getValue("CH")
        assertEquals("144", ch.emergency.number)
        assertEquals("145", ch.emergency.poison?.phone)
        assertEquals(LegalStatus.illegal, ch.substances.getValue("mdma").status)
        assertTrue(countries.values.all { it.emergency.number.isNotBlank() })
    }

    @Test fun unknownStatusesFallBack() {
        val pack = LocalInfoStore.decode(
            """{"countries":{"ZZ":{"country":"ZZ","name":"Nowhere","asOf":"2026","emergency":{"number":"112"},"substances":{"lsd":{"status":"sideways"}}}}}""",
        )
        assertEquals(LegalStatus.unknown, pack.countries.getValue("ZZ").substances.getValue("lsd").status)
    }

    @Test fun savedChoiceElseDeviceRegion() {
        val store = LocalInfoStore(countries, prefs = null, regions = listOf("US", "ch"))
        assertEquals("CH", store.code)
        assertFalse(store.isChosen)
        assertEquals("144", store.emergencyNumber)
        store.setCountry("DE")
        assertTrue(store.isChosen)
        store.setCountry("??")
        assertNull(store.code)
        assertEquals("112", store.emergencyNumber)
    }

    @Test fun organisationsPrioritizeFeaturedAndScope() {
        val synthetic = mapOf(
            "XX" to CountryInfo(
                country = "XX",
                name = "Testland",
                asOf = "2026",
                emergency = CountryInfo.Emergency("112"),
                organisations = listOf(
                    Organisation(id = "reg", name = "Regional", scope = "regional", substances = listOf("all"), featured = false),
                    Organisation(id = "nat", name = "National", scope = "national", substances = listOf("all"), featured = false),
                    Organisation(id = "feat", name = "Featured", scope = "regional", substances = listOf("all"), featured = true),
                    Organisation(id = "spec", name = "Specific", scope = "regional", substances = listOf("mdma"), featured = false),
                    Organisation(id = "poison", name = "Poison", scope = "national", services = listOf("poison-centre"), substances = listOf("all"), featured = true),
                ),
            ),
        )
        val store = LocalInfoStore(synthetic, prefs = null, regions = listOf("XX"))
        val picked = store.organisations("mdma")
        assertEquals(listOf("spec", "feat", "nat"), picked.map { it.id })
        assertEquals(4, store.allOrganisations("mdma").size)
    }

    @Test fun localInfoIncludesMarketAdvocacyKnowdrugsAndPoisonNotes() {
        val nl = countries.getValue("NL")
        assertTrue(nl.market?.items?.isNotEmpty() == true)
        assertTrue(nl.advocacy.isNotEmpty())
        assertTrue(countries.values.any { c -> c.organisations.any { !it.knowdrugs.isNullOrEmpty() } })
        listOf("BY", "MD", "NL", "SI", "UA").forEach { code ->
            assertFalse("Expected poisonNote on $code", countries.getValue(code).emergency.poisonNote.isNullOrBlank())
        }
    }

    @Test fun localNumbersAndNames() {
        assertEquals("🇨🇭", LocalInfoStore.flag("ch"))
        assertEquals("tel:+41445551234", LocalInfoStore.telUri("+41 44 555 12 34"))
        assertEquals("Call 144 now, not 1120", LocalInfoStore.localiseEmergency("Call 112 now, not 1120", "144"))
        val store = LocalInfoStore(countries, prefs = null)
        assertEquals("Suisse", store.name("CH", Locale.FRENCH))
        val codes = store.sortedCodes(Locale.GERMAN)
        assertEquals(codes.map { store.name(it, Locale.GERMAN) }.sortedWith(java.text.Collator.getInstance(Locale.GERMAN)), codes.map { store.name(it, Locale.GERMAN) })
    }
}

class PersonalDoseTest {
    @Test fun mdmaUpperLimit() {
        assertEquals(105.0, PersonalDoseMath.upperLimitMg(70.0, 1.5), 0.0)
        assertEquals(78.0, PersonalDoseMath.upperLimitMg(60.0, 1.3), 0.0)
    }

    @Test fun perKgConversionRounds() {
        assertEquals(175.0, PersonalDoseMath.perKgToMg(2.5, 70.0), 0.0)
        assertEquals(75.0, PersonalDoseMath.perKgToMg(1.5, 50.0), 0.0)
    }

    @Test fun widmarkUnits() {
        val perUnit = PersonalDoseMath.bacPerUnit(8.0, 70.0, 0.68)
        assertEquals(0.168, perUnit, 0.001)
        assertEquals(2.5, PersonalDoseMath.unitsToLimit(0.5, perUnit), 0.0)
    }

    @Test fun caffeineCap() {
        assertEquals(200.0, PersonalDoseMath.caffeineSingleDoseMg(70.0, 3.0, 200.0), 0.0)
        assertEquals(150.0, PersonalDoseMath.caffeineSingleDoseMg(50.0, 3.0, 200.0), 0.0)
    }

    @Test fun lighterPercentage() {
        assertEquals(19, PersonalDoseMath.lighterThanPct(68.0, 55.0))
        assertEquals(0, PersonalDoseMath.lighterThanPct(68.0, 90.0))
    }
}

class LabelLayoutTest {
    @Test fun labelsNeverOverlap() {
        val placed = LabelLayout.spread(
            listOf(LabelLayout.Box(20.0, 18.0, 1), LabelLayout.Box(25.0, 18.0, 3), LabelLayout.Box(30.0, 18.0, 1)),
            gap = 2.0,
        ).sortedBy { it.x }
        placed.zipWithNext().forEach { (a, b) -> assertTrue(b.x - a.x >= 18 + 2 - 0.05) }
        assertTrue(placed.all { it.x in 9.0..91.0 })
    }

    @Test fun lowestPriorityDroppedWhenCrowded() {
        val placed = LabelLayout.spread(
            listOf(LabelLayout.Box(20.0, 45.0, 0), LabelLayout.Box(50.0, 45.0, 3), LabelLayout.Box(80.0, 45.0, 1)),
            gap = 2.0,
        )
        assertEquals(2, placed.size)
        assertFalse(placed.any { it.index == 0 })
    }
}

class BodyProfileTest {
    @Test fun steppingStartsFromTypicalAdult() {
        val body = BodyProfileStore(null)
        body.stepWeight(1)
        assertEquals(70.0, body.weightKg)
        body.stepWeight(1)
        assertEquals(71.0, body.weightKg)
    }

    @Test fun rejectsOutOfRangeAndConvertsPounds() {
        val body = BodyProfileStore(null)
        assertFalse(body.setDisplayWeight(12.0))
        assertNull(body.weightKg)
        body.setUnit(WeightUnit.lb)
        body.setDisplayWeight(154.0)
        assertEquals(69.9, body.weightKg!!, 0.05)
        assertEquals(154.0, body.displayWeight)
    }

    @Test fun tappingSelectedSexClearsIt() {
        val body = BodyProfileStore(null)
        body.toggleSex(Sex.male)
        assertEquals(Sex.male, body.sex)
        body.toggleSex(Sex.male)
        assertNull(body.sex)
    }
}

class CardFlipGeometryTest {
    @Test fun flatRestingCardsHaveZeroThicknessOffsetAndSlices() {
        listOf(0f, 180f, -180f, 360f).forEach { angle ->
            val faceAngle = CardFlipGeometry.visibleFaceAngle(angle)
            assertEquals(0f, CardFlipGeometry.faceShiftPx(faceAngle, 9f, reduceMotion = false), 0.001f)
            assertTrue(CardFlipGeometry.sliceShiftsPx(faceAngle, 9f).isEmpty())
            assertEquals(0f, CardFlipGeometry.spineAlpha(faceAngle, reduceMotion = false), 0.001f)
        }
    }

    @Test fun slabSpanIsContinuousAcrossNinetyDegreeHandoff() {
        val thickness = 9f
        val before = CardFlipGeometry.visibleFaceAngle(-89.5f)
        val after = CardFlipGeometry.visibleFaceAngle(-90.5f)
        val beforeMin = minOf(CardFlipGeometry.faceShiftPx(before, thickness, false), CardFlipGeometry.sliceShiftsPx(before, thickness).min())
        val beforeMax = maxOf(CardFlipGeometry.faceShiftPx(before, thickness, false), CardFlipGeometry.sliceShiftsPx(before, thickness).max())
        val afterMin = minOf(CardFlipGeometry.faceShiftPx(after, thickness, false), CardFlipGeometry.sliceShiftsPx(after, thickness).min())
        val afterMax = maxOf(CardFlipGeometry.faceShiftPx(after, thickness, false), CardFlipGeometry.sliceShiftsPx(after, thickness).max())
        assertEquals(beforeMin, afterMin, 0.05f)
        assertEquals(beforeMax, afterMax, 0.05f)
        assertTrue(CardFlipGeometry.spineAlpha(before, reduceMotion = false) > 0.9f)
        assertTrue(CardFlipGeometry.spineAlpha(after, reduceMotion = false) > 0.9f)
    }

    @Test fun reduceMotionDisablesThicknessSlicesAndSpine() {
        val faceAngle = CardFlipGeometry.visibleFaceAngle(-45f)
        assertEquals(0f, CardFlipGeometry.faceShiftPx(faceAngle, 9f, reduceMotion = true), 0.0f)
        assertTrue(CardFlipGeometry.sliceShiftsPx(faceAngle, 9f, reduceMotion = true).isEmpty())
        assertEquals(0f, CardFlipGeometry.spineAlpha(faceAngle, reduceMotion = true), 0.0f)
    }
}

class BookletPagingTest {
    private val keys = listOf("lsd", "mdma", "ketamine")

    @Test fun flipsBeforePagingInSingleCardMode() {
        val front = BookletState(keys = keys, key = "mdma", side = CardSide.Front)
        assertEquals(PageStep.Flip(CardSide.Back), BookletPaging.step(front, PageDirection.Forward))
        assertEquals(PageStep.Page("lsd", 0, CardSide.Back), BookletPaging.step(front, PageDirection.Backward))

        val back = BookletState(keys = keys, key = "mdma", side = CardSide.Back)
        assertEquals(PageStep.Flip(CardSide.Front), BookletPaging.step(back, PageDirection.Backward))
        assertEquals(PageStep.Page("ketamine", 2, CardSide.Front), BookletPaging.step(back, PageDirection.Forward))
    }

    @Test fun spreadModePagesDirectlyBetweenSubstances() {
        val spread = BookletState(keys = keys, key = "mdma", side = CardSide.Front, spread = true)
        assertEquals(PageStep.Page("ketamine", 2, CardSide.Front), BookletPaging.step(spread, PageDirection.Forward))
        assertEquals(PageStep.Page("lsd", 0, CardSide.Front), BookletPaging.step(spread, PageDirection.Backward))
    }

    @Test fun wrapVsEdgeRubberBandAndCommitThreshold() {
        val end = BookletState(keys = keys, key = "ketamine", side = CardSide.Back, wrap = false)
        assertEquals(PageStep.None, BookletPaging.step(end, PageDirection.Forward))

        val wrapped = BookletState(keys = keys, key = "ketamine", side = CardSide.Back, wrap = true)
        assertEquals(PageStep.Page("lsd", 0, CardSide.Front), BookletPaging.step(wrapped, PageDirection.Forward))

        val rubber = BookletPaging.dragOffset(-120f, PageStep.None, 360f)
        assertTrue(rubber < 0f && kotlin.math.abs(rubber) < 60f)
        assertEquals(0f, BookletPaging.dragOffset(-120f, PageStep.Flip(CardSide.Back), 360f), 0f)
        assertEquals(-120f, BookletPaging.dragOffset(-120f, PageStep.Page("lsd", 0, CardSide.Front), 360f), 0f)

        assertFalse(BookletPaging.commits(47f))
        assertTrue(BookletPaging.commits(48f))
        assertTrue(BookletPaging.commits(-50f))
    }
}
