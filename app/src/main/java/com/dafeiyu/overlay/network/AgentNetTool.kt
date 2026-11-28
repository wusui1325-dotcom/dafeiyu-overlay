package com.dafeiyu.overlay.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object AgentNetTool {

    private const val MAX_BODY_CHARS = 3800

    private val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    suspend fun httpGet(rawUrl: String): String = withContext(Dispatchers.IO) {
        val url = WebPageFetcher.normalizeUrl(rawUrl) ?: return@withContext "錯誤：無效的 URL ($rawUrl)"
        val req = Request.Builder()
            .url(url)
            .header(
                "User-Agent",
                "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
            )
            .get()
            .build()
        try {
            client.newCall(req).execute().use { resp ->
                val contentType = resp.header("Content-Type").orEmpty().lowercase()
                val rawBody = resp.body?.string().orEmpty()
                val readable = if (contentType.contains("text/html")) {
                    val article = WebPageFetcher.parseHtmlToArticle(url, rawBody)
                    buildString {
                        append("Title: ${article.title}\n")
                        article.paragraphs.take(25).forEach { append(it).append('\n') }
                    }
                } else {
                    rawBody
                }
                "HTTP ${resp.code}\n${readable.take(MAX_BODY_CHARS)}"
            }
        } catch (e: Exception) {
            "HTTP GET 失敗：${e.localizedMessage ?: e.javaClass.simpleName}"
        }
    }

    suspend fun httpPost(rawUrl: String, body: String, contentType: String = "application/json"): String =
        withContext(Dispatchers.IO) {
            val url = WebPageFetcher.normalizeUrl(rawUrl) ?: return@withContext "錯誤：無效的 URL ($rawUrl)"
            val mediaType = contentType.ifBlank { "application/json" }.toMediaType()
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "DaFeiYuOverlay-Agent/1.0")
                .post(body.toRequestBody(mediaType))
                .build()
            try {
                client.newCall(req).execute().use { resp ->
                    val respBody = resp.body?.string().orEmpty()
                    "HTTP ${resp.code}\n${respBody.take(MAX_BODY_CHARS)}"
                }
            } catch (e: Exception) {
                "HTTP POST 失敗：${e.localizedMessage ?: e.javaClass.simpleName}"
            }
        }

    /**
     * Serverless live web search using DuckDuckGo Lite HTML endpoint.
     */
    suspend fun webSearch(query: String): String = withContext(Dispatchers.IO) {
        val q = query.trim()
        if (q.isEmpty()) return@withContext "錯誤：搜尋關鍵字為空"
        val encoded = URLEncoder.encode(q, "UTF-8")
        val url = "https://lite.duckduckgo.com/lite/?q=$encoded"
        val req = Request.Builder()
            .url(url)
            .header(
                "User-Agent",
                "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
            )
            .get()
            .build()
        try {
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    return@withContext "搜尋失敗 (HTTP ${resp.code})"
                }
                val html = resp.body?.string().orEmpty()
                val linkRegex = Regex(
                    "<a[^>]+class=['\"]result-link['\"][^>]*href=['\"]([^'\"]+)['\"][^>]*>(.*?)</a>",
                    setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)
                )
                val snippetRegex = Regex(
                    "<td[^>]+class=['\"]result-snippet['\"][^>]*>(.*?)</td>",
                    setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)
                )
                val links = linkRegex.findAll(html).take(6).toList()
                val snippets = snippetRegex.findAll(html).take(6).toList()

                if (links.isEmpty()) {
                    val fallback = WebPageFetcher.parseHtmlToArticle(url, html).paragraphs.take(10).joinToString("\n")
                    return@withContext fallback.ifBlank { "搜尋無結果" }.take(MAX_BODY_CHARS)
                }

                buildString {
                    append("搜尋結果（$q）：\n")
                    links.forEachIndexed { idx, m ->
                        val href = m.groupValues[1]
                        val title = m.groupValues[2].replace(Regex("<[^>]+>"), "").replace(Regex("\\s+"), " ").trim()
                        val snip = snippets.getOrNull(idx)?.groupValues?.getOrNull(1)
                            ?.replace(Regex("<[^>]+>"), "")
                            ?.replace(Regex("\\s+"), " ")
                            ?.trim()
                            .orEmpty()
                        append("${idx + 1}. $title\n   URL: $href\n")
                        if (snip.isNotEmpty()) append("   摘要: $snip\n")
                    }
                }.take(MAX_BODY_CHARS)
            }
        } catch (e: Exception) {
            "聯網搜尋失敗：${e.localizedMessage ?: e.javaClass.simpleName}"
        }
    }
}
