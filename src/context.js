/**
 * 上下文组装器
 */
const { scan } = require('./scanner');
const path = require('path');
const DEFAULT_MUSIC_DIR = process.env.DOS_MUSIC_DIR || path.join(__dirname, '..', 'music');

function buildContext(currentSong, query, prePick, musicDir = DEFAULT_MUSIC_DIR) {
    const now = new Date();
    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const dayStr = days[now.getDay()];

    const songs = scan(musicDir);
    const songList = songs.map((s, i) => i + '.' + s.title);

    let searchResults = null;
    if (query) {
        const kw = query.toLowerCase();
        const matches = songs.filter(s => s.title.toLowerCase().includes(kw)).slice(0, 30);
        if (matches.length > 0) searchResults = matches.map(s => songs.indexOf(s) + '. ' + s.title);
    }

    let prePickInfo = null;
    if (prePick !== undefined && prePick >= 0 && prePick < songs.length) {
        prePickInfo = { idx: prePick, title: songs[prePick].title };
    }

    return {
        timeStr, dayStr, weatherStr: '多云',
        songCount: songs.length,
        currentTitle: songs[currentSong] ? songs[currentSong].title : '—',
        songList, searchResults, prePickInfo, songs
    };
}

module.exports = { buildContext };
