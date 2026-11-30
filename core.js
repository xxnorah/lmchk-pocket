export const INTERVALS = [1, 3, 7, 14, 30, 60];
export const SUBJECTS = { Medicine: '内科', Surgery: '外科', OBGYN: '妇产科', Pediatrics: '儿科' };
export const STORAGE_KEY = 'lmchk-pocket-v1';

export function dateKey(time = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).format(time);
}
export function addDays(day, days) {
  const d = new Date(`${day}T12:00:00+08:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}
export function dayDiff(from, to) { return Math.round((Date.parse(`${to}T12:00:00+08:00`) - Date.parse(`${from}T12:00:00+08:00`))/86400000); }
export function phaseOn(day) {
  if(day < '2027-01-05') return 'Medicine';
  if(day < '2027-02-02') return 'Surgery';
  if(day < '2027-02-23') return 'OBGYN';
  if(day < '2027-03-16') return 'Pediatrics';
  return 'Mixed';
}
export function shortTarget(day) { return day >= '2027-04-06' ? 3 : day >= '2027-03-16' ? 2 : 1; }
export function initialState() {
  return {schema_version:1, settings:{subject:'auto',examDate:'',dailyMinutes:120,reminderTime:'20:00',intensity:'auto'},sessions:[],cards:{},plans:{},drafts:{},lastBackup:null};
}
export function schedule(previous, rating, critical, today) {
  if(!Number.isInteger(rating) || rating<0 || rating>3) throw new Error('无效掌握等级');
  const successful = rating>=2 && !critical;
  const index = successful ? Math.min(previous?.nextIntervalIndex ?? 0, INTERVALS.length-1) : 0;
  const interval = successful ? INTERVALS[index] : 1;
  return {attempts:(previous?.attempts??0)+1, rating, critical:!!critical, lastPractised:today, lastSuccess:successful?today:(previous?.lastSuccess??null),nextIntervalIndex:successful?Math.min(index+1,INTERVALS.length-1):0, due:addDays(today,interval)};
}
export function dueCards(state, cases, today) {
  return cases.filter(c => state.cards[c.id]?.due <= today).sort((a,b)=>{
    const x=state.cards[a.id],y=state.cards[b.id];
    return Number(y.critical)-Number(x.critical) || x.due.localeCompare(y.due) || a.priority-b.priority || a.id.localeCompare(b.id);
  });
}
export function makePlan(state, cases, today) {
  const subject = state.settings.subject==='auto' ? phaseOn(today) : state.settings.subject;
  const due=dueCards(state,cases,today);
  const pool=cases.filter(c=>subject==='Mixed'||c.subject===subject);
  const recent=state.sessions.filter(s=>s.date>=addDays(today,-6)&&s.date<=today).slice(-3);
  const readyToIncrease=recent.length===3&&recent.every(s=>s.rating>=2&&!s.critical)&&due.length<=4;
  const nShort=state.settings.intensity==='auto'?(readyToIncrease?shortTarget(today):1):Number(state.settings.intensity);
  const selected=[];
  for(const [type,count] of [['short',nShort],['long',1]]) {
    const candidates=[...due.filter(c=>c.type===type),...pool.filter(c=>c.type===type && !state.cards[c.id]).sort((a,b)=>a.priority-b.priority),...pool.filter(c=>c.type===type).sort((a,b)=>(state.cards[a.id]?.lastPractised??'').localeCompare(state.cards[b.id]?.lastPractised??''))];
    for(const c of candidates) {
      if(selected.filter(x=>x.type===type).length>=count)break;
      if(!selected.some(x=>x.id===c.id))selected.push({id:c.id,type:c.type,reason:state.cards[c.id]?.due<=today?'到期复习':state.cards[c.id]?'巩固重练':'新病例'});
    }
  }
  return {date:today,subject,items:selected};
}
export function applySession(state, cases, input) {
  const c=cases.find(x=>x.id===input.caseId);
  if(!c)throw new Error('病例不存在');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date))throw new Error('日期无效');
  const next=structuredClone(state);
  next.cards[c.id]=schedule(next.cards[c.id],input.rating,input.critical,input.date);
  next.sessions.push({...input,id:input.id??crypto.randomUUID(),subject:c.subject,type:c.type});
  delete next.drafts[c.id];
  return next;
}
function validDay(s) { return typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)); }
export function validateBackup(value, cases) {
  if(!value||value.schema_version!==1||!value.settings||!Array.isArray(value.sessions)||!value.cards||typeof value.cards!=='object'||Array.isArray(value.cards))throw new Error('不是此工具的有效备份');
  if(value.sessions.length>100000)throw new Error('记录过多');
  const ids=new Set(cases.map(x=>x.id));
  const ratings=x=>Number.isInteger(x)&&x>=0&&x<=3;
  const settings=value.settings;
  if(!['auto','Mixed',...Object.keys(SUBJECTS)].includes(settings.subject)||!['auto','1','2','3'].includes(String(settings.intensity))||!Number.isInteger(settings.dailyMinutes)||settings.dailyMinutes<20||settings.dailyMinutes>600||!/^([01]\d|2[0-3]):[0-5]\d$/.test(settings.reminderTime)||settings.examDate && !validDay(settings.examDate))throw new Error('备份设置无效');
  for(const s of value.sessions)if(!s||!ids.has(s.caseId)||!validDay(s.date)||!ratings(s.rating)||typeof s.critical!=='boolean'||typeof s.id!=='string'||!Number.isFinite(s.seconds)||s.seconds<0||typeof s.note!=='string'||s.note.length>20000||!Array.isArray(s.checked)||s.checked.some(x=>!Number.isInteger(x)||x<0||x>100))throw new Error('备份训练记录无效或包含未安装的病例');
  for(const [id,card]of Object.entries(value.cards))if(!ids.has(id)||!card||!validDay(card.due)||!validDay(card.lastPractised)||!ratings(card.rating)||!Number.isInteger(card.attempts)||card.attempts<1||!Number.isInteger(card.nextIntervalIndex)||card.nextIntervalIndex<0||card.nextIntervalIndex>=INTERVALS.length||typeof card.critical!=='boolean')throw new Error('备份复习计划无效');
  // Plans and drafts are ephemeral. Recompute them rather than trusting imported HTML or timer state.
  return {...initialState(),settings:{...initialState().settings,...settings},sessions:value.sessions.map(s=>({...s})),cards:structuredClone(value.cards),lastBackup:typeof value.lastBackup==='string'?value.lastBackup:null};
}
export function calendarFile(start, time, days=30, url='') {
  if(!validDay(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('提醒时间无效');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//LMCHK Pocket//Study Reminder//ZH','CALSCALE:GREGORIAN'];
  for(let i=0;i<days;i++) {
    const day=addDays(start,i),local=`${day}T${time}:00+08:00`;
    const utc=new Date(local).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    lines.push('BEGIN:VEVENT',`UID:lmchk-study-${day}-${time.replace(':','')}@pocket.local`,`DTSTAMP:${stamp}`,`DTSTART:${utc}`,'DURATION:PT2H','SUMMARY:LMCHK：每日病例与到期复习',`DESCRIPTION:粤语问诊、英语汇报答辩。先看今日到期任务。${url?'\\n'+url:''}`,'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:开始今天的 LMCHK 复习','END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const encoder=new TextEncoder();
  // RFC 5545: fold at 75 octets without splitting multibyte Chinese characters.
  return lines.map(line=>{let result='',length=0;for(const char of line){const n=encoder.encode(char).length;if(length+n>75){result+='\r\n ';length=1;}result+=char;length+=n;}return result;}).join('\r\n')+'\r\n';
}
