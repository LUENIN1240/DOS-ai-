const fs = require('fs');
const path = require('path');

/**
 * 扫描 music/ 目录，返回歌曲列表
 * 每首歌: { id, file, title, hasLrc }
 */
function scan(musicDir) {
    if (!fs.existsSync(musicDir)) return [];
    const files = fs.readdirSync(musicDir);
    const songs = [];
    for (const f of files.sort()) {
        if (!/\.(flac|mp3|wav)$/i.test(f)) continue;
        const name = path.parse(f).name;
        const lrcName = name + '.lrc';
        const hasLrc = fs.existsSync(path.join(musicDir, lrcName));
        songs.push({
            id: songs.length,
            file: f,
            title: name,
            hasLrc
        });
    }
    return songs;
}

/**
 * 读取 LRC 歌词文件
 */
function readLyrics(musicDir, fileName) {
    const name = path.parse(fileName).name;
    const lrcPath = path.join(musicDir, name + '.lrc');
    if (!fs.existsSync(lrcPath)) return [{ time: 0, text: name }];
    const content = fs.readFileSync(lrcPath, 'utf-8');
    const lines = [];
    for (const line of content.split('\n')) {
        const s = line.trim();
        if (!s || s.startsWith('{')) continue;
        const m = s.match(/\[(\d+):(\d+)[.:](\d+)\](.*)/);
        if (m) {
            const sec = parseInt(m[1]) * 60 + parseInt(m[2]) + parseInt(m[3]) / 100;
            lines.push({ time: Math.round(sec * 100) / 100, text: m[4].trim() });
        }
    }
    return lines.length > 0 ? lines : [{ time: 0, text: name }];
}

module.exports = { scan, readLyrics };
