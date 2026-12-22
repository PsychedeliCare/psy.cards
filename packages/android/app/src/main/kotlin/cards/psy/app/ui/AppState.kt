package cards.psy.app.ui

import androidx.compose.runtime.staticCompositionLocalOf
import cards.psy.app.data.BodyProfileStore
import cards.psy.app.data.DataPack
import cards.psy.app.data.DataPackUpdater
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.PreferencesStore

/** The current locale's data pack; replaced wholesale when the language changes. */
val LocalPack = staticCompositionLocalOf<DataPack> { error("No data pack provided") }

/** Optional OTA DataPack updater (null in headless unit tests). */
val LocalUpdater = staticCompositionLocalOf<DataPackUpdater?> { null }

/** The on-device body profile used to personalise doses. */
val LocalBody = staticCompositionLocalOf<BodyProfileStore> { error("No body profile provided") }

/** The person's country: legal status, emergency numbers and local help on the cards. */
val LocalCountry = staticCompositionLocalOf<LocalInfoStore> { error("No local info provided") }

/** Synced on-device preferences (unreviewed visibility, combo matrix filters). */
val LocalPrefs = staticCompositionLocalOf<PreferencesStore> { error("No preferences provided") }
