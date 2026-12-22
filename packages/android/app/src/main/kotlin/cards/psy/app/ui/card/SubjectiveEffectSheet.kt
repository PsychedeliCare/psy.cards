package cards.psy.app.ui.card

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.components.CardTile
import cards.psy.app.ui.components.PhIcon
import cards.psy.app.ui.theme.PsyColors
import cards.psy.app.ui.theme.formatSubstanceTitle

/**
 * Level-2 Subjective Experience Card pushed on top of the Level-1 `Effects`
 * modal (`SubjectiveEffectRoute`), featuring:
 * - Physical card-stacking peeking Level-1 header bar (tappable to pop back)
 * - Back arrow (`effects.backTo`), `{category} · Subjective experience` kicker, close-all `×`
 * - Minimalist `280 × 112` vector illustration (`EffectIllustrationCanvas`, 48 motifs)
 * - Localized multi-paragraph description (first paragraph emphasized)
 * - "Also reported with" navigable substance chips
 * - "Read on PsychonautWiki" external link footer
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SubjectiveEffectSheet(
    substanceKey: String,
    effectId: String,
    onPopToEffects: () -> Unit,
    onCloseAll: () -> Unit,
    onOpenSubstance: (String) -> Unit,
) {
    val pack = LocalPack.current
    val uri = LocalUriHandler.current
    val substance = pack.substance(substanceKey)
    val effect = pack.effect(effectId)
    val parentTitle = pack.t("effects.subjectiveEffects")
    val accent = PsyColors.group(substance?.group ?: "psychedelic")

    Column(Modifier.fillMaxWidth()) {
        // Peeking Level-1 card bar — tapping pops back to the Effects card
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(top = 6.dp)
                .clip(RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp))
                .background(PsyColors.ink3.copy(alpha = 0.85f))
                .clickable(
                    role = Role.Button,
                    onClickLabel = pack.t("effects.backTo", "title" to parentTitle),
                    onClick = onPopToEffects,
                )
                .defaultMinSize(minHeight = 48.dp)
                .padding(horizontal = 14.dp, vertical = 10.dp)
                .alpha(0.78f)
                .testTag("effect-peek-bar"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            PhIcon("arrow-left-bold", size = 14.dp, tint = PsyColors.fgMute)
            Text(
                pack.t("effects.backTo", "title" to parentTitle),
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = PsyColors.fgMute,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.weight(1f))
            substance?.let {
                Text(formatSubstanceTitle(it.prettyName), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = accent)
            }
        }

        if (effect == null) {
            DetailSheetFrame(
                kicker = pack.t("effects.subjectiveExperience"),
                title = effectId,
                accent = accent,
                onClose = onCloseAll,
            ) {
                Text(pack.t("effects.error"), fontSize = 14.sp, color = PsyColors.fgMute)
            }
            return
        }

        val categoryLabel = pack.t("effects.categories.${effect.category}")
        val paragraphs = remember(effect.description) {
            effect.description
                ?.split("\n\n")
                ?.map { it.trim() }
                ?.filter { it.isNotEmpty() }
                .orEmpty()
        }

        DetailSheetFrame(
            kicker = "$categoryLabel · ${pack.t("effects.subjectiveExperience")}",
            title = effect.name,
            accent = accent,
            leadingAction = {
                IconButton(
                    onClick = onPopToEffects,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("effect-back")
                        .semantics { contentDescription = pack.t("effects.backTo", "title" to parentTitle) },
                ) {
                    PhIcon("arrow-left-bold", size = 18.dp, tint = PsyColors.fg)
                }
            },
            footerMeta = categoryLabel,
            onClose = onCloseAll,
        ) {
            EffectIllustrationCanvas(
                illustrationKey = effect.illustrationKey,
                category = effect.category,
                accent = accent,
                modifier = Modifier.testTag("effect-illustration"),
            )

            if (paragraphs.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    paragraphs.forEachIndexed { index, para ->
                        Text(
                            para,
                            fontSize = if (index == 0) 15.sp else 14.sp,
                            lineHeight = if (index == 0) 22.sp else 20.5.sp,
                            fontWeight = if (index == 0) FontWeight.Medium else FontWeight.Normal,
                            color = if (index == 0) PsyColors.fg else PsyColors.inkSoft,
                        )
                    }
                }
            }

            if (effect.substances.isNotEmpty()) {
                CardTile {
                    Text(
                        pack.t("effects.reportedWith").uppercase(),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = 1.sp,
                        color = PsyColors.fgMute,
                        modifier = Modifier.semantics { heading() },
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        effect.substances.forEach { ref ->
                            val isCurrent = ref.key == substanceKey
                            val dotColor = PsyColors.group(ref.group)
                            Surface(
                                onClick = { if (!isCurrent) onOpenSubstance(ref.key) },
                                enabled = !isCurrent,
                                shape = CircleShape,
                                color = if (isCurrent) dotColor.copy(alpha = 0.24f) else PsyColors.fg.copy(alpha = 0.07f),
                                contentColor = PsyColors.fg,
                                border = BorderStroke(1.dp, if (isCurrent) dotColor.copy(alpha = 0.6f) else PsyColors.tileEdge),
                            ) {
                                Row(
                                    Modifier.defaultMinSize(minHeight = 36.dp).padding(horizontal = 10.dp, vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Box(Modifier.size(7.dp).background(dotColor, CircleShape))
                                    Text(
                                        formatSubstanceTitle(ref.label),
                                        fontSize = 12.5.sp,
                                        fontWeight = if (isCurrent) FontWeight.Black else FontWeight.SemiBold,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (effect.url.isNotBlank() || !effect.dosewikiUrl.isNullOrBlank()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (effect.url.isNotBlank()) {
                        Surface(
                            onClick = { uri.openUri(effect.url) },
                            shape = CircleShape,
                            color = PsyColors.fg.copy(alpha = 0.08f),
                            contentColor = PsyColors.safe,
                            border = BorderStroke(1.dp, PsyColors.tileEdge),
                        ) {
                            Row(
                                Modifier.defaultMinSize(minHeight = 48.dp).padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(pack.t("effects.readOnPw"), fontSize = 13.5.sp, fontWeight = FontWeight.Bold)
                                PhIcon("arrow-up-right-bold", size = 14.dp, tint = PsyColors.safe)
                            }
                        }
                    }
                    effect.dosewikiUrl?.takeIf { it.isNotBlank() }?.let { dwUrl ->
                        Surface(
                            onClick = { uri.openUri(dwUrl) },
                            shape = CircleShape,
                            color = PsyColors.fg.copy(alpha = 0.08f),
                            contentColor = PsyColors.safe,
                            border = BorderStroke(1.dp, PsyColors.tileEdge),
                        ) {
                            Row(
                                Modifier.defaultMinSize(minHeight = 48.dp).padding(horizontal = 16.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(pack.t("effects.readOnDosewiki"), fontSize = 13.5.sp, fontWeight = FontWeight.Bold)
                                PhIcon("arrow-up-right-bold", size = 14.dp, tint = PsyColors.safe)
                            }
                        }
                    }
                }
            }
        }
    }
}
