/**
 * 批量歌词爬虫 — 网易云 API
 * 用法：node src/fetchLyrics.js
 */
const https = require('https');
const fs = require('fs');
const path = require('path');
const { scan } = require('./scanner');

const MUSIC_DIR = path.join(__dirname, '..', 'music');
const songs = scan(MUSIC_DIR);

let done = 0, found = 0, notFound = 0;

function searchSong(title, callback) {
    const url = 'https://music.163.com/api/search/get?s=' + encodeURIComponent(title) + '&type=1&limit=1';
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com' } }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            try {
                const json = JSON.parse(data);
                if (json.code === 200 && json.result.songCount > 0) {
                    const song = json.result.songs[0];
                    callback(song.id, song.name);
                } else {
                    callback(null);
                }
            } catch (e) { callback(null); }
        });
    }).on('error', () => callback(null));
}

function fetchLyrics(songId, callback) {
    const url = 'https://music.163.com/api/song/lyric?id=' + songId + '&lv=-1&tv=-1';
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com' } }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            try {
                const json = JSON.parse(data);
                if (json.lrc && json.lrc.lyric) {
                    callback(json.lrc.lyric);
                } else {
                    callback(null);
                }
            } catch (e) { callback(null); }
        });
    }).on('error', () => callback(null));
}

function processOne() {
    if (done >= songs.length) {
        console.log(`\nDone! Found: ${found}, Not found: ${notFound}, Total: ${songs.length}`);
        return;
    }

    const song = songs[done];
    done++;

    // 跳过已有歌词的
    const name = path.parse(song.file).name;
    const lrcPath = path.join(MUSIC_DIR, name + '.lrc');
    if (fs.existsSync(lrcPath)) {
        processOne();
        return;
    }

    // 从文件名提取搜索词
    const searchTerm = name.replace(/[\(\[（【].*?[\)\]）】]/g, '').replace(/\(1\)|\(2\)/g, '').trim();

    searchSong(searchTerm, (id, foundName) => {
        if (id) {
            fetchLyrics(id, lyric => {
                if (lyric && lyric.trim()) {
                    fs.writeFileSync(lrcPath, lyric, 'utf-8');
                    found++;
                    console.log(`[${done}/${songs.length}] ✓ ${foundName || searchTerm}`);
                } else {
                    notFound++;
                }
                setTimeout(processOne, 200); // 间隔200ms防限流
            });
        } else {
            notFound++;
            setTimeout(processOne, 200);
        }
    });
}

console.log(`Starting lyrics fetch for ${songs.length} songs...`);
processOne();
