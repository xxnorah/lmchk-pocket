import {CASES} from './cases.js';
import {ANSWERS, REFERENCES, ANSWER_EDITION} from './answers.js';
import {SUBJECTS,STORAGE_KEY,dateKey,addDays,dayDiff,phaseOn,initialState,dueCards,makePlan,applySession,validateBackup,calendarFile} from './core.js';

const app=document.querySelector('#app');
const icons={
 book:'<path d="M4 4h7a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4z"/><path d="M14 6h6v15h-6"/>',
 pulse:'<path d="M3 12h5l3-7 4 14 3-7h3"/>',
 today:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 11h16m-11 5 2 2 4-4"/>',
 cases:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="4" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 review:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/><path d="M12 8v5l3 2"/>',
 progress:'<path d="M5 20V10m7 10V4m7 16v-7"/>',
 arrow:'<path d="m9 5 7 7-7 7"/>', back:'<path d="m15 5-7 7 7 7"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 check:'<path d="m5 12 4 4L19 6"/>', play:'<path d="m9 5 10 7-10 7z"/>',pause:'<path d="M9 5v14M16 5v14"/>',
 settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="16" cy="17" r="3" fill="currentColor"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m5 4h3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 10v7m0-11v1"/>',
 leaf:'<path d="M20 3c-10-1-16 4-16 11a6 6 0 0 0 12 0c0-4 4-7 4-11Z"/><path d="M4 21 15 10"/>'
};
const svg=(name)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]??icons.book}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const caseById=id=>CASES.find(c=>c.id===id);
let state=initialState(),storageProblem=false,cacheReady=false,view='today',filterSubject='All',filterType='all',searchText='',reviewFilter='due',activeCase=null,result=null,installEvent=null;
let toastTimeout,renderedDate=dateKey();
try{
 const saved=localStorage.getItem(STORAGE_KEY);
 if(saved){const raw=JSON.parse(saved);state=validateBackup(raw,CASES);state.plans=raw.plans&&typeof raw.plans==='object'?raw.plans:{};state.drafts=raw.drafts&&typeof raw.drafts==='object'?raw.drafts:{};}
}catch(error){storageProblem=true;}

function persist(next=state){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));state=next;storageProblem=false;document.querySelector('#storage-warning').hidden=true;return true;}
 catch(error){storageProblem=true;document.querySelector('#storage-warning').hidden=false;return false;}
}
function toast(message){clearTimeout(toastTimeout);const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');toastTimeout=setTimeout(()=>el.classList.remove('show'),4000);}
function navigate(next){flushDraft();view=next;activeCase=null;result=null;location.hash=next;render();window.scrollTo(0,0);}
function plan(){const today=dateKey();let p=state.plans[today];if(!p||!Array.isArray(p.items)||p.items.some(x=>!caseById(x.id))){p=makePlan(state,CASES,today);const next=structuredClone(state);next.plans[today]=p;if(!persist(next))state.plans[today]=p;}return p;}
function completed(id,today=dateKey()){return state.sessions.some(s=>s.caseId===id&&s.date===today);}
function elapsed(draft){return Math.max(0,(draft.elapsed??0)+(draft.runningSince?Math.floor((Date.now()-draft.runningSince)/1000):0));}
function timerText(seconds){return `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
function streak(){const days=new Set(state.sessions.map(s=>s.date));let cursor=dateKey(),n=0;if(!days.has(cursor))cursor=addDays(cursor,-1);while(days.has(cursor)){n++;cursor=addDays(cursor,-1);}return n;}
function cacheStatus(){return `${cacheReady?(navigator.onLine?'离线已就绪':'正在离线使用'):(navigator.onLine?'在线 · 缓存准备中':'离线 · 未完整缓存')}`;}
function header(){return `<header><div class="brand"><div class="brand-mark">${svg('pulse')}</div><span>临床随行<span>LMCHK · PART 3</span></span></div><div class="header-actions"><span id="connection-status" class="status ${cacheReady?'':'pending'}"><i class="dot"></i>${cacheStatus()}</span><button class="icon-btn" data-action="nav" data-view="settings" aria-label="设置与备份">${svg('settings')}</button></div></header>`;}
function nav(){const due=dueCards(state,CASES,dateKey()).length;return `<nav class="bottom-nav" aria-label="主要导航">${[['today','今日'],['cases','病例库'],['review','复习'],['progress','记录']].map(([id,name])=>`<button class="nav-item ${view===id?'active':''}" data-action="nav" data-view="${id}" ${view===id?'aria-current="page"':''}>${svg(id)}<span>${name}</span>${id==='review'&&due?`<span class="badge-count">${due}</span>`:''}</button>`).join('')}</nav>`;}
function task(c,index,reason,done){return `<article class="card task"><div class="task-top"><div class="task-kind"><span class="number">${String(index+1).padStart(2,'0')}</span>${c.type==='short'?'SHORT CASE':'LONG CASE'}</div><span class="pill ${done?'':reason==='到期复习'?'orange':'neutral'}">${done?svg('check')+' 已完成':esc(reason)}</span></div><h3>${esc(c.title)}</h3><p class="english">${esc(c.en)}</p><div class="task-meta"><span>${esc(c.source.label)}</span><span>·</span><span>${esc(SUBJECTS[c.subject])}</span><span>·</span>${svg('clock')}<span>约 ${c.minutes} 分钟</span></div><div class="task-foot"><span>粤语问诊 · 英语汇报答辩</span><button class="btn ${done?'secondary':''}" data-action="practice" data-id="${c.id}">${done?'再次练习':'开始练习'}${svg('arrow')}</button></div></article>`;}
function todayView(){
 const today=dateKey(),p=plan(),done=p.items.filter(x=>completed(x.id)).length,due=dueCards(state,CASES,today),sessions=state.sessions.filter(s=>s.date===today),minutes=Math.round(sessions.reduce((n,s)=>n+s.seconds,0)/60);
 const date=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Hong_Kong',month:'long',day:'numeric',weekday:'long'}).format(new Date());
 const exam=state.settings.examDate?Math.max(0,dayDiff(today,state.settings.examDate)):Math.max(0,dayDiff(today,'2027-05-01'));
 return `<section class="intro"><div class="eyebrow">${esc(date)} · YOUR DAILY PRACTICE</div><h1>每天一组病例，<br>离目标<span>近一点。</span></h1><p>先练习，再回顾。把临床思路练成自然反应。</p></section>
 <section class="hero"><div class="hero-top"><span class="eyebrow">${p.subject==='Mixed'?'四科混合训练':SUBJECTS[p.subject]+' · 当前复习主线'}</span><span class="hero-tag">${svg('leaf')} ${state.settings.dailyMinutes} 分钟 / 天</span></div><h2>${p.items.filter(x=>x.type==='short').length} 个 Short + 1 个 Long</h2><p>优先大学临床大题 · 旧病例按时重练</p><div class="hero-progress"><strong>${done}<span> / ${p.items.length}</span></strong><span>${done===p.items.length?'今日一组已完成，记得给自己一点休息。':'今天的病例进度'}</span></div><div class="progress-track"><div class="progress-fill" style="width:${p.items.length?done/p.items.length*100:0}%"></div></div></section>
 <div class="quick-stats"><div class="quick-stat"><strong>${streak()}<small>天</small></strong><p>连续练习</p></div><div class="quick-stat"><strong>${due.length}<small>项</small></strong><p>到期病例</p></div><div class="quick-stat"><strong>${exam}<small>天</small></strong><p>${state.settings.examDate?'距离考试':'距 2027 年 5 月 · 日期待定'}</p></div></div>
 ${due.length?`<div class="review-callout"><div class="callout-icon">${svg('review')}</div><div><h3>先把到期的病例想起来</h3><p>回顾预算约 25 分钟；完整重做可替代今日新题。</p></div><button class="icon-btn" data-action="nav" data-view="review" aria-label="查看到期复习">${svg('arrow')}</button></div>`:''}
 <div class="section-title"><h2>今日病例</h2><span class="subtle text-btn">已记录 ${minutes} 分钟</span></div>${p.items.map((x,i)=>task(caseById(x.id),i,x.reason,completed(x.id))).join('')}
 <div class="review-callout"><div class="callout-icon">${svg('book')}</div><div><h3>${CASES.length} 个四科练习，已经装进口袋</h3><p>教学改编 · 分步揭晓 · 按真实表现安排重练</p></div><button class="icon-btn" data-action="nav" data-view="cases" aria-label="打开病例库">${svg('arrow')}</button></div>
 <p class="week-note">当前 24 题已配完整参考答案与逐题解析；全部资料仍在分批入库。新科目按内科 → 外科 → 妇产科 → 儿科推进，旧科目继续回顾。</p><p class="footer-note">小步前进，也是在前进。</p>`;
}
function caseRow(c,extra=''){return `<article class="case-row"><div class="case-symbol">${svg(c.type==='short'?'pulse':'book')}</div><div class="case-body"><h3>${esc(c.title)}</h3><p>${SUBJECTS[c.subject]} · ${c.type==='short'?'Short':'Long'} · ${extra||esc(c.source.label)}</p></div><button class="row-btn" data-action="practice" data-id="${c.id}" aria-label="练习：${esc(c.title)}">练习 ${svg('arrow')}</button></article>`;}
function casesView(){const filtered=CASES.filter(c=>(filterSubject==='All'||c.subject===filterSubject)&&(filterType==='all'||c.type===filterType)&&`${c.title} ${c.en} ${SUBJECTS[c.subject]} ${c.source.label}`.toLowerCase().includes(searchText.toLowerCase()));return `<section class="intro"><div class="eyebrow">YOUR POCKET CASEBOOK</div><h1>病例库<span>。</span></h1><p>有出处的主题，随时开启一场练习。</p></section><div class="search">${svg('search')}<input id="case-search" type="search" placeholder="搜索主诉、学科或英文关键词" aria-label="搜索病例" value="${esc(searchText)}"></div><div class="filters" aria-label="筛选科目">${[['All','全部'],...Object.entries(SUBJECTS)].map(([key,name])=>`<button class="chip ${filterSubject===key?'active':''}" data-action="filter-subject" data-value="${key}">${name}</button>`).join('')}</div><div class="segmented" aria-label="筛选站型">${[['all','全部站型'],['short','Short case'],['long','Long case']].map(([key,name])=>`<button class="${filterType===key?'active':''}" data-action="filter-type" data-value="${key}">${name}</button>`).join('')}</div><div class="section-title"><h2>${filtered.length} 个练习</h2><span class="pill neutral">P1 · 大学题源</span></div><div id="case-results">${filtered.length?filtered.map(c=>caseRow(c)).join(''):`<div class="empty">${svg('search')}<h3>没有匹配的病例</h3><p>试试更短的关键词，或切换到“全部”。</p></div>`}</div><p class="note">病例标题尽量保留主诉，不直接提示诊断。原题主题与教学补充会在练习中分别说明。后续可继续加入 Recall 和其他资料。</p>`;}
function reviewView(){const today=dateKey(),due=dueCards(state,CASES,today),upcoming=CASES.filter(c=>state.cards[c.id]?.due>today).sort((a,b)=>state.cards[a.id].due.localeCompare(state.cards[b.id].due));const items=reviewFilter==='due'?due:upcoming;return `<section class="intro"><div class="eyebrow">REMEMBER, THEN REPEAT</div><h1>把学过的，<br><span>留在脑海里。</span></h1><p>以 1、3、7、14、30、60 天为起点，按表现调整。</p></section><div class="segmented"><button class="${reviewFilter==='due'?'active':''}" data-action="review-filter" data-value="due">到期复习 · ${due.length}</button><button class="${reviewFilter==='upcoming'?'active':''}" data-action="review-filter" data-value="upcoming">接下来 · ${upcoming.length}</button></div>${items.length?`<div class="card"><h3>${reviewFilter==='due'?'今天先回顾这些':'已安排的下一次练习'}</h3><p class="note">先脱稿回忆，再展开病例核对。出现关键错误的病例优先。</p>${items.map(c=>{const card=state.cards[c.id];return caseRow(c,`${card.critical?'关键错误 · ':''}${card.due<today?'已逾期 '+dayDiff(card.due,today)+' 天':card.due===today?'今天到期':card.due+' 复习'}`);}).join('')}</div>`:`<div class="empty">${svg('leaf')}<h3>${reviewFilter==='due'?'暂时没有到期病例':'下一次复习，从一次练习开始'}</h3><p>${reviewFilter==='due'?'完成病例并记录掌握程度后，这里会自动安排重练。':'先练一个病例，记录真实表现；无需提前填入分数。'}</p><button class="btn" data-action="nav" data-view="today">回到今日</button></div>`}<div class="section-title"><h2>怎么评估掌握程度？</h2></div><div class="card"><p class="source-text">0 · 没完成或关键错误 → 纠正后次日再测<br>1 · 需要提示或有重要遗漏 → 次日再测<br>2 · 独立完成但迟疑 → 逐级延长间隔<br>3 · 准确流畅 → 延长间隔，下次用变式检验</p></div><p class="note">当前按整套病例安排复习，自评记录不等于官方评分。到期较多时，先处理关键错误，再处理逾期；用旧病例替代新题，维持每天约 2 小时。</p>`;}
function progressView(){
 const today=dateKey(),n=state.sessions.length,total=Math.round(state.sessions.reduce((sum,s)=>sum+s.seconds,0)/60),days=Array.from({length:56},(_,i)=>addDays(today,i-55)),subjectTotal=Object.keys(SUBJECTS).map(subject=>({subject,total:CASES.filter(c=>c.subject===subject).length,done:CASES.filter(c=>c.subject===subject&&state.cards[c.id]).length}));
 return `<section class="intro"><div class="eyebrow">YOUR PRACTICE JOURNAL</div><h1>每一次练习，<br>都有<span>迹可循。</span></h1><p>记录真实表现，比勾选“看过了”更有价值。</p></section><div class="quick-stats"><div class="quick-stat"><strong>${n}<small>次</small></strong><p>已完成训练</p></div><div class="quick-stat"><strong>${total}<small>分钟</small></strong><p>实际计时</p></div><div class="quick-stat"><strong>${Object.keys(state.cards).length}<small>个</small></strong><p>已练不同病例</p></div></div><section class="card"><h3>最近 8 周</h3><div class="heatmap" aria-label="最近 56 天练习记录">${days.map(day=>{const count=state.sessions.filter(s=>s.date===day).length;return `<div class="heat-cell" data-level="${Math.min(count,3)}" title="${day}：${count} 次" aria-label="${day}：${count} 次"></div>`;}).join('')}</div><p class="note">颜色越深，练习次数越多。少量练习也值得记录。</p></section><section class="card"><h3>首批病例覆盖</h3>${subjectTotal.map(x=>`<div class="bar-row"><span>${SUBJECTS[x.subject]}</span><div class="bar-bg"><div class="bar-value" style="width:${x.done/x.total*100}%"></div></div><span>${x.done} / ${x.total}</span></div>`).join('')}<p class="source-text">这里表示已练过，不代表已经掌握或完整覆盖考试。</p></section><div class="section-title"><h2>最近练习</h2><button class="text-btn" data-action="export">导出备份 ${svg('download')}</button></div>${n?state.sessions.slice(-20).reverse().map(s=>`<article class="record"><div><h3>${esc(caseById(s.caseId)?.title)}</h3><span class="pill ${s.critical?'orange':''}">${s.critical?'关键错误':s.rating+' / 3'}</span></div><p>${s.date} · ${SUBJECTS[s.subject]??''} · ${Math.round(s.seconds/60)} 分钟 · 下次 ${state.cards[s.caseId]?.due??''}</p>${s.note?`<p>${esc(s.note)}</p>`:''}</article>`).join(''):`<div class="empty">${svg('book')}<h3>这里会留下你的进步</h3><p>完成第一个病例后，练习记录会显示在这里。</p></div>`}<p class="note">进度保存在当前浏览器/主屏幕应用。不同设备暂不自动同步；定期导出，换设备时导入备份。</p>`;
}
function draftFor(id){
 let draft=state.drafts[id];
 if(!draft||!Number.isFinite(draft.elapsed)||!Array.isArray(draft.checked))draft=state.drafts[id]={elapsed:0,runningSince:null,checked:[],rating:null,critical:false,note:'',answerRevealed:false,open:[]};
 return draft;
}
function referenceAnswer(c,d){
 const answer=ANSWERS[c.id];
 if(!answer)return '';
 const disclosure=(id,title,body,extra='')=>`<details class="reveal-block answer-block" data-disclosure="answer-${id}" ${(d.open??[]).includes('answer-'+id)?'open':''}><summary>${esc(title)}${svg('arrow')}</summary><div class="reveal-content ${extra}">${body}</div></details>`;
 const sections=answer.sections.map((part,index)=>disclosure('section-'+index,part.title,`<ol>${part.items.map(text=>`<li>${esc(text)}</li>`).join('')}</ol>`)).join('');
 const speech=disclosure('presentation','英语汇报示范 · 按已给资料表述',`<p lang="en" class="english-answer">${esc(answer.presentation)}</p><p class="source-text" style="margin-top:12px">这是本模拟题的示范。未取得的体征、化验或阴性病史不能汇报为已证实；练习时替换成实际得到的结果。</p>`);
 const viva=answer.viva.map(([explanation,spoken],index)=>disclosure('viva-'+index,`追问 ${index+1} · 参考答案`,`<p lang="en" class="answer-question">${esc(c.viva[index])}</p><p>${esc(explanation)}</p><p class="small-heading">English viva example</p><p lang="en" class="english-answer">${esc(spoken)}</p>`)).join('');
 const sources=disclosure('sources','参考来源与核对范围',`<p>编写 / 来源访问日期：${ANSWER_EDITION.writtenOn}。国际指南用来核对主要诊疗原则；不代表已逐项核实为香港当届或当地医院统一路径。查体顺序与语言示范为教学整理。</p><ul>${answer.refs.map(key=>{const [label,url]=REFERENCES[key];return `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a></li>`;}).join('')}</ul><p>已缓存的答案离线可读，外部原指南需联网。题源文件与教学改编说明见本页下方。</p>`);
 return `<section class="answer-panel" aria-label="完整参考答案"><div class="section-title"><h2>完整参考答案</h2><span class="pill">v${ANSWER_EDITION.version}</span></div><p class="note">先核对你的思路，再读英语示范。以下为教学参考，不是官方评分表；具体处理需结合病情与本地流程。</p>${sections}${speech}<div class="section-title"><h3>逐题答辩解析</h3><span class="pill neutral">${answer.viva.length} 道追问</span></div>${viva}${answer.pitfalls.length?disclosure('pitfalls','常见失分点与适用边界',`<ul>${answer.pitfalls.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`):''}${sources}</section>`;
}
function practiceView(){
 const c=caseById(activeCase),d=draftFor(c.id),checked=new Set(d.checked);
 return `<div class="back-line"><button class="icon-btn" data-action="back-practice" aria-label="返回">${svg('back')}</button><span>病例练习 / ${c.type==='short'?'SHORT':'LONG'} CASE</span></div><div class="practice-label"><span class="pill">${SUBJECTS[c.subject]}</span><span class="pill neutral">教学改编</span><span class="pill neutral">约 ${c.minutes} 分钟</span></div><h1 class="practice-title">${esc(c.title)}</h1><p class="source-text">${esc(c.en)}</p><div class="timer-panel"><div><small>本次练习计时 · 参考 ${c.minutes} 分钟</small><div class="clock" id="practice-clock" aria-label="已用时间">${timerText(elapsed(d))}</div></div><button class="btn ${d.runningSince?'running':''}" data-action="timer">${svg(d.runningSince?'pause':'play')}<span>${d.runningSince?'暂停':'开始计时'}</span></button></div>
 <section class="card"><div class="eyebrow">CANDIDATE INSTRUCTIONS</div><p class="prompt-box">${esc(c.stem)}</p></section><div class="language-strip"><span>粤语问诊</span><span>英语汇报答辩</span><span>中文核对</span></div>
 <p class="note">先说出你的问题或检查步骤，再展开相应资料。可以独自口述，也可以请同伴扮演患者。</p>
 ${c.history.map(([label,text],i)=>`<details class="reveal-block" data-disclosure="history-${i}" ${(d.open??[]).includes('history-'+i)?'open':''}><summary>${esc(label)}${svg('arrow')}</summary><div class="reveal-content">${esc(text)}</div></details>`).join('')}
 <details class="reveal-block" data-disclosure="findings" ${(d.open??[]).includes('findings')?'open':''}><summary>已完成问诊，查看检查资料${svg('arrow')}</summary><div class="reveal-content"><ul>${c.findings.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></div></details>
 <details class="reveal-block" data-disclosure="language" ${(d.open??[]).includes('language')?'open':''}><summary>需要时查看语言提示${svg('arrow')}</summary><div class="reveal-content"><p><strong>粤语开场</strong><br>${esc(c.cantonese)}</p><p style="margin-top:12px"><strong>English presentation</strong><br>${esc(c.presentation)}</p></div></details>
 <div class="section-title"><h2>考官追问</h2><span class="pill neutral">先答后看</span></div>${c.viva.map((q,i)=>`<details class="reveal-block" data-disclosure="viva-${i}" ${(d.open??[]).includes('viva-'+i)?'open':''}><summary>Question ${String(i+1).padStart(2,'0')}${svg('arrow')}</summary><div class="reveal-content" lang="en">${esc(q)}</div></details>`).join('')}
 ${d.answerRevealed?`<section class="card checklist"><div class="eyebrow">REFLECTION & SELF-CHECK</div><h2 class="answer-heading">${esc(c.diagnosis)}</h2><p class="warning-text">下方有本题的完整参考答案与逐题答辩解析。先核对自己的表现，再展开阅读。</p>${c.checks.map((s,i)=>`<label class="check-item"><input type="checkbox" data-check="${i}" ${checked.has(i)?'checked':''}><span>${esc(s)}</span></label>`).join('')}<p class="warning-text"><strong>关键安全点</strong><br>${esc(c.safety)}</p></section>${referenceAnswer(c,d)}<h2 class="rating-title">这次表现如何？</h2><div class="ratings">${[['没完成 / 关键错误','纠正后，明天再来'],['需要提示','仍有重要遗漏'],['独立完成','有迟疑，继续巩固'],['准确流畅','下次挑战病例变式']].map(([a,b],i)=>`<button class="rating ${d.rating===i?'selected':''}" data-action="rate" data-value="${i}" aria-pressed="${d.rating===i}"><strong>${i} · ${a}</strong><small>${b}</small></button>`).join('')}</div><label class="check-item"><input id="critical-error" type="checkbox" ${d.critical?'checked':''}><span>存在关键安全错误，优先安排明天复测</span></label><div class="field"><label for="practice-note">记下最需要修正的 1–3 个问题</label><textarea id="practice-note" maxlength="5000" placeholder="例如：忘记先评估稳定性；英语汇报问题表不清楚……">${esc(d.note)}</textarea></div><button class="btn orange full" data-action="save-session" ${d.rating===null?'disabled':''}>记录表现，安排下次复习 ${svg('check')}</button>`:`<button class="btn secondary full" style="margin-top:18px" data-action="reveal-answer">我已完成，查看参考答案 ${svg('arrow')}</button>`}
 <details class="reveal-block"><summary>题源与练习说明${svg('info')}</summary><div class="reveal-content source-text"><strong>${esc(c.source.label)}</strong><br>${esc(c.source.file)}<br>定位：${esc(c.source.locator)}<br>类型：${esc(c.source.kind)}<br><br>${esc(c.adaptation)}<br>${esc(c.verification)}<br>本工具提供口述自练和自评，不会自动判断你的粤语、英语或实际查体是否准确。</div></details>`;
}
function resultView(){const c=caseById(result.caseId);return `<section class="result"><div class="result-circle">${svg('check')}</div><div class="eyebrow">A LITTLE BETTER, EVERY DAY</div><h1>这次练习，记下了。</h1><p>${esc(c.title)} · 自评 ${result.rating} / 3</p><div class="due-date">${result.due}</div><p>下一次复习日期${result.critical?' · 先修正关键错误':''}</p><p>${result.rating<2||result.critical?'明天先脱稿回忆薄弱环节，再做一次针对性重测。':'下次先回忆后核对，看看思路能否自然说出来。'}</p><button class="btn full" data-action="nav" data-view="today">返回今日 ${svg('arrow')}</button><button class="btn secondary full" data-action="nav" data-view="review">查看复习队列</button></section>`;}
function settingsView(){const s=state.settings;return `<div class="back-line"><button class="icon-btn" data-action="nav" data-view="today" aria-label="返回今日">${svg('back')}</button><span>设置与备份</span></div><section class="intro"><div class="eyebrow">MAKE IT YOURS</div><h1>按你的节奏<span>。</span></h1><p>设置复习主线、提醒时间和考试日期。</p></section><form id="settings-form"><div class="card"><h3>复习安排</h3><div class="field"><label for="subject">当前主科</label><select id="subject" name="subject">${[['auto','按计划自动推进'],...Object.entries(SUBJECTS),['Mixed','四科混合']].map(([id,name])=>`<option value="${id}" ${s.subject===id?'selected':''}>${name}</option>`).join('')}</select></div><div class="settings-grid"><div class="field"><label for="daily-minutes">每天可用时间</label><input id="daily-minutes" name="dailyMinutes" type="number" min="20" max="600" step="10" value="${s.dailyMinutes}"><small>分钟；仅调整目标预算</small></div><div class="field"><label for="exam-date">确切考试日期</label><input id="exam-date" name="examDate" type="date" value="${esc(s.examDate)}"><small>未确定可以留空</small></div></div><div class="field"><label for="intensity">每天病例数量</label><select id="intensity" name="intensity">${[['auto','按阶段与近期表现逐步加量'],['1','1 short + 1 long'],['2','2 short + 1 long'],['3','3 short + 1 long']].map(([id,name])=>`<option value="${id}" ${String(s.intensity)===id?'selected':''}>${name}</option>`).join('')}</select><small>有积压时优先复习，额外短站用熟悉病例。</small></div><button type="submit" class="btn full">保存安排 ${svg('check')}</button></div></form>
 <section class="card"><h3>把复习放进手机日历</h3><p class="note">生成未来 30 天的每日提醒，导入后由手机日历通知。网页关闭时，不依赖网页后台运行。</p><div class="field"><label for="reminder-time">每天提醒时间 · 香港时间</label><input id="reminder-time" type="time" value="${esc(s.reminderTime)}"></div><button class="btn secondary full" data-action="calendar">${svg('calendar')} 导出 30 天日历提醒</button><p class="source-text" style="margin-top:12px">需在手机中完成导入并允许日历通知。更改时间后，请先移除旧的一组提醒以免重复；不会自动更新已导入的日历。</p></section>
 <section class="card"><h3>进度备份与换设备</h3><p class="note">学习记录只保存在这台设备的当前浏览器/主屏幕应用，不会上传到 GitHub。清除浏览器数据可能丢失记录，请定期备份。</p><div class="action-row"><button class="btn" data-action="export">${svg('download')} 导出备份</button><button class="btn outline" data-action="import">导入备份</button></div><input type="file" class="hidden-input" id="import-file" accept="application/json,.json"><p class="source-text" style="margin-top:12px">${state.lastBackup?'最近备份：'+esc(state.lastBackup):'尚未导出备份。备份文件可存到 iCloud Drive 或其他个人文件空间。'}</p></section>
 <section class="card"><h3>添加到主屏幕，离线也能练</h3><ol class="install-steps"><li>首次用 Safari 或 Chrome 在线打开，等右上角显示“离线已就绪”。</li><li>iPhone：分享 → 添加到主屏幕。Android：浏览器菜单 → 安装应用 / 添加到主屏幕。</li><li>从主屏幕打开，开一次飞行模式确认病例可用。首次缓存或升级后需在线打开一次。</li></ol>${installEvent?'<button class="btn secondary full" data-action="install">安装到主屏幕</button>':''}<p class="source-text">Safari 标签页和主屏幕应用的储存可能不同，建议固定用一个入口；切换入口时用备份转移进度。系统可能回收长期未使用的离线缓存。</p></section>
 <div class="section-title"><h2>当前科目顺序</h2></div>${[['Medicine','内科','2026.12.01 — 2027.01.04'],['Surgery','外科','01.05 — 02.01'],['OBGYN','妇产科','02.02 — 02.22'],['Pediatrics','儿科','02.23 — 03.15'],['Mixed','混合训练与模拟','03.16 起']].map(([id,name,dates])=>`<div class="timeline-row ${phaseOn(dateKey())===id?'current':''}"><span class="timeline-dot"></span><div><h3>${name}</h3><p>${dates}</p></div></div>`).join('')}
 <p class="about">临床随行 v1.1 · 完整参考答案 · 首批 ${CASES.length} 个练习<br>粤语问诊 · 英语汇报答辩 · 中文核对<br>学习安排与自评不等于官方考试时限或评分。原始资料、图片和音视频不包含在此应用中。</p>`;}
function render(){const content=view==='practice'?practiceView():view==='result'?resultView():view==='cases'?casesView():view==='review'?reviewView():view==='progress'?progressView():view==='settings'?settingsView():todayView();app.innerHTML=header()+`<main id="main-content">${content}</main>`+nav();document.querySelector('#storage-warning').hidden=!storageProblem;renderedDate=dateKey();bindDetails();}
function bindDetails(){if(view!=='practice')return;document.querySelectorAll('details[data-disclosure]').forEach(el=>el.addEventListener('toggle',()=>{if(view!=='practice'||!activeCase)return;const d=draftFor(activeCase);d.open=Array.from(document.querySelectorAll('details[data-disclosure][open]')).map(x=>x.dataset.disclosure);persist();}));}
function flushDraft(){if(view==='practice'&&activeCase){const note=document.querySelector('#practice-note');if(note)draftFor(activeCase).note=note.value;persist();}}
function startPractice(id){if(!caseById(id))return;flushDraft();activeCase=id;result=null;view='practice';draftFor(id);persist();render();window.scrollTo(0,0);}
function downloadFile(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function exportBackup(){flushDraft();const next=structuredClone(state);next.lastBackup=dateKey();persist(next);downloadFile(JSON.stringify({...next,exportedAt:new Date().toISOString()},null,2),`lmchk-backup-${dateKey()}.json`,'application/json');toast('已生成备份，请保存到手机文件空间');if(view==='settings')render();}

app.addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button||button.disabled)return;const action=button.dataset.action;
 if(action==='nav'){navigate(button.dataset.view);return;}
 if(action==='practice'){startPractice(button.dataset.id);return;}
 if(action==='back-practice'){navigate('today');return;}
 if(action==='filter-subject'){filterSubject=button.dataset.value;render();return;}
 if(action==='filter-type'){filterType=button.dataset.value;render();return;}
 if(action==='review-filter'){reviewFilter=button.dataset.value;render();return;}
 if(action==='export'){exportBackup();return;}
 if(action==='import'){document.querySelector('#import-file').click();return;}
 if(action==='calendar'){
   const time=document.querySelector('#reminder-time').value;
   const next=structuredClone(state);next.settings.reminderTime=time;if(!persist(next))return;
   try{downloadFile(calendarFile(dateKey(),time,30,location.href.split('#')[0]),`lmchk-reminders-${dateKey()}.ics`,'text/calendar;charset=utf-8');toast('已生成日历文件，请在手机中导入并开启通知');}catch(error){toast(error.message);}return;
 }
 if(action==='install'&&installEvent){await installEvent.prompt();installEvent=null;return;}
 if(view!=='practice'||!activeCase)return;
 const d=draftFor(activeCase);
 if(action==='timer'){if(d.runningSince){d.elapsed=elapsed(d);d.runningSince=null;}else d.runningSince=Date.now();persist();const scroll=window.scrollY;render();window.scrollTo(0,scroll);return;}
 if(action==='reveal-answer'){d.answerRevealed=true;persist();const scroll=window.scrollY;render();window.scrollTo(0,scroll);return;}
 if(action==='rate'){d.rating=Number(button.dataset.value);persist();document.querySelectorAll('.rating').forEach(el=>{el.classList.toggle('selected',Number(el.dataset.value)===d.rating);el.setAttribute('aria-pressed',String(Number(el.dataset.value)===d.rating));});document.querySelector('[data-action="save-session"]').disabled=false;return;}
 if(action==='save-session'){
   if(d.rating===null)return;flushDraft();const id=activeCase,seconds=elapsed(d),today=dateKey();
   const input={caseId:id,date:today,rating:d.rating,critical:d.critical,seconds,note:d.note??'',checked:d.checked??[]};
   const next=applySession(state,CASES,input);if(!persist(next)){toast('未能保存，请先导出备份');return;}
   result={...input,due:next.cards[id].due};activeCase=null;view='result';render();window.scrollTo(0,0);
 }
});
app.addEventListener('input',event=>{
 if(event.target.id==='case-search'){
   const input=event.target,position=input.selectionStart;searchText=input.value;
   // Re-render only results and count; leave the active mobile keyboard/focus untouched.
   const wrapper=document.createElement('div');wrapper.innerHTML=casesView();document.querySelector('#case-results').innerHTML=wrapper.querySelector('#case-results').innerHTML;document.querySelector('.section-title h2').textContent=wrapper.querySelector('.section-title h2').textContent;return;
 }
 if(event.target.id==='practice-note'&&activeCase){draftFor(activeCase).note=event.target.value;persist();}
});
app.addEventListener('change',async event=>{
 const target=event.target;
 if(target.matches('[data-check]')&&activeCase){const d=draftFor(activeCase),set=new Set(d.checked);target.checked?set.add(Number(target.dataset.check)):set.delete(Number(target.dataset.check));d.checked=[...set];persist();}
 if(target.id==='critical-error'&&activeCase){draftFor(activeCase).critical=target.checked;persist();}
 if(target.id==='import-file'&&target.files?.[0]){
   try{const file=target.files[0];if(file.size>10*1024*1024)throw new Error('备份文件超过 10 MB');const next=validateBackup(JSON.parse(await file.text()),CASES);if(!confirm(`导入 ${next.sessions.length} 条训练记录？这会替换本机现有进度。建议先导出当前备份。`)){target.value='';return;}if(persist(next)){render();toast('备份已导入，复习队列已恢复');}}
   catch(error){toast('导入失败：'+error.message);}target.value='';
 }
});
app.addEventListener('submit',event=>{
 if(event.target.id!=='settings-form')return;event.preventDefault();const data=new FormData(event.target),next=structuredClone(state);
 next.settings={...next.settings,subject:data.get('subject'),examDate:data.get('examDate'),dailyMinutes:Number(data.get('dailyMinutes')),intensity:data.get('intensity')};
 try{validateBackup(next,CASES);}catch(error){toast(error.message);return;}
 delete next.plans[dateKey()];if(persist(next)){toast('安排已保存，今日病例已重新排好');render();}
});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;if(view==='settings')render();});
window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);
function updateConnection(){const el=document.querySelector('#connection-status');if(el){el.innerHTML=`<i class="dot"></i>${cacheStatus()}`;el.classList.toggle('pending',!cacheReady);}}
window.addEventListener('pagehide',flushDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft();else if(dateKey()!==renderedDate&&view!=='practice')render();});
window.addEventListener('storage',event=>{if(event.key!==STORAGE_KEY)return;try{const raw=JSON.parse(event.newValue),next=validateBackup(raw,CASES);next.plans=raw.plans??{};next.drafts=raw.drafts??{};state=next;render();toast('已读取另一窗口保存的进度');}catch(error){toast('另一窗口的进度格式有变化，请先备份');}});
window.addEventListener('hashchange',()=>{const hash=location.hash.slice(1);if(['today','cases','review','progress','settings'].includes(hash)&&view!==hash){flushDraft();activeCase=null;view=hash;render();window.scrollTo(0,0);}});
setInterval(()=>{if(view==='practice'&&activeCase){const el=document.querySelector('#practice-clock');if(el)el.textContent=timerText(elapsed(draftFor(activeCase)));}else if(dateKey()!==renderedDate)render();},1000);
view=['today','cases','review','progress','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'today';
render();
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('./sw.js').then(async()=>{
  await navigator.serviceWorker.ready;
  // Ready means the complete versioned app, including all cases, was cached atomically.
  cacheReady=true;updateConnection();
 }).catch(()=>{cacheReady=false;updateConnection();toast('离线缓存未完成，请联网重开一次');});
}
if(storageProblem)toast('现有记录无法读取或储存不可用，请先检查备份');
