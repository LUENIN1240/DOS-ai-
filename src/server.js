const express = require('express');
const fs = require('fs');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const { scan, readLyrics } = require('./scanner');
const { loadEnv } = require('./env');

loadEnv();

const DEFAULT_PORT = Number(process.env.DOS_PORT || 8080);
const DEFAULT_HOST = process.env.DOS_HOST || '127.0.0.1';
const DEFAULT_MUSIC_DIR = process.env.DOS_MUSIC_DIR || path.join(__dirname, '..', 'music');
const DEFAULT_PUBLIC_DIR = process.env.DOS_PUBLIC_DIR || path.join(__dirname, '..', 'public');
const DEFAULT_AVATAR_DIR = process.env.DOS_AVATAR_DIR || path.join(__dirname, '..', 'avatars');
const AVATAR_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];

function createDOSServer(options = {}) {
const PORT = options.port ?? DEFAULT_PORT;
const HOST = options.host ?? DEFAULT_HOST;
const MUSIC_DIR = options.musicDir || DEFAULT_MUSIC_DIR;
const PUBLIC_DIR = options.publicDir || DEFAULT_PUBLIC_DIR;
const AVATAR_DIR = options.avatarDir || DEFAULT_AVATAR_DIR;

const app = express();
app.use(express.json());
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// 静态文件
app.use(express.static(PUBLIC_DIR));
app.use('/music', express.static(MUSIC_DIR));

function isRemoteUrl(value) {
    return /^https?:\/\//i.test(String(value || ''));
}

function avatarEnv(role) {
    return role === 'user' ? process.env.DOS_USER_AVATAR : process.env.DOS_AVATAR;
}

function findAvatarFile(role) {
    const configured = avatarEnv(role);
    if (configured && !isRemoteUrl(configured) && fs.existsSync(configured)) return configured;
    if (!fs.existsSync(AVATAR_DIR)) return null;

    for (const ext of AVATAR_EXTS) {
        const candidate = path.join(AVATAR_DIR, role + ext);
        if (fs.existsSync(candidate)) return candidate;
    }
    return null;
}

function avatarSrc(role) {
    const configured = avatarEnv(role);
    if (configured && isRemoteUrl(configured)) return configured;
    return findAvatarFile(role) ? `/api/avatar/${role}` : null;
}

app.get('/api/config', (req, res) => {
    res.json({
        avatars: {
            dos: avatarSrc('dos'),
            user: avatarSrc('user')
        }
    });
});

app.get('/api/avatar/:role', (req, res) => {
    const role = req.params.role === 'user' ? 'user' : req.params.role === 'dos' ? 'dos' : null;
    if (!role) return res.status(404).end();

    const file = findAvatarFile(role);
    if (!file) return res.status(404).end();
    res.sendFile(file);
});

// 从文本中找最后一个被提到的匹配歌曲（DOS的推荐通常在最后）
function findSongInText(text, songs) {
    const lower = text.toLowerCase();
    let allMatches = [];

    for (const s of songs) {
        const title = s.title.toLowerCase();
        const words = title.split(/[\s\-—–,\.\(\)\[\]\/]+/).filter(w => w.length >= 4);
        for (const w of words) {
            const idx = lower.indexOf(w);
            if (idx >= 0) {
                allMatches.push({ song: s, idx: songs.indexOf(s), pos: idx, word: w });
            }
        }
    }
    // 按出现位置排序，取最后一个（最可能是推荐结论）
    allMatches.sort((a, b) => b.pos - a.pos);
    return allMatches.length > 0 ? allMatches[0].song : null;
}

function normalizeText(text) {
    return String(text || '')
        .normalize('NFKC')
        .toLowerCase()
        .replace(/\.(flac|mp3|wav)$/i, '')
        .replace(/[·・,，.。!！?？:：;；"'“”‘’`~()\[\]{}【】<>《》\-—–_/\\|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function songSearchText(song) {
    return normalizeText(`${song.title} ${song.file || ''}`);
}

function extractPlayQuery(message) {
    const msg = String(message || '').trim();
    const patterns = [
        /^(?:给我|帮我)?(?:放|播放|播一下|播|听|来首|来一首|切到|换成|换|切)\s*(.+)$/i,
        /^(?:我)?想听\s*(.+)$/i,
        /^(?:我)?要听\s*(.+)$/i
    ];

    for (const pattern of patterns) {
        const match = msg.match(pattern);
        if (match && match[1]) return match[1].trim();
    }
    return null;
}

function isGenericRecommendation(query) {
    return /随便|随机|推荐|你选|你挑|适合|来点|来些|什么都行|都可以|歌$|音乐$/.test(query);
}

function extractRecommendQuery(message) {
    const msg = String(message || '').trim();
    const patterns = [
        /^(?:给我|帮我)?推荐(?:一下|一首|首|个|点|些)?\s*(.*)$/i,
        /^(?:给我|帮我)?来点\s*(.+)$/i,
        /^(?:你来|你)?(?:选|挑)(?:一首|首|个)?\s*(.*)$/i
    ];

    for (const pattern of patterns) {
        const match = msg.match(pattern);
        if (match) return (match[1] || '').trim();
    }
    return null;
}

function classifyIntent(message) {
    const raw = String(message || '').trim();
    const text = normalizeText(raw);
    if (!text) return { type: 'chat' };

    if (/暂停|停一下|先停|别播|pause/i.test(raw)) return { type: 'pause' };
    if (/继续|接着播|恢复|resume/i.test(raw)) return { type: 'resume' };
    if (/上一首|前一首|prev/i.test(raw)) return { type: 'prev' };
    if (/下一首|下首|next/i.test(raw)) return { type: 'next' };
    if (/换一首|换歌|切歌/i.test(raw)) return { type: 'recommend_play' };

    const query = extractPlayQuery(raw);
    if (query) {
        if (isGenericRecommendation(query)) return { type: 'recommend_play', query };
        return { type: 'play_exact', query };
    }

    const recommendQuery = extractRecommendQuery(raw);
    if (recommendQuery !== null) {
        return { type: 'recommend_play', query: recommendQuery || raw };
    }

    if (/^推荐$|随便.*(歌|首|音乐)|随机.*(歌|首|音乐)|推荐.*(歌|首|音乐)|你.*(选|挑).*(歌|首|音乐)|来.*适合.*(歌|音乐)/i.test(raw)) {
        return { type: 'recommend_play', query: raw };
    }

    return { type: 'chat' };
}

function classifyTone(message, intent) {
    const raw = String(message || '');
    if (intent.type === 'greeting') return 'dj';
    if (intent.type !== 'chat') return 'dj';
    if (/累|烦|难受|失眠|崩|焦虑|emo|不开心|想哭|废了|撑不住/i.test(raw)) return 'rough_care';
    if (/牛逼|笑死|哈哈|可以啊|嘴真欠|整活|乐了|绷不住/i.test(raw)) return 'playful';
    if (/操|靠|妈的|傻逼|烂摊子|破事|见鬼/i.test(raw)) return 'dirty';
    return 'normal';
}

function scoreSong(query, song) {
    const q = normalizeText(query);
    const hay = songSearchText(song);
    if (!q || !hay) return 0;
    if (hay === q) return 100;
    if (hay.includes(q)) return 85 + Math.min(10, q.length / 4);

    const qTokens = q.split(' ').filter(t => t.length >= 2);
    if (qTokens.length === 0) return 0;

    let hits = 0;
    for (const token of qTokens) {
        if (hay.includes(token)) hits += 1;
    }

    const ratio = hits / qTokens.length;
    if (ratio === 1) return 72 + Math.min(18, qTokens.length * 3);
    if (ratio >= 0.67 && hits >= 2) return 58 + hits * 4;
    if (ratio >= 0.5 && hits >= 2) return 45 + hits * 3;
    return 0;
}

function findSongByQuery(query, songs) {
    const ranked = songs
        .map((song, id) => ({ song, id, score: scoreSong(query, song) }))
        .filter(item => item.score >= 45)
        .sort((a, b) => b.score - a.score || a.song.title.length - b.song.title.length);

    return {
        best: ranked[0] || null,
        candidates: ranked.slice(0, 5)
    };
}

function pickRandomSong(songs, currentId) {
    if (songs.length === 0) return null;
    if (songs.length === 1) return { song: songs[0], id: 0 };
    let id;
    do { id = Math.floor(Math.random() * songs.length); }
    while (id === currentId);
    return { song: songs[id], id };
}

function stripRecommendWords(query) {
    return normalizeText(query)
        .replace(/^(给我|帮我)?(推荐|来点|来些|选|挑)\s*/, '')
        .replace(/(一首|首|个|一些|点|歌|歌曲|音乐|适合|随便|随机|都可以|什么都行)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function pickRecommendedSong(songs, currentId, query) {
    const cleaned = stripRecommendWords(query || '');
    if (cleaned.length >= 2) {
        const match = findSongByQuery(cleaned, songs);
        const candidates = match.candidates.filter(item => item.id !== currentId);
        if (candidates.length > 0) {
            const choice = candidates[Math.floor(Math.random() * candidates.length)];
            return { song: choice.song, id: choice.id };
        }
    }
    return pickRandomSong(songs, currentId);
}

function cleanAIText(text) {
    return String(text || '').replace(/\{"action":\s*"play".*?\}/g, '').trim();
}

// 玩家状态
let playerState = { currentId: 0, paused: true, time: 0 };

function broadcast(data) {
    const msg = JSON.stringify(data);
    wss.clients.forEach(c => { if (c.readyState === 1) c.send(msg); });
}

// WebSocket
wss.on('connection', ws => {
    ws.send(JSON.stringify({ type: 'state', data: playerState }));
    ws.on('message', raw => {
        try {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'play') {
                playerState.currentId = msg.id;
                playerState.paused = false;
                playerState.time = 0;
                broadcast({ type: 'play', id: msg.id });
            } else if (msg.type === 'pause') {
                playerState.paused = true;
                broadcast({ type: 'pause' });
            } else if (msg.type === 'time') {
                playerState.time = msg.time;
                broadcast({ type: 'time', time: msg.time });
            } else if (msg.type === 'next') {
                const songs = scan(MUSIC_DIR);
                const next = (playerState.currentId + 1) % songs.length;
                playerState.currentId = next;
                playerState.time = 0;
                broadcast({ type: 'play', id: next, title: songs[next].title });
            } else if (msg.type === 'prev') {
                const songs = scan(MUSIC_DIR);
                const prev = (playerState.currentId - 1 + songs.length) % songs.length;
                playerState.currentId = prev;
                playerState.time = 0;
                broadcast({ type: 'play', id: prev, title: songs[prev].title });
            }
        } catch (e) { /* ignore malformed */ }
    });
});

// API
app.get('/api/songs', (req, res) => {
    res.json({ songs: scan(MUSIC_DIR) });
});

app.get('/api/lyrics/:id', (req, res) => {
    const songs = scan(MUSIC_DIR);
    const idx = parseInt(req.params.id);
    if (isNaN(idx) || idx < 0 || idx >= songs.length) {
        return res.json({ lyrics: [{ time: 0, text: '未知歌曲' }] });
    }
    const lyrics = readLyrics(MUSIC_DIR, songs[idx].file);
    res.json({ lyrics, title: songs[idx].title });
});

// --- DOS AI 对话 ---
const { callDOS } = require('./dos');
const { buildContext } = require('./context');

async function sayWithDOS(userMessage, context, fallback) {
    try {
        const result = await callDOS(userMessage, context);
        return cleanAIText(result.text) || fallback;
    } catch (e) {
        return fallback;
    }
}

app.post('/api/chat', express.json(), async (req, res) => {
    try {
        const msg = req.body.message || '';
        const songs = scan(MUSIC_DIR);
        const intent = classifyIntent(msg);
        let action = null;
        let text = '';

        if (intent.type === 'pause') {
            playerState.paused = true;
            return res.json({ text: '收到，先暂停。', action: { type: 'pause' } });
        }

        if (intent.type === 'resume') {
            playerState.paused = false;
            return res.json({ text: '继续航行。', action: { type: 'resume' } });
        }

        if (intent.type === 'next' || intent.type === 'prev') {
            if (songs.length === 0) return res.json({ text: '曲库里还没有歌。', action: null });
            const id = intent.type === 'next'
                ? (playerState.currentId + 1) % songs.length
                : (playerState.currentId - 1 + songs.length) % songs.length;
            const selected = songs[id];
            const ctx = buildContext(playerState.currentId, msg, id, MUSIC_DIR);
            ctx.intent = intent.type;
            ctx.tone = classifyTone(msg, intent);
            ctx.selectedSong = selected;
            text = await sayWithDOS(msg, ctx, intent.type === 'next' ? '下一首，走。' : '上一首，接回去。');
            action = { type: 'play', id, title: selected.title };
            return res.json({ text, action });
        }

        if (intent.type === 'recommend_play') {
            const pick = pickRecommendedSong(songs, playerState.currentId, intent.query || msg);
            if (!pick) return res.json({ text: '曲库里还没有歌。', action: null });
            const ctx = buildContext(playerState.currentId, msg, pick.id, MUSIC_DIR);
            ctx.intent = 'recommend_play';
            ctx.tone = classifyTone(msg, intent);
            ctx.selectedSong = pick.song;
            text = await sayWithDOS(msg, ctx, `那我给你放《${pick.song.title}》。`);
            action = { type: 'play', id: pick.id, title: pick.song.title };
            return res.json({ text, action });
        }

        if (intent.type === 'play_exact') {
            const match = findSongByQuery(intent.query, songs);
            if (match.best) {
                const selected = match.best.song;
                const ctx = buildContext(playerState.currentId, msg, match.best.id, MUSIC_DIR);
                ctx.intent = 'play_exact';
                ctx.tone = classifyTone(msg, intent);
                ctx.selectedSong = selected;
                ctx.searchResults = match.candidates.map(item => `${item.id}. ${item.song.title}`);
                const prefix = match.candidates.length > 1 ? '我找到了几个像的，先放最匹配的：' : '找到了，';
                text = await sayWithDOS(msg, ctx, `${prefix}《${selected.title}》。`);
                action = { type: 'play', id: match.best.id, title: selected.title };
                return res.json({ text, action });
            }

            return res.json({
                text: `我在曲库里没找到「${intent.query}」。你可以换个歌名或歌手试试。`,
                action: null
            });
        }

        const ctx = buildContext(playerState.currentId, msg, undefined, MUSIC_DIR);
        ctx.intent = 'chat';
        ctx.tone = classifyTone(msg, intent);
        text = await sayWithDOS(msg, ctx, '我在，Ayase。');
        res.json({ text, action: null });
    } catch (e) {
        res.json({ text: '信号不太好，等下再试。', action: null });
    }
});

// --- 启动问候 ---
app.get('/api/greet', async (req, res) => {
    try {
        const songs = scan(MUSIC_DIR);
        const pick = pickRandomSong(songs, playerState.currentId);
        if (!pick) return res.json({ text: '早，Ayase。曲库还没接入。', action: null });
        const ctx = buildContext(playerState.currentId, '', pick.id, MUSIC_DIR);
        ctx.intent = 'greeting';
        ctx.tone = 'dj';
        ctx.selectedSong = pick.song;
        const text = await sayWithDOS('', ctx, `早，Ayase。先给你接上《${pick.song.title}》。`);
        res.json({ text, action: { type: 'play', id: pick.id, title: pick.song.title } });
    } catch (e) {
        const songs = scan(MUSIC_DIR);
        const pick = pickRandomSong(songs, playerState.currentId);
        res.json({
            text: '早，Ayase。系统预热中。',
            action: pick ? { type: 'play', id: pick.id, title: pick.song.title } : null
        });
    }
});

    return { app, server, wss, host: HOST, port: PORT, musicDir: MUSIC_DIR, publicDir: PUBLIC_DIR };
}

function startServer(options = {}) {
    const instance = createDOSServer(options);
    return new Promise((resolve, reject) => {
        const onError = (err) => {
            instance.server.off('listening', onListening);
            reject(err);
        };
        const onListening = () => {
            instance.server.off('error', onError);
            const address = instance.server.address();
            const port = typeof address === 'object' && address ? address.port : instance.port;
            console.log(`DOS server running at http://${instance.host}:${port}`);
            const songs = scan(instance.musicDir);
            console.log(`Music library: ${songs.length} songs`);
            if (process.send) process.send('ready');
            resolve({ ...instance, port, url: `http://${instance.host}:${port}` });
        };

        instance.server.once('error', onError);
        instance.server.once('listening', onListening);
        instance.server.listen(instance.port, instance.host);
    });
}

if (require.main === module) {
    startServer().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}

module.exports = { createDOSServer, startServer };
