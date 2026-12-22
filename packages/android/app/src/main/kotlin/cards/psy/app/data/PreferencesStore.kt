package cards.psy.app.data

import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

enum class ComboViewMode { common, all, custom }
enum class BrowseMode { categories, list, wheel }

/**
 * Synced on-device UI preferences shared across List, Wheel, Combos, Search
 * and Settings (mirrors web `psy-show-unreviewed` & `psy-combo-substances`).
 */
class PreferencesStore(private val prefs: SharedPreferences?) {
    private var _showUnreviewed by mutableStateOf(prefs?.getBoolean(KEY_SHOW_UNREVIEWED, true) ?: true)
    val showUnreviewed: Boolean get() = _showUnreviewed

    var browseMode by mutableStateOf(loadBrowseMode())
        private set

    var comboViewMode by mutableStateOf(loadComboMode())
        private set

    var customComboKeys by mutableStateOf(loadCustomComboKeys())
        private set

    private var _showMedication by mutableStateOf(prefs?.getBoolean(KEY_SHOW_MEDICATION, false) ?: false)
    val showMedication: Boolean get() = _showMedication

    var hiddenComboGroups by mutableStateOf(loadHiddenGroups())
        private set

    private var _hasCompletedTour by mutableStateOf(prefs?.getBoolean(KEY_COMPLETED_TOUR, false) ?: false)
    val hasCompletedTour: Boolean get() = _hasCompletedTour

    var isShowingTour by mutableStateOf(prefs != null && !_hasCompletedTour)
        private set

    fun completeTour() {
        _hasCompletedTour = true
        isShowingTour = false
        prefs?.edit { putBoolean(KEY_COMPLETED_TOUR, true) }
    }

    fun replayTour() {
        isShowingTour = true
    }

    fun setShowUnreviewed(show: Boolean) {
        _showUnreviewed = show
        prefs?.edit { putBoolean(KEY_SHOW_UNREVIEWED, show) }
    }

    fun toggleShowUnreviewed() = setShowUnreviewed(!_showUnreviewed)

    fun updateBrowseMode(mode: BrowseMode) {
        browseMode = mode
        prefs?.edit { putString(KEY_BROWSE_MODE, mode.name) }
    }

    private fun loadBrowseMode(): BrowseMode {
        val raw = prefs?.getString(KEY_BROWSE_MODE, null) ?: return BrowseMode.categories
        return BrowseMode.entries.firstOrNull { it.name == raw } ?: BrowseMode.categories
    }

    fun setShowMedication(show: Boolean) {
        _showMedication = show
        prefs?.edit { putBoolean(KEY_SHOW_MEDICATION, show) }
    }

    fun toggleComboGroup(group: String) {
        hiddenComboGroups = if (group in hiddenComboGroups) hiddenComboGroups - group else hiddenComboGroups + group
        saveHiddenGroups()
    }

    fun setComboModeCommon() {
        comboViewMode = ComboViewMode.common
        customComboKeys = emptySet()
        prefs?.edit { remove(KEY_COMBO_SUBSTANCES) }
    }

    fun setComboModeAll() {
        comboViewMode = ComboViewMode.all
        customComboKeys = emptySet()
        prefs?.edit { putString(KEY_COMBO_SUBSTANCES, "all") }
    }

    /**
     * Resolves the currently visible columns in the Combos matrix, applying
     * view mode (`common` / `all` / `custom`), `Medication`, `Unreviewed`,
     * and per-group visibility filters.
     */
    fun visibleComboColumns(allColumns: List<ComboColumn>): List<ComboColumn> {
        val base = when (comboViewMode) {
            ComboViewMode.common -> allColumns.filter { it.common }
            ComboViewMode.all -> allColumns
            ComboViewMode.custom -> allColumns.filter { it.key in customComboKeys }
        }
        val filtered = base.filter { col ->
            if (!showMedication && col.group == "antidepressant" && comboViewMode != ComboViewMode.custom) return@filter false
            if (!showUnreviewed && col.isUnreviewed) return@filter false
            if (col.group in hiddenComboGroups) return@filter false
            true
        }
        return filtered.ifEmpty { allColumns.filter { it.common } }
    }

    /** Hides one substance from the current grid, transitioning into custom mode. */
    fun hideComboSubstance(key: String, allColumns: List<ComboColumn>) {
        val current = visibleComboColumns(allColumns).map { it.key }.toMutableSet()
        if (current.size <= 2) return
        current.remove(key)
        setCustomKeys(current)
    }

    /**
     * Toggles a substance in the custom picker. If enabling a substance that is
     * currently blocked by a filter (group, medication, or unreviewed), lifts
     * that filter while keeping other hidden substances hidden (web behavior).
     */
    fun toggleComboSubstance(column: ComboColumn, allColumns: List<ComboColumn>) {
        val current = visibleComboColumns(allColumns).map { it.key }.toMutableSet()
        if (column.key in current) {
            if (current.size <= 2) return
            current.remove(column.key)
            setCustomKeys(current)
        } else {
            // Unblock filters if the chosen substance would otherwise be hidden.
            if (column.group in hiddenComboGroups) {
                hiddenComboGroups = hiddenComboGroups - column.group
                saveHiddenGroups()
            }
            if (column.group == "antidepressant" && !showMedication) {
                setShowMedication(true)
            }
            if (column.isUnreviewed && !showUnreviewed) {
                setShowUnreviewed(true)
            }
            current.add(column.key)
            if (current.size == allColumns.size) {
                setComboModeAll()
            } else {
                setCustomKeys(current)
            }
        }
    }

    fun selectAllComboSubstances(allColumns: List<ComboColumn>) {
        if (hiddenComboGroups.isNotEmpty()) {
            hiddenComboGroups = emptySet()
            saveHiddenGroups()
        }
        setShowMedication(true)
        setShowUnreviewed(true)
        setComboModeAll()
    }

    private fun setCustomKeys(keys: Set<String>) {
        comboViewMode = ComboViewMode.custom
        customComboKeys = keys
        val encoded = json.encodeToString(ListSerializer(String.serializer()), keys.toList())
        prefs?.edit { putString(KEY_COMBO_SUBSTANCES, encoded) }
    }

    private fun loadComboMode(): ComboViewMode {
        val raw = prefs?.getString(KEY_COMBO_SUBSTANCES, null) ?: return ComboViewMode.common
        return if (raw == "all") ComboViewMode.all else ComboViewMode.custom
    }

    private fun loadCustomComboKeys(): Set<String> {
        val raw = prefs?.getString(KEY_COMBO_SUBSTANCES, null) ?: return emptySet()
        if (raw == "all") return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    private fun loadHiddenGroups(): Set<String> {
        val raw = prefs?.getString(KEY_HIDDEN_GROUPS, null) ?: return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    private fun saveHiddenGroups() {
        val encoded = json.encodeToString(ListSerializer(String.serializer()), hiddenComboGroups.toList())
        prefs?.edit { putString(KEY_HIDDEN_GROUPS, encoded) }
    }

    companion object {
        private const val KEY_SHOW_UNREVIEWED = "psy-show-unreviewed"
        private const val KEY_BROWSE_MODE = "psy-browse-mode"
        private const val KEY_COMBO_SUBSTANCES = "psy-combo-substances"
        private const val KEY_SHOW_MEDICATION = "psy-combo-medication"
        private const val KEY_HIDDEN_GROUPS = "psy-combo-hidden-groups"
        private const val KEY_COMPLETED_TOUR = "psy-has-completed-tour"
        private val json = Json { ignoreUnknownKeys = true }
    }
}
