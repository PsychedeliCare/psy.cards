package cards.psy.app.ui.search

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.data.SearchHit
import cards.psy.app.data.UniversalSearchEngine
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.LocalPrefs
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.StatusIcon
import cards.psy.app.ui.components.UnreviewedBadge
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.desaturate
import cards.psy.app.ui.theme.formatSubstanceTitle

/**
 * Universal Search sheet (web `search-palette.ts`):
 * - Empty query: 11 default common substances (incl. caffeine)
 * - Query: searches all 30 substances, 435 combo pairs, and Wikipedia combo
 *   slang names ("Candy flip", "Speedball", etc.) with exact-match promotion.
 */
@Composable
fun UniversalSearchSheet(
    onOpenSubstance: (String) -> Unit,
    onOpenCombo: (String, String) -> Unit,
    onClose: () -> Unit,
) {
    val pack = LocalPack.current
    val prefs = LocalPrefs.current
    val focus = LocalFocusManager.current
    val requester = remember { FocusRequester() }
    var query by rememberSaveable { mutableStateOf("") }
    val results = remember(pack, query, prefs.showUnreviewed) {
        UniversalSearchEngine.search(pack, query, prefs.showUnreviewed)
    }

    LaunchedEffect(Unit) {
        runCatching { requester.requestFocus() }
    }

    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 360.dp, max = 680.dp)
            .imePadding()
            .navigationBarsPadding(),
    ) {
        // Search input header
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                Modifier
                    .weight(1f)
                    .defaultMinSize(minHeight = 48.dp)
                    .background(PsyColors.ink3, CircleShape)
                    .border(1.dp, PsyColors.fg.copy(alpha = 0.12f), CircleShape)
                    .padding(start = 16.dp, end = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                PhIcon("magnifying-glass-bold", size = 18.dp, tint = PsyColors.fgMute)
                Box(Modifier.weight(1f)) {
                    if (query.isEmpty()) {
                        Text(
                            pack.t("search.placeholder"),
                            color = PsyColors.fgMute,
                            fontSize = 15.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    BasicTextField(
                        value = query,
                        onValueChange = { query = it },
                        singleLine = true,
                        textStyle = TextStyle(color = PsyColors.fg, fontSize = 15.sp),
                        cursorBrush = SolidColor(PsyColors.safe),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusRequester(requester)
                            .testTag("universal-search-input")
                            .semantics { contentDescription = pack.t("search.placeholder") },
                    )
                }
                if (query.isNotEmpty()) {
                    IconButton(
                        onClick = { query = "" },
                        modifier = Modifier.size(48.dp).semantics { contentDescription = pack.t("body.clear") },
                    ) {
                        PhIcon("x-bold", size = 15.dp, tint = PsyColors.fgMute)
                    }
                }
            }
            IconButton(
                onClick = onClose,
                modifier = Modifier.size(48.dp).testTag("search-close").semantics { contentDescription = pack.t("layout.close") },
            ) {
                PhIcon("x-bold", size = 18.dp, tint = PsyColors.fgMute)
            }
        }
        HorizontalDivider(color = PsyColors.fg.copy(alpha = 0.08f))

        if (results.isEmpty()) {
            Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(pack.t("search.empty"), fontSize = 14.sp, color = PsyColors.fgMute)
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                items(results, key = { it.destinationId }) { hit ->
                    when (hit) {
                        is SearchHit.SubstanceHit -> SubstanceHitRow(hit) {
                            focus.clearFocus()
                            onOpenSubstance(hit.substance.key)
                        }
                        is SearchHit.ComboHit -> ComboHitRow(hit) {
                            focus.clearFocus()
                            onOpenCombo(hit.pair.a, hit.pair.b)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SubstanceHitRow(hit: SearchHit.SubstanceHit, onClick: () -> Unit) {
    val pack = LocalPack.current
    val sub = hit.substance
    val rawHue = PsyColors.group(sub.group)
    val hue = if (sub.isUnreviewed) desaturate(rawHue, 0.36f) else rawHue
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(PsyColors.fg.copy(alpha = 0.05f), shape)
            .border(1.dp, PsyColors.tileEdge, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 52.dp)
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .testTag("search-sub-${sub.slug}"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(Modifier.width(4.dp).height(30.dp).background(hue, CircleShape))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    formatSubstanceTitle(sub.prettyName),
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Black,
                    color = PsyColors.fg,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (sub.isUnreviewed) UnreviewedBadge()
            }
            val subText = hit.matchedHint ?: pack.groupLabel(sub.group)
            Text(subText, fontSize = 12.sp, color = PsyColors.fgMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (sub.isSpecialCard) {
            Text(
                pack.t("cardKinds.${sub.cardKind}"),
                fontSize = 10.5.sp,
                fontWeight = FontWeight.ExtraBold,
                color = PsyColors.fg,
                modifier = Modifier
                    .background(hue.copy(alpha = 0.16f), CircleShape)
                    .border(1.dp, hue.copy(alpha = 0.48f), CircleShape)
                    .padding(horizontal = 8.dp, vertical = 2.5.dp),
            )
        } else {
            Text(
                pack.t("search.substance"),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = PsyColors.fgMute,
            )
        }
    }
}

@Composable
private fun ComboHitRow(hit: SearchHit.ComboHit, onClick: () -> Unit) {
    val pack = LocalPack.current
    val pair = hit.pair
    val statusColor = PsyColors.status(pair.statusKey)
    val shape = RoundedCornerShape(14.dp)
    val title = if (hit.matchedSlang != null) {
        hit.matchedSlang
    } else {
        "${formatSubstanceTitle(hit.a.prettyName)} + ${formatSubstanceTitle(hit.b.prettyName)}"
    }
    val subtitle = if (hit.matchedSlang != null) {
        "${formatSubstanceTitle(hit.a.prettyName)} + ${formatSubstanceTitle(hit.b.prettyName)} · ${pair.label}"
    } else {
        pair.label
    }
    val typeLabel = pack.t(if (hit.matchedSlang != null) "search.comboName" else "search.combo")

    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(PsyColors.fg.copy(alpha = 0.05f), shape)
            .border(1.dp, PsyColors.tileEdge, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 52.dp)
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .testTag("search-combo-${pair.id}"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Dual group stripe + status badge
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Box(Modifier.width(4.dp).height(14.dp).background(PsyColors.group(hit.a.group), CircleShape))
            Box(Modifier.width(4.dp).height(14.dp).background(PsyColors.group(hit.b.group), CircleShape))
        }
        Box(
            Modifier.size(28.dp).background(statusColor, RoundedCornerShape(8.dp)),
            contentAlignment = Alignment.Center,
        ) {
            StatusIcon(pair.icon, size = 15.dp, tint = PsyColors.inkOnStatus(pair.statusKey))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(title, fontSize = 15.sp, fontWeight = FontWeight.Black, color = PsyColors.fg, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (pair.isUnreviewed) UnreviewedBadge()
            }
            Text(subtitle, fontSize = 12.sp, color = PsyColors.fgMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text(typeLabel, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
    }
}
