package cards.psy.app.ui.card

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import cards.psy.app.data.LegalStatus
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.Organisation
import cards.psy.app.data.SubstanceCard
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.components.TileHeading
import cards.psy.app.ui.theme.PsyColors

private val TabularDigits = TextStyle(fontFeatureSettings = "tnum")

/** Opens the dialer on `number` (the person still presses call). */
@Composable
fun rememberDialer(): (String) -> Unit {
    val context = LocalContext.current
    return { number -> context.startActivity(Intent(Intent.ACTION_DIAL, LocalInfoStore.telUri(number).toUri())) }
}

// ------------------------------------------------------------- Help

/** Compact Help & support strip on the card back (web `.psy-tile--help`); taps open the full `help` modal. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HelpStrip(organisations: List<Organisation>, hue: Color, onShowAll: () -> Unit) {
    val pack = LocalPack.current
    CardTile(
        compact = true,
        onClick = onShowAll,
        onClickLabel = pack.t("card.helpAll"),
        modifier = Modifier.testTag("tile-help"),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            TileHeading("hand-heart-fill", pack.t("card.help"), Modifier.weight(1f), iconColor = hue)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(pack.t("card.helpAll"), fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                PhIcon("caret-right-bold", size = 9.dp, tint = PsyColors.fgMute)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            organisations.forEach { org ->
                val city = org.city?.takeIf { org.scope == "regional" }
                Row(
                    Modifier
                        .background(PsyColors.fg.copy(alpha = 0.06f), CircleShape)
                        .padding(horizontal = 7.5.dp, vertical = 2.5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(org.name, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg, maxLines = 1)
                    if (city != null) {
                        Text("· $city", fontSize = 10.sp, color = PsyColors.fgMute, maxLines = 1)
                    }
                }
            }
        }
    }
}

/** Full harm reduction service card inside the `help` detail modal. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OrganisationRow(organisation: Organisation, hue: Color) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val dial = rememberDialer()
    Column(
        Modifier
            .fillMaxWidth()
            .drawBehind { drawRoundRect(hue.copy(alpha = 0.7f), size = Size(3.dp.toPx(), size.height), cornerRadius = CornerRadius(1.5.dp.toPx())) }
            .padding(start = 12.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            val url = organisation.url
            Row(
                (if (url != null) Modifier.clip(RoundedCornerShape(4.dp)).clickable(role = Role.Button) { uri.openUri(url) }.padding(vertical = 2.dp) else Modifier).weight(1f, fill = false),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(organisation.name, fontSize = 14.5.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                if (url != null) PhIcon("arrow-up-right-bold", Modifier.alpha(0.75f), size = 12.dp, tint = PsyColors.safe)
            }
            val city = organisation.city
            if (organisation.scope == "regional" && city != null) {
                Text(city, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute)
            }
        }
        organisation.description(pack.locale)?.let {
            Text(it, fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.inkSoft)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            organisation.services.take(3).forEach { service ->
                Text(
                    pack.t("card.services.$service"),
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = PsyColors.fg,
                    modifier = Modifier
                        .background(PsyColors.fg.copy(alpha = 0.08f), CircleShape)
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                )
            }
            organisation.phone?.let { phone ->
                Surface(
                    onClick = { dial(phone) },
                    shape = CircleShape,
                    color = PsyColors.fg.copy(alpha = 0.06f),
                    contentColor = PsyColors.fg,
                    border = BorderStroke(1.dp, PsyColors.tileEdge),
                ) {
                    Row(
                        Modifier.defaultMinSize(minHeight = 26.dp).padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        PhIcon("phone-fill", size = 11.dp, tint = PsyColors.fg)
                        Text(phone, fontSize = 11.5.sp, fontWeight = FontWeight.Black, style = TabularDigits)
                    }
                }
            }
            organisation.knowdrugsUrl(pack.locale)?.let { kdUrl ->
                Surface(
                    onClick = { uri.openUri(kdUrl) },
                    shape = CircleShape,
                    color = PsyColors.fg.copy(alpha = 0.06f),
                    contentColor = PsyColors.safe,
                    border = BorderStroke(1.dp, PsyColors.tileEdge),
                ) {
                    Row(
                        Modifier.defaultMinSize(minHeight = 26.dp).padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        PhIcon("arrow-square-out-bold", size = 11.dp, tint = PsyColors.safe)
                        Text(pack.t("card.knowdrugs"), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

// ------------------------------------------------------------ Legal

/** Compact 7-col Legal status tile on the card back (distinguishes prompt / noData / noSubstanceData). */
@Composable
fun LegalTile(
    card: SubstanceCard,
    hue: Color,
    onPickCountry: () -> Unit,
    onShowDetails: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val info = country.current
    val entry = info?.substances?.get(card.key)
    CardTile(
        compact = true,
        modifier = modifier.testTag("tile-legal"),
        onClick = if (info != null && entry != null) onShowDetails else onPickCountry,
        onClickLabel = if (info != null && entry != null) pack.t("card.legalDetails") else pack.t("country.choose"),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            TileHeading("gavel-fill", pack.t("card.legal"), Modifier.weight(1f), iconColor = hue)
            CountryChip(onPickCountry)
        }
        when {
            info != null && entry != null -> {
                LegalStatusPill(entry.status)
                entry.note?.let {
                    Text(it, fontSize = 11.sp, lineHeight = 14.sp, color = PsyColors.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Row(
                    Modifier.testTag("legal-details"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Text(pack.t("card.legalDetails"), fontSize = 10.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                    PhIcon("caret-right-bold", size = 8.5.dp, tint = PsyColors.fgMute)
                }
            }
            country.code == null -> TileText(pack.t("country.prompt"))
            info == null -> TileText(pack.t("country.noData"))
            else -> TileText(
                pack.t("country.noSubstanceData", "country" to country.name(info.country, pack.javaLocale)),
            )
        }
    }
}

@Composable
fun LegalStatusPill(status: LegalStatus) {
    Text(
        LocalPack.current.t("card.legalStatus.${status.name}"),
        fontSize = 10.5.sp,
        fontWeight = FontWeight.Black,
        color = PsyColors.ink,
        maxLines = 1,
        modifier = Modifier.background(PsyColors.legal(status), CircleShape).padding(horizontal = 7.dp, vertical = 2.dp),
    )
}

/** Country chip on the card: opens the app-wide country picker. */
@Composable
fun CountryChip(onClick: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val code = country.code
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = PsyColors.fg.copy(alpha = 0.07f),
        contentColor = PsyColors.fg,
        border = BorderStroke(1.dp, PsyColors.tileEdge),
        modifier = Modifier
            .widthIn(max = 112.dp)
            .testTag("card-country")
            .semantics { contentDescription = "${pack.t("country.title")}: ${code?.let { country.name(it, pack.javaLocale) } ?: pack.t("country.choose")}" },
    ) {
        Row(
            Modifier.defaultMinSize(minHeight = 23.dp).padding(horizontal = 6.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Text(code?.let(LocalInfoStore::flag) ?: "🌍", fontSize = 10.5.sp)
            Text(
                code?.let { country.name(it, pack.javaLocale) } ?: pack.t("country.choose"),
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            PhIcon("caret-down-bold", Modifier.alpha(0.6f), size = 8.dp)
        }
    }
}

// ---------------------------------------------------------- Picker

/** Country picker body (used inside Nav3 overlay sheet and Settings). */
@Composable
fun CountryPickerSheetContent(onDismiss: () -> Unit, allowNone: Boolean = false) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    DetailSheetFrame(
        kicker = pack.t("card.legal"),
        title = pack.t("country.title"),
        onClose = onDismiss,
    ) {
        Text(pack.t("country.hint"), fontSize = 13.sp, lineHeight = 18.sp, color = PsyColors.fgMute)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (allowNone) {
                CountryOption("🌍", pack.t("country.choose"), country.code == null) {
                    country.setCountry(null)
                    onDismiss()
                }
            }
            country.sortedCodes(pack.javaLocale).forEach { code ->
                CountryOption(
                    flag = LocalInfoStore.flag(code),
                    name = country.name(code, pack.javaLocale),
                    selected = country.code == code,
                    modifier = Modifier.testTag("country-$code"),
                ) {
                    country.setCountry(code)
                    onDismiss()
                }
            }
        }
        Text(pack.t("country.privacy"), fontSize = 12.sp, color = PsyColors.fgMute)
    }
}

@Composable
private fun CountryOption(flag: String, name: String, selected: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(12.dp)
    Row(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(PsyColors.fg.copy(alpha = if (selected) 0.13f else 0.04f), shape)
            .border(1.dp, if (selected) PsyColors.fg.copy(alpha = 0.4f) else Color.Transparent, shape)
            .clickable(onClick = onClick)
            .defaultMinSize(minHeight = 48.dp)
            .padding(horizontal = 12.dp, vertical = 6.dp)
            .semantics {
                role = Role.RadioButton
                this.selected = selected
            },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(flag, fontSize = 18.sp)
        Text(name, fontSize = 14.sp, fontWeight = if (selected) FontWeight.Black else FontWeight.SemiBold, color = PsyColors.fg)
        Spacer(Modifier.weight(1f))
        RadioButton(selected = selected, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = PsyColors.fg))
    }
}
