package cards.psy.app.ui.components

import androidx.activity.compose.BackHandler
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.os.LocaleListCompat
import cards.psy.app.R
import cards.psy.app.data.LocalInfoStore
import cards.psy.app.data.SupportedLocales
import cards.psy.app.data.localeFlag
import cards.psy.app.ui.LocalCountry
import cards.psy.app.ui.LocalPack
import cards.psy.app.ui.card.CountryPickerSheetContent
import cards.psy.app.ui.theme.PsyColors

/**
 * Compact 4-step interactive guided tour shown on initial app start (and replayable
 * anytime from Settings). Mirrors the iOS `GuidedTourView` with edge-to-edge safe
 * insets, TalkBack semantics, Reduce Motion support, an interactive 3D-flippable
 * miniature A6 card, and live language & country controls.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GuidedTourOverlay(
    reduceMotion: Boolean = false,
    onFinish: () -> Unit,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val totalSteps = 4

    var step by rememberSaveable { mutableIntStateOf(0) }
    var demoFlipped by rememberSaveable { mutableStateOf(false) }
    var showCountrySheet by remember { mutableStateOf(false) }

    BackHandler {
        if (step > 0) step -= 1 else onFinish()
    }

    val rawAccent = when (step) {
        0 -> PsyColors.group("psychedelic")
        1 -> PsyColors.group("dissociative")
        2 -> PsyColors.group("empathogen")
        else -> PsyColors.safe
    }
    val stepAccent by animateColorAsState(
        targetValue = rawAccent,
        animationSpec = tween(if (reduceMotion) 0 else 320),
        label = "tourAccent",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(PsyColors.ink.copy(alpha = 0.96f))
            .drawBehind {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(stepAccent.copy(alpha = 0.20f), Color.Transparent),
                        center = Offset(size.width * 0.5f, size.height * 0.20f),
                        radius = size.minDimension * 0.85f,
                    ),
                    radius = size.minDimension * 0.85f,
                    center = Offset(size.width * 0.5f, size.height * 0.20f),
                )
            }
            .safeDrawingPadding()
            .testTag("guided-tour"),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 520.dp)
                .fillMaxSize(),
        ) {
            // Top bar: Brand + 4-step progress pills + Skip button
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Image(
                        painter = painterResource(R.drawable.logo),
                        contentDescription = null,
                        modifier = Modifier.size(24.dp).clip(RoundedCornerShape(6.dp)),
                    )
                    Text("psy.cards", fontSize = 16.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                }

                Spacer(Modifier.weight(1f))

                val progressDesc = pack.t("tour.stepProgress", "current" to "${step + 1}", "total" to "$totalSteps")
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.semantics { contentDescription = progressDesc },
                ) {
                    repeat(totalSteps) { idx ->
                        val active = idx == step
                        val pillW by animateDpAsState(
                            targetValue = if (active) 22.dp else 7.dp,
                            animationSpec = tween(if (reduceMotion) 0 else 240),
                            label = "tourDot",
                        )
                        Box(
                            Modifier
                                .size(width = pillW, height = 7.dp)
                                .background(
                                    if (active) stepAccent else PsyColors.fg.copy(alpha = 0.20f),
                                    CircleShape,
                                ),
                        )
                    }
                }

                Spacer(Modifier.weight(1f))

                TextButton(
                    onClick = onFinish,
                    modifier = Modifier
                        .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                        .testTag("tour-skip"),
                ) {
                    Text(pack.t("tour.skip"), color = PsyColors.fgMute, fontWeight = FontWeight.SemiBold)
                }
            }

            // Scrollable Visual Stage + Editorial Copy
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 22.dp, vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(22.dp),
            ) {
                when (step) {
                    0 -> TourMiniCardStage(
                        flipped = demoFlipped,
                        reduceMotion = reduceMotion,
                        onFlip = { demoFlipped = it },
                    )
                    1 -> TourBrowseAndMatrixStage()
                    2 -> TourLocaleAndCountryStage(onPickCountry = { showCountrySheet = true })
                    else -> TourOfflineAndPrivacyStage()
                }

                val (eyebrowKey, titleKey, bodyKey) = when (step) {
                    0 -> Triple("tour.step1Eyebrow", "tour.step1Title", "tour.step1Body")
                    1 -> Triple("tour.step2Eyebrow", "tour.step2Title", "tour.step2Body")
                    2 -> Triple("tour.step3Eyebrow", "tour.step3Title", "tour.step3Body")
                    else -> Triple("tour.step4Eyebrow", "tour.step4Title", "tour.step4Body")
                }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        pack.t(eyebrowKey).uppercase(),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = 1.3.sp,
                        color = stepAccent,
                    )
                    Text(
                        pack.t(titleKey),
                        fontSize = 23.sp,
                        lineHeight = 28.sp,
                        fontWeight = FontWeight.Black,
                        color = PsyColors.fg,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.semantics { heading() },
                    )
                    Text(
                        pack.t(bodyKey),
                        fontSize = 14.5.sp,
                        lineHeight = 21.sp,
                        color = PsyColors.fgMute,
                        textAlign = TextAlign.Center,
                    )
                }
            }

            // Bottom Navigation Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (step > 0) {
                    OutlinedButton(
                        onClick = { step -= 1 },
                        shape = CircleShape,
                        border = BorderStroke(1.dp, PsyColors.tileEdge),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = PsyColors.fg),
                        modifier = Modifier
                            .defaultMinSize(minHeight = 48.dp)
                            .testTag("tour-back"),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            PhIcon("caret-left-bold", size = 14.dp, tint = PsyColors.fg)
                            Text(pack.t("tour.back"), fontWeight = FontWeight.SemiBold)
                        }
                    }
                }

                val isLast = step == totalSteps - 1
                Button(
                    onClick = {
                        if (!isLast) step += 1 else onFinish()
                    },
                    shape = CircleShape,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = stepAccent,
                        contentColor = PsyColors.ink,
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .defaultMinSize(minHeight = 50.dp)
                        .testTag(if (isLast) "tour-finish" else "tour-next"),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            pack.t(if (isLast) "tour.finish" else "tour.next"),
                            fontSize = 15.5.sp,
                            fontWeight = FontWeight.Black,
                        )
                        PhIcon(
                            if (isLast) "check-bold" else "caret-right-bold",
                            size = 15.dp,
                            tint = PsyColors.ink,
                        )
                    }
                }
            }
        }
    }

    if (showCountrySheet && country.countries.isNotEmpty()) {
        ModalBottomSheet(
            onDismissRequest = { showCountrySheet = false },
            containerColor = PsyColors.ink2,
            contentColor = PsyColors.fg,
        ) {
            CountryPickerSheetContent(
                onDismiss = { showCountrySheet = false },
                allowNone = false,
            )
        }
    }
}

@Composable
private fun TourMiniCardStage(
    flipped: Boolean,
    reduceMotion: Boolean,
    onFlip: (Boolean) -> Unit,
) {
    val pack = LocalPack.current
    val country = LocalCountry.current
    val hue = PsyColors.group("psychedelic")

    val rotation by animateFloatAsState(
        targetValue = if (flipped && !reduceMotion) 180f else 0f,
        animationSpec = tween(if (reduceMotion) 0 else 420),
        label = "demoCardFlip",
    )
    val showingBack = if (reduceMotion) flipped else rotation > 90f

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Dose | Safety toggle capsule
        Row(
            modifier = Modifier
                .background(PsyColors.ink2, CircleShape)
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            MiniSidePill(
                label = pack.t("card.faceDose"),
                icon = "scales-fill",
                selected = !flipped,
                onClick = { onFlip(false) },
            )
            MiniSidePill(
                label = pack.t("card.faceSafety"),
                icon = "shield-warning-fill",
                selected = flipped,
                onClick = { onFlip(true) },
            )
        }

        // Miniature Two-Sided A6 Card Frame
        val frameBrush = Brush.linearGradient(
            if (!showingBack) {
                listOf(hue.copy(alpha = 0.85f), hue.copy(alpha = 0.55f))
            } else {
                listOf(hue.copy(alpha = 0.45f), PsyColors.ink3)
            },
        )
        Box(
            modifier = Modifier
                .widthIn(max = 330.dp)
                .fillMaxWidth()
                .graphicsLayer {
                    rotationY = rotation
                    cameraDistance = 14f * density
                }
                .clip(RoundedCornerShape(22.dp))
                .background(frameBrush)
                .clickable(role = Role.Button) { onFlip(!flipped) }
                .padding(3.5.dp)
                .clip(RoundedCornerShape(19.dp))
                .background(PsyColors.ink2)
                .padding(14.dp)
                .testTag("tour-demo-card"),
        ) {
            if (!showingBack) {
                Column(verticalArrangement = Arrangement.spacedBy(11.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                pack.groupLabel("psychedelic").uppercase(),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 1.sp,
                                color = hue,
                            )
                            Text("LSD", fontSize = 20.sp, fontWeight = FontWeight.Black, color = PsyColors.fg)
                        }
                        Surface(shape = CircleShape, color = hue.copy(alpha = 0.18f)) {
                            Text(
                                pack.t("home.cardFrontSide"),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = hue,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(PsyColors.fg.copy(alpha = 0.055f), RoundedCornerShape(12.dp))
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            PhIcon("pill-fill", size = 13.dp, tint = PsyColors.fg)
                            Spacer(Modifier.width(5.dp))
                            Text(pack.t("doseRoutes.oral"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            Spacer(Modifier.weight(1f))
                            Text("50 – 150 µg", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFFFACC15))
                        }
                        Row(
                            Modifier.fillMaxWidth().height(8.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Box(Modifier.weight(0.14f).fillMaxSize().background(Color(0xFF38BDF8), RoundedCornerShape(3.dp)))
                            Box(Modifier.weight(0.22f).fillMaxSize().background(Color(0xFF4ADE80), RoundedCornerShape(3.dp)))
                            Box(Modifier.weight(0.28f).fillMaxSize().background(Color(0xFFFACC15), RoundedCornerShape(3.dp)))
                            Box(Modifier.weight(0.20f).fillMaxSize().background(Color(0xFFFB923C), RoundedCornerShape(3.dp)))
                            Box(Modifier.weight(0.16f).fillMaxSize().background(Color(0xFFF87171), RoundedCornerShape(3.dp)))
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MiniMetricTile(Modifier.weight(1f), pack.t("card.onset"), "30–60 min", PsyColors.group("dissociative"))
                        MiniMetricTile(Modifier.weight(1f), pack.t("card.duration"), "8–12 h", hue)
                        MiniMetricTile(Modifier.weight(1f), pack.t("card.marginShort"), "1000×", Color(0xFF4ADE80))
                    }
                }
            } else {
                Column(
                    modifier = Modifier.graphicsLayer { rotationY = if (reduceMotion) 0f else 180f },
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        PhIcon("warning-fill", size = 14.dp, tint = Color(0xFFFDBA74))
                        Spacer(Modifier.width(6.dp))
                        Text(pack.t("card.risks"), fontSize = 12.5.sp, fontWeight = FontWeight.Black, color = Color(0xFFFDBA74))
                        Spacer(Modifier.weight(1f))
                        Surface(shape = CircleShape, color = PsyColors.emergency.copy(alpha = 0.20f)) {
                            Text(
                                pack.t("home.cardBackSide"),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFFECACA),
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(PsyColors.fg.copy(alpha = 0.055f), RoundedCornerShape(12.dp))
                            .padding(9.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            pack.t("card.avoid").uppercase(),
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 0.8.sp,
                            color = PsyColors.fgMute,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            MiniAvoidChip("Lithium", PsyColors.status("dangerous"))
                            MiniAvoidChip("Tramadol", PsyColors.status("unsafe"))
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = PsyColors.emergency.copy(alpha = 0.14f),
                        border = BorderStroke(1.dp, PsyColors.emergency.copy(alpha = 0.35f)),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(
                                Modifier.size(26.dp).background(Color(0xFFDC2626), CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                PhIcon("phone-fill", size = 13.dp, tint = Color.White)
                            }
                            Text(
                                pack.t("card.call", "number" to country.emergencyNumber),
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Black,
                                color = Color(0xFFFECACA),
                            )
                        }
                    }
                }
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            PhIcon("arrows-left-right-bold", size = 13.dp, tint = PsyColors.fgMute)
            Text(pack.t("tour.flipDemoHint"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute)
        }
    }
}

@Composable
private fun MiniSidePill(label: String, icon: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = if (selected) PsyColors.fg else Color.Transparent,
        contentColor = if (selected) PsyColors.ink else PsyColors.fgMute,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            PhIcon(icon, size = 12.5.dp, tint = if (selected) PsyColors.ink else PsyColors.fgMute)
            Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun MiniMetricTile(modifier: Modifier, title: String, value: String, color: Color) {
    Column(
        modifier = modifier
            .background(PsyColors.fg.copy(alpha = 0.055f), RoundedCornerShape(10.dp))
            .padding(horizontal = 9.dp, vertical = 7.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(title, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = PsyColors.fgMute, maxLines = 1)
        Text(value, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = color, maxLines = 1)
    }
}

@Composable
private fun MiniAvoidChip(name: String, color: Color) {
    Surface(
        shape = CircleShape,
        color = color.copy(alpha = 0.22f),
        border = BorderStroke(1.dp, color.copy(alpha = 0.55f)),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            PhIcon("prohibit-fill", size = 11.dp, tint = PsyColors.fg)
            Text(name, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
        }
    }
}

@Composable
private fun TourBrowseAndMatrixStage() {
    val pack = LocalPack.current
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            BrowseDemoChip(pack.t("landing.viewCategories"), "squares-four-fill", active = true)
            BrowseDemoChip(pack.t("landing.viewList"), "list-bullets-bold", active = false)
            BrowseDemoChip(pack.t("landing.viewWheel"), "aperture-bold", active = false)
        }

        Surface(
            shape = RoundedCornerShape(20.dp),
            color = PsyColors.ink2,
            border = BorderStroke(1.dp, PsyColors.tileEdge),
            modifier = Modifier.widthIn(max = 340.dp).fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                MatrixDemoRow("mdma", "maois", "serotoninsyndrome", "flash")
                MatrixDemoRow("alcohol", "ghb/gbl", "dangerous", "warning-octagon")
                MatrixDemoRow("lsd", "cannabis", "caution", "warning")
                MatrixDemoRow("lsd", "mdma", "synergy", "arrow-fat-line-up")
            }
        }
    }
}

@Composable
private fun BrowseDemoChip(label: String, icon: String, active: Boolean) {
    Surface(
        shape = CircleShape,
        color = if (active) PsyColors.fg else PsyColors.ink2,
        border = if (active) null else BorderStroke(1.dp, PsyColors.tileEdge),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            PhIcon(icon, size = 12.5.dp, tint = if (active) PsyColors.ink else PsyColors.fgMute)
            Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = if (active) PsyColors.ink else PsyColors.fgMute)
        }
    }
}

@Composable
private fun MatrixDemoRow(a: String, b: String, statusKey: String, statusIcon: String) {
    // Names and rating come from the data pack, so they follow the chosen language.
    val pack = LocalPack.current
    val pair = listOf(a, b).joinToString(" + ") { pack.substance(it)?.label ?: it }
    val statusLabel = pack.interaction(a, b)?.label.orEmpty()
    val hue = PsyColors.status(statusKey)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(PsyColors.fg.copy(alpha = 0.055f), RoundedCornerShape(11.dp))
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(26.dp)
                .background(hue, RoundedCornerShape(7.dp)),
            contentAlignment = Alignment.Center,
        ) {
            StatusIcon(statusIcon, size = 15.dp, tint = PsyColors.inkOnStatus(statusKey))
        }
        Text(pair, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg, modifier = Modifier.weight(1f))
        Text(statusLabel, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = hue)
    }
}

@Composable
private fun TourLocaleAndCountryStage(onPickCountry: () -> Unit) {
    val pack = LocalPack.current
    val country = LocalCountry.current

    Column(
        modifier = Modifier.widthIn(max = 340.dp).fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = PsyColors.ink2,
            border = BorderStroke(1.dp, PsyColors.tileEdge),
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(pack.t("layout.language"), fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                SupportedLocales.chunked(4).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        row.forEach { loc ->
                            val selected = pack.locale == loc
                            Surface(
                                onClick = {
                                    if (!selected) {
                                        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(loc))
                                    }
                                },
                                shape = RoundedCornerShape(11.dp),
                                color = if (selected) PsyColors.fg else PsyColors.fg.copy(alpha = 0.06f),
                                modifier = Modifier
                                    .weight(1f)
                                    .defaultMinSize(minHeight = 42.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 8.dp)) {
                                    Text(
                                        "${localeFlag(loc)} ${loc.uppercase()}",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Black,
                                        color = if (selected) PsyColors.ink else PsyColors.fg,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        Surface(
            onClick = onPickCountry,
            shape = RoundedCornerShape(18.dp),
            color = PsyColors.ink2,
            border = BorderStroke(1.dp, PsyColors.group("empathogen").copy(alpha = 0.42f)),
            modifier = Modifier
                .fillMaxWidth()
                .defaultMinSize(minHeight = 58.dp)
                .testTag("tour-country-button"),
        ) {
            Row(
                modifier = Modifier.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                val code = country.code
                Text(code?.let(LocalInfoStore::flag) ?: "🌍", fontSize = 24.sp)
                Column(Modifier.weight(1f)) {
                    Text(pack.t("country.title"), fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = PsyColors.fgMute)
                    Text(
                        code?.let { country.name(it, pack.javaLocale) } ?: pack.t("country.choose"),
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = PsyColors.fg,
                    )
                }
                Surface(shape = CircleShape, color = PsyColors.emergency.copy(alpha = 0.18f)) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        PhIcon("phone-fill", size = 11.dp, tint = Color(0xFFFECACA))
                        Text(country.emergencyNumber, fontSize = 12.5.sp, fontWeight = FontWeight.Black, color = Color(0xFFFECACA))
                    }
                }
                PhIcon("caret-right-bold", size = 12.dp, tint = PsyColors.fgMute)
            }
        }
    }
}

@Composable
private fun TourOfflineAndPrivacyStage() {
    val pack = LocalPack.current
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = PsyColors.ink2,
        border = BorderStroke(1.dp, PsyColors.tileEdge),
        modifier = Modifier.widthIn(max = 350.dp).fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            OfflineStageRow(
                icon = "shield-check-fill",
                tint = PsyColors.group("psychedelic"),
                title = pack.t("datapack.offlineReadyTitle"),
                subtitle = pack.t("home.eyebrow"),
            )
            OfflineStageRow(
                icon = "cloud-arrow-down-fill",
                tint = PsyColors.safe,
                title = pack.t("datapack.sectionTitle"),
                subtitle = pack.t("datapack.autoCheckSubtitle"),
            )
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(PsyColors.unreviewedBg)
                    .dashedBorder(PsyColors.unreviewedBorder, 14.dp, 1.dp, 4.dp, 3.dp)
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    PhIcon("info-bold", size = 13.dp, tint = PsyColors.unreviewedFg)
                    Text(
                        pack.t("tour.disclaimerBadge"),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Black,
                        color = PsyColors.unreviewedFg,
                    )
                }
                Text(
                    pack.meta.disclaimer.ifBlank { pack.t("landing.disclaimer") },
                    fontSize = 11.5.sp,
                    lineHeight = 16.sp,
                    color = PsyColors.fgMute,
                )
            }
        }
    }
}

@Composable
private fun OfflineStageRow(icon: String, tint: Color, title: String, subtitle: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(PsyColors.fg.copy(alpha = 0.055f), RoundedCornerShape(12.dp))
            .padding(10.dp),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        PhIcon(icon, size = 18.dp, tint = tint)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PsyColors.fg)
            Text(subtitle, fontSize = 11.5.sp, lineHeight = 16.sp, color = PsyColors.fgMute)
        }
    }
}
