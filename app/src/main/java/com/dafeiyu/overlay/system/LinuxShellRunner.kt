package com.dafeiyu.overlay.system

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import rikka.shizuku.Shizuku
import java.io.File
import java.util.concurrent.TimeUnit

data class ShellResult(
    val exitCode: Int,
    val output: String,
    val viaShizuku: Boolean
)

object LinuxShellRunner {

    private const val MAX_OUTPUT_CHARS = 3500
    private const val DEFAULT_TIMEOUT_SEC = 15L

    suspend fun run(
        context: Context,
        command: String,
        timeoutSec: Long = DEFAULT_TIMEOUT_SEC
    ): ShellResult = withContext(Dispatchers.IO) {
        val workDir = File(context.filesDir, "agent_workspace").apply { mkdirs() }
        val cleanCmd = command.trim()
        if (cleanCmd.isEmpty()) {
            return@withContext ShellResult(-1, "空指令", false)
        }

        // Prefer Shizuku ADB-level Linux shell when authorized; otherwise use standard Android /system/bin/sh
        if (ShizukuHelper.isReady()) {
            val shizukuRes = runViaShizuku(cleanCmd, workDir, timeoutSec)
            if (shizukuRes != null) return@withContext shizukuRes
        }

        runLocalShell(cleanCmd, workDir, timeoutSec)
    }

    private fun runViaShizuku(command: String, workDir: File, timeoutSec: Long): ShellResult? {
        return try {
            val method = Shizuku::class.java.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            method.isAccessible = true
            val wrapped = "cd '${workDir.absolutePath}' 2>/dev/null; $command"
            val process = method.invoke(null, arrayOf("sh", "-c", wrapped), null, null) as? Process
                ?: return null
            collectProcessOutput(process, timeoutSec, viaShizuku = true)
        } catch (_: Throwable) {
            null
        }
    }

    private fun runLocalShell(command: String, workDir: File, timeoutSec: Long): ShellResult {
        return try {
            val pb = ProcessBuilder("/system/bin/sh", "-c", command).apply {
                directory(workDir)
                redirectErrorStream(true)
                environment()["HOME"] = workDir.absolutePath
                environment()["TMPDIR"] = workDir.absolutePath
            }
            val process = pb.start()
            collectProcessOutput(process, timeoutSec, viaShizuku = false)
        } catch (e: Exception) {
            ShellResult(-1, "執行 Linux 指令失敗：${e.localizedMessage ?: e.javaClass.simpleName}", false)
        }
    }

    private fun collectProcessOutput(process: Process, timeoutSec: Long, viaShizuku: Boolean): ShellResult {
        val sb = StringBuilder()
        val readerThread = Thread {
            runCatching {
                process.inputStream.bufferedReader().use { reader ->
                    val buf = CharArray(1024)
                    while (true) {
                        val n = reader.read(buf)
                        if (n < 0) break
                        if (sb.length < MAX_OUTPUT_CHARS) {
                            val remain = MAX_OUTPUT_CHARS - sb.length
                            sb.append(buf, 0, minOf(n, remain))
                        }
                    }
                }
            }
        }
        val errThread = Thread {
            runCatching {
                process.errorStream.bufferedReader().use { reader ->
                    val buf = CharArray(1024)
                    while (true) {
                        val n = reader.read(buf)
                        if (n < 0) break
                        if (sb.length < MAX_OUTPUT_CHARS) {
                            val remain = MAX_OUTPUT_CHARS - sb.length
                            sb.append(buf, 0, minOf(n, remain))
                        }
                    }
                }
            }
        }
        readerThread.start()
        errThread.start()

        val finished = process.waitFor(timeoutSec, TimeUnit.SECONDS)
        if (!finished) {
            process.destroyForcibly()
            readerThread.join(300)
            errThread.join(300)
            return ShellResult(
                exitCode = 124,
                output = (sb.toString().trim() + "\n[執行逾時 ${timeoutSec}s 已終止]").trim(),
                viaShizuku = viaShizuku
            )
        }
        readerThread.join(500)
        errThread.join(500)
        val exitCode = process.exitValue()
        val out = sb.toString().trim().ifEmpty { "(無輸出，exit=$exitCode)" }
        return ShellResult(exitCode = exitCode, output = out, viaShizuku = viaShizuku)
    }
}
