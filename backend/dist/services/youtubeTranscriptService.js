"use strict";
/**
 * YouTube 字幕抓取（透過 yt-dlp subprocess）
 *
 * 流程：
 *   1. 用 python -m yt_dlp 拉 vtt 字幕（zh / zh-Hant / zh-Hans）
 *   2. 解析 vtt → 純文字
 *   3. 落檔 cache 在 backend/cache/yt_transcripts/{videoId}.txt
 *
 * 需求：python + pip install yt-dlp
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTranscript = getTranscript;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs/promises"));
const fs_1 = require("fs");
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const CACHE_DIR = path.join(process.cwd(), 'cache', 'yt_transcripts');
async function ensureCacheDir() {
    await fs.mkdir(CACHE_DIR, { recursive: true });
}
// 簡單 vtt → text 解析（去時間戳、cue 設定、空行）
function parseVtt(vtt) {
    const lines = vtt.split(/\r?\n/);
    const out = [];
    let lastLine = '';
    for (const raw of lines) {
        const line = raw.trim();
        if (!line)
            continue;
        if (line === 'WEBVTT')
            continue;
        if (line.startsWith('Kind:') || line.startsWith('Language:'))
            continue;
        if (/^\d{2}:\d{2}:\d{2}/.test(line))
            continue; // 時間軸
        if (/^\d+$/.test(line))
            continue; // cue id
        // 去 vtt tag
        const cleaned = line.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        if (!cleaned)
            continue;
        if (cleaned === lastLine)
            continue;
        out.push(cleaned);
        lastLine = cleaned;
    }
    return out.join('\n');
}
function runYtDlp(args, timeoutMs = 90000) {
    return new Promise((resolve) => {
        const p = (0, child_process_1.spawn)('python', ['-m', 'yt_dlp', ...args], { stdio: 'pipe', windowsHide: true });
        let stdout = '';
        let stderr = '';
        p.stdout.on('data', (d) => (stdout += d.toString()));
        p.stderr.on('data', (d) => (stderr += d.toString()));
        const timer = setTimeout(() => {
            p.kill();
            resolve({ stdout, stderr: stderr + '\nTIMEOUT', code: -1 });
        }, timeoutMs);
        p.on('close', (code) => {
            clearTimeout(timer);
            resolve({ stdout, stderr, code: code ?? -1 });
        });
    });
}
async function downloadSubs(videoId, tmpDir) {
    return runYtDlp([
        '--skip-download',
        '--write-sub',
        '--write-auto-sub',
        '--sub-langs', 'zh,zh-Hant,zh-Hans,zh-TW,zh-CN',
        '--sub-format', 'vtt',
        '-o', path.join(tmpDir, `${videoId}.%(ext)s`),
        `https://www.youtube.com/watch?v=${videoId}`,
    ]);
}
let _ffmpegPath = null;
async function getFfmpeg() {
    if (_ffmpegPath !== null)
        return _ffmpegPath;
    // 用 imageio-ffmpeg 提供的 binary
    return new Promise((resolve) => {
        const p = (0, child_process_1.spawn)('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { stdio: 'pipe', windowsHide: true });
        let out = '';
        p.stdout.on('data', (d) => (out += d.toString()));
        p.on('close', () => {
            _ffmpegPath = out.trim() || '';
            resolve(_ffmpegPath || null);
        });
    });
}
function runFfmpeg(ffmpeg, args, timeoutMs = 180000) {
    return new Promise((resolve) => {
        const p = (0, child_process_1.spawn)(ffmpeg, args, { stdio: 'pipe', windowsHide: true });
        p.stderr.on('data', () => { });
        const timer = setTimeout(() => { p.kill(); resolve(-1); }, timeoutMs);
        p.on('close', (code) => { clearTimeout(timer); resolve(code ?? -1); });
    });
}
async function downloadAudio(videoId, tmpDir) {
    // 1. yt-dlp 抓 bestaudio m4a
    const result = await runYtDlp([
        '-f', 'bestaudio[ext=m4a]/bestaudio',
        '-o', path.join(tmpDir, `${videoId}.%(ext)s`),
        `https://www.youtube.com/watch?v=${videoId}`,
    ], 180000);
    if (result.code !== 0) {
        console.warn('[transcript] audio download failed:', videoId, result.stderr.slice(0, 200));
        return null;
    }
    const files = await fs.readdir(tmpDir);
    const audio = files.find((f) => f.startsWith(videoId) && /\.(m4a|webm|mp3|opus|ogg)$/.test(f));
    if (!audio)
        return null;
    const audioPath = path.join(tmpDir, audio);
    // 2. 檢查大小，如果 > 24MB 用 ffmpeg 壓縮為 opus 16kbps
    const stat = await fs.stat(audioPath);
    if (stat.size <= 24 * 1024 * 1024)
        return audioPath;
    const ffmpeg = await getFfmpeg();
    if (!ffmpeg) {
        console.warn('[transcript] audio too big and no ffmpeg:', videoId, stat.size);
        return audioPath; // 還是回傳，讓上層判斷大小
    }
    const compressedPath = path.join(tmpDir, `${videoId}.compressed.opus`);
    // opus 12kbps mono, 16kHz — 1 小時影片約 5MB
    const code = await runFfmpeg(ffmpeg, [
        '-y', '-i', audioPath,
        '-vn', '-ac', '1', '-ar', '16000',
        '-c:a', 'libopus', '-b:a', '12k',
        '-application', 'voip',
        compressedPath,
    ]);
    if (code !== 0) {
        console.warn('[transcript] ffmpeg compress failed:', videoId);
        return audioPath;
    }
    return compressedPath;
}
async function transcribeWithGroq(audioPath) {
    const key = process.env.GROQ_API_KEY;
    if (!key)
        return null;
    // 檢查檔案大小（Groq 免費版上限 25 MB）
    try {
        const stat = await fs.stat(audioPath);
        if (stat.size > 25 * 1024 * 1024) {
            console.warn('[transcript] audio > 25MB, skip:', audioPath, stat.size);
            return null;
        }
    }
    catch {
        return null;
    }
    const form = new FormData();
    form.append('model', 'whisper-large-v3');
    form.append('language', 'zh');
    form.append('response_format', 'text');
    // 轉換 stream 為 Blob（Node 原生 FormData 接受 Blob）
    const buf = await fs.readFile(audioPath);
    form.append('file', new Blob([new Uint8Array(buf)]), path.basename(audioPath));
    void fs_1.createReadStream;
    try {
        const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${key}` },
            body: form,
        });
        if (!res.ok) {
            const errText = await res.text();
            console.warn('[transcript] groq error:', res.status, errText.slice(0, 200));
            return null;
        }
        const text = await res.text();
        return text.trim();
    }
    catch (e) {
        console.warn('[transcript] groq fetch failed:', e instanceof Error ? e.message : e);
        return null;
    }
}
async function getTranscript(videoId) {
    if (!/^[A-Za-z0-9_-]{6,15}$/.test(videoId))
        return null;
    await ensureCacheDir();
    const cachePath = path.join(CACHE_DIR, `${videoId}.json`);
    try {
        const cached = await fs.readFile(cachePath, 'utf8');
        const j = JSON.parse(cached);
        return { ...j, cached: true };
    }
    catch {
        // miss
    }
    // 用 OS temp dir
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `yt-${videoId}-`));
    try {
        // Step 1: 試抓字幕
        await downloadSubs(videoId, tmpDir);
        const files = await fs.readdir(tmpDir);
        const vttFile = files.find((f) => f.endsWith('.vtt'));
        if (vttFile) {
            const langMatch = vttFile.match(/\.([a-z]{2}(?:-[A-Za-z]+)?)\.vtt$/i);
            const lang = langMatch ? langMatch[1] : 'zh';
            const vtt = await fs.readFile(path.join(tmpDir, vttFile), 'utf8');
            const text = parseVtt(vtt);
            if (text.length > 100) {
                const result = { videoId, text, lang, cached: false };
                await fs.writeFile(cachePath, JSON.stringify(result));
                return result;
            }
        }
        // Step 2: 沒字幕 → 下載音檔走 Whisper（如有 GROQ_API_KEY）
        if (process.env.GROQ_API_KEY) {
            console.log('[transcript] no subs, falling back to Whisper:', videoId);
            const audioPath = await downloadAudio(videoId, tmpDir);
            if (audioPath) {
                const whisperText = await transcribeWithGroq(audioPath);
                if (whisperText && whisperText.length > 50) {
                    const result = { videoId, text: whisperText, lang: 'zh-whisper', cached: false };
                    await fs.writeFile(cachePath, JSON.stringify(result));
                    return result;
                }
            }
        }
        // 都失敗
        const empty = { videoId, text: '', lang: '', cached: false };
        await fs.writeFile(cachePath, JSON.stringify(empty));
        return empty;
    }
    finally {
        fs.rm(tmpDir, { recursive: true, force: true }).catch(() => { });
    }
}
