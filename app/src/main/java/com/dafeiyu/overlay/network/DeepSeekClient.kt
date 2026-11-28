package com.dafeiyu.overlay.network

import com.dafeiyu.overlay.data.AppConfig
import com.dafeiyu.overlay.data.EnvCard
import com.dafeiyu.overlay.system.UiElementSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

sealed class ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>()
    data class Error(val message: String, val code: Int = -1) : ApiResult<Nothing>()
}

data class InputSolveResult(
    val finalText: String,
    val rawText: String,
    val substitutedCards: List<String>
)

data class AutoLoopTarget(
    val elementId: Int?,
    val x: Int,
    val y: Int
)

data class AutoLoopItem(
    val type: String, // "input" or "choice"
    val summary: String,
    val answerText: String,
    val targets: List<AutoLoopTarget>
) {
    val sortY: Int get() = targets.firstOrNull()?.y ?: 500
    val sortX: Int get() = targets.firstOrNull()?.x ?: 500
}

data class AutoLoopNextButton(
    val elementId: Int?,
    val x: Int,
    val y: Int,
    val label: String
)

data class AutoLoopAnalysis(
    val shouldContinue: Boolean,
    val stopReason: String,
    val pendingItems: List<AutoLoopItem>,
    val nextButton: AutoLoopNextButton?,
    val keyboardBlocking: Boolean = false,
    val needScrollDown: Boolean = false
)

data class ReleaseInfo(
    val tagName: String,
    val htmlUrl: String,
    val apkUrl: String?
)

data class AgentAction(
    val type: String, // tap, input, scroll_down, scroll_up, back, home, wait, shell, http_get, http_post, web_search
    val elementId: Int? = null,
    val x: Int = 500,
    val y: Int = 500,
    val text: String = "",
    val command: String = "",
    val url: String = "",
    val body: String = "",
    val query: String = "",
    val ms: Long = 1000L,
    val description: String = ""
)

data class AgentCommandResult(
    val status: String, // "continue", "completed", "impossible"
    val thought: String,
    val actions: List<AgentAction>,
    val replyText: String
)

data class SpatialTranslationBlock(
    val x1: Int,
    val y1: Int,
    val x2: Int,
    val y2: Int,
    val translated: String
)

object DeepSeekClient {

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private fun normalizedBaseUrl(raw: String): String {
        return raw.trim().trimEnd('/').ifEmpty { AppConfig.DEFAULT_BASE_URL }
    }

    suspend fun fetchModels(apiKey: String, baseUrl: String): ApiResult<List<String>> =
        withContext(Dispatchers.IO) {
            val cleanKey = apiKey.trim()
            if (cleanKey.isEmpty()) {
                return@withContext ApiResult.Error("尚未設定 DeepSeek API Key")
            }
            val url = "${normalizedBaseUrl(baseUrl)}/models"
            val request = Request.Builder()
                .url(url)
                .header("Authorization", "Bearer $cleanKey")
                .header("Accept", "application/json")
                .get()
                .build()

            try {
                client.newCall(request).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        return@withContext ApiResult.Error(
                            parseErrorMessage(body, resp.code),
                            resp.code
                        )
                    }
                    val root = JSONObject(body)
                    val data = root.optJSONArray("data") ?: JSONArray()
                    val ids = buildList {
                        for (i in 0 until data.length()) {
                            val obj = data.optJSONObject(i) ?: continue
                            val id = obj.optString("id").trim()
                            if (id.isNotEmpty()) add(id)
                        }
                    }.distinct()

                    if (ids.isEmpty()) {
                        ApiResult.Success(AppConfig.DEFAULT_PRESET_MODELS)
                    } else {
                        ApiResult.Success(ids)
                    }
                }
            } catch (e: Exception) {
                ApiResult.Error("連線失敗：${e.localizedMessage ?: e.javaClass.simpleName}")
            }
        }

    suspend fun solveInput(config: AppConfig, base64Jpeg: String, pinnedImages: List<String> = emptyList()): ApiResult<InputSolveResult> {
        val baseSystemPrompt = config.inputSystemPrompt.ifBlank { AppConfig.DEFAULT_INPUT_SYSTEM_PROMPT }
        val baseUserPrompt = "請觀察截圖中需要填寫的輸入框或題目，只輸出應該輸入的最終內容文字，不要任何解釋或額外符號。"

        val validCards = config.envCards.filter { it.name.isNotBlank() }
        val finalUserPrompt = baseUserPrompt + buildEnvCardsPromptSuffix(validCards)

        return when (val result = callVisionCompletion(config, baseSystemPrompt, finalUserPrompt, base64Jpeg, pinnedImages)) {
            is ApiResult.Success -> {
                val cleanedRaw = cleanInputAnswer(result.data)
                ApiResult.Success(resolveEnvCards(cleanedRaw, validCards))
            }
            is ApiResult.Error -> result
        }
    }

    private fun buildEnvCardsPromptSuffix(validCards: List<EnvCard>): String {
        if (validCards.isEmpty()) return ""
        val namesList = validCards.joinToString("、") { "[${it.name}]" }
        return "\n\n【本機資料卡片】可用卡片名稱：$namesList。" +
            "若輸入框需要填入上述個人資料，請直接在回覆中使用對應的 [卡片名字] 佔位符（例如 [${validCards.first().name}]），" +
            "系統會於本機自動將 [卡片名字] 替換為實際資料；切勿自行猜測或編造實際值。"
    }

    fun resolveEnvCards(rawText: String, cards: List<EnvCard>): InputSolveResult {
        if (cards.isEmpty()) {
            return InputSolveResult(finalText = rawText, rawText = rawText, substitutedCards = emptyList())
        }
        var replaced = rawText
        val used = mutableListOf<String>()
        cards.sortedByDescending { it.name.length }.forEach { card ->
            val asciiToken = "[${card.name}]"
            val fullWidthToken = "［${card.name}］"
            if (replaced.contains(asciiToken) || replaced.contains(fullWidthToken)) {
                replaced = replaced
                    .replace(asciiToken, card.value)
                    .replace(fullWidthToken, card.value)
                used.add(card.name)
            }
        }
        return InputSolveResult(
            finalText = replaced,
            rawText = rawText,
            substitutedCards = used
        )
    }

    /**
     * High-quality literary/natural webpage paragraph translator (destroys stiff machine translation).
     * Uses thinking: { type: "disabled" } for fast chunked translation with 1-to-1 paragraph alignment.
     */
    suspend fun translateWebParagraphs(
        config: AppConfig,
        paragraphs: List<String>,
        styleLabel: String,
        pageTitle: String
    ): ApiResult<List<String>> = withContext(Dispatchers.IO) {
        val cleanKey = config.apiKey.trim()
        if (cleanKey.isEmpty()) return@withContext ApiResult.Error("請先設定 DeepSeek API Key")

        val styleGuide = when (styleLabel) {
            "專業術語" -> "準確專業，保留關鍵英文技術名詞與專有名詞，行文嚴謹流暢。"
            "口語白話" -> "自然輕鬆、貼近香港與台灣日常閱讀語感，完全去除生硬翻譯腔。"
            else -> "地道自然的繁體中文，兼顧信、達、雅，徹底消除機械翻譯腔，保留原文語氣與重點。"
        }

        val systemPrompt = """
你是頂尖專業筆譯專家。請將使用者提供的網頁文章段落逐段翻譯為高品質繁體中文。
翻譯風格要求：$styleGuide
頁面標題上下文：$pageTitle
嚴格輸出格式：只輸出合法的 JSON 字串陣列，陣列長度必須與輸入段落數完全一致（共 ${paragraphs.size} 個元素），不要輸出 Markdown 圍欄或任何額外說明。
        """.trimIndent()

        val inputJson = JSONArray().apply { paragraphs.forEach { put(it) } }.toString()
        val userPrompt = "請逐段翻譯以下 JSON 陣列中的 ${paragraphs.size} 個段落：\n$inputJson"

        val url = "${normalizedBaseUrl(config.baseUrl)}/chat/completions"
        val modelId = config.modelId.trim().ifEmpty { AppConfig.DEFAULT_MODEL }

        val messages = JSONArray().apply {
            put(JSONObject().apply { put("role", "system"); put("content", systemPrompt) })
            put(JSONObject().apply { put("role", "user"); put("content", userPrompt) })
        }

        fun sendTextReq(includeThinking: Boolean): ApiResult<String> {
            val payload = JSONObject().apply {
                put("model", modelId)
                put("messages", messages)
                put("temperature", 0.3)
                put("max_tokens", maxOf(config.maxTokens, 3072))
                put("stream", false)
                if (includeThinking) {
                    put("thinking", JSONObject().apply { put("type", "disabled") })
                    put("reasoning_effort", "none")
                }
            }
            val request = Request.Builder()
                .url(url)
                .header("Authorization", "Bearer $cleanKey")
                .header("Content-Type", "application/json")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .build()
            return try {
                client.newCall(request).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        return ApiResult.Error(parseErrorMessage(body, resp.code), resp.code)
                    }
                    val root = JSONObject(body)
                    val msg = root.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")
                    val content = extractMessageContent(msg)
                    if (content.isEmpty()) ApiResult.Error("DeepSeek 回傳空白內容")
                    else ApiResult.Success(content)
                }
            } catch (e: Exception) {
                ApiResult.Error("翻譯請求失敗：${e.localizedMessage ?: e.javaClass.simpleName}")
            }
        }

        val first = sendTextReq(true)
        val rawRes = if (first is ApiResult.Error && first.code == 400) sendTextReq(false) else first

        when (rawRes) {
            is ApiResult.Success -> {
                var cleaned = rawRes.data.trim()
                if (cleaned.startsWith("```")) {
                    cleaned = cleaned.removePrefix("```")
                    val nl = cleaned.indexOf('\n')
                    if (nl >= 0) cleaned = cleaned.substring(nl + 1)
                    cleaned = cleaned.removeSuffix("```").trim()
                }
                val parsed = try {
                    val sIdx = cleaned.indexOf('[')
                    val eIdx = cleaned.lastIndexOf(']')
                    if (sIdx >= 0 && eIdx > sIdx) {
                        val arr = JSONArray(cleaned.substring(sIdx, eIdx + 1))
                        buildList {
                            for (i in 0 until arr.length()) add(arr.optString(i, "").trim())
                        }
                    } else {
                        listOf(cleaned)
                    }
                } catch (_: Throwable) {
                    listOf(cleaned)
                }
                ApiResult.Success(parsed)
            }
            is ApiResult.Error -> rawRes
        }
    }

    /**
     * Spatial AR Translation: identifies foreign-language text blocks on screen with
     * 0..1000 bounding boxes and translates each concisely into Traditional Chinese.
     */
    suspend fun solveSpatialTranslate(
        config: AppConfig,
        base64Jpeg: String
    ): ApiResult<List<SpatialTranslationBlock>> {
        val systemPrompt = """
你是原位空間 AR 螢幕翻譯引擎。請找出截圖中所有主要的外文文字區塊（如英文、日文、韓文等按鈕、標題、段落、漫畫氣泡），
將每塊精準簡潔地翻譯為繁體中文，並回傳其在截圖上的 0..1000 歸一化邊界框 [x1, y1, x2, y2]。
只輸出嚴格合法的 JSON 陣列（最多 16 筆），格式如下：
[
  { "x1": 80, "y1": 210, "x2": 920, "y2": 290, "text": "翻譯後的繁體中文" }
]
規則：
- 跳過原本就是中文、純數字或系統狀態列時間電量。
- 確保 x1 < x2 且 y1 < y2，範圍皆在 0..1000 內。
- 不要輸出 Markdown 圍欄或任何額外解釋。
        """.trimIndent()
        val userPrompt = "請定位並原位翻譯這張截圖中的外文文字區塊，只輸出 JSON 陣列。"
        return when (val res = callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg)) {
            is ApiResult.Success -> {
                val blocks = parseSpatialBlocks(res.data)
                if (blocks.isEmpty()) ApiResult.Error("未偵測到需要翻譯的外文區塊")
                else ApiResult.Success(blocks)
            }
            is ApiResult.Error -> res
        }
    }

    private fun parseSpatialBlocks(raw: String): List<SpatialTranslationBlock> {
        var cleaned = raw.trim()
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.removePrefix("```")
            val nl = cleaned.indexOf('\n')
            if (nl >= 0) cleaned = cleaned.substring(nl + 1)
            cleaned = cleaned.removeSuffix("```").trim()
        }
        return try {
            val start = cleaned.indexOf('[')
            val end = cleaned.lastIndexOf(']')
            if (start < 0 || end <= start) return emptyList()
            val arr = JSONArray(cleaned.substring(start, end + 1))
            buildList {
                for (i in 0 until arr.length().coerceAtMost(16)) {
                    val o = arr.optJSONObject(i) ?: continue
                    val x1 = o.optInt("x1", -1).coerceIn(0, 990)
                    val y1 = o.optInt("y1", -1).coerceIn(0, 990)
                    val x2 = o.optInt("x2", -1).coerceIn(x1 + 10, 1000)
                    val y2 = o.optInt("y2", -1).coerceIn(y1 + 10, 1000)
                    val text = o.optString("text", "").trim()
                    if (text.isNotEmpty() && o.optInt("x1", -1) >= 0) {
                        add(SpatialTranslationBlock(x1, y1, x2, y2, text))
                    }
                }
            }
        } catch (_: Throwable) {
            emptyList()
        }
    }

    /**
     * Multi-turn Visual Follow-Up Chat on the same captured screenshot/crop.
     */
    suspend fun solveVisualFollowUp(
        config: AppConfig,
        base64Jpeg: String,
        priorTurns: List<Pair<String, String>>,
        followUpQuestion: String
    ): ApiResult<String> {
        val systemPrompt =
            "你是精煉高效的螢幕視覺對話助手。請結合截圖與先前的對話內容，" +
                "以繁體中文直接、清晰地回答使用者的新追問，保持簡潔重點明確。"
        val historyContext = buildString {
            if (priorTurns.isNotEmpty()) {
                append("【先前針對此畫面的問答紀錄】\n")
                priorTurns.takeLast(4).forEach { (q, a) ->
                    append("問：$q\n答：$a\n")
                }
                append("\n")
            }
            append("【使用者新追問】\n")
            append(followUpQuestion)
        }
        return callVisionCompletion(config, systemPrompt, historyContext, base64Jpeg)
    }

    suspend fun solveTranslate(config: AppConfig, base64Jpeg: String): ApiResult<String> {
        val systemPrompt =
            "你是精準的螢幕即時翻譯助手。請辨識圖片中的所有主要文字並自然流暢地翻譯為繁體中文，" +
                "保持原意與簡潔排版，不要輸出多餘解說。"
        val userPrompt = "請將圖片中的文字內容翻譯成繁體中文。"
        return callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg)
    }

    suspend fun solveQuickAsk(config: AppConfig, base64Jpeg: String, pinnedImages: List<String> = emptyList()): ApiResult<String> {
        val systemPrompt =
            "你是精煉高效的螢幕視覺助手。請根據截圖中的題目、文章、報錯或內容，" +
                "以繁體中文直接給出最核心的解答、重點摘要或翻譯。" +
                "請保持簡潔清晰（約 2 至 6 行），避免冗長廢話。"
        val userPrompt = "請快速解析這張截圖的核心內容或直接給出解答。"
        return callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg, pinnedImages)
    }

    suspend fun checkLatestRelease(): ApiResult<ReleaseInfo> = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("https://api.github.com/repos/wusui1325-dotcom/dafeiyu-overlay/releases/latest")
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "DaFeiYuOverlay-Android")
            .get()
            .build()
        try {
            client.newCall(request).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@withContext ApiResult.Error("檢查更新失敗 (HTTP ${resp.code})", resp.code)
                }
                val root = JSONObject(body)
                val tag = root.optString("tag_name").trim()
                val htmlUrl = root.optString("html_url").trim()
                val assets = root.optJSONArray("assets")
                var apkUrl: String? = null
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val a = assets.optJSONObject(i) ?: continue
                        val name = a.optString("name")
                        if (name.endsWith(".apk", ignoreCase = true)) {
                            apkUrl = a.optString("browser_download_url").trim().ifEmpty { null }
                            break
                        }
                    }
                }
                if (tag.isEmpty()) {
                    ApiResult.Error("尚未找到正式發佈版本")
                } else {
                    ApiResult.Success(ReleaseInfo(tagName = tag, htmlUrl = htmlUrl, apkUrl = apkUrl))
                }
            }
        } catch (e: Exception) {
            ApiResult.Error("檢查更新連線失敗：${e.localizedMessage ?: e.javaClass.simpleName}")
        }
    }

    suspend fun solveChoice(
        config: AppConfig,
        base64Jpeg: String,
        optionCount: Int,
        pinnedImages: List<String> = emptyList()
    ): ApiResult<List<Int>> {
        val template = config.choiceSystemPrompt.ifBlank { AppConfig.DEFAULT_CHOICE_SYSTEM_PROMPT }
        val systemPrompt = template.replace("{COUNT}", optionCount.toString())
        val userPrompt =
            "畫面上共有 $optionCount 個選項，請依「從上往下、從左往右」順序編號 1 至 $optionCount。" +
                "請判斷單選或多選正確答案，只輸出數字編號（多選以英文逗號分隔，例如 1,3）。"
        return when (val result = callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg, pinnedImages)) {
            is ApiResult.Success -> {
                val parsed = parseChoiceIndices(result.data, optionCount)
                if (parsed.isEmpty()) {
                    ApiResult.Error("模型回傳無法解析為選項編號：「${result.data.take(60)}」")
                } else {
                    ApiResult.Success(parsed)
                }
            }
            is ApiResult.Error -> result
        }
    }

    /**
     * Persistent Autonomous Agent (自主代理):
     * Multi-turn ReAct engine with Android GUI control, Linux Shell environment,
     * and live internet access (web_search, http_get, http_post).
     * Never gives up easily; keeps iterating until status == "completed" or "impossible".
     */
    suspend fun stepAutonomousAgent(
        config: AppConfig,
        base64Jpeg: String,
        elements: List<UiElementSnapshot>,
        goal: String,
        turnNumber: Int,
        maxTurns: Int,
        stepHistory: List<String>,
        shizukuReady: Boolean,
        pinnedImages: List<String> = emptyList()
    ): ApiResult<AgentCommandResult> {
        val validCards = config.envCards.filter { it.name.isNotBlank() }
        val elementsText = if (elements.isNotEmpty()) {
            buildString {
                append("\n【目前畫面無障礙互動元件（0..1000 歸一化座標）】\n")
                elements.forEach { el ->
                    val chk = if (el.isChecked) " [已選]" else ""
                    append("#${el.id} (${el.kind})$chk \"${el.label}\" center=(${el.normX},${el.normY})\n")
                }
            }
        } else {
            "\n【無障礙元件清單為空，請直接以截圖 0..1000 座標或 Linux／聯網工具完成任務】\n"
        }

        val historyText = if (stepHistory.isNotEmpty()) {
            "\n【已執行步驟與工具回傳紀錄（最新在後）】\n" +
                stepHistory.takeLast(12).joinToString("\n") + "\n"
        } else {
            ""
        }

        val shellPrivilege = if (shizukuReady) "已授權 Shizuku（具備完整 ADB Shell 權限）" else "本機 Android /system/bin/sh 沙盒工作目錄"

        val systemPrompt = """
你是「大肥魚・自主代理（Autonomous Agent）」，具備強大韌性與多工具能力的 Android 自主執行引擎。

核心原則（必須嚴格遵守）：
1. 不要輕易放棄！如果某次點擊沒反應、找不到目標、頁面需要捲動、資料不足或指令報錯，請主動切換策略繼續嘗試（例如：滑動畫面、按返回鍵、改用精準視覺座標、呼叫 Linux shell、或直接聯網搜尋與請求 API）。
2. 你會持續一輪一輪執行，直到：
   - 目標已經明確達成 → 設 "status": "completed"，並在 "reply_text" 總結成果或給出完整答案。
   - 已嘗試多種不同路徑仍確認客觀上完全無法達成 → 設 "status": "impossible"，並在 "reply_text" 說明已嘗試的方法與阻礙原因。
   - 只要還在推進中 → 設 "status": "continue"，並在 "actions" 給出接下來要執行的 1～5 個動作。

你擁有的全部工具（放在 actions 陣列中）：
- 螢幕操作：
  * { "type": "tap", "element_id": 12, "x": 500, "y": 400, "description": "點擊..." }
  * { "type": "input", "element_id": 5, "x": 500, "y": 300, "text": "輸入內容（可用 [卡片名字]）", "description": "輸入..." }
  * { "type": "scroll_down", "description": "向下滑動" }
  * { "type": "scroll_up", "description": "向上滑動" }
  * { "type": "back", "description": "系統返回鍵" }
  * { "type": "home", "description": "回到桌面" }
  * { "type": "wait", "ms": 1500, "description": "等待載入" }
- Linux 命令環境（$shellPrivilege，檔案會保留於工作目錄）：
  * { "type": "shell", "command": "ls -la && uname -a", "description": "執行 Linux 指令" }
- 聯網能力（無需透過 shell，直接高速聯網）：
  * { "type": "web_search", "query": "搜尋關鍵字", "description": "聯網搜尋" }
  * { "type": "http_get", "url": "https://...", "description": "抓取網頁或 API" }
  * { "type": "http_post", "url": "https://...", "body": "{...}", "description": "送出 POST 請求" }

嚴格輸出格式：只輸出單一合法 JSON 物件（不要 Markdown 圍欄或額外文字）：
{
  "status": "continue | completed | impossible",
  "thought": "本輪簡短決策說明（15字內，將顯示於頂部狀態條）",
  "actions": [],
  "reply_text": "僅於 completed 或 impossible 時填寫給使用者的最終回覆；continue 時留空"
}
        """.trimIndent()

        val userPrompt = "【使用者最終目標】$goal\n" +
            "【目前進度】第 $turnNumber / $maxTurns 輪。" +
            elementsText +
            historyText +
            buildEnvCardsPromptSuffix(validCards)

        return when (val res = callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg, pinnedImages)) {
            is ApiResult.Success -> parseAgentCommandJson(res.data)
            is ApiResult.Error -> res
        }
    }

    private fun parseAgentCommandJson(raw: String): ApiResult<AgentCommandResult> {
        return try {
            var cleaned = raw.trim()
            if (cleaned.startsWith("```")) {
                cleaned = cleaned.removePrefix("```")
                val nl = cleaned.indexOf('\n')
                if (nl >= 0) cleaned = cleaned.substring(nl + 1)
                cleaned = cleaned.removeSuffix("```").trim()
            }
            val startIdx = cleaned.indexOf('{')
            val endIdx = cleaned.lastIndexOf('}')
            if (startIdx < 0 || endIdx <= startIdx) {
                return ApiResult.Success(
                    AgentCommandResult(
                        status = "completed",
                        thought = "已完成",
                        actions = emptyList(),
                        replyText = cleaned
                    )
                )
            }
            val root = JSONObject(cleaned.substring(startIdx, endIdx + 1))
            val rawStatus = root.optString("status", "").trim().lowercase()
            val thought = root.optString("thought", "").trim()
            val reply = if (root.isNull("reply_text")) "" else root.optString("reply_text", "").trim()

            val allowedTypes = setOf(
                "tap", "input", "scroll_down", "scroll_up", "back", "home", "wait",
                "shell", "http_get", "http_post", "web_search"
            )
            val arr = root.optJSONArray("actions") ?: JSONArray()
            val actions = buildList {
                for (i in 0 until arr.length().coerceAtMost(6)) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val type = obj.optString("type", "").trim().lowercase()
                    if (type !in allowedTypes) continue
                    val elId = if (obj.isNull("element_id")) null else obj.optInt("element_id", -1).takeIf { it > 0 }
                    val x = obj.optInt("x", 500).coerceIn(0, 1000)
                    val y = obj.optInt("y", 500).coerceIn(0, 1000)
                    val text = if (obj.isNull("text")) "" else obj.optString("text", "").trim()
                    val command = if (obj.isNull("command")) "" else obj.optString("command", "").trim()
                    val url = if (obj.isNull("url")) "" else obj.optString("url", "").trim()
                    val body = if (obj.isNull("body")) "" else obj.optString("body", "")
                    val query = if (obj.isNull("query")) "" else obj.optString("query", "").trim()
                    val ms = obj.optLong("ms", 1000L).coerceIn(200L, 8000L)
                    val desc = obj.optString("description", type).trim().ifEmpty { type }
                    add(
                        AgentAction(
                            type = type,
                            elementId = elId,
                            x = x,
                            y = y,
                            text = text,
                            command = command,
                            url = url,
                            body = body,
                            query = query,
                            ms = ms,
                            description = desc
                        )
                    )
                }
            }

            val status = when (rawStatus) {
                "completed", "impossible", "continue" -> rawStatus
                else -> if (actions.isNotEmpty()) "continue" else "completed"
            }

            ApiResult.Success(
                AgentCommandResult(
                    status = status,
                    thought = thought,
                    actions = actions,
                    replyText = reply
                )
            )
        } catch (e: Exception) {
            ApiResult.Error("解析自主代理回應失敗：${e.localizedMessage ?: e.javaClass.simpleName}")
        }
    }

    /**
     * Smart Contextual Reply: reads current chat/email screenshot and generates 3 tailored replies
     * in the chosen tone.
     */
    suspend fun solveSmartReply(
        config: AppConfig,
        base64Jpeg: String,
        tone: String,
        pinnedImages: List<String> = emptyList()
    ): ApiResult<List<String>> {
        val systemPrompt = """
你是頂尖的高情商通訊回覆助手。請閱讀截圖中的聊天對話、留言或電郵上下文，
依照指定語氣生成 3 個不同角度、可直接發送的自然回覆選項（配合截圖語言，預設繁體中文）。
只輸出嚴格合法的 JSON 陣列（3 個字串），例如：["回覆一", "回覆二", "回覆三"]，不要任何解釋或 Markdown。
        """.trimIndent()
        val userPrompt = "請以「$tone」的語氣，針對畫面中的最新訊息生成 3 個可直接發送的回覆。"
        return when (val res = callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg, pinnedImages)) {
            is ApiResult.Success -> {
                val list = parseReplyList(res.data)
                if (list.isEmpty()) ApiResult.Error("無法解析回覆選項")
                else ApiResult.Success(list)
            }
            is ApiResult.Error -> res
        }
    }

    private fun parseReplyList(raw: String): List<String> {
        var cleaned = raw.trim()
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.removePrefix("```")
            val nl = cleaned.indexOf('\n')
            if (nl >= 0) cleaned = cleaned.substring(nl + 1)
            cleaned = cleaned.removeSuffix("```").trim()
        }
        return try {
            val s = cleaned.indexOf('[')
            val e = cleaned.lastIndexOf(']')
            if (s >= 0 && e > s) {
                val arr = JSONArray(cleaned.substring(s, e + 1))
                buildList {
                    for (i in 0 until arr.length()) {
                        val item = arr.optString(i).trim()
                        if (item.isNotEmpty()) add(item)
                    }
                }.take(3)
            } else {
                cleaned.lines().map { it.trim().removePrefix("-").removePrefix("•").trim() }
                    .filter { it.isNotEmpty() }.take(3)
            }
        } catch (_: Throwable) {
            cleaned.lines().map { it.trim() }.filter { it.isNotEmpty() }.take(3)
        }
    }

    /**
     * Experimental Full Auto-Loop analyzer.
     * Uses normalized 0..1000 coordinates + optional live Accessibility UI element IDs
     * so taps are pixel-accurate across all screen sizes, DPIs, notches, and aspect ratios.
     */
    suspend fun analyzeAutoLoopPage(
        config: AppConfig,
        base64Jpeg: String,
        elements: List<UiElementSnapshot>,
        completedInRound: List<String>,
        roundNumber: Int,
        pinnedImages: List<String> = emptyList(),
        stepHistory: List<String> = emptyList()
    ): ApiResult<AutoLoopAnalysis> {
        val validCards = config.envCards.filter { it.name.isNotBlank() }

        val elementsText = if (elements.isNotEmpty()) {
            buildString {
                append("\n【無障礙偵測到的互動元件清單（座標為 0..1000 歸一化值，優先回傳對應 element_id）】\n")
                elements.forEach { el ->
                    val checkedTag = if (el.isChecked) " [已選]" else ""
                    append("#${el.id} (${el.kind})$checkedTag \"${el.label}\" center=(${el.normX},${el.normY}) box=[${el.normLeft},${el.normTop},${el.normRight},${el.normBottom}]\n")
                }
            }
        } else {
            "\n【無障礙元件清單為空，請完全依截圖視覺位置提供精準 0..1000 歸一化座標】\n"
        }

        val stepHistoryText = if (stepHistory.isNotEmpty()) {
            "\n【近期已執行步驟（依時間順序，最後一筆剛執行完）】\n" +
                stepHistory.joinToString("\n") { "- $it" } +
                "\n（請對照最後一步的意圖與目前畫面：若畫面因上一步而出現選單／彈窗，請依其意圖繼續完成，切勿判定結束或返回。）\n"
        } else {
            ""
        }

        val completedText = if (completedInRound.isNotEmpty()) {
            "\n【本輪此頁剛完成項目（勿重複列入 pending_items）】\n" +
                completedInRound.joinToString("\n") { "- $it" } + "\n"
        } else {
            ""
        }

        val systemPrompt = """
你是 Android 逐步答題／表單全自動迴圈視覺分析引擎。請仔細觀察截圖與互動元件清單，只輸出嚴格合法的單一 JSON 物件，不要任何 Markdown 圍欄或額外文字。

座標規範（極重要）：
- 所有 x、y 座標皆為 0 到 1000 的整數歸一化座標，(0,0) 為截圖左上角，(1000,1000) 為截圖右下角。
- 若目標對應到上方「互動元件清單」中的某元件，請務必填寫該元件的 "element_id"（整數）並填入其中心 (x, y)；若無對應元件則 element_id 填 null 並精準估算可點擊區域的視覺中心 (x, y)。

JSON 格式：
{
  "should_continue": true,
  "stop_reason": "",
  "keyboard_blocking": false,
  "need_scroll_down": false,
  "pending_items": [
    {
      "type": "input 或 choice",
      "summary": "簡短描述此題或欄位",
      "answer_text": "若為 input 填應輸入文字（可用 [卡片名字]）；若為 choice 填你判斷的答案文字（便於跨步驟記憶），無法判斷可留空",
      "targets": [
        { "element_id": 12, "x": 500, "y": 420 }
      ]
    }
  ],
  "next_button": { "element_id": 25, "x": 500, "y": 910, "label": "下一題/繼續/提交" }
}

規則：
1. 若畫面已到達完成頁、結算頁、感謝頁或已無任何待填項目也無下一頁／繼續按鈕，設 "should_continue": false 並在 stop_reason 說明原因。
2. pending_items 僅列出「目前頁面上尚未完成」的題目／輸入欄／選項組，並嚴格按「從上往下、從左往右」排序；已填妥或已勾選的項目不要列入。
3. choice 類型的 targets 填入正確答案對應的所有選項位置（單選 1 個，多選可多個）。
4. input 類型的 targets 填入該輸入框的可點擊位置（1 個）。
5. next_button 填入畫面中「下一題 / 下一頁 / 繼續 / 確定 / 提交」按鈕位置；若無則填 null。
6. 若畫面下方有系統軟鍵盤遮擋（可能擋住「繼續／下一題」按鈕或下方欄位），請設 "keyboard_blocking": true 且保持 "should_continue": true，切勿因鍵盤遮擋而誤判結束。
7. 若頁面為長表單、本畫面找不到「下一題／提交」按鈕且下方似乎仍有未顯示內容，請設 "need_scroll_down": true。
8.【彈出選單／彈窗處理（極重要）】若截圖顯示彈出式選單、下拉清單、底部彈窗或對話框（通常是上一步點擊所開啟）：
   - 它是目前任務流程的一部分："should_continue" 必須保持 true，絕對不可因選單出現而判定結束，也絕對不可提議返回上一頁或關閉選單。
   - 請對照「近期已執行步驟」中最後一步的意圖，把選單中「應選的選項」列為 pending_items 最前面的一個 choice 項目（targets 指向選單內該選項的位置）。
   - 若選單帶有「確定／完成」按鈕，將其填為 next_button。
   - 選單背後被遮住的頁面項目仍算未完成，繼續保留在 pending_items 中。
9. 對需要先點開才看得到選項的下拉欄位：第一次只回傳該欄位本身作為單一 target 的 choice 項目；待下一步截圖看到選單後，再依規則 8 回傳應選選項。
        """.trimIndent()

        val userPrompt = "目前為第 $roundNumber 輪迴圈。請分析此頁面並回傳 JSON。" +
            elementsText +
            stepHistoryText +
            completedText +
            buildEnvCardsPromptSuffix(validCards)

        return when (val result = callVisionCompletion(config, systemPrompt, userPrompt, base64Jpeg, pinnedImages)) {
            is ApiResult.Success -> parseAutoLoopJson(result.data)
            is ApiResult.Error -> result
        }
    }

    private fun parseAutoLoopJson(raw: String): ApiResult<AutoLoopAnalysis> {
        return try {
            var cleaned = raw.trim()
            if (cleaned.startsWith("```")) {
                cleaned = cleaned.removePrefix("```")
                val nl = cleaned.indexOf('\n')
                if (nl >= 0) cleaned = cleaned.substring(nl + 1)
                cleaned = cleaned.removeSuffix("```").trim()
            }
            val startIdx = cleaned.indexOf('{')
            val endIdx = cleaned.lastIndexOf('}')
            if (startIdx < 0 || endIdx <= startIdx) {
                return ApiResult.Error("迴圈分析回傳非 JSON：「${cleaned.take(60)}」")
            }
            val root = JSONObject(cleaned.substring(startIdx, endIdx + 1))
            val shouldContinue = root.optBoolean("should_continue", true)
            val stopReason = root.optString("stop_reason", "").trim()

            val itemsArr = root.optJSONArray("pending_items") ?: JSONArray()
            val items = buildList {
                for (i in 0 until itemsArr.length()) {
                    val obj = itemsArr.optJSONObject(i) ?: continue
                    val type = obj.optString("type", "").trim().lowercase()
                    if (type != "input" && type != "choice") continue
                    val summary = obj.optString("summary", "").trim().ifEmpty { "未命名項目 #${i + 1}" }
                    val answerText = if (obj.isNull("answer_text")) "" else obj.optString("answer_text", "").trim()

                    val targetsArr = obj.optJSONArray("targets") ?: JSONArray()
                    val targets = buildList {
                        for (j in 0 until targetsArr.length()) {
                            val t = targetsArr.optJSONObject(j) ?: continue
                            val elId = if (t.isNull("element_id")) null else t.optInt("element_id", -1).takeIf { it > 0 }
                            val x = t.optInt("x", -1)
                            val y = t.optInt("y", -1)
                            if (elId != null || (x in 0..1000 && y in 0..1000)) {
                                add(
                                    AutoLoopTarget(
                                        elementId = elId,
                                        x = x.coerceIn(0, 1000),
                                        y = y.coerceIn(0, 1000)
                                    )
                                )
                            }
                        }
                    }
                    if (targets.isNotEmpty()) {
                        add(AutoLoopItem(type = type, summary = summary, answerText = answerText, targets = targets))
                    }
                }
            }.sortedWith(
                // Enforce top-to-bottom (row bucket 35/1000 = 3.5%), left-to-right ordering
                compareBy<AutoLoopItem> { it.sortY / 35 }.thenBy { it.sortX }
            )

            val nextObj = if (root.isNull("next_button")) null else root.optJSONObject("next_button")
            val nextButton = if (nextObj != null) {
                val elId = if (nextObj.isNull("element_id")) null else nextObj.optInt("element_id", -1).takeIf { it > 0 }
                val x = nextObj.optInt("x", -1)
                val y = nextObj.optInt("y", -1)
                val label = nextObj.optString("label", "下一題").trim().ifEmpty { "下一題" }
                if (elId != null || (x in 0..1000 && y in 0..1000)) {
                    AutoLoopNextButton(
                        elementId = elId,
                        x = x.coerceIn(0, 1000),
                        y = y.coerceIn(0, 1000),
                        label = label
                    )
                } else null
            } else null

            ApiResult.Success(
                AutoLoopAnalysis(
                    shouldContinue = shouldContinue,
                    stopReason = stopReason,
                    pendingItems = items,
                    nextButton = nextButton,
                    keyboardBlocking = root.optBoolean("keyboard_blocking", false),
                    needScrollDown = root.optBoolean("need_scroll_down", false)
                )
            )
        } catch (e: Exception) {
            ApiResult.Error("解析迴圈 JSON 失敗：${e.localizedMessage ?: e.javaClass.simpleName}")
        }
    }

    private suspend fun callVisionCompletion(
        config: AppConfig,
        systemPrompt: String,
        userPrompt: String,
        base64Jpeg: String,
        pinnedImages: List<String> = emptyList()
    ): ApiResult<String> = withContext(Dispatchers.IO) {
        val cleanKey = config.apiKey.trim()
        if (cleanKey.isEmpty()) {
            return@withContext ApiResult.Error("請先設定 DeepSeek API Key")
        }

        val url = "${normalizedBaseUrl(config.baseUrl)}/chat/completions"
        val modelId = config.modelId.trim().ifEmpty { AppConfig.DEFAULT_MODEL }
        val initialMaxTokens = maxOf(config.maxTokens, 1024)

        // Official DeepSeek API contract:
        // "thinking": { "type": "disabled" } explicitly disables deep thinking mode
        // and takes precedence over reasoning_effort across ALL effort tiers.
        val firstAttempt = executeVisionRequest(
            url = url,
            apiKey = cleanKey,
            modelId = modelId,
            systemPrompt = systemPrompt,
            userPrompt = userPrompt,
            base64Jpeg = base64Jpeg,
            pinnedImages = pinnedImages,
            temperature = config.temperature.toDouble(),
            maxTokens = initialMaxTokens,
            reasoningEffort = config.reasoningEffort.apiValue,
            disableThinking = true
        )

        when (firstAttempt) {
            is AttemptOutcome.Success -> ApiResult.Success(firstAttempt.content)

            is AttemptOutcome.UnsupportedThinkingParam -> {
                when (
                    val retry = executeVisionRequest(
                        url = url,
                        apiKey = cleanKey,
                        modelId = modelId,
                        systemPrompt = systemPrompt,
                        userPrompt = userPrompt,
                        base64Jpeg = base64Jpeg,
                        pinnedImages = pinnedImages,
                        temperature = config.temperature.toDouble(),
                        maxTokens = maxOf(initialMaxTokens, 2048),
                        reasoningEffort = null,
                        disableThinking = false
                    )
                ) {
                    is AttemptOutcome.Success -> ApiResult.Success(retry.content)
                    is AttemptOutcome.EmptyContent -> ApiResult.Error(formatEmptyError(retry.finishReason))
                    is AttemptOutcome.HttpError -> ApiResult.Error(retry.message, retry.code)
                    is AttemptOutcome.UnsupportedThinkingParam -> ApiResult.Error(retry.message, retry.code)
                    is AttemptOutcome.NetworkError -> ApiResult.Error(retry.message)
                }
            }

            is AttemptOutcome.EmptyContent -> {
                val retry = executeVisionRequest(
                    url = url,
                    apiKey = cleanKey,
                    modelId = modelId,
                    systemPrompt = systemPrompt,
                    userPrompt = "$userPrompt\n請務必直接給出最終答案，不要留空。",
                    base64Jpeg = base64Jpeg,
                    pinnedImages = pinnedImages,
                    temperature = config.temperature.toDouble().coerceAtMost(0.3),
                    maxTokens = maxOf(config.maxTokens, 2048),
                    reasoningEffort = "none",
                    disableThinking = true
                )
                when (retry) {
                    is AttemptOutcome.Success -> ApiResult.Success(retry.content)
                    is AttemptOutcome.EmptyContent -> ApiResult.Error(formatEmptyError(retry.finishReason))
                    is AttemptOutcome.HttpError -> ApiResult.Error(retry.message, retry.code)
                    is AttemptOutcome.UnsupportedThinkingParam -> ApiResult.Error(retry.message, retry.code)
                    is AttemptOutcome.NetworkError -> ApiResult.Error(retry.message)
                }
            }

            is AttemptOutcome.HttpError -> ApiResult.Error(firstAttempt.message, firstAttempt.code)
            is AttemptOutcome.NetworkError -> ApiResult.Error(firstAttempt.message)
        }
    }

    private sealed class AttemptOutcome {
        data class Success(val content: String) : AttemptOutcome()
        data class EmptyContent(val finishReason: String) : AttemptOutcome()
        data class UnsupportedThinkingParam(val message: String, val code: Int) : AttemptOutcome()
        data class HttpError(val message: String, val code: Int) : AttemptOutcome()
        data class NetworkError(val message: String) : AttemptOutcome()
    }

    private fun executeVisionRequest(
        url: String,
        apiKey: String,
        modelId: String,
        systemPrompt: String,
        userPrompt: String,
        base64Jpeg: String,
        pinnedImages: List<String>,
        temperature: Double,
        maxTokens: Int,
        reasoningEffort: String?,
        disableThinking: Boolean
    ): AttemptOutcome {
        val userContent = JSONArray().apply {
            pinnedImages.forEach { pinnedB64 ->
                put(
                    JSONObject().apply {
                        put("type", "image_url")
                        put(
                            "image_url",
                            JSONObject().apply {
                                put("url", "data:image/jpeg;base64,$pinnedB64")
                            }
                        )
                    }
                )
            }
            put(
                JSONObject().apply {
                    put("type", "image_url")
                    put(
                        "image_url",
                        JSONObject().apply {
                            put("url", "data:image/jpeg;base64,$base64Jpeg")
                        }
                    )
                }
            )
            val pinNote = if (pinnedImages.isNotEmpty()) {
                "【跨頁參考記憶】前面 ${pinnedImages.size} 張圖片為使用者釘選的參考頁面，最後一張為目前操作畫面，請結合參考頁資訊作答。\n\n"
            } else ""
            put(
                JSONObject().apply {
                    put("type", "text")
                    put("text", pinNote + userPrompt)
                }
            )
        }

        val messages = JSONArray().apply {
            put(
                JSONObject().apply {
                    put("role", "system")
                    put("content", systemPrompt)
                }
            )
            put(
                JSONObject().apply {
                    put("role", "user")
                    put("content", userContent)
                }
            )
        }

        val payload = JSONObject().apply {
            put("model", modelId)
            put("messages", messages)
            put("temperature", temperature)
            put("max_tokens", maxTokens)
            put("stream", false)
            if (disableThinking) {
                put("thinking", JSONObject().apply { put("type", "disabled") })
            }
            if (reasoningEffort != null) {
                put("reasoning_effort", reasoningEffort)
            }
        }

        val request = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer $apiKey")
            .header("Content-Type", "application/json")
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        return try {
            client.newCall(request).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    val errMsg = parseErrorMessage(body, resp.code)
                    if (resp.code == 400 &&
                        (disableThinking || reasoningEffort != null) &&
                        (body.contains("thinking", ignoreCase = true) ||
                            body.contains("reasoning_effort", ignoreCase = true))
                    ) {
                        return AttemptOutcome.UnsupportedThinkingParam(errMsg, resp.code)
                    }
                    return AttemptOutcome.HttpError(errMsg, resp.code)
                }

                val root = JSONObject(body)
                val first = root.optJSONArray("choices")?.optJSONObject(0)
                val finishReason = first?.optString("finish_reason").orEmpty()
                val message = first?.optJSONObject("message")
                val content = extractMessageContent(message)

                if (content.isNotEmpty()) {
                    AttemptOutcome.Success(content)
                } else {
                    AttemptOutcome.EmptyContent(finishReason)
                }
            }
        } catch (e: Exception) {
            AttemptOutcome.NetworkError("API 請求錯誤：${e.localizedMessage ?: e.javaClass.simpleName}")
        }
    }

    private fun extractMessageContent(message: JSONObject?): String {
        if (message == null || message.isNull("content")) return ""
        val raw = message.opt("content") ?: return ""
        return when (raw) {
            is String -> raw.trim()
            is JSONArray -> {
                buildString {
                    for (i in 0 until raw.length()) {
                        val part = raw.optJSONObject(i) ?: continue
                        if (!part.isNull("text")) {
                            val text = part.optString("text", "")
                            if (text.isNotBlank()) {
                                if (isNotEmpty()) append('\n')
                                append(text.trim())
                            }
                        }
                    }
                }.trim()
            }
            else -> ""
        }
    }

    private fun formatEmptyError(finishReason: String): String {
        return if (finishReason.isNotBlank()) {
            "DeepSeek 回傳空白內容 (finish_reason=$finishReason)"
        } else {
            "DeepSeek 回傳空白內容"
        }
    }

    private fun parseErrorMessage(body: String, code: Int): String {
        return try {
            val obj = JSONObject(body)
            val err = obj.optJSONObject("error")
            val msg = err?.optString("message").orEmpty().ifBlank { obj.optString("message") }
            if (msg.isNotBlank()) "HTTP $code：$msg" else "HTTP $code 請求失敗"
        } catch (_: Throwable) {
            "HTTP $code 請求失敗"
        }
    }

    private fun cleanInputAnswer(raw: String): String {
        var text = raw.trim()
        if (text.startsWith("```")) {
            text = text.removePrefix("```")
            val firstNewline = text.indexOf('\n')
            if (firstNewline >= 0) {
                text = text.substring(firstNewline + 1)
            }
            text = text.removeSuffix("```").trim()
        }
        if ((text.startsWith("\"") && text.endsWith("\"")) ||
            (text.startsWith("「") && text.endsWith("」"))
        ) {
            text = text.substring(1, text.length - 1).trim()
        }
        return text
    }

    fun parseChoiceIndices(raw: String, optionCount: Int): List<Int> {
        val cleaned = raw.trim()
        val numbers = Regex("\\d+")
            .findAll(cleaned)
            .mapNotNull { it.value.toIntOrNull() }
            .filter { it in 1..optionCount }
            .distinct()
            .toList()
        if (numbers.isNotEmpty()) return numbers

        val letters = Regex("[A-Ja-j]")
            .findAll(cleaned)
            .map { it.value.uppercase()[0] - 'A' + 1 }
            .filter { it in 1..optionCount }
            .distinct()
            .toList()
        return letters
    }
}
