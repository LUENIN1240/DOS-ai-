/**
 * TTS 语音合成 — edge-tts
 */
const { execSync } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const CACHE_DIR = path.join(__dirname, '..', 'cache', 'tts');
const VOICE = 'en-US-AndrewMultilingualNeural';
const PYTHON = process.env.DOS_PYTHON || process.env.PYTHON || 'python';

// 确保缓存目录存在
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });

function speak(text) {
    // 生成缓存键
    const hash = crypto.createHash('md5').update(text + VOICE).digest('hex');
    const cachedFile = path.join(CACHE_DIR, hash + '.mp3');
    const url = '/tts/' + hash + '.mp3';

    // 命中缓存
    if (fs.existsSync(cachedFile) && fs.statSync(cachedFile).size > 100) {
        return { url, cached: true };
    }

    // 生成语音
    try {
        execSync(
            `"${PYTHON}" -m edge_tts --text "${text.replace(/"/g, '\\"')}" --voice ${VOICE} --write-media "${cachedFile}"`,
            { timeout: 30000, windowsHide: true }
        );
        if (fs.existsSync(cachedFile) && fs.statSync(cachedFile).size > 100) {
            return { url, cached: false };
        }
    } catch (e) {
        // 失败：返回空
    }
    return null;
}

// 清理旧缓存（保留最近1000条）
function cleanCache() {
    const files = fs.readdirSync(CACHE_DIR)
        .filter(f => f.endsWith('.mp3'))
        .map(f => ({ name: f, time: fs.statSync(path.join(CACHE_DIR, f)).mtimeMs }))
        .sort((a, b) => b.time - a.time);
    for (let i = 1000; i < files.length; i++) {
        fs.unlinkSync(path.join(CACHE_DIR, files[i].name));
    }
}

module.exports = { speak, cleanCache, CACHE_DIR };
