package cards.psy.app.data

import android.content.SharedPreferences
import android.content.res.AssetManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import java.security.MessageDigest
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/**
 * Manages SHA-256-verified over-the-air (OTA) JSON DataPack updates from
 * `https://psy.cards/datapack/manifest.json` while keeping the bundled APK
 * `assets/datapack/` as an unbreakable 100% offline baseline.
 *
 * Privacy & security guarantees:
 * - Cookie-free HTTPS GET requests only; sends zero device IDs, accounts, or analytics.
 * - Verifies schema version (`version == 2`), SHA-256 checksum of every downloaded file,
 *   and full JSON deserialization off the main thread before atomically swapping `staging` -> `current`.
 * - Automatically purges stale disk overlays when the user upgrades the app binary to a newer bundled DataPack.
 */
class DataPackUpdater(
    private val assets: AssetManager,
    private val filesDir: File,
    private val prefs: SharedPreferences?,
    private val baseUrl: String = DEFAULT_BASE_URL,
) {
    sealed interface Status {
        data object Idle : Status
        data object Checking : Status
        data class UpdateAvailable(val date: String) : Status
        data object Downloading : Status
        data class UpToDate(val date: String) : Status
        data class Updated(val date: String) : Status
        data object OfflineError : Status
        data object VerifyError : Status
        data object ResetDone : Status
    }

    var status by mutableStateOf<Status>(Status.Idle)
        private set

    var activeManifest by mutableStateOf<DataPackManifest?>(null)
        private set

    var isUsingDownloadedOverlay by mutableStateOf(false)
        private set

    private var _autoCheckEnabled by mutableStateOf(prefs?.getBoolean(KEY_AUTO_CHECK, true) ?: true)
    val autoCheckEnabled: Boolean get() = _autoCheckEnabled

    private var pendingRemoteManifest: DataPackManifest? = null

    val isBusy: Boolean
        get() = status is Status.Checking || status is Status.Downloading

    val hasPendingUpdate: Boolean
        get() = status is Status.UpdateAvailable && pendingRemoteManifest != null

    fun setAutoCheck(enabled: Boolean) {
        _autoCheckEnabled = enabled
        prefs?.edit { putBoolean(KEY_AUTO_CHECK, enabled) }
    }

    suspend fun refreshLocalMetadata() {
        val (bundled, overlay) = withContext(Dispatchers.IO) {
            val b = readBundledManifest(assets)
            val dir = resolveActiveOverlayDir(assets, filesDir, b)
            val o = dir?.let { readManifestFile(File(it, "manifest.json")) }
            b to o
        }
        if (overlay != null) {
            activeManifest = overlay
            isUsingDownloadedOverlay = true
        } else {
            activeManifest = bundled
            isUsingDownloadedOverlay = false
        }
    }

    suspend fun maybeAutoCheckOnLaunch(locale: String) {
        refreshLocalMetadata()
        if (!autoCheckEnabled) return
        val lastCheck = prefs?.getLong(KEY_LAST_CHECK_MS, 0L) ?: 0L
        val now = System.currentTimeMillis()
        if (now - lastCheck < AUTO_CHECK_INTERVAL_MS) return
        prefs?.edit { putLong(KEY_LAST_CHECK_MS, now) }
        checkForUpdates(locale = locale, silentOfflineFailure = true)
    }

    suspend fun checkForUpdates(locale: String, silentOfflineFailure: Boolean = false) {
        if (isBusy) return
        if (!silentOfflineFailure) status = Status.Checking
        refreshLocalMetadata()

        val currentHash = activeManifest?.contentHash
        val currentGeneratedAt = activeManifest?.generatedAt

        val remoteResult = withContext(Dispatchers.IO) {
            runCatching { fetchRemoteManifest("$baseUrl$MANIFEST_ENDPOINT") }
        }

        remoteResult.fold(
            onSuccess = { remote ->
                prefs?.edit { putLong(KEY_LAST_CHECK_MS, System.currentTimeMillis()) }
                if (remote.version != SUPPORTED_SCHEMA_VERSION || remote.files.isEmpty()) {
                    if (!silentOfflineFailure) {
                        status = Status.UpToDate(formatDate(currentGeneratedAt, locale))
                    }
                    return
                }
                if (isNewer(remote, currentHash, currentGeneratedAt)) {
                    pendingRemoteManifest = remote
                    status = Status.UpdateAvailable(formatDate(remote.generatedAt, locale))
                } else {
                    pendingRemoteManifest = null
                    if (!silentOfflineFailure) {
                        status = Status.UpToDate(formatDate(remote.generatedAt, locale))
                    }
                }
            },
            onFailure = { err ->
                if (!silentOfflineFailure) {
                    status = if (err is VerificationException) Status.VerifyError else Status.OfflineError
                }
            },
        )
    }

    suspend fun downloadAndInstallUpdate(
        locale: String,
        onReload: suspend () -> Unit,
    ) {
        if (isBusy) return
        val target = pendingRemoteManifest ?: run {
            checkForUpdates(locale = locale, silentOfflineFailure = false)
            pendingRemoteManifest ?: return
        }
        if (target.files.isEmpty()) {
            status = Status.VerifyError
            return
        }

        status = Status.Downloading
        val installResult = withContext(Dispatchers.IO) {
            runCatching {
                stageVerifyAndActivate(
                    assets = assets,
                    filesDir = filesDir,
                    baseUrl = baseUrl,
                    manifest = target,
                )
            }
        }

        installResult.fold(
            onSuccess = {
                pendingRemoteManifest = null
                DataPack.invalidateCache()
                refreshLocalMetadata()
                onReload()
                status = Status.Updated(formatDate(target.generatedAt, locale))
            },
            onFailure = { err ->
                status = if (err is VerificationException) Status.VerifyError else Status.OfflineError
            },
        )
    }

    suspend fun resetToBundled(onReload: suspend () -> Unit) {
        if (isBusy) return
        withContext(Dispatchers.IO) {
            overlayRoot(filesDir).deleteRecursively()
        }
        pendingRemoteManifest = null
        DataPack.invalidateCache()
        refreshLocalMetadata()
        onReload()
        status = Status.ResetDone
    }

    fun formattedActiveDate(locale: String): String =
        formatDate(activeManifest?.generatedAt, locale)

    companion object {
        const val SUPPORTED_SCHEMA_VERSION = 2
        const val DEFAULT_BASE_URL = "https://psy.cards"
        const val MANIFEST_ENDPOINT = "/datapack/manifest.json"

        private const val KEY_AUTO_CHECK = "psy-auto-check-datapack"
        private const val KEY_LAST_CHECK_MS = "psy-last-datapack-check-ms"
        private const val AUTO_CHECK_INTERVAL_MS = 24L * 60L * 60L * 1000L

        private val json = Json { ignoreUnknownKeys = true }

        private class VerificationException(message: String) : Exception(message)

        fun overlayRoot(filesDir: File): File = File(filesDir, "datapack_overlay")

        /**
         * Returns `filesDir/datapack_overlay/current` only when its `manifest.json`
         * matches `SUPPORTED_SCHEMA_VERSION` and is newer than the APK's bundled DataPack.
         * Automatically cleans up stale overlays after an APK upgrade.
         */
        fun resolveActiveOverlayDir(
            assets: AssetManager,
            filesDir: File,
            bundledManifest: DataPackManifest? = null,
        ): File? {
            val currentDir = File(overlayRoot(filesDir), "current")
            val manifestFile = File(currentDir, "manifest.json")
            if (!manifestFile.isFile) return null
            val overlay = readManifestFile(manifestFile) ?: return null

            if (overlay.version != SUPPORTED_SCHEMA_VERSION) {
                currentDir.deleteRecursively()
                return null
            }

            val bundled = bundledManifest ?: readBundledManifest(assets)
            if (bundled != null) {
                if (!bundled.contentHash.isNullOrBlank() && bundled.contentHash == overlay.contentHash) {
                    currentDir.deleteRecursively()
                    return null
                }
                val bInst = parseInstant(bundled.generatedAt)
                val oInst = parseInstant(overlay.generatedAt)
                if (bInst != null && oInst != null && !oInst.isAfter(bInst)) {
                    currentDir.deleteRecursively()
                    return null
                }
            }
            return currentDir
        }

        fun readBundledManifest(assets: AssetManager): DataPackManifest? =
            runCatching {
                val raw = assets.open("datapack/manifest.json").bufferedReader().use { it.readText() }
                json.decodeFromString<DataPackManifest>(raw)
            }.getOrNull()

        fun readManifestFile(file: File): DataPackManifest? =
            runCatching {
                json.decodeFromString<DataPackManifest>(file.readText(Charsets.UTF_8))
            }.getOrNull()

        fun sha256Hex(bytes: ByteArray): String {
            val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
            val sb = StringBuilder(digest.size * 2)
            for (b in digest) {
                sb.append(String.format(Locale.ROOT, "%02x", b))
            }
            return sb.toString()
        }

        fun formatDate(iso: String?, locale: String): String {
            if (iso.isNullOrBlank()) return "—"
            val instant = parseInstant(iso) ?: return iso.take(10)
            return runCatching {
                DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
                    .withLocale(Locale.forLanguageTag(locale))
                    .withZone(ZoneId.systemDefault())
                    .format(instant)
            }.getOrElse { iso.take(10) }
        }

        private fun parseInstant(iso: String?): Instant? =
            if (iso.isNullOrBlank()) null else runCatching { Instant.parse(iso) }.getOrNull()

        internal fun isNewer(
            remote: DataPackManifest,
            currentHash: String?,
            currentDate: String?,
        ): Boolean {
            if (!remote.contentHash.isNullOrBlank() && remote.contentHash == currentHash) {
                return false
            }
            val rInst = parseInstant(remote.generatedAt)
            val cInst = parseInstant(currentDate)
            if (rInst != null && cInst != null) {
                return rInst.isAfter(cInst)
            }
            return !remote.contentHash.isNullOrBlank() && remote.contentHash != currentHash
        }

        private fun httpGetBytes(urlString: String): ByteArray {
            val conn = (URI.create(urlString).toURL().openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                useCaches = false
                instanceFollowRedirects = true
                connectTimeout = 12_000
                readTimeout = 25_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Cache-Control", "no-cache")
            }
            try {
                val code = conn.responseCode
                if (code != HttpURLConnection.HTTP_OK) {
                    throw IllegalStateException("HTTP $code for $urlString")
                }
                return conn.inputStream.use { it.readBytes() }
            } finally {
                conn.disconnect()
            }
        }

        private fun fetchRemoteManifest(urlString: String): DataPackManifest {
            val bytes = httpGetBytes(urlString)
            return runCatching {
                json.decodeFromString<DataPackManifest>(bytes.toString(Charsets.UTF_8))
            }.getOrElse {
                throw VerificationException("Malformed manifest JSON")
            }
        }

        private fun stageVerifyAndActivate(
            assets: AssetManager,
            filesDir: File,
            baseUrl: String,
            manifest: DataPackManifest,
        ) {
            val root = overlayRoot(filesDir)
            val stagingDir = File(root, "staging")
            val currentDir = File(root, "current")
            val stagingCanonical = stagingDir.canonicalFile

            stagingDir.deleteRecursively()
            stagingDir.mkdirs()

            try {
                for ((logicalPath, entry) in manifest.files) {
                    if (logicalPath.contains("..") || logicalPath.startsWith("/")) {
                        throw VerificationException("Unsafe path in manifest: $logicalPath")
                    }
                    val dest = File(stagingDir, logicalPath)
                    if (!dest.canonicalFile.path.startsWith(stagingCanonical.path + File.separator)) {
                        throw VerificationException("Path escaped staging directory: $logicalPath")
                    }
                    dest.parentFile?.mkdirs()

                    val reused = existingVerifiedBytes(
                        assets = assets,
                        currentOverlay = currentDir,
                        logicalPath = logicalPath,
                        expectedSha256 = entry.sha256,
                    )
                    if (reused != null) {
                        dest.writeBytes(reused)
                        continue
                    }

                    val resolvedUrl = if (entry.url.startsWith("http://") || entry.url.startsWith("https://")) {
                        entry.url
                    } else {
                        "${baseUrl.trimEnd('/')}/${entry.url.trimStart('/')}"
                    }
                    val downloaded = httpGetBytes(resolvedUrl)
                    val actualSha = sha256Hex(downloaded)
                    if (!actualSha.equals(entry.sha256, ignoreCase = true)) {
                        throw VerificationException("SHA-256 mismatch for $logicalPath")
                    }
                    dest.writeBytes(downloaded)
                }

                File(stagingDir, "manifest.json").writeText(
                    json.encodeToString(DataPackManifest.serializer(), manifest),
                    Charsets.UTF_8,
                )

                // Validate JSON decoding across every supported locale + local.json before activating!
                runCatching {
                    for (loc in manifest.locales.filter { it in SupportedLocales }) {
                        DataPack.validateDirectory(stagingDir, loc)
                    }
                    val localFile = File(stagingDir, "local.json")
                    if (localFile.isFile) {
                        LocalInfoStore.decode(localFile.readText(Charsets.UTF_8))
                    }
                }.onFailure {
                    throw VerificationException("Pack schema validation failed: ${it.message}")
                }

                // Atomic swap: staging -> current
                val backupDir = File(root, "previous")
                backupDir.deleteRecursively()
                if (currentDir.exists()) {
                    currentDir.renameTo(backupDir)
                }
                if (!stagingDir.renameTo(currentDir)) {
                    if (backupDir.exists() && !currentDir.exists()) {
                        backupDir.renameTo(currentDir)
                    }
                    throw VerificationException("Could not activate staged data pack")
                }
                backupDir.deleteRecursively()
            } catch (e: Throwable) {
                stagingDir.deleteRecursively()
                throw e
            }
        }

        private fun existingVerifiedBytes(
            assets: AssetManager,
            currentOverlay: File,
            logicalPath: String,
            expectedSha256: String,
        ): ByteArray? {
            val overlayCandidate = File(currentOverlay, logicalPath)
            if (overlayCandidate.isFile) {
                val bytes = runCatching { overlayCandidate.readBytes() }.getOrNull()
                if (bytes != null && sha256Hex(bytes).equals(expectedSha256, ignoreCase = true)) {
                    return bytes
                }
            }
            val bundledBytes = runCatching {
                assets.open("datapack/$logicalPath").use { it.readBytes() }
            }.getOrNull()
            if (bundledBytes != null && sha256Hex(bundledBytes).equals(expectedSha256, ignoreCase = true)) {
                return bundledBytes
            }
            return null
        }
    }
}
