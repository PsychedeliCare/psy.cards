package cards.psy.app.ui.list

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.data.Substance
import cards.psy.app.generated.GeneratedMolecules
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.components.dashedBorder
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle

private const val FILTER_UNREVIEWED = "__unreviewed__"

/**
 * Substances list screen (web `IndexPage.astro`):
 * - Tappable search trigger opening Universal Search (substances + combos + slang)
 * - Filter chips: All, Unreviewed (5) (hidden when `showUnreviewed` is OFF), 7 visible categories
 * - Alphabetical list of visible substances (28 total; excludes `antidepressant`)
 * - 60×60 category-tinted molecule tile, unreviewed badge/dashed styling, up to 3 aliases + `+N`, meta row
 */
@Composable
fun SubstanceListScreen(
    selectedKey: String?,
    onOpen: (String) -> Unit,
    onOpenSearch: () -> Unit,
    header: @Composable () -> Unit,
    contentPadding: PaddingValues,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    var activeFilter by rememberSaveable { mutableStateOf<String?>(null) }

    // If the user hides unreviewed while on the Unreviewed tab, switch cleanly back to All.
    LaunchedEffect(prefs.showUnreviewed) {
        if (!prefs.showUnreviewed && activeFilter == FILTER_UNREVIEWED) {
            activeFilter = null
        }
    }

    val visibleAll = remember(pack, prefs.showUnreviewed) {
        pack.visibleSubstances(prefs.showUnreviewed)
    }
    val unreviewedCount = remember(pack) { pack.unreviewedVisibleCount }
    val filtered = remember(visibleAll, activeFilter) {
        when (activeFilter) {
            null -> visibleAll
            FILTER_UNREVIEWED -> visibleAll.filter { it.isUnreviewed }
            else -> visibleAll.filter { it.group == activeFilter }
        }
    }
    val glowColor = when (activeFilter) {
        null -> PsyColors.group("dissociative")
        FILTER_UNREVIEWED -> PsyColors.unreviewedAccent
        else -> PsyColors.group(activeFilter!!)
    }

    LazyColumn(
        modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    listOf(glowColor.copy(alpha = 0.15f), PsyColors.ink),
                    center = Offset(0f, 0f),
                    radius = 1400f,
                ),
            ),
        contentPadding = contentPadding,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(key = "header") { header() }

        item(key = "search-bar") {
            Row(
                Modifier
                    .padding(horizontal = 16.dp)
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 48.dp)
                    .clip(CircleShape)
                    .background(PsyColors.ink3, CircleShape)
                    .border(1.dp, PsyColors.fg.copy(alpha = 0.09f), CircleShape)
                    .clickable(role = Role.Button, onClick = onOpenSearch)
                    .padding(horizontal = 16.dp, vertical = 12.dp)
                    .testTag("search"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                PhIcon("magnifying-glass-bold", size = 18.dp, tint = PsyColors.fgMute)
                Text(
                    pack.t("search.placeholder"),
                    color = PsyColors.fgMute,
                    fontSize = 15.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        item(key = "filters") {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                item(key = "tab-all") {
                    GroupChip(pack.t("landing.tabAll"), null, activeFilter == null) { activeFilter = null }
                }
                if (prefs.showUnreviewed && unreviewedCount > 0) {
                    item(key = "tab-unreviewed") {
                        UnreviewedFilterChip(
                            count = unreviewedCount,
                            selected = activeFilter == FILTER_UNREVIEWED,
                            onClick = { activeFilter = FILTER_UNREVIEWED },
                        )
                    }
                }
                items(pack.visibleGroups, key = { it }) { g ->
                    GroupChip(pack.groupLabel(g), g, activeFilter == g) { activeFilter = g }
                }
            }
        }

        item(key = "hero") {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(pack.t("landing.title"), fontSize = 28.sp, lineHeight = 32.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                Text(pack.t("landing.lede"), fontSize = 14.5.sp, lineHeight = 20.sp, color = PsyColors.fgMute)
            }
        }

        items(filtered, key = { it.key }) { substance ->
            SubstanceRow(
                substance = substance,
                selected = substance.key == selectedKey,
                modifier = Modifier.padding(horizontal = 16.dp).testTag("row-${substance.slug}"),
            ) {
                onOpen(substance.key)
            }
        }

        if (filtered.isEmpty()) {
            item(key = "empty") {
                Text(pack.t("search.empty"), color = PsyColors.fgMute, modifier = Modifier.padding(32.dp))
            }
        }
    }
}

@Composable
private fun UnreviewedFilterChip(count: Int, selected: Boolean, onClick: () -> Unit) {
    val pack = LocalPack.current
    val shape = CircleShape
    Surface(
        onClick = onClick,
        shape = shape,
        color = if (selected) PsyColors.unreviewedAccent else PsyColors.unreviewedBg,
        contentColor = if (selected) PsyColors.ink else PsyColors.unreviewedFg,
        modifier = Modifier
            .defaultMinSize(minHeight = 42.dp)
            .then(if (!selected) Modifier.dashedBorder(PsyColors.unreviewedBorder, 999.dp, 1.dp, 4.dp, 3.dp) else Modifier)
            .testTag("tab-unreviewed")
            .semantics { this.selected = selected },
    ) {
        Row(
            Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            PhIcon("flask-fill", size = 14.dp, tint = if (selected) PsyColors.ink else PsyColors.unreviewedFg)
            Text(pack.t("landing.tabUnreviewed"), fontSize = 14.sp, fontWeight = FontWeight.Bold)
            Text(
                "$count",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Black,
                modifier = Modifier
                    .background(if (selected) PsyColors.ink.copy(alpha = 0.18f) else PsyColors.unreviewedAccent.copy(alpha = 0.22f), CircleShape)
                    .padding(horizontal = 6.dp, vertical = 1.dp),
            )
        }
    }
}

@Composable
private fun GroupChip(title: String, group: String?, selected: Boolean, onClick: () -> Unit) {
    val hue = group?.let { PsyColors.group(it) } ?: PsyColors.fg
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (selected) hue else PsyColors.ink3,
        contentColor = if (selected) PsyColors.ink else PsyColors.fg,
        border = if (selected) null else BorderStroke(1.dp, PsyColors.fg.copy(alpha = 0.08f)),
        modifier = Modifier.defaultMinSize(minHeight = 42.dp).semantics { this.selected = selected },
    ) {
        Column(Modifier.width(IntrinsicSize.Max).padding(horizontal = 14.dp, vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            if (group != null) {
                Spacer(Modifier.height(3.dp))
                Box(Modifier.fillMaxWidth().height(3.dp).background(if (selected) PsyColors.ink.copy(alpha = 0.5f) else hue, CircleShape))
            }
        }
    }
}

/**
 * List card (web `SubstanceListCard.astro`): 60×60 category-tinted molecule tile,
 * name + unreviewed badge, up to 3 aliases + `+N`, and timing/dose metadata.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SubstanceRow(substance: Substance, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val pack = LocalPack.current
    val unreviewed = substance.isUnreviewed
    val rawHue = PsyColors.group(substance.group)
    val hue = if (unreviewed) desaturate(rawHue, 0.36f) else rawHue
    val shape = RoundedCornerShape(18.dp)
    val borderMod = if (unreviewed) {
        Modifier.dashedBorder(if (selected) PsyColors.unreviewedAccent else PsyColors.unreviewedBorder, 18.dp, 1.2.dp, 6.dp, 4.dp)
    } else {
        Modifier.border(1.dp, if (selected) hue.copy(alpha = 0.65f) else PsyColors.fg.copy(alpha = 0.1f), shape)
    }

    Surface(
        onClick = onClick,
        shape = shape,
        color = PsyColors.ink2.copy(alpha = if (unreviewed) 0.72f else 0.88f),
        contentColor = PsyColors.fg,
        modifier = modifier.fillMaxWidth().then(borderMod),
    ) {
        Row(
            Modifier
                .background(
                    Brush.linearGradient(
                        listOf(
                            hue.copy(alpha = if (selected) 0.28f else if (unreviewed) 0.07f else 0.11f),
                            hue.copy(alpha = if (selected) 0.10f else 0.02f),
                        ),
                    ),
                )
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // 60×60 molecule tile
            val molRes = substance.molecule?.assetName?.let { GeneratedMolecules.byAsset[it] }
            Box(
                Modifier
                    .size(60.dp)
                    .clip(RoundedCornerShape(13.dp))
                    .background(hue.copy(alpha = if (unreviewed) 0.14f else 0.22f))
                    .border(1.dp, hue.copy(alpha = 0.32f), RoundedCornerShape(13.dp)),
                contentAlignment = Alignment.Center,
            ) {
                if (molRes != null) {
                    Image(
                        painterResource(molRes),
                        contentDescription = null,
                        contentScale = ContentScale.Fit,
                        colorFilter = ColorFilter.tint(PsyColors.fg),
                        modifier = Modifier.size(46.dp).alpha(if (unreviewed) 0.72f else 0.92f),
                    )
                } else {
                    PhIcon("pill-fill", size = 24.dp, tint = hue)
                }
            }

            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        formatSubstanceTitle(substance.prettyName),
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Black,
                        color = PsyColors.fg,
                    )
                    if (unreviewed) UnreviewedBadge()
                }

                if (substance.listAliases.isNotEmpty()) {
                    val shownAliases = substance.listAliases.take(3)
                    val extra = (substance.aliases.size - shownAliases.size).coerceAtLeast(0)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        shownAliases.forEach { alias ->
                            Text(
                                alias,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = PsyColors.inkSoft,
                                maxLines = 1,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(PsyColors.fg.copy(alpha = 0.08f))
                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                        if (extra > 0) {
                            Text(
                                "+$extra",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = PsyColors.fgMute,
                                modifier = Modifier.padding(horizontal = 3.dp, vertical = 2.dp),
                            )
                        }
                    }
                }

                val meta = substance.listMeta
                if (!meta.isEmpty) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        meta.onset?.let { Meta("timer", it, pack.t("substanceCard.onset")) }
                        meta.duration?.let { Meta("hourglass-medium", it, pack.t("substanceCard.duration")) }
                        meta.commonDose?.let { Meta("pill", it, pack.t("doseChart.common")) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Meta(icon: String, text: String, label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = "$label: $text" },
    ) {
        PhIcon(icon, size = 13.dp, tint = PsyColors.fgMute)
        Text(text, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
    }
}
