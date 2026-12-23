package cards.psy.app.ui.settings

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.os.LocaleListCompat
import cards.psy.app.R
import cards.psy.app.data.DataPackUpdater
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Sex
import cards.psy.app.data.SupportedLocales
import cards.psy.app.data.UnreviewedLocales
import cards.psy.app.data.localeFlag
import cards.psy.app.data.WeightUnit
import cards.psy.app.ui.LocalBody
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.LocalUpdater
import kotlinx.coroutines.launch
import cards.psy.app.ui.card.WeightNumericField
import cards.psy.app.ui.components.HatchPattern
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.SourceRow
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.components.linkLine
import cards.psy.app.ui.theme.PsyColors

private val localeNames = mapOf("en" to "English", "fr" to "Français", "de" to "Deutsch", "it" to "Italiano", "es" to "Español", "pt" to "Português", "pl" to "Polski", "ga" to "Gaeilge")

@Composable
fun SettingsScreen(
    contentPadding: PaddingValues,
    onPickCountry: () -> Unit,
    onReloadDataPack: suspend () -> Unit = {},
) {
    val pack = LocalPack.current
    val updater = LocalUpdater.current
    val body = LocalBody.current
    val country = LocalCountry.current
    val prefs = LocalPrefs.current
    val uri = LocalUriHandler.current
    val scope = rememberCoroutineScope()

    LaunchedEffect(updater) {
        updater?.refreshLocalMetadata()
    }

    LazyColumn(
        Modifier.fillMaxSize().imePadding(),
        contentPadding = contentPadding,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        item {
            Column(Modifier.widthIn(max = 640.dp).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Image(painterResource(R.drawable.logo), null, Modifier.size(34.dp).clip(RoundedCornerShape(8.dp)))
                    Text("psy.cards", fontSize = 22.sp, fontWeight = FontWeight.Black)
                }
                Text(pack.t("meta.landingDescription"), fontSize = 14.5.sp, lineHeight = 20.sp, color = PsyColors.fgMute)
            }
        }

        item {
            Group(pack.t("layout.language")) {
                SupportedLocales.filter { it !in UnreviewedLocales }.forEach { LanguageRow(it, pack.locale == it) }
            }
        }

        item {
            Group(pack.t("layout.languageUnreviewed"), footer = pack.t("layout.languageUnreviewedHint")) {
                SupportedLocales.filter { it in UnreviewedLocales }.forEach { LanguageRow(it, pack.locale == it) }
            }
        }

        item {
            Group(pack.t("categoryNav.unreviewed")) {
                Row(
                    Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 56.dp)
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    PhIcon("flask-fill", size = 18.dp, tint = PsyColors.unreviewedFg)
                    Column(Modifier.weight(1f)) {
                        Text(pack.t("landing.unreviewedToggleAria"), fontSize = 15.5.sp, fontWeight = FontWeight.SemiBold)
                        Text(pack.t("landing.unreviewedToggleTitle"), fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
                    }
                    Switch(
                        checked = prefs.showUnreviewed,
                        onCheckedChange = { prefs.setShowUnreviewed(it) },
                        colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.unreviewedAccent, checkedThumbColor = PsyColors.ink),
                        modifier = Modifier.testTag("settings-unreviewed-switch"),
                    )
                }
                Row(
                    Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 56.dp)
                        .clickable(role = Role.Button) { prefs.replayTour() }
                        .padding(horizontal = 16.dp, vertical = 10.dp)
                        .testTag("replay-guided-tour"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    PhIcon("compass-fill", size = 18.dp, tint = PsyColors.group("dissociative"))
                    Column(Modifier.weight(1f)) {
                        Text(pack.t("tour.replay"), fontSize = 15.5.sp, fontWeight = FontWeight.SemiBold)
                        Text(pack.t("tour.replayHint"), fontSize = 12.5.sp, lineHeight = 17.sp, color = PsyColors.fgMute)
                    }
                    PhIcon("caret-right-bold", size = 12.dp, tint = PsyColors.fgMute)
                }
            }
        }

        if (updater != null) {
            item {
                DataPackUpdateGroup(
                    updater = updater,
                    substanceCount = pack.browseSubstances(prefs.showUnreviewed).size,
                    countryCount = maxOf(country.countries.size, updater.activeManifest?.countryCount ?: 50),
                    onReload = { scope.launch { onReloadDataPack() } },
                )
            }
        }

        if (country.countries.isNotEmpty()) {
            item {
                Group(pack.t("country.title"), footer = "${pack.t("country.hint")} ${pack.t("country.privacy")}") {
                    val code = country.code
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .defaultMinSize(minHeight = 52.dp)
                            .clickable(role = Role.Button, onClick = onPickCountry)
                            .padding(horizontal = 16.dp, vertical = 12.dp)
                            .testTag("country-picker"),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        PhIcon("globe-fill", size = 18.dp, tint = PsyColors.fgMute)
                        Text(pack.t("country.choose"), fontSize = 16.sp, modifier = Modifier.weight(1f))
                        Text(
                            code?.let { "${LocalInfoStore.flag(it)}  ${country.name(it, pack.javaLocale)}" } ?: "—",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (code == null) PsyColors.fgMute else PsyColors.fg,
                        )
                        PhIcon("caret-right-bold", size = 12.dp, tint = PsyColors.fgMute)
                    }
                }
            }
        }

        item {
            Group(pack.t("body.title"), footer = pack.t("body.privacyDevice")) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        listOf(null to "—", Sex.male to pack.t("body.male"), Sex.female to pack.t("body.female")).forEachIndexed { index, (sex, label) ->
                            SegmentedButton(body.sex == sex, { body.setSex(sex) }, SegmentedButtonDefaults.itemShape(index, 3)) { Text(label) }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        FilledTonalIconButton(
                            onClick = { body.stepWeight(-1) },
                            modifier = Modifier.size(48.dp).semantics { contentDescription = pack.t("body.decrease") },
                        ) {
                            Icon(painterResource(R.drawable.ph_minus_bold), null, Modifier.size(16.dp))
                        }
                        WeightNumericField(Modifier.weight(1f))
                        FilledTonalIconButton(
                            onClick = { body.stepWeight(1) },
                            modifier = Modifier.size(48.dp).semantics { contentDescription = pack.t("body.increase") },
                        ) {
                            Icon(painterResource(R.drawable.ph_plus_bold), null, Modifier.size(16.dp))
                        }
                    }
                    SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                        WeightUnit.entries.forEachIndexed { index, unit ->
                            SegmentedButton(body.unit == unit, { body.setUnit(unit) }, SegmentedButtonDefaults.itemShape(index, 2)) { Text(unit.name) }
                        }
                    }
                    Row(Modifier.defaultMinSize(minHeight = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(pack.t("body.saveHint"), fontSize = 15.5.sp, modifier = Modifier.weight(1f))
                        Switch(body.remember, { body.setRemember(it) }, colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.saveOn))
                    }
                    if (!body.isEmpty) {
                        TextButton(onClick = { body.clear() }, modifier = Modifier.defaultMinSize(minHeight = 48.dp)) {
                            Text(pack.t("body.clear"), color = PsyColors.emergency, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        item {
            Group(pack.t("legend.ariaLabel")) {
                pack.combosPack.legend.forEach { item ->
                    Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.size(28.dp).background(PsyColors.status(item.statusKey), RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                            StatusIcon(item.icon, size = 16.dp, tint = PsyColors.inkOnStatus(item.statusKey))
                        }
                        Column {
                            Text(item.label, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                            Text(item.definition, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute)
                        }
                    }
                }
                // 7th legend item: Not yet peer-reviewed
                Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        Modifier
                            .size(28.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(PsyColors.unreviewedBg)
                            .dashedBorder(PsyColors.unreviewedBorder, 8.dp, 1.dp, 3.dp, 2.5.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        HatchPattern(PsyColors.unreviewedAccent.copy(alpha = 0.16f), Modifier.matchParentSize(), spacing = 5.dp)
                        PhIcon("flask-fill", size = 15.dp, tint = PsyColors.unreviewedFg)
                    }
                    Column {
                        Text(pack.t("review.legendLabel"), fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.unreviewedFg)
                        Text(pack.t("review.legendDefinition"), fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute)
                    }
                }
            }
        }

        item {
            Group(pack.t("card.sources")) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    TextButton(
                        onClick = { uri.openUri("https://psy.cards/sources") },
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("psy.cards/sources", color = PsyColors.safe, fontWeight = FontWeight.Bold)
                            PhIcon("arrow-up-right-bold", size = 13.dp, tint = PsyColors.safe)
                        }
                    }
                    pack.cardsPack.sources.toSortedMap().values.forEach { SourceRow(it) }
                }
            }
        }

        item {
            Group(pack.t("acknowledgements.title")) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(pack.meta.about, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute)
                    Text(
                        linkLine(
                            pack.t("acknowledgements.drugsWheelCredit", "link" to "").trimEnd('.', ' ') + " ",
                            pack.t("acknowledgements.drugsWheel"),
                            "https://www.thedrugswheel.com/",
                        ),
                        fontSize = 13.sp,
                        color = PsyColors.fgMute,
                    )
                    TextButton({ uri.openUri("https://tripsit.me") }, modifier = Modifier.defaultMinSize(minHeight = 48.dp)) { Text("TripSit", color = PsyColors.safe) }
                    TextButton({ uri.openUri("https://psychonautwiki.org") }, modifier = Modifier.defaultMinSize(minHeight = 48.dp)) { Text("PsychonautWiki", color = PsyColors.safe) }
                    TextButton({ uri.openUri("https://github.com/psychedelicare/psy.cards") }, modifier = Modifier.defaultMinSize(minHeight = 48.dp)) {
                        Text("${pack.t("footer.contributeOn")} GitHub", color = PsyColors.safe)
                    }
                }
            }
        }

        item {
            Text(
                pack.meta.disclaimer.ifBlank { pack.t("landing.disclaimer") },
                fontSize = 12.sp,
                lineHeight = 16.sp,
                color = PsyColors.fgMute,
                modifier = Modifier.widthIn(max = 640.dp).padding(horizontal = 32.dp, vertical = 16.dp),
            )
        }
    }
}

@Composable
private fun DataPackUpdateGroup(
    updater: DataPackUpdater,
    substanceCount: Int,
    countryCount: Int,
    onReload: () -> Unit,
) {
    val pack = LocalPack.current
    val scope = rememberCoroutineScope()
    val activeDate = updater.formattedActiveDate(pack.locale)

    Group(
        title = pack.t("datapack.sectionTitle"),
        footer = pack.t("datapack.privacyFooter"),
    ) {
        Column(
            Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Top,
            ) {
                PhIcon("shield-check-fill", size = 20.dp, tint = PsyColors.group("psychedelic"))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(pack.t("datapack.offlineReadyTitle"), fontSize = 15.5.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        pack.t(
                            "datapack.offlineReadyBody",
                            "substances" to "$substanceCount",
                            "countries" to "$countryCount",
                        ),
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        color = PsyColors.fgMute,
                    )
                    Text(
                        pack.t(
                            if (updater.isUsingDownloadedOverlay) "datapack.sourceUpdated" else "datapack.sourceBundled",
                            "date" to activeDate,
                        ),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (updater.isUsingDownloadedOverlay) PsyColors.safe else PsyColors.fgMute,
                    )
                }
            }

            Row(
                Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 48.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(pack.t("datapack.autoCheckTitle"), fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    Text(pack.t("datapack.autoCheckSubtitle"), fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
                }
                Switch(
                    checked = updater.autoCheckEnabled,
                    onCheckedChange = { updater.setAutoCheck(it) },
                    colors = SwitchDefaults.colors(checkedTrackColor = PsyColors.safe, checkedThumbColor = PsyColors.ink),
                    modifier = Modifier.testTag("datapack-autocheck-switch"),
                )
            }

            val statusInfo: Triple<String, String, androidx.compose.ui.graphics.Color>? = when (val s = updater.status) {
                DataPackUpdater.Status.Idle -> null
                DataPackUpdater.Status.Checking -> Triple(pack.t("datapack.checking"), "arrows-clockwise-bold", PsyColors.fgMute)
                DataPackUpdater.Status.Downloading -> Triple(pack.t("datapack.downloading"), "cloud-arrow-down-fill", PsyColors.safe)
                is DataPackUpdater.Status.UpToDate -> Triple(pack.t("datapack.upToDate", "date" to s.date), "check-circle-fill", PsyColors.group("psychedelic"))
                is DataPackUpdater.Status.UpdateAvailable -> Triple(pack.t("datapack.updateAvailable", "date" to s.date), "cloud-arrow-down-fill", PsyColors.safe)
                is DataPackUpdater.Status.Updated -> Triple(pack.t("datapack.updatedSuccess", "date" to s.date), "cloud-check-fill", PsyColors.group("psychedelic"))
                DataPackUpdater.Status.OfflineError -> Triple(pack.t("datapack.errorOffline"), "wifi-slash-bold", PsyColors.status("caution"))
                DataPackUpdater.Status.VerifyError -> Triple(pack.t("datapack.errorVerify"), "warning-fill", PsyColors.emergency)
                DataPackUpdater.Status.ResetDone -> Triple(pack.t("datapack.resetDone"), "check-circle-fill", PsyColors.group("psychedelic"))
            }

            if (statusInfo != null) {
                val (msg, icon, color) = statusInfo
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (updater.isBusy) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = PsyColors.safe,
                        )
                    } else {
                        PhIcon(icon, size = 16.dp, tint = color)
                    }
                    Text(msg, fontSize = 13.sp, lineHeight = 17.sp, color = color)
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (updater.hasPendingUpdate) {
                    FilledTonalButton(
                        onClick = {
                            scope.launch {
                                updater.downloadAndInstallUpdate(pack.locale) { onReload() }
                            }
                        },
                        enabled = !updater.isBusy,
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("datapack-download-now"),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PhIcon("cloud-arrow-down-fill", size = 16.dp, tint = PsyColors.safe)
                            Text(pack.t("datapack.downloadNow"), fontWeight = FontWeight.Bold)
                        }
                    }
                } else {
                    FilledTonalButton(
                        onClick = {
                            scope.launch { updater.checkForUpdates(pack.locale) }
                        },
                        enabled = !updater.isBusy,
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("datapack-check-updates"),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PhIcon("arrows-clockwise-bold", size = 15.dp, tint = PsyColors.fg)
                            Text(pack.t("datapack.checkNow"), fontWeight = FontWeight.SemiBold)
                        }
                    }
                }

                if (updater.isUsingDownloadedOverlay) {
                    TextButton(
                        onClick = {
                            scope.launch { updater.resetToBundled { onReload() } }
                        },
                        enabled = !updater.isBusy,
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("datapack-reset-bundled"),
                    ) {
                        Text(pack.t("datapack.resetBundled"), color = PsyColors.emergency, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
    }
}

@Composable
private fun LanguageRow(locale: String, selected: Boolean) {
    Row(
        Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 48.dp)
            .selectable(selected, role = Role.RadioButton) {
                AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(locale))
            }
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(localeFlag(locale), fontSize = 18.sp, modifier = Modifier.clearAndSetSemantics {})
        Text(localeNames[locale] ?: locale, fontSize = 16.sp, modifier = Modifier.weight(1f))
        RadioButton(selected = selected, onClick = null)
    }
}

@Composable
private fun Group(title: String, footer: String? = null, content: @Composable () -> Unit) {
    Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        Text(
            title.uppercase(),
            fontSize = 12.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 1.1.sp,
            color = PsyColors.fgMute,
            modifier = Modifier.padding(start = 16.dp, bottom = 6.dp).semantics { heading() },
        )
        Surface(shape = RoundedCornerShape(22.dp), color = PsyColors.ink2, contentColor = PsyColors.fg) {
            Column(Modifier.padding(vertical = 6.dp)) { content() }
        }
        footer?.let { Text(it, fontSize = 12.sp, lineHeight = 16.sp, color = PsyColors.fgMute, modifier = Modifier.padding(start = 16.dp, top = 6.dp, end = 16.dp)) }
    }
}
