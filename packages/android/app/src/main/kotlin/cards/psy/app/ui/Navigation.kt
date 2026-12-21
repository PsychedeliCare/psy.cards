package cards.psy.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.scene.OverlayScene
import androidx.navigation3.scene.Scene
import androidx.navigation3.scene.SceneStrategy
import androidx.navigation3.scene.SceneStrategyScope
import cards.psy.app.ui.theme.PsyColors
import kotlinx.serialization.Serializable

/** All 12 Level-1 substance card detail modals (matching web `lib/card-routes.ts`). */
@Serializable
enum class CardDetail {
    about,
    body,
    doses,
    ld50,
    spacing,
    timeline,
    effects,
    prepare,
    combinations,
    dependence,
    help,
    emergency,
    legal;

    companion object {
        fun fromSlug(slug: String): CardDetail? = entries.firstOrNull { it.name.equals(slug, ignoreCase = true) }
    }
}

@Serializable
sealed interface AppRoute : NavKey

@Serializable data object SubstancesRoute : AppRoute
@Serializable data object CombosRoute : AppRoute
@Serializable data object SettingsRoute : AppRoute

@Serializable
data class SubstanceRoute(
    val key: String,
    val initialBack: Boolean = false,
    val orderedKeys: List<String> = emptyList(),
    val wrapPaging: Boolean = false,
) : AppRoute

@Serializable
data class CardDetailRoute(val key: String, val detail: CardDetail) : AppRoute

@Serializable
data class SubjectiveEffectRoute(val substanceKey: String, val effectId: String) : AppRoute

@Serializable
data class ComboPairRoute(val aKey: String, val bKey: String) : AppRoute

@Serializable
data object SearchRoute : AppRoute

@Serializable
data class CountryPickerRoute(val allowNone: Boolean = false) : AppRoute

val TopLevelRoutes: Set<NavKey> = linkedSetOf(SubstancesRoute, CombosRoute, SettingsRoute)

/**
 * Saveable multi-backstack Navigation 3 state (persists across configuration
 * changes and process death via `rememberNavBackStack` + `SaveableStateHolder`).
 */
@Composable
fun rememberPsyNavigationState(startRoute: NavKey = SubstancesRoute): PsyNavigationState {
    val topLevelKeyName = rememberSaveable { mutableStateOf(routeId(startRoute)) }
    val backStacks = TopLevelRoutes.associateWith { key -> rememberNavBackStack(key) }
    return remember(startRoute) {
        PsyNavigationState(
            startRoute = startRoute,
            topLevelKeyName = topLevelKeyName,
            backStacks = backStacks,
        )
    }
}

private fun routeId(route: NavKey): String = when (route) {
    SubstancesRoute -> "substances"
    CombosRoute -> "combos"
    SettingsRoute -> "settings"
    else -> "substances"
}

private fun routeFromId(id: String): NavKey = when (id) {
    "combos" -> CombosRoute
    "settings" -> SettingsRoute
    else -> SubstancesRoute
}

class PsyNavigationState(
    val startRoute: NavKey,
    private val topLevelKeyName: MutableState<String>,
    val backStacks: Map<NavKey, NavBackStack<NavKey>>,
) {
    var topLevelRoute: NavKey
        get() = routeFromId(topLevelKeyName.value)
        set(value) {
            topLevelKeyName.value = routeId(value)
        }

    val currentStack: NavBackStack<NavKey>
        get() = backStacks.getValue(topLevelRoute)

    /** Depth of card detail modals on top of the active stack (0, 1, or 2) for background recession. */
    val overlayDepth: Int
        get() {
            val stack = currentStack
            return when {
                stack.lastOrNull() is SubjectiveEffectRoute && stack.getOrNull(stack.lastIndex - 1) is CardDetailRoute -> 2
                stack.lastOrNull().isOverlayRoute() -> 1
                else -> 0
            }
        }

    @Composable
    fun toDecoratedEntries(entryProvider: (NavKey) -> NavEntry<NavKey>): List<NavEntry<NavKey>> {
        val decorated = backStacks.mapValues { (_, stack) ->
            rememberDecoratedNavEntries(
                backStack = stack,
                entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator<NavKey>()),
                entryProvider = entryProvider,
            )
        }
        val activeRoots = if (topLevelRoute == startRoute) listOf(startRoute) else listOf(startRoute, topLevelRoute)
        return activeRoots.flatMap { decorated[it].orEmpty() }
    }
}

class PsyNavigator(val state: PsyNavigationState) {
    fun selectTab(route: NavKey) {
        if (route !in state.backStacks) return
        if (state.topLevelRoute == route) {
            val stack = state.backStacks.getValue(route)
            while (stack.size > 1) stack.removeAt(stack.lastIndex)
        } else {
            state.topLevelRoute = route
        }
    }

    fun push(route: NavKey) {
        val stack = state.currentStack
        if (stack.lastOrNull() == route) return
        stack.add(route)
    }

    /** Replaces any open overlay sheets and opens a substance cleanly. */
    fun openSubstance(
        key: String,
        initialBack: Boolean = false,
        orderedKeys: List<String> = emptyList(),
        wrapPaging: Boolean = false,
    ) {
        val stack = state.currentStack
        while (stack.size > 1 && stack.last().isOverlayRoute()) {
            stack.removeAt(stack.lastIndex)
        }
        if ((stack.lastOrNull() as? SubstanceRoute)?.key == key) return
        stack.add(SubstanceRoute(key, initialBack, orderedKeys, wrapPaging))
    }

    /** Dismisses all stacked card detail modals (`SubjectiveEffectRoute` + `CardDetailRoute`). */
    fun closeCardStack() {
        val stack = state.currentStack
        while (stack.size > 1 && (stack.last() is SubjectiveEffectRoute || stack.last() is CardDetailRoute)) {
            stack.removeAt(stack.lastIndex)
        }
    }

    /** Replaces the active tab stack with a synthetic deep-link stack. */
    fun openSynthetic(tab: NavKey, vararg routes: NavKey) {
        if (tab !in state.backStacks) return
        state.topLevelRoute = tab
        val stack = state.backStacks.getValue(tab)
        while (stack.size > 1) stack.removeAt(stack.lastIndex)
        routes.forEach { stack.add(it) }
    }

    fun pop() {
        val stack = state.currentStack
        if (stack.size > 1) {
            stack.removeAt(stack.lastIndex)
        } else if (state.topLevelRoute != state.startRoute) {
            state.topLevelRoute = state.startRoute
        }
    }
}

fun NavKey?.isOverlayRoute(): Boolean = when (this) {
    is CardDetailRoute,
    is SubjectiveEffectRoute,
    is ComboPairRoute,
    is SearchRoute,
    is CountryPickerRoute,
    -> true
    else -> false
}

// ---------------------------------------------- Overlay Scene Strategy

private const val OVERLAY_KEY = "psy.overlay.kind"
private const val OVERLAY_SHEET = "sheet"
private const val OVERLAY_FULL_STACK = "stack"

fun sheetEntryMetadata(): Map<String, Any> = mapOf(OVERLAY_KEY to OVERLAY_SHEET)
fun stackedEffectEntryMetadata(): Map<String, Any> = mapOf(OVERLAY_KEY to OVERLAY_FULL_STACK)

/**
 * Navigation 3 OverlaySceneStrategy that renders modal detail sheets, search,
 * combo pair sheets, country picker, and Level-2 stacked Subjective Experience
 * cards cleanly above the live underlying screen while keeping predictive back
 * and deep links native to the back stack.
 */
@OptIn(ExperimentalMaterial3Api::class)
class PsyOverlaySceneStrategy : SceneStrategy<NavKey> {
    override fun SceneStrategyScope<NavKey>.calculateScene(entries: List<NavEntry<NavKey>>): Scene<NavKey>? {
        val last = entries.lastOrNull() ?: return null
        val kind = last.metadata[OVERLAY_KEY] as? String ?: return null
        val underlying = when {
            kind == OVERLAY_FULL_STACK && entries.size >= 2 && entries[entries.lastIndex - 1].metadata[OVERLAY_KEY] != null ->
                entries.dropLast(2)
            else -> entries.dropLast(1)
        }
        return PsySheetOverlayScene(
            key = last.contentKey,
            previousEntries = entries.dropLast(1),
            overlaidEntries = underlying,
            entry = last,
            skipPartiallyExpanded = kind == OVERLAY_FULL_STACK || last.contentKey.toString().contains("Search"),
            onBack = onBack,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
private data class PsySheetOverlayScene(
    override val key: Any,
    override val previousEntries: List<NavEntry<NavKey>>,
    override val overlaidEntries: List<NavEntry<NavKey>>,
    private val entry: NavEntry<NavKey>,
    private val skipPartiallyExpanded: Boolean,
    private val onBack: () -> Unit,
) : OverlayScene<NavKey> {
    override val entries: List<NavEntry<NavKey>> = listOf(entry)

    override val content: @Composable () -> Unit = {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = skipPartiallyExpanded)
        ModalBottomSheet(
            onDismissRequest = onBack,
            sheetState = sheetState,
            containerColor = PsyColors.ink2,
            contentColor = PsyColors.fg,
            scrimColor = Color.Black.copy(alpha = 0.62f),
            dragHandle = null,
        ) {
            entry.Content()
        }
    }
}
