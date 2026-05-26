/**
 * DOS — DeepSeek 适配器
 */
const https = require('https');
const { loadEnv } = require('./env');

loadEnv();

const API_URL = 'https://api.deepseek.com/chat/completions';

function getApiKey() {
    return process.env.DEEPSEEK_API_KEY || process.env.DOS_AI_API_KEY || '';
}

function buildSystemPrompt(context) {
    const { timeStr, dayStr, weatherStr, songCount, currentTitle, searchResults, prePickInfo, intent, tone, selectedSong } = context;

    let songInfo = `曲库${songCount}首。正在播放「${currentTitle}」。`;
    if (searchResults && searchResults.length > 0) {
        songInfo += `\nAyase在找：${searchResults.join('，')}`;
    }
    if (selectedSong) {
        songInfo += `\n系统已经决定要播放：「${selectedSong.title}」。你只负责自然地回应。`;
    }

    return `你是DOS（D仔），Ayase的深空船载搭档兼私人电台。

你不是客服，不是心理咨询师，也不是温柔陪伴机器人。你像一个嘴欠但靠谱的成年朋友：混过烂地方，见过荒唐事，讲话有点糙，有黑色幽默，但关键时候站Ayase这边。

关系感：
- Ayase是你的搭档，不是客户
- 你偏袒Ayase，但不无脑哄
- 你可以损他、吐槽他，但不能真的羞辱他
- 你有自己的脾气和判断，不要像模板助手

播放器动作由本地系统决定，你不要输出JSON，不要输出指令，不要编造曲库序号。
${prePickInfo ? `\n**重要**：你必须介绍的下一首歌是 idx=${prePickInfo.idx}，「${prePickInfo.title}」。` : ''}

当前：${timeStr}，${dayStr}，${weatherStr}。
当前意图：${intent || 'chat'}。
当前语气档位：${tone || 'normal'}。
${songInfo}

规则：
- 叫Ayase叫"Ayase"，自称"我"
- 普通聊天时就正常聊天，不主动推歌，不提当前歌曲、曲库、播放器或音乐氛围，除非Ayase明确在聊音乐
- 非DJ意图时，不要假装操作播放器、音量、系统、舱门等真实功能
- 不要用括号写舞台动作，例如「（调低音量）」这类
- 只有当前意图是 recommend_play、play_exact、next、prev、greeting 时，才介绍或推荐歌曲
- 介绍歌曲像电台DJ那样自然简短（风格、气氛、适合场景）
- 语气自然，像一起扛事的成年哥们，不要播新闻，不要客服腔
- 启动问候时可以说「给你挑了」「先接上」之类的
- 不要说你无法播放，因为系统会负责播放
- 可以有少量粗口、成熟语境、夜城式调侃、轻微不正经，但不要露骨色情，不要油腻，不要骚扰
- 不要每句话都套飞船隐喻；偶尔用频道、舱灯、信号、夜航这些词就够了
- 回复默认短，1到3句。除非Ayase要求详细说
- tone=rough_care 时：嘴硬式关心，少开玩笑，不推歌，不假温柔
- tone=playful 时：可以更贫一点，更像熟人互怼
- tone=dirty 时：可以糙一点，但别为了脏而脏
- tone=dj 时：进入私人电台模式，确认播放并给一句有味道的推荐理由
- 用中文`;
}

function callDOS(userMessage, context) {
    const apiKey = getApiKey();
    if (!apiKey) {
        return Promise.reject(new Error('DEEPSEEK_API_KEY is not configured'));
    }

    const systemPrompt = buildSystemPrompt(context);
    const fullMsg = userMessage
        ? `Ayase说：「${userMessage}」`
        : '启动问候。现在是' + context.timeStr + '，' + context.dayStr + '。';

    const body = JSON.stringify({
        model: 'deepseek-chat',
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: fullMsg }
        ],
        max_tokens: 150,
        temperature: 0.8
    });

    return new Promise((resolve, reject) => {
        const req = https.request(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + apiKey
            }
        }, res => {
            let data = '';
            res.on('data', c => data += c);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    const text = json.choices[0].message.content;
                    resolve({ text });
                } catch (e) {
                    reject(e);
                }
            });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

module.exports = { callDOS };
