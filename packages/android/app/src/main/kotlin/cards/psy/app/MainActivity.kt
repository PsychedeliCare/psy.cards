package cards.psy.app

import android.content.Context
import android.content.Intent
import android.content.res.Resources
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.core.content.edit
import androidx.core.os.LocaleListCompat
import cards.psy.app.data.BodyProfileStore
import cards.psy.app.data.BrowseMode
import cards.psy.app.data.DataPack
import cards.psy.app.data.DataPackUpdater
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.PreferencesStore
import cards.psy.app.data.SupportedLocales
import cards.psy.app.ui.CardDetail
import cards.psy.app.ui.CardDetailRoute
import cards.psy.app.ui.ComboPairRoute
import cards.psy.app.ui.CombosRoute
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.LocalUpdater
import cards.psy.app.ui.PsyCardsApp
import cards.psy.app.ui.PsyNavigator
import cards.psy.app.ui.SubjectiveEffectRoute
import cards.psy.app.ui.SubstanceRoute
import cards.psy.app.ui.SubstancesRoute
import cards.psy.app.ui.components.GuidedTourOverlay
import cards.psy.app.ui.components.PsySplashScreen
import cards.psy.app.ui.rememberPsyNavigationState
import cards.psy.app.ui.theme.PsyCardsTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/**
 * Single activity. The UI language is the per-app locale (Android 13+ system
 * picker or the in-app one); changing it recreates the activity, which loads
 * that locale's data pack off the main thread (with in-memory caching across
 * configuration changes).
 */
class MainActivity : AppCompatActivity() {
    private val pendingLink = mutableStateOf<Uri?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            pendingLink.value = intent?.data
        }

        val locale = (AppCompatDelegate.getApplicationLocales()[0] ?: resources.configuration.locales[0]).language
            .takeIf { it in SupportedLocales } ?: "en"
        val prefs = getSharedPreferences("psy.cards", Context.MODE_PRIVATE)
        val body = BodyProfileStore(prefs)
        val appPrefs = PreferencesStore(prefs)
        val updater = DataPackUpdater(assets = assets, filesDir = filesDir, prefs = prefs)
        val regions = deviceRegions()

        val animationsDisabled = runCatching {
            Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }.getOrDefault(false)
        val shouldPlaySplash = savedInstanceState == null && !animationsDisabled

        setContent {
            var loadedPack by remember(locale) { mutableStateOf(DataPack.getCached(locale)) }
            var loadedCountries by remember { mutableStateOf(cachedCountries) }
            var splashMinElapsed by remember { mutableStateOf(!shouldPlaySplash) }

            LaunchedEffect(Unit) {
                if (!splashMinElapsed) {
                    delay(1480L)
                    splashMinElapsed = true
                }
            }

            LaunchedEffect(locale) {
                if (loadedPack == null || loadedCountries == null) {
                    val (pack, countries) = withContext(Dispatchers.IO) {
                        val overlay = DataPackUpdater.resolveActiveOverlayDir(assets, filesDir)
                        val p = DataPack.load(assets, locale, overlay)
                        val c = cachedCountries ?: LocalInfoStore.load(assets, overlay).also { cachedCountries = it }
                        p to c
                    }
                    loadedPack = pack
                    loadedCountries = countries
                }
                updater.maybeAutoCheckOnLaunch(locale)
            }

            suspend fun reloadActiveDataPack() {
                val (pack, countries) = withContext(Dispatchers.IO) {
                    DataPack.invalidateCache()
                    val overlay = DataPackUpdater.resolveActiveOverlayDir(assets, filesDir)
                    val p = DataPack.load(assets, locale, overlay)
                    val c = LocalInfoStore.load(assets, overlay)
                    cachedCountries = c
                    p to c
                }
                loadedPack = pack
                loadedCountries = countries
            }

            val pack = loadedPack
            val countries = loadedCountries
            val showSplash = pack == null || countries == null || !splashMinElapsed

            PsyCardsTheme {
                Box(Modifier.fillMaxSize()) {
                    if (pack != null && countries != null) {
                        val country = remember(countries) { LocalInfoStore(countries, prefs, regions) }
                        val navigationState = rememberPsyNavigationState(SubstancesRoute)
                        val navigator = remember(navigationState) { PsyNavigator(navigationState) }
                        var selectedKey by remember { mutableStateOf(prefs.getString(SELECTED_KEY, null)) }

                        val incomingUri = pendingLink.value
                        LaunchedEffect(incomingUri, pack) {
                            if (incomingUri != null) {
                                // Never block an incoming QR / card deep link with the first-launch tour.
                                if (appPrefs.isShowingTour) appPrefs.completeTour()
                                pendingLink.value = null
                                openDeepLink(
                                    uri = incomingUri,
                                    pack = pack,
                                    navigator = navigator,
                                    onBrowseMode = { appPrefs.updateBrowseMode(it) },
                                    onSelect = {
                                        selectedKey = it
                                        prefs.edit { putString(SELECTED_KEY, it) }
                                    },
                                )
                            }
                        }

                        CompositionLocalProvider(
                            LocalPack provides pack,
                            LocalUpdater provides updater,
                            LocalBody provides body,
                            LocalCountry provides country,
                            LocalPrefs provides appPrefs,
                        ) {
                            Box(Modifier.semantics { testTagsAsResourceId = true }) {
                                PsyCardsApp(
                                    navigationState = navigationState,
                                    navigator = navigator,
                                    selectedKey = selectedKey,
                                    onSelectedKey = {
                                        selectedKey = it
                                        prefs.edit { putString(SELECTED_KEY, it) }
                                    },
                                    onReloadDataPack = { reloadActiveDataPack() },
                                )

                                AnimatedVisibility(
                                    visible = !showSplash && appPrefs.isShowingTour && pendingLink.value == null,
                                    enter = EnterTransition.None,
                                    exit = fadeOut(tween(260)),
                                ) {
                                    GuidedTourOverlay(
                                        reduceMotion = animationsDisabled,
                                        onFinish = { appPrefs.completeTour() },
                                    )
                                }
                            }
                        }
                    }

                    AnimatedVisibility(
                        visible = showSplash,
                        enter = EnterTransition.None,
                        exit = fadeOut(tween(360)) + scaleOut(tween(360), targetScale = 1.03f),
                    ) {
                        PsySplashScreen(
                            reduceMotion = animationsDisabled,
                            tagline = pack?.t("tour.splashTagline") ?: "Harm reduction, on two sides of a card",
                        )
                    }
                }
            }
        }
    }

    /** The system locales' regions (not the per-app locale), then the SIM / network country. */
    private fun deviceRegions(): List<String> {
        val system = Resources.getSystem().configuration.locales
        val telephony = getSystemService(TelephonyManager::class.java)
        return (0 until system.size()).map { system[it].country } +
            listOfNotNull(telephony?.simCountryIso, telephony?.networkCountryIso)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pendingLink.value = intent.data
    }

    /**
     * Deep links mirroring the public web routes:
     * - `psycards://[locale/]combos[/<slugA>/<slugB>]`
     * - `psycards://[locale/]wheel`
     * - `psycards://[locale/][card/]<slug>[/safety|/<detail>|/effects/<effectId>]`
     */
    private fun openDeepLink(
        uri: Uri,
        pack: DataPack,
        navigator: PsyNavigator,
        onBrowseMode: (BrowseMode) -> Unit,
        onSelect: (String) -> Unit,
    ) {
        val parts = (listOfNotNull(uri.host) + uri.pathSegments).filter { it.isNotBlank() }.toMutableList()
        parts.firstOrNull()?.takeIf { it in SupportedLocales }?.let { locale ->
            parts.removeAt(0)
            if (locale != pack.locale) AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(locale))
        }
        if (parts.firstOrNull() == "card") parts.removeAt(0)
        when (val first = parts.firstOrNull()) {
            null -> Unit
            "wheel" -> {
                onBrowseMode(BrowseMode.wheel)
                navigator.selectTab(SubstancesRoute)
            }
            "combos" -> {
                val slugA = parts.getOrNull(1)
                val slugB = parts.getOrNull(2)
                if (slugA != null && slugB != null) {
                    val pair = pack.pair(slugA, slugB)
                    if (pair != null) {
                        navigator.openSynthetic(CombosRoute, ComboPairRoute(pair.a, pair.b))
                    } else {
                        navigator.selectTab(CombosRoute)
                    }
                } else {
                    navigator.selectTab(CombosRoute)
                }
            }
            else -> pack.substanceByKeyOrSlug(first)?.let { sub ->
                onSelect(sub.key)
                val second = parts.getOrNull(1)
                val third = parts.getOrNull(2)
                when {
                    second == "safety" -> navigator.openSynthetic(SubstancesRoute, SubstanceRoute(sub.key, initialBack = true))
                    second == "effects" && !third.isNullOrBlank() -> navigator.openSynthetic(
                        SubstancesRoute,
                        SubstanceRoute(sub.key),
                        CardDetailRoute(sub.key, CardDetail.effects),
                        SubjectiveEffectRoute(sub.key, third),
                    )
                    second != null && CardDetail.fromSlug(second) != null -> {
                        val detail = CardDetail.fromSlug(second)!!
                        navigator.openSynthetic(
                            SubstancesRoute,
                            SubstanceRoute(sub.key),
                            CardDetailRoute(sub.key, detail),
                        )
                    }
                    else -> navigator.openSynthetic(SubstancesRoute, SubstanceRoute(sub.key))
                }
            }
        }
    }

    private companion object {
        const val SELECTED_KEY = "substances.selected"
        @Volatile
        var cachedCountries: Map<String, cards.psy.app.data.CountryInfo>? = null
    }
}
