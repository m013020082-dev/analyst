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
function runYtDlp(videoId, tmpDir, timeoutMs = 60000) {
    return new Promise((resolve) => {
        const p = (0, child_process_1.spawn)('python', [
            '-m', 'yt_dlp',
            '--skip-download',
            '--write-sub',
            '--write-auto-sub',
            '--sub-langs', 'zh,zh-Hant,zh-Hans,zh-TW,zh-CN',
            '--sub-format', 'vtt',
            '-o', path.join(tmpDir, `${videoId}.%(ext)s`),
            `https://www.youtube.com/watch?v=${videoId}`,
        ], { stdio: 'pipe', windowsHide: true });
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
        const r = await runYtDlp(videoId, tmpDir);
        if (r.code !== 0 && !r.stdout.includes('Writing video subtitles')) {
            // 沒字幕
            const result = { videoId, text: '', lang: '', cached: false };
            await fs.writeFile(cachePath, JSON.stringify(result));
            return result;
        }
        // 找產出的 vtt 檔
        const files = await fs.readdir(tmpDir);
        const vttFile = files.find((f) => f.endsWith('.vtt'));
        if (!vttFile) {
            const result = { videoId, text: '', lang: '', cached: false };
            await fs.writeFile(cachePath, JSON.stringify(result));
            return result;
        }
        const langMatch = vttFile.match(/\.([a-z]{2}(?:-[A-Za-z]+)?)\.vtt$/i);
        const lang = langMatch ? langMatch[1] : 'zh';
        const vtt = await fs.readFile(path.join(tmpDir, vttFile), 'utf8');
        const text = parseVtt(vtt);
        const result = { videoId, text, lang, cached: false };
        await fs.writeFile(cachePath, JSON.stringify(result));
        return result;
    }
    finally {
        // 清 tmp
        fs.rm(tmpDir, { recursive: true, force: true }).catch(() => { });
    }
}
