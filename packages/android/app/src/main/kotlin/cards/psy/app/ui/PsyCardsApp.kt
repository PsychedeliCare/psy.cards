package cards.psy.app.ui

import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.ui.NavDisplay
import cards.psy.app.R
import cards.psy.app.data.BrowseMode
import cards.psy.app.ui.card.CardDetailSheetDispatcher
import cards.psy.app.ui.card.CountryPickerSheetContent
import cards.psy.app.ui.card.SubjectiveEffectSheet
import cards.psy.app.ui.card.SubstanceCardDeck
import cards.psy.app.ui.combos.ComboPairSheetContent
import cards.psy.app.ui.combos.CombosScreen
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.StatusBarProtection
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.list.CategoryStacksScreen
import cards.psy.app.ui.list.SubstanceListScreen
import cards.psy.app.ui.search.UniversalSearchSheet
import cards.psy.app.ui.settings.SettingsScreen
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle
import cards.psy.app.ui.wheel.WheelScreen

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PsyCardsApp(
    navigationState: PsyNavigationState,
    navigator: PsyNavigator,
    selectedKey: String?,
    onSelectedKey: (String) -> Unit,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val overlayStrategy = remember { PsyOverlaySceneStrategy() }
    val itemColors = NavigationSuiteDefaults.itemColors(
        navigationBarItemColors = NavigationBarItemDefaults.colors(
            selectedIconColor = PsyColors.ink,
            selectedTextColor = PsyColors.fg,
            indicatorColor = PsyColors.fg,
            unselectedIconColor = PsyColors.fgMute,
            unselectedTextColor = PsyColors.fgMute,
        ),
        navigationRailItemColors = NavigationRailItemDefaults.colors(
            selectedIconColor = PsyColors.ink,
            selectedTextColor = PsyColors.fg,
            indicatorColor = PsyColors.fg,
            unselectedIconColor = PsyColors.fgMute,
            unselectedTextColor = PsyColors.fgMute,
        ),
        navigationDrawerItemColors = NavigationDrawerItemDefaults.colors(
            selectedIconColor = PsyColors.ink,
            selectedTextColor = PsyColors.ink,
            selectedContainerColor = PsyColors.fg,
            unselectedIconColor = PsyColors.fgMute,
            unselectedTextColor = PsyColors.fgMute,
        ),
    )
    val suiteColors = NavigationSuiteDefaults.colors(
        navigationBarContainerColor = PsyColors.ink2,
        navigationBarContentColor = PsyColors.fg,
        navigationRailContainerColor = PsyColors.ink2,
        navigationRailContentColor = PsyColors.fg,
        navigationDrawerContainerColor = PsyColors.ink2,
        navigationDrawerContentColor = PsyColors.fg,
    )

    val tabs = listOf(
        Triple<NavKey, String, Int>(SubstancesRoute, "landing.navList", R.drawable.ph_cards_fill),
        Triple<NavKey, String, Int>(CombosRoute, "landing.navCombos", R.drawable.ph_grid_nine_fill),
        Triple<NavKey, String, Int>(SettingsRoute, "categoryNav.settings", R.drawable.ph_gear_six_fill),
    )

    val entryProvider = entryProvider<NavKey> {
        entry<SubstancesRoute> {
            SubstancesHome(
                browseMode = prefs.browseMode,
                onBrowseMode = { prefs.updateBrowseMode(it) },
                selectedKey = selectedKey,
                onSelectedKey = onSelectedKey,
                overlayDepth = navigationState.overlayDepth,
                onOpenSubstance = { key, orderedKeys, wrapPaging ->
                    onSelectedKey(key)
                    navigator.push(SubstanceRoute(key, orderedKeys = orderedKeys, wrapPaging = wrapPaging))
                },
                onOpenDetail = { key, detail -> navigator.push(CardDetailRoute(key, detail)) },
                onSelectCombo = { a, b -> navigator.push(ComboPairRoute(a, b)) },
                onPickCountry = { navigator.push(CountryPickerRoute(allowNone = false)) },
                onOpenSearch = { navigator.push(SearchRoute) },
            )
        }
        entry<SubstanceRoute> { route ->
            SubstanceDetailScreen(
                initialKey = route.key,
                initialBack = route.initialBack,
                orderedKeys = route.orderedKeys,
                wrapPaging = route.wrapPaging,
                overlayDepth = navigationState.overlayDepth,
                onBack = { navigator.pop() },
                onSelectedKey = onSelectedKey,
                onOpenDetail = { key, detail -> navigator.push(CardDetailRoute(key, detail)) },
                onSelectCombo = { key, partner -> navigator.push(ComboPairRoute(key, partner)) },
                onPickCountry = { navigator.push(CountryPickerRoute(allowNone = false)) },
            )
        }
        entry<CombosRoute> {
            val safeTop = WindowInsets.statusBars.union(WindowInsets.displayCutout).asPaddingValues().calculateTopPadding()
            Box(
                Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))
                    .padding(top = safeTop),
            ) {
                CombosScreen(
                    onOpenSubstance = { key, orderedKeys ->
                        onSelectedKey(key)
                        navigator.push(SubstanceRoute(key, orderedKeys = orderedKeys))
                    },
                    onOpenCombo = { a, b -> navigator.push(ComboPairRoute(a, b)) },
                    onOpenSearch = { navigator.push(SearchRoute) },
                )
            }
        }
        entry<SettingsRoute> {
            val safeTop = WindowInsets.statusBars.union(WindowInsets.displayCutout).asPaddingValues().calculateTopPadding()
            Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))) {
                SettingsScreen(
                    contentPadding = PaddingValues(top = safeTop, bottom = 24.dp),
                    onPickCountry = { navigator.push(CountryPickerRoute(allowNone = true)) },
                )
                StatusBarProtection()
            }
        }
        entry<CardDetailRoute>(metadata = sheetEntryMetadata()) { route ->
            val card = pack.card(route.key)
            if (card != null) {
                CardDetailSheetDispatcher(
                    card = card,
                    detail = route.detail,
                    onClose = { navigator.pop() },
                    onPickCountry = { navigator.push(CountryPickerRoute(allowNone = false)) },
                    onSelectCombo = { partner -> navigator.push(ComboPairRoute(route.key, partner)) },
                    onOpenEffect = { effectId -> navigator.push(SubjectiveEffectRoute(route.key, effectId)) },
                )
            }
        }
        entry<SubjectiveEffectRoute>(metadata = stackedEffectEntryMetadata()) { route ->
            SubjectiveEffectSheet(
                substanceKey = route.substanceKey,
                effectId = route.effectId,
                onPopToEffects = { navigator.pop() },
                onCloseAll = { navigator.closeCardStack() },
                onOpenSubstance = { otherKey ->
                    onSelectedKey(otherKey)
                    navigator.openSubstance(otherKey)
                },
            )
        }
        entry<ComboPairRoute>(metadata = sheetEntryMetadata()) { route ->
            val pair = pack.pair(route.aKey, route.bKey)
            if (pair != null) {
                ComboPairSheetContent(
                    pair = pair,
                    onOpenSubstance = { key ->
                        onSelectedKey(key)
                        navigator.openSubstance(key)
                    },
                    onDismiss = { navigator.pop() },
                )
            }
        }
        entry<SearchRoute>(metadata = sheetEntryMetadata()) {
            UniversalSearchSheet(
                onOpenSubstance = { key ->
                    onSelectedKey(key)
                    navigator.openSubstance(key)
                },
                onOpenCombo = { a, b ->
                    navigator.pop()
                    navigator.push(ComboPairRoute(a, b))
                },
                onClose = { navigator.pop() },
            )
        }
        entry<CountryPickerRoute>(metadata = sheetEntryMetadata()) { route ->
            CountryPickerSheetContent(
                onDismiss = { navigator.pop() },
                allowNone = route.allowNone,
            )
        }
    }

    NavigationSuiteScaffold(
        navigationSuiteItems = {
            tabs.forEach { (route, label, icon) ->
                item(
                    selected = navigationState.topLevelRoute == route,
                    onClick = { navigator.selectTab(route) },
                    icon = { Icon(painterResource(icon), null, Modifier.size(22.dp)) },
                    label = { Text(pack.t(label)) },
                    colors = itemColors,
                    modifier = Modifier.testTag("tab-${label.substringAfterLast('.')}"),
                )
            }
        },
        navigationSuiteColors = suiteColors,
        containerColor = PsyColors.ink,
    ) {
        NavDisplay(
            entries = navigationState.toDecoratedEntries(entryProvider),
            onBack = { navigator.pop() },
            sceneStrategy = overlayStrategy,
            transitionSpec = {
                (slideInHorizontally { it / 5 } + fadeIn()) togetherWith (slideOutHorizontally { -it / 8 } + fadeOut())
            },
            popTransitionSpec = {
                (slideInHorizontally { -it / 6 } + fadeIn()) togetherWith (slideOutHorizontally { it / 5 } + fadeOut())
            },
            predictivePopTransitionSpec = {
                (slideInHorizontally { -it / 6 } + fadeIn()) togetherWith (slideOutHorizontally { it / 4 } + fadeOut())
            },
        )
    }
}

/** Substances tab: categories (default), list (list-detail on wide screens), or wheel. */
@Composable
private fun SubstancesHome(
    browseMode: BrowseMode,
    onBrowseMode: (BrowseMode) -> Unit,
    selectedKey: String?,
    onSelectedKey: (String) -> Unit,
    overlayDepth: Int,
    onOpenSubstance: (key: String, orderedKeys: List<String>, wrapPaging: Boolean) -> Unit,
    onOpenDetail: (String, CardDetail) -> Unit,
    onSelectCombo: (String, String) -> Unit,
    onPickCountry: () -> Unit,
    onOpenSearch: () -> Unit,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val visible = remember(pack, prefs.showUnreviewed) { pack.browseSubstances(prefs.showUnreviewed) }

    // If unreviewed was toggled off while an unreviewed card is selected on wide screen, fall back to first reviewed.
    LaunchedEffect(prefs.showUnreviewed, selectedKey) {
        if (!prefs.showUnreviewed && selectedKey != null && pack.substance(selectedKey)?.isUnreviewed == true) {
            visible.firstOrNull()?.let { onSelectedKey(it.key) }
        }
    }

    val header: @Composable () -> Unit = { HomeHeader(browseMode, onBrowseMode) }

    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal))) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            when {
                browseMode == BrowseMode.categories -> CategoryStacksScreen(
                    onOpen = { key, orderedKeys ->
                        onSelectedKey(key)
                        onOpenSubstance(key, orderedKeys, false)
                    },
                    onOpenSearch = onOpenSearch,
                    header = header,
                    contentPadding = PaddingValues(top = top, bottom = 24.dp),
                )
                browseMode == BrowseMode.wheel -> WheelScreen(
                    selectedKey = selectedKey ?: visible.firstOrNull()?.key,
                    onSelect = onSelectedKey,
                    onOpenSubstance = { key, orderedKeys -> onOpenSubstance(key, orderedKeys, true) },
                    onOpenDetail = onOpenDetail,
                    onSelectCombo = onSelectCombo,
                    onPickCountry = onPickCountry,
                    overlayDepth = overlayDepth,
                    header = header,
                    contentPadding = PaddingValues(top = top, bottom = 24.dp),
                )
                maxWidth >= 840.dp -> Row(Modifier.fillMaxSize()) {
                    SubstanceListScreen(
                        selectedKey = selectedKey,
                        onOpen = { key, _ -> onSelectedKey(key) },
                        onOpenSearch = onOpenSearch,
                        header = header,
                        contentPadding = PaddingValues(top = top, bottom = 24.dp),
                        modifier = Modifier.weight(0.4f),
                    )
                    val key = selectedKey?.takeIf { pack.substance(it)?.let { s -> prefs.showUnreviewed || !s.isUnreviewed } == true }
                        ?: visible.firstOrNull()?.key
                    Box(
                        Modifier
                            .weight(0.6f)
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .padding(top = top + 16.dp, start = 16.dp, end = 16.dp, bottom = 32.dp),
                        contentAlignment = Alignment.TopCenter,
                    ) {
                        val sub = key?.let { pack.substance(it) }
                        val card = key?.let { pack.card(it) }
                        if (sub != null && card != null) {
                            SubstanceCardDeck(
                                card = card,
                                moleculeAsset = if (card.details.hasStructure) sub.molecule?.assetName else null,
                                onOpenDetail = { detail -> onOpenDetail(sub.key, detail) },
                                onSelectCombo = { partner -> onSelectCombo(sub.key, partner) },
                                onPickCountry = onPickCountry,
                                orderedKeys = visible.map { it.key },
                                onPageToSubstance = { nextKey, _ -> onSelectedKey(nextKey) },
                                overlayDepth = overlayDepth,
                            )
                        }
                    }
                }
                else -> SubstanceListScreen(
                    selectedKey = selectedKey,
                    onOpen = { key, orderedKeys ->
                        onSelectedKey(key)
                        onOpenSubstance(key, orderedKeys, false)
                    },
                    onOpenSearch = onOpenSearch,
                    header = header,
                    contentPadding = PaddingValues(top = top, bottom = 24.dp),
                )
            }
        }
        StatusBarProtection()
    }
}

@Composable
private fun HomeHeader(browseMode: BrowseMode, onBrowseMode: (BrowseMode) -> Unit) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val unreviewedCount = remember(pack) { pack.unreviewedBrowseCount }
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Image(painterResource(R.drawable.logo), null, Modifier.size(24.dp).clip(RoundedCornerShape(6.dp)))
        Text("psy.cards", fontSize = 17.sp, fontWeight = FontWeight.Black, maxLines = 1)
        Spacer(Modifier.weight(1f))
        // Synced Unreviewed visibility toggle (eye-bold / eye-slash-bold + count)
        if (unreviewedCount > 0) {
            Surface(
                onClick = { prefs.toggleShowUnreviewed() },
                shape = CircleShape,
                color = if (prefs.showUnreviewed) PsyColors.unreviewedBg else PsyColors.ink3,
                contentColor = if (prefs.showUnreviewed) PsyColors.unreviewedFg else PsyColors.fgMute,
                border = BorderStroke(1.dp, if (prefs.showUnreviewed) PsyColors.unreviewedBorder else PsyColors.tileEdge),
                modifier = Modifier
                    .defaultMinSize(minHeight = 32.dp)
                    .testTag("home-unreviewed-toggle")
                    .semantics { contentDescription = pack.t("landing.unreviewedToggleAria") },
            ) {
                Row(
                    Modifier.padding(horizontal = 8.5.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    PhIcon(
                        if (prefs.showUnreviewed) "eye-bold" else "eye-slash-bold",
                        size = 13.dp,
                        tint = if (prefs.showUnreviewed) PsyColors.unreviewedFg else PsyColors.fgMute,
                    )
                    Text("$unreviewedCount", fontSize = 11.5.sp, fontWeight = FontWeight.Black)
                }
            }
        }
        // Sleek capsule view switcher (web `BrowseViewSwitcher.astro`)
        Row(
            Modifier
                .background(PsyColors.ink2, CircleShape)
                .padding(3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            BrowseMode.entries.forEach { mode ->
                val selected = browseMode == mode
                val labelKey = when (mode) {
                    BrowseMode.list -> "landing.viewList"
                    BrowseMode.categories -> "landing.viewCategories"
                    BrowseMode.wheel -> "landing.viewWheel"
                }
                val iconName = when (mode) {
                    BrowseMode.list -> "list-bullets-bold"
                    BrowseMode.categories -> "squares-four-fill"
                    BrowseMode.wheel -> "aperture-bold"
                }
                Surface(
                    onClick = { onBrowseMode(mode) },
                    shape = CircleShape,
                    color = if (selected) PsyColors.fg else Color.Transparent,
                    contentColor = if (selected) PsyColors.ink else PsyColors.fgMute,
                    modifier = Modifier
                        .defaultMinSize(minHeight = 28.dp)
                        .testTag("browse-${mode.name}")
                        .semantics { contentDescription = pack.t(labelKey) },
                ) {
                    Row(
                        Modifier.padding(horizontal = if (selected) 10.dp else 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        PhIcon(iconName, size = 13.5.dp, tint = if (selected) PsyColors.ink else PsyColors.fgMute)
                        if (selected) {
                            Text(
                                pack.t(labelKey),
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * A substance's own page: single compact top bar (`<` back + `Dose | Safety` tabs)
 * with zero duplicated substance title above the two-sided A6 bento card.
 */
@Composable
private fun SubstanceDetailScreen(
    initialKey: String,
    initialBack: Boolean,
    orderedKeys: List<String>,
    wrapPaging: Boolean,
    overlayDepth: Int,
    onBack: () -> Unit,
    onSelectedKey: (String) -> Unit,
    onOpenDetail: (String, CardDetail) -> Unit,
    onSelectCombo: (String, String) -> Unit,
    onPickCountry: () -> Unit,
) {
    val pack = LocalPack.current
    var currentKey by remember(initialKey) { mutableStateOf(initialKey) }
    var currentBack by remember(initialKey, initialBack) { mutableStateOf(initialBack) }
    val substance = pack.substance(currentKey) ?: return
    val card = pack.card(currentKey) ?: return
    val rawHue = PsyColors.group(substance.group)
    val hue = if (substance.isUnreviewed) desaturate(rawHue, 0.36f) else rawHue
    val scroll = rememberScrollState()
    val safeTop = WindowInsets.statusBars.union(WindowInsets.displayCutout).asPaddingValues().calculateTopPadding()

    Box(
        Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(hue.copy(alpha = 0.14f), PsyColors.ink), endY = 1600f))
            .windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal)),
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .verticalScroll(scroll)
                .padding(top = safeTop + 6.dp, start = 12.dp, end = 12.dp, bottom = 20.dp),
            contentAlignment = Alignment.TopCenter,
        ) {
            SubstanceCardDeck(
                card = card,
                moleculeAsset = if (card.details.hasStructure) substance.molecule?.assetName else null,
                onOpenDetail = { detail -> onOpenDetail(currentKey, detail) },
                onSelectCombo = { partner -> onSelectCombo(currentKey, partner) },
                onPickCountry = onPickCountry,
                initialBack = currentBack,
                orderedKeys = orderedKeys,
                wrapPaging = wrapPaging,
                onPageToSubstance = { nextKey, showBack ->
                    currentKey = nextKey
                    currentBack = showBack
                    onSelectedKey(nextKey)
                },
                overlayDepth = overlayDepth,
                leadingTopBarAction = {
                    Surface(
                        onClick = onBack,
                        shape = CircleShape,
                        color = PsyColors.fg.copy(alpha = 0.07f),
                        contentColor = PsyColors.fg,
                        border = BorderStroke(1.dp, PsyColors.fg.copy(alpha = 0.12f)),
                        modifier = Modifier
                            .size(36.dp)
                            .testTag("back")
                            .semantics { contentDescription = pack.t("layout.close") },
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(painterResource(R.drawable.ph_caret_left_bold), null, Modifier.size(16.dp))
                        }
                    }
                },
            )
        }
        StatusBarProtection()
    }
}
