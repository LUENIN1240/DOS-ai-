// ====== DOS Phase 1a Frontend ======
var a=document.getElementById('player'),pb=document.getElementById('pp');
var pf=document.getElementById('prg-f'),ct=document.getElementById('ct'),dt=document.getElementById('dt');
var ls=document.getElementById('ls'),lib=document.getElementById('library');
var djMsg=document.getElementById('djMsg');
var ws, songs=[], lrcData=[], currentId=0, isPlaying=false;

function setupWindowControls(){
    var dots=document.querySelectorAll('.dot-group span');
    if(!dots.length||!window.dosWindow)return;
    dots[0].title='关闭到托盘';
    dots[1].title='最小化';
    dots[2].title='最大化/还原';
    dots[0].addEventListener('click',function(){window.dosWindow.closeToTray()});
    dots[1].addEventListener('click',function(){window.dosWindow.minimize()});
    dots[2].addEventListener('click',function(){window.dosWindow.toggleMaximize()});
}

// --- 时间格式化 ---
function fmt(t){if(!t||isNaN(t))return'00:00';var m=Math.floor(t/60),s=Math.floor(t%60);return(m<10?'0':'')+m+':'+(s<10?'0':'')+s}

// --- WebSocket ---
function connectWS(){
    var proto=location.protocol==='https:'?'wss:':'ws:';
    ws=new WebSocket(proto+'//'+location.host);
    ws.onmessage=function(e){
        var d=JSON.parse(e.data);
        if(d.type==='play'){currentId=d.id;a.src=getFile(d.id);a.play().catch(function(){});pb.textContent='⏸';isPlaying=true;loadLyrics(d.id);updateLib();updateTitle(d.id)}
        else if(d.type==='pause'){a.pause();pb.textContent='▶';isPlaying=false}
        else if(d.type==='time'){a.currentTime=d.time}
    };
    ws.onclose=function(){setTimeout(connectWS,2000)};
    ws.onerror=function(){};
}

function getFile(id){return '/music/'+(songs[id]?songs[id].file:'')}

// --- 歌曲列表 ---
function loadSongs(cb){
    fetch('/api/songs').then(function(r){return r.json()}).then(function(data){
        songs=data.songs;buildLib();updateTitle(0);a.src=getFile(0);if(cb)cb();
    });
}

function buildLib(){
    lib.innerHTML='';
    songs.forEach(function(s,i){
        var d=document.createElement('div');d.className='lib-item';d.dataset.idx=i;
        d.innerHTML='<span class="lib-idx">'+(i+1)+'</span><span class="lib-name">'+s.title+'</span>';
        d.addEventListener('click',function(){playId(i)});
        lib.appendChild(d);
    });
}

function updateLib(){
    lib.querySelectorAll('.lib-item').forEach(function(el,i){
        el.className='lib-item'+(i===currentId?' playing':'');
    });
}

function playId(id){
    currentId=id;
    a.src=getFile(id);
    a.load();
    // 延迟播放给浏览器时间加载
    setTimeout(function(){
        a.play().then(function(){pb.textContent='⏸';isPlaying=true}).catch(function(){pb.textContent='▶';isPlaying=false});
    }, 100);
    pb.textContent='⏸';isPlaying=true;
    loadLyrics(id);updateLib();updateTitle(id);
    pf.style.width='0%';ct.textContent='00:00';dt.textContent='00:00';
    try{ws.send(JSON.stringify({type:'play',id:id}))}catch(e){}
}

function pauseCurrent(){
    a.pause();pb.textContent='▶';isPlaying=false;
    try{ws.send(JSON.stringify({type:'pause'}))}catch(e){}
}

function resumeCurrent(){
    a.play().then(function(){pb.textContent='⏸';isPlaying=true}).catch(function(){pb.textContent='▶';isPlaying=false});
    try{ws.send(JSON.stringify({type:'play',id:currentId}))}catch(e){}
}

function handleAction(action){
    if(!action)return;
    if(action.type==='play')playId(action.id);
    else if(action.type==='pause')pauseCurrent();
    else if(action.type==='resume')resumeCurrent();
    else if(action.type==='next')nextSong();
    else if(action.type==='prev')prevSong();
}

function updateTitle(id){
    if(!songs[id])return;
    document.getElementById('songTitle').textContent=songs[id].title;
    document.getElementById('songArtist').textContent='';
}

// --- 歌词 ---
function loadLyrics(id){
    fetch('/api/lyrics/'+id).then(function(r){return r.json()}).then(function(data){
        lrcData=data.lyrics;renderLrc();
    });
}

function renderLrc(){
    ls.innerHTML='';
    lrcData.forEach(function(l,i){
        var d=document.createElement('div');d.className='ln';d.textContent=l.text;d.dataset.i=i;ls.appendChild(d);
    });
}

// --- 音频事件 ---
a.addEventListener('loadedmetadata',function(){dt.textContent=fmt(a.duration)});
a.addEventListener('timeupdate',function(){
    var t=a.currentTime,d=a.duration;
    pf.style.width=(t/d*100)+'%';ct.textContent=fmt(t);
    var idx=-1;
    for(var i=lrcData.length-1;i>=0;i--){if(t>=lrcData[i].time){idx=i;break}}
    ls.querySelectorAll('.ln').forEach(function(el,i){
        el.className='ln';
        if(i===idx){el.className='ln act';el.scrollIntoView({block:'center',behavior:'smooth'})}
        else if(i===idx-1||i===idx-2)el.className='ln prv';
        else if(i===idx+1||i===idx+2)el.className='ln nxt';
    });
});
a.addEventListener('ended',function(){nextSong()});

// --- 控制 ---
pb.addEventListener('click',function(){
    if(a.paused){a.play().catch(function(){});pb.textContent='⏸';isPlaying=true;try{ws.send(JSON.stringify({type:'play',id:currentId}))}catch(e){}}
    else{a.pause();pb.textContent='▶';isPlaying=false;try{ws.send(JSON.stringify({type:'pause'}))}catch(e){}}
});

function nextSong(){if(shuffle)playId(randomId());else playId((currentId+1)%songs.length)}
function prevSong(){playId((currentId-1+songs.length)%songs.length)}
function randomId(){var r;do{r=Math.floor(Math.random()*songs.length)}while(r===currentId&&songs.length>1);return r}
var loopMode=0,shuffle=false;
function updateLoopBtn(){
    var btn=document.getElementById('btnLoop');
    btn.textContent=loopMode===0?'🔁':loopMode===1?'🔂':'🔁';
    btn.style.color=loopMode===0?'rgba(255,255,255,0.04)':'#4ec5f1';
    btn.style.textShadow=loopMode===0?'none':'0 0 8px rgba(78,197,241,0.3)';
}
function updateShuffleBtn(){
    var btn=document.getElementById('btnShuffle');
    btn.style.color=shuffle?'#4ec5f1':'rgba(255,255,255,0.04)';
    btn.style.textShadow=shuffle?'0 0 8px rgba(78,197,241,0.3)':'none';
}
a.addEventListener('ended',function(){
    if(loopMode===1)playId(currentId);
    else nextSong();
});
document.getElementById('btnNext').addEventListener('click',nextSong);
document.getElementById('btnPrev').addEventListener('click',prevSong);
document.getElementById('btnLoop').addEventListener('click',function(){loopMode=(loopMode+1)%3;updateLoopBtn()});
document.getElementById('btnShuffle').addEventListener('click',function(){shuffle=!shuffle;updateShuffleBtn()});
updateLoopBtn();updateShuffleBtn();

// --- 进度条拖动 ---
var prgEl=document.getElementById('prg'),dragging=false;
function seek(e){var r=prgEl.getBoundingClientRect();a.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*a.duration}
prgEl.addEventListener('mousedown',function(e){dragging=true;seek(e)});
document.addEventListener('mousemove',function(e){if(dragging)seek(e)});
document.addEventListener('mouseup',function(){dragging=false});

// --- 标签切换 ---
document.querySelectorAll('.tab').forEach(function(t){
    t.addEventListener('click',function(){
        document.querySelectorAll('.tab').forEach(function(x){x.className='tab'});
        t.className='tab act';
        document.getElementById('ls').style.display=t.dataset.tab==='lyrics'?'':'none';
        lib.style.display=t.dataset.tab==='library'?'':'none';
    });
});

// --- 假频谱 ---
function fakeViz(){
    var cv=document.getElementById('fviz');if(!cv)return;
    var cx=cv.getContext('2d'),W,H,bars=64;
    var vals=[],tv=[];
    for(var i=0;i<bars;i++){vals.push(Math.random()*0.3);tv.push(0)}
    function sz(){cv.width=cv.clientWidth;cv.height=cv.clientHeight;W=cv.width;H=cv.height}
    sz();window.addEventListener('resize',sz);
    function dr(){
        requestAnimationFrame(dr);
        if(!isPlaying){cx.clearRect(0,0,W,H);return}
        for(var i=0;i<bars;i++){tv[i]=Math.random()*0.85+0.05;vals[i]+=(tv[i]-vals[i])*0.08}
        cx.clearRect(0,0,W,H);
        var bw=W/bars*0.25,gp=W/bars*0.75;
        for(var i=0;i<bars;i++){var v=vals[i],bh=v*H,x=i*(bw+gp)+gp/2,y=H-bh;if(bh<1)continue;
            var g=cx.createLinearGradient(x,H,x,H-bh);g.addColorStop(0,'rgba(78,197,241,'+(v*0.7+0.1)+')');g.addColorStop(1,'rgba(124,92,252,'+(v*0.35)+')');
            cx.fillStyle=g;cx.fillRect(x,y,bw,bh)}
    }dr();
}

// --- 星空 + 流星 ---
function starfield(){
    var c=document.getElementById('starfield');c.width=window.innerWidth;c.height=window.innerHeight;
    var ctx=c.getContext('2d'),stars=[];
    for(var i=0;i<1500;i++){stars.push({x:Math.random()*c.width,y:Math.random()*c.height,r:Math.random()*2.2+0.3,a:Math.random()*0.8+0.2,speed:Math.random()*0.02+0.005,phase:Math.random()*Math.PI*2,color:Math.random()>0.7?'180,210,255':'255,255,255'})}
    // 流星
    var meteors=[];
    function spawnMeteor(){
        meteors.push({x:Math.random()*c.width*0.8,y:Math.random()*c.height*0.3,len:Math.random()*120+60,speed:Math.random()*8+4,life:1,decay:Math.random()*0.008+0.004,angle:-Math.PI/6+Math.random()*0.3});
    }
    function dr(){
        ctx.clearRect(0,0,c.width,c.height);
        var t=Date.now();
        // 星星
        for(var i=0;i<stars.length;i++){var s=stars[i],f=Math.sin(t*s.speed+s.phase)*0.25+0.75;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,Math.PI*2);ctx.fillStyle='rgba('+s.color+','+(s.a*f)+')';ctx.fill();if(s.r>1.5){ctx.beginPath();ctx.arc(s.x,s.y,s.r*2.5,0,Math.PI*2);ctx.fillStyle='rgba('+s.color+','+(s.a*f*0.08)+')';ctx.fill()}}
        // 流星
        if(Math.random()<0.008&&meteors.length<3)spawnMeteor();
        for(var i=meteors.length-1;i>=0;i--){
            var m=meteors[i];m.x+=Math.cos(m.angle)*m.speed;m.y+=Math.sin(m.angle)*m.speed;m.life-=m.decay;
            if(m.life<=0){meteors.splice(i,1);continue}
            var ex=m.x-m.len*Math.cos(m.angle),ey=m.y-m.len*Math.sin(m.angle);
            var grad=ctx.createLinearGradient(m.x,m.y,ex,ey);
            grad.addColorStop(0,'rgba(255,255,255,'+(m.life*0.8)+')');
            grad.addColorStop(1,'rgba(255,255,255,0)');
            ctx.strokeStyle=grad;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(m.x,m.y);ctx.lineTo(ex,ey);ctx.stroke();
            // 头部光点
            ctx.beginPath();ctx.arc(m.x,m.y,2.5*m.life+1,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,'+(m.life*0.9)+')';ctx.fill();
        }
        requestAnimationFrame(dr);
    }dr();window.addEventListener('resize',function(){c.width=window.innerWidth;c.height=window.innerHeight;for(var i=0;i<stars.length;i++){stars[i].x=Math.random()*c.width;stars[i].y=Math.random()*c.height}});
}

// --- DOS 聊天 ---
var chatBox=document.getElementById('chatBox'),chatInput=document.getElementById('chatInput');
var avatarConfig={dos:'dos.jpg',user:'ayase.jpg'};
function avatarFallback(img,label){var s=document.createElement('span');s.className='msg-avatar avatar-fallback';s.textContent=label;img.parentNode.replaceChild(s,img)}
function loadConfig(cb){fetch('/api/config').then(function(r){return r.json()}).then(function(cfg){if(cfg&&cfg.avatars){if(cfg.avatars.dos)avatarConfig.dos=cfg.avatars.dos;if(cfg.avatars.user)avatarConfig.user=cfg.avatars.user}if(cb)cb()}).catch(function(){if(cb)cb()})}
function addMsg(role,text){var div=document.createElement('div');div.className='msg '+(role==='user'?'r':'l');var avatar=role==='user'?avatarConfig.user:avatarConfig.dos,label=role==='user'?'U':'D';div.innerHTML='<img class=\"msg-avatar\" src=\"'+avatar+'\"><div><div class=\"mb\">'+text+'</div><div class=\"ts\">刚刚</div></div>';var img=div.querySelector('img');img.onerror=function(){avatarFallback(img,label)};chatBox.appendChild(div);chatBox.scrollTop=chatBox.scrollHeight}
function dosChat(msg,cb){
    djMsg.textContent='DOS…';
    fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:msg||''})})
    .then(function(r){return r.json()}).then(function(data){
        djMsg.textContent=data.text;
        addMsg('assistant',data.text);
        handleAction(data.action);
        if(cb)cb();
    }).catch(function(e){djMsg.textContent='信号不好，等下再试。'});
}
document.getElementById('chatSend').addEventListener('click',function(){
    var t=chatInput.value.trim();if(!t)return;
    addMsg('user',t);chatInput.value='';dosChat(t);
});
chatInput.addEventListener('keydown',function(e){if(e.key==='Enter')document.getElementById('chatSend').click()});

// --- 启动问候 ---
function greetDOS(){
    fetch('/api/greet').then(function(r){return r.json()}).then(function(data){
        djMsg.textContent=data.text;
        addMsg('assistant',data.text);
        handleAction(data.action);
    }).catch(function(){djMsg.textContent='早，Ayase。系统在线。';});
}
// --- 初始化 ---
setupWindowControls();connectWS();fakeViz();starfield();loadConfig(function(){loadSongs(greetDOS)});
