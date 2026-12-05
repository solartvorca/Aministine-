"use strict";

/* ============ RHYMES ============ */
let rhymeDatabase={},rhymeGroups={};
let rhymeBackupOffered=false;
function downloadRhymeJson(filename,notify){
  try{
    const d={rhymeDatabase,rhymeGroups,exportedAt:new Date().toISOString()};
    const b=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});
    const u=URL.createObjectURL(b);
    const a=document.createElement('a');
    a.href=u;a.download=filename;
    document.body.appendChild(a);a.click();document.body.removeChild(a);
    URL.revokeObjectURL(u);
    if(notify)alert('Экспортировано!');
    return true;
  }catch(e){if(notify)alert('Ошибка экспорта: '+e.message);return false;}
}
function offerRhymeBackup(){if(rhymeBackupOffered)return;rhymeBackupOffered=true;downloadRhymeJson('rhyme_database_backup_'+new Date().toISOString().slice(0,10)+'.json',false);}
/* Пишем с проверкой: если браузер не принял данные (переполнение памяти браузера),
   откатываем файл к предыдущей версии и честно сообщаем — иначе новые слова
   тихо терялись после перезагрузки страницы. */
function saveRhymeDatabase(){
  const rd=JSON.stringify(rhymeDatabase),rg=JSON.stringify(rhymeGroups);
  return dictWriteMany({rhymeDatabase:rd,rhymeGroups:rg}).then(()=>{
    window.__storageSaveFailed=false;
    return true;
  }).catch(e=>{
    notifyStorageFailure(e,(rd.length+rg.length)*2,'рифм');
    offerRhymeBackup();
    return false;
  });
}
async function loadRhymeDatabase(){
  let d=null,g=null;
  try{d=await dictRead('rhymeDatabase');g=await dictRead('rhymeGroups');}catch(e){}
  if(!d&&!g)return;
  try{
    if(d)rhymeDatabase=JSON.parse(d)||{};
    if(g)rhymeGroups=JSON.parse(g)||{};
  }catch(e){
    /* Повреждённые данные не затираем, а откладываем копию — вдруг слова ещё можно спасти */
    try{ if(d)localStorage.setItem('rhymeDatabase_broken_'+Date.now(),d); }catch(e2){}
    rhymeDatabase={};rhymeGroups={};
    console.error('Словарь рифм не прочитался:',e);
    setTimeout(()=>alert('Словарь рифм в браузере не прочитался (данные повреждены). Испорченная копия сохранена в памяти браузера, словарь открыт пустым. Загрузи резервный файл через «Импорт словаря рифм».'),0);
  }
}

function getRhymePart(wordWithStress){
  const nfd = wordWithStress.normalize('NFD');
  const chars = Array.from(nfd);
  const vowelRegex = /[аеёиоуыэюя]/i;
  let stressIdx = -1;
  for (let i = 0; i < chars.length; i++){
    if (chars[i].charCodeAt(0) === 0x0301){ stressIdx = i; break; }
  }
  if (stressIdx === -1) {
    for (let i = 0; i < chars.length; i++) {
      if (chars[i].toLowerCase() === 'ё') { stressIdx = i; break; }
    }
  }
  if (stressIdx === -1) return null;
  let vowelIdx = -1;
  for (let i = stressIdx - 1; i >= 0; i--){
    if (vowelRegex.test(chars[i])){ vowelIdx = i; break; }
  }
  if (vowelIdx === -1) vowelIdx = stressIdx;
  let startIdx = vowelIdx;
  if (vowelIdx > 0){
    const prev = chars[vowelIdx - 1];
    if (prev.charCodeAt(0) !== 0x0301 &&
        !vowelRegex.test(prev) &&
        prev !== 'ь' && prev !== 'ъ'){
      startIdx = vowelIdx - 1;
    }
  }
  return chars.slice(startIdx).join('').normalize('NFC').replace(/\u0301/g, '');
}

function getStressPositionLenient(w){const n=w.normalize('NFD');const c=Array.from(n);const v=/[аеёиоуыэюя]/i;let si=-1;for(let i=0;i<c.length;i++){if(c[i].charCodeAt(0)===0x0301){si=i;break;}if(c[i].toLowerCase()==='ё'&&si===-1){si=i;}}if(si===-1)return null;let n2=0;for(let i=0;i<si;i++){if(v.test(c[i]))n2++;}return n2>0?n2:null;}

function loadRhymeList(){const t=document.getElementById('rhymeInput').value.trim();if(!t){alert('Вставь список рифм');return;}processRhymeText(t);}
function uploadRhymeFile(){const f=document.createElement('input');f.type='file';f.accept='.txt';f.onchange=e=>{const file=e.target.files[0];if(!file)return;const r=new FileReader();r.onload=ev=>processRhymeText(ev.target.result);r.readAsText(file,'UTF-8');};f.click();}

/* Отчёт об импорте словаря — на странице и в отдельном окне, чтобы человек видел
   не «Импортировано!», а сколько слов реально попало в словарь и сохранилось ли это. */
function importRhymeStatus(msg,isError){
  const el=document.getElementById('rhymeLoadStatus');
  if(el){el.style.color=isError?'#ff6b6b':'';el.textContent=msg;}
  setTimeout(()=>alert(msg),0);
}
function importRhymeFailed(msg){
  const el=document.getElementById('rhymeLoadStatus');
  if(el){el.style.color='#ff6b6b';el.textContent='❌ Импорт не выполнен: '+msg;}
  setTimeout(()=>alert('❌ Импорт не выполнен: '+msg),0);
  return false;
}
/* Импорт словаря рифм из файла «Экспорт словаря рифм».
   Раньше такой файл можно было случайно скормить кнопке «Загрузить рифмы» (список слов):
   оттуда вытаскивались только русские буквы, а ударения, rhymePart и группы терялись —
   словарь выглядел загруженным, но весил в разы меньше и рифмы переставали работать. */
async function importRhymeData(parsed){
  let db=null,groups=null;
  if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){
    if(parsed.rhymeDatabase&&typeof parsed.rhymeDatabase==='object') db=parsed.rhymeDatabase;
    else if(parsed.words&&typeof parsed.words==='object') db=parsed.words;
    else db=parsed;
    if(parsed.rhymeGroups&&typeof parsed.rhymeGroups==='object') groups=parsed.rhymeGroups;
  }
  if(!db) return importRhymeFailed('в файле не найден словарь рифм. Нужен файл, сохранённый кнопкой «Экспорт словаря рифм».');
  const normKey=w=>String(w).normalize('NFC').replace(/\u0301/g,'').toLowerCase().trim();
  pushDictHistory('Импорт словаря рифм',{
    rhymeKeys:Object.keys(db).map(normKey),
    groupIds:groups?Object.keys(groups):[]
  });
  const before=Object.keys(rhymeDatabase).length;
  let added=0,updated=0,skipped=0;
  const gidNew='g_import_'+Date.now();
  const looseWords=[];
  for(const raw in db){
    const key=normKey(raw);
    const e=db[raw];
    if(!key||!e||typeof e!=='object'||(e.value===undefined&&!e.rhymePart)){skipped++;continue;}
    const ex=rhymeDatabase[key];
    if(ex)updated++;else added++;
    const groupId=e.groupId||(ex&&ex.groupId)||gidNew;
    rhymeDatabase[key]={
      value:(typeof e.value==='number')?e.value:((ex&&typeof ex.value==='number')?ex.value:0),
      stress:(e.stress!==undefined&&e.stress!==null)?e.stress:((ex&&ex.stress)||null),
      syllables:(e.syllables!==undefined&&e.syllables!==null)?e.syllables:((ex&&ex.syllables)||null),
      rhymePart:e.rhymePart||(ex&&ex.rhymePart)||null,
      groupId:groupId
    };
    if(groupId===gidNew&&!ex) looseWords.push(key);
  }
  if(!added&&!updated) return importRhymeFailed('в файле нет ни одного слова с рифмами — это не файл «Экспорт словаря рифм». Словарь не изменён.');
  if(groups){
    for(const g in groups){
      const list=groups[g];
      if(!Array.isArray(list)||!list.length) continue;
      const clean=list.map(normKey).filter(w=>w&&rhymeDatabase[w]);
      if(clean.length) rhymeGroups[g]=clean;
    }
  }
  if(looseWords.length) rhymeGroups[gidNew]=looseWords;
  const saved=await saveRhymeDatabase();
  const total=Object.keys(rhymeDatabase).length;
  const kb=rhymeStoreSizeKb();
  updateRhymeDbInfo();
  updateRhymeSuggestions();
  updateDictUndoButtons();
  const head=`📂 Импорт словаря рифм: добавлено ${added}, обновлено ${updated}`+(skipped?`, пропущено ${skipped}`:'')+`. Всего ${total} слов (было ${before}), в браузере ≈ ${kb} КБ. `;
  importRhymeStatus(head+(saved
    ? '✅ Сохранено в браузере — после перезагрузки словарь останется.'
    : '❗ В браузере НЕ сохранилось: не хватает памяти браузера. Слова есть на странице, но после перезагрузки пропадут — сразу нажми «Экспорт словаря рифм» и сохрани файл.'),!saved);
  return saved;
}

async function processRhymeText(text){
  const raw=(text||'').trim();
  if(raw.startsWith('{')||raw.startsWith('[')){
    /* Это файл словаря (JSON), а не список слов — разбираем его как словарь,
       а не как текст, иначе теряются ударения, rhymePart и группы. */
    try{ return importRhymeData(JSON.parse(raw)); }
    catch(e){ return importRhymeFailed('файл похож на JSON словаря, но не читается: '+e.message); }
  }
  const cleaned = text.replace(/\([^)]*\)/g, ' ');
  const words = cleaned.match(/[А-Яа-яЁё\u0301]+/g) || [];
  if (!words.length){ alert('Слова не найдены'); return; }
  const parsed = [];
  const seen = new Set();
  for (const w of words){
    const hs = w.normalize('NFD').includes('\u0301') || w.toLowerCase().includes('ё');
    const n = w.normalize('NFC').replace(/\u0301/g, '').toLowerCase();
    if (n.length < 2) continue;
    if (seen.has(n)) continue;
    seen.add(n);
    const v = calculateWordValueRussian(n);
    const sp = hs ? getStressPositionLenient(w) : null;
    const sy = countVowels(n);
    const rp = hs ? getRhymePart(w) : null;
    parsed.push({ word: n, value: v, stress: sp, syllables: sy, rhymePart: rp });
  }
  if (!parsed.length){ alert('Слова не распознаны'); return; }

  const newGroupId = 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
  /* Новые слова попадают в группу слов с тем же rhymePart, а не в отдельную
     «пустую» группу — иначе ранее добавленное слово рифм к ним не видит. */
  const partGroup = {};
  for (const w in rhymeDatabase){
    const rp = rhymeDatabase[w] && rhymeDatabase[w].rhymePart;
    if (rp && !partGroup[rp]) partGroup[rp] = rhymeDatabase[w].groupId;
  }
  const plan = parsed.map(p => {
    const ex = rhymeDatabase[p.word];
    const gid = (ex && ex.groupId) || (p.rhymePart && partGroup[p.rhymePart]) || newGroupId;
    return { p, gid };
  });
  const touchedGroups = Array.from(new Set(plan.map(x => x.gid)));
  pushDictHistory(`Загрузка ${parsed.length} слов в рифмы`, {
    rhymeKeys: parsed.map(p => p.word),
    wordKeys: parsed.map(p => p.word),
    groupIds: touchedGroups
  });

  const newWords = [];
  for (const { p, gid } of plan){
    const ex = rhymeDatabase[p.word];
    rhymeDatabase[p.word] = {
      value: p.value,
      stress: p.stress || (ex && ex.stress) || null,
      syllables: p.syllables || (ex && ex.syllables) || null,
      rhymePart: p.rhymePart || (ex && ex.rhymePart) || null,
      groupId: gid
    };
    if (!ex) newWords.push(p.word);
    const g = rhymeGroups[gid] || (rhymeGroups[gid] = []);
    if (g.indexOf(p.word) === -1) g.push(p.word);
  }

  for (const p of parsed){
    if (!wordDatabase[p.word] || typeof wordDatabase[p.word] === 'number'){
      if (p.stress){
        wordDatabase[p.word] = { value: p.value, meter: determineMeter(p.stress, p.syllables), stress: p.stress, syllables: p.syllables };
      } else {
        wordDatabase[p.word] = p.value;
      }
    }
  }
  const dbOk = await saveDatabase();
  const savedOk = (await saveRhymeDatabase()) && dbOk;
  const statusEl = document.getElementById('rhymeLoadStatus');
  if(savedOk){
    if(statusEl){statusEl.style.color='';}
    if(statusEl)statusEl.textContent =
      `✅ Загружено и сохранено в браузере: ${parsed.length} слов (новых: ${newWords.length}). Всего: ${Object.keys(rhymeDatabase).length} слов, ${Object.keys(rhymeGroups).length} групп.`;
  }else if(statusEl){
    statusEl.textContent += ` Добавлено в эту страницу: ${parsed.length} слов (новых: ${newWords.length}), всего ${Object.keys(rhymeDatabase).length}. Но в браузере они НЕ сохранились — нажми «Экспорт словаря рифм» и сохрани файл.`;
  }
  updateRhymeDbInfo();
  updateRhymeSuggestions();
  updateDictUndoButtons();
}

/* Хвост слова от последней гласной до конца: «отец» → «ец», «морковь» → «овь».
   Нужен для слов без ударения: у них нет rhymePart, и раньше они находили рифмы
   только внутри той загрузки, где были добавлены. */
const rhymeTailCache = new Map();
function rhymeTailOf(w){
  const word=String(w||'').toLowerCase();
  let tail=rhymeTailCache.get(word);
  if (tail !== undefined) return tail;
  const m = word.match(/[аеёиоуыэюя][^аеёиоуыэюя]*$/);
  tail = m ? m[0] : '';
  rhymeTailCache.set(word, tail);
  return tail;
}
function findRhymesForWord(word){
  const key = (word||'').toLowerCase().normalize('NFC').replace(/\u0301/g,'').replace(/[^а-яё]/g,'');
  if (!key) return { word: key, rhymes: [] };
  const entry = rhymeDatabase[key];
  const rhymes = new Set();
  /* Общий хвост ищем всегда — даже если слово добавлено в другой загрузке */
  const tail = rhymeTailOf(key);
  if (tail.length >= 2){
    for (const w in rhymeDatabase){
      if (w === key) continue;
      if (rhymeTailOf(w) === tail) rhymes.add(w);
    }
  }
  if (entry){
    if (entry.groupId && rhymeGroups[entry.groupId]){
      for (const w of rhymeGroups[entry.groupId]) if (w !== key) rhymes.add(w);
    }
    if (entry.rhymePart){
      for (const w in rhymeDatabase){
        if (w === key) continue;
        if (rhymeDatabase[w].rhymePart === entry.rhymePart) rhymes.add(w);
      }
    }
    const endings = ['ют', 'ут', 'ат', 'ят', 'ёт', 'ет', 'ают', 'яют', 'уют', 'иют', 'еют', 'оют', 'ешь', 'ишь', 'ует', 'уют', 'еют', 'ает', 'яет'];
    for (const ending of endings) {
      if (key.endsWith(ending)) {
        for (const w in rhymeDatabase) {
          if (w === key) continue;
          if (w.endsWith(ending)) {
             if (w.length >= key.length - 2) rhymes.add(w);
          }
        }
        break;
      }
    }
  }
  return { word: key, rhymes: Array.from(rhymes) };
}

function getRhymeBase(){const v=parseInt(document.getElementById('rhymeBaseValue').value);return(isNaN(v)||v<2)?37:v;}
function getRhymeSuggestionLimit(){const el=document.getElementById('rhymeSuggestionLimit');if(!el)return 60;let v=parseInt(el.value,10);if(isNaN(v)||v<1)v=60;return v;}
function getRhymeSuggestionOrder(){const el=document.getElementById('rhymeSuggestionOrder');return el?el.value:'default';}
function applyRhymeSuggestionOrder(list){const ord=getRhymeSuggestionOrder();switch(ord){case 'random': return fisherYatesShuffle(list);case 'alpha-az': return [...list].sort((a,b)=>a.w.localeCompare(b.w,'ru'));case 'alpha-za': return [...list].sort((a,b)=>b.w.localeCompare(a.w,'ru'));default: return list;}}
function renderWordTags(container, items){const limit=getRhymeSuggestionLimit();const render=(arr)=>{for(const it of arr){const span=document.createElement('span');span.className='word-tag';span.textContent=`${it.w} (${it.val})`;span.onclick=()=>insertRhyme(it.w);container.appendChild(span);}};if(items.length>limit){render(items.slice(0,limit));const more=document.createElement('span');more.className='word-tag rhyme-show-all';more.textContent=`Показать все (${items.length})`;more.onclick=()=>{more.remove();render(items.slice(limit));};container.appendChild(more);}else{render(items);}}
function getCurrentLineIndex(ta){const pos=ta.selectionStart;return (ta.value.substring(0,pos).match(/\n/g)||[]).length;}
function getCurrentLineInfo(){const ta=document.getElementById('rhymeText');const lines=ta.value.split('\n');const idx=getCurrentLineIndex(ta);const line=lines[idx]||'';const words=line.match(/[А-Яа-яЁё]+/g)||[];const sum=words.reduce((s,w)=>s+calculateWordValue(w),0);return{idx,line,words,sum,totalLines:lines.length};}
function updateRhymeSuggestions(){const baseVal=getRhymeBase();document.getElementById('rhymeBaseLabel').textContent=baseVal;const {idx,words,sum}=getCurrentLineInfo();const rem=sum%baseVal;const lineComplete=words.length>0&&rem===0;document.getElementById('rhymeSum').textContent=sum;document.getElementById('rhymeNeed').textContent=lineComplete?0:(sum===0?baseVal:(baseVal-rem));const searchInput=document.getElementById('rhymeSearch');if(searchInput.value.trim()){showRhymesForWord(searchInput.value.trim(),'🔍 ручной поиск');return;}if(!lineComplete){showDictionaryForLine(sum,baseVal,words.length,idx);return;}const lastWord=words[words.length-1];showRhymesForWord(lastWord,`📝 строка ${idx+1} завершена (=${sum}) → рифма для следующей`);}
function showDictionaryForLine(lineSum,baseVal,wordCount,lineIdx){const output=document.getElementById('rhymeOutput');output.innerHTML='';if(wordCount===0){const banner=document.createElement('div');banner.className='rhyme-status-banner incomplete';banner.innerHTML=`<strong>📝 Строка ${lineIdx+1} — пустая</strong><br><span style="font-size:13px;opacity:.8;">Начни строку. Как только сумма достигнет кратности ${baseVal}, покажу рифмы.</span>`;output.appendChild(banner);const completers=[];for(const w in wordDatabase){if(w.length<2)continue;const val=getEntryValue(wordDatabase[w]);if(val===baseVal)completers.push({w,val});}if(completers.length){const ordered=applyRhymeSuggestionOrder(completers);const block=document.createElement('div');block.className='rhyme-group-block';block.innerHTML=`<div class="rhyme-group-header">Одним словом до ${baseVal} (${ordered.length})</div>`;const body=document.createElement('div');body.className='rhyme-group-body';renderWordTags(body,ordered);block.appendChild(body);output.appendChild(block);}else{const p=document.createElement('p');p.className='hint';p.textContent=`Слов со значением ${baseVal} нет — пиши любое, я подскажу как завершить строку.`;output.appendChild(p);}return;}const need1=baseVal-(lineSum%baseVal);const targets=[{need:need1,total:lineSum+need1},{need:need1+baseVal,total:lineSum+need1+baseVal}];const banner=document.createElement('div');banner.className='rhyme-status-banner incomplete';banner.innerHTML=`<strong>📝 Строка ${lineIdx+1} — не завершена</strong> — сумма: <b>${lineSum}</b><br><span style="font-size:13px;opacity:.8;">Добавь слово, чтобы набрать кратность ${baseVal}. После этого покажу рифмы.</span>`;output.appendChild(banner);let hasAny=false;for(const t of targets){let words=findDictionaryWords(t.need,baseVal);if(!words.length)continue;hasAny=true;const isFallback=words.isFallback===true;words=applyRhymeSuggestionOrder(words);const block=document.createElement('div');block.className='rhyme-group-block';block.innerHTML=`<div class="rhyme-group-header">Добавь ${t.need} → строка = ${t.total}${isFallback?' (по остатку)':''} (${words.length})</div>`;const body=document.createElement('div');body.className='rhyme-group-body';renderWordTags(body,words);block.appendChild(body);output.appendChild(block);}if(!hasAny){const p=document.createElement('p');p.className='hint';p.textContent='Нет слов нужного значения в словаре. Загрузи их или измени основу.';output.appendChild(p);}}
function findDictionaryWords(need,baseVal){const exact=[];for(const w in wordDatabase){if(w.length<2)continue;const val=getEntryValue(wordDatabase[w]);if(val===need)exact.push({w,val});}if(exact.length)return exact;const targetRem=((need%baseVal)+baseVal)%baseVal;const fallback=[];for(const w in wordDatabase){if(w.length<2)continue;const val=getEntryValue(wordDatabase[w]);if(val<=0)continue;if(((val%baseVal)+baseVal)%baseVal===targetRem)fallback.push({w,val});}fallback.isFallback=true;return fallback;}
function showRhymesForWord(word,label){
  const output=document.getElementById('rhymeOutput');output.innerHTML='';
  const baseVal=getRhymeBase();
  const {word:key,rhymes}=findRhymesForWord(word);
  if(!rhymes.length){
    const banner=document.createElement('div');banner.className='rhyme-status-banner complete';
    const msg=rhymeDatabase[key]?`Рифм к «${key}» пока нет. Загрузи список рифм с этим словом.`:`Слово «${key}» отсутствует в словаре рифм.`;
    banner.innerHTML=`<strong>«${key}»</strong> — ${label}<br><span style="font-size:13px;opacity:.8;">${msg}</span>`;
    output.appendChild(banner);return;
  }
  let items=rhymes.map(w=>({w,val:rhymeDatabase[w].value}));
  const ord=getRhymeSuggestionOrder();if(ord==='default')items.sort((a,b)=>a.val-b.val);
  const ordered=applyRhymeSuggestionOrder(items);
  const rp=rhymeDatabase[key]&&rhymeDatabase[key].rhymePart;
  const banner=document.createElement('div');banner.className='rhyme-status-banner complete';
  banner.innerHTML=`<strong>Рифмы для «${key}»</strong> — ${rhymes.length} вариантов${rp?` <span style="font-size:12px;opacity:.75;">(ключ: -${rp})</span>`:''} <span class="rhyme-source-badge" style="margin-left:6px;">${label}</span><br><span style="font-size:13px;opacity:.8;">Клик по слову — вставит в текущую строку. Значения помогут вписать в ${baseVal}.</span>`;
  output.appendChild(banner);
  const block=document.createElement('div');block.className='rhyme-group-block';
  const body=document.createElement('div');body.className='rhyme-group-body';
  renderWordTags(body,ordered);block.appendChild(body);output.appendChild(block);
}

function insertRhyme(word){const ta=document.getElementById('rhymeText');const pos=ta.selectionStart;const before=ta.value.substring(0,pos);const after=ta.value.substring(ta.selectionEnd);const sep=(before.length&&!/\s$/.test(before))?' ':'';const sepAfter=(after.length&&!/^\s/.test(after))?' ':'';ta.value=before+sep+word+sepAfter+after;const newPos=pos+sep.length+word.length;ta.focus();ta.selectionStart=ta.selectionEnd=newPos;updateRhymeSuggestions();}
function rhymeStoreSizeKb(){try{return formatStorageKb((JSON.stringify(rhymeDatabase).length+JSON.stringify(rhymeGroups).length)*2);}catch(e){return 0;}}
function updateRhymeDbInfo(){const i=document.getElementById('rhymeDbInfo');if(!i)return;const wc=Object.keys(rhymeDatabase).length;const gc=Object.keys(rhymeGroups).length;const kb=rhymeStoreSizeKb();i.textContent=`📚 Словарь рифм: ${wc} слов, ${gc} групп · в памяти браузера ≈ ${kb} КБ`;}
/* Проверка: то, что лежит в памяти браузера, совпадает с тем, что сейчас на странице */
async function checkRhymeStorage(){
  const out=document.getElementById('rhymeLoadStatus');
  let d=null,g=null;
  try{d=await dictRead('rhymeDatabase');g=await dictRead('rhymeGroups');}catch(e){}
  if(d===null&&g===null){
    if(out){out.style.color='#ff6b6b';out.textContent='❗ В браузере нет сохранённого словаря рифм — после перезагрузки он будет пустым. Нажми «Экспорт словаря рифм» и сохрани файл.';}
    return;
  }
  let savedWords=0,savedGroups=0,broken=false;
  try{savedWords=Object.keys(JSON.parse(d||'{}')).length;savedGroups=Object.keys(JSON.parse(g||'{}')).length;}catch(e){broken=true;}
  const memWords=Object.keys(rhymeDatabase).length;
  const kb=rhymeStoreSizeKb();
  if(out)out.style.color=broken?'#ff6b6b':'';
  if(!out)return;
  if(broken){out.textContent='❗ Сохранённые данные повреждены и не читаются. Загрузи резервный файл через «Импорт словаря рифм».';return;}
  out.textContent=(savedWords===memWords)
    ? `✅ Проверка пройдена: в ${dictStoreLabel()} сохранено ${savedWords} слов и ${savedGroups} групп (≈ ${kb} КБ). Совпадает со страницей — слова не потеряются при перезагрузке.`
    : `❗ В ${dictStoreLabel()} сохранено ${savedWords} слов, а на странице ${memWords} — часть слов не сохранена. Нажми «Загрузить рифмы» ещё раз или сделай «Экспорт словаря рифм».`;
}

function exportRhymeDatabase(){downloadRhymeJson('rhyme_database.json',true);}
function importRhymeDatabase(){const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=e=>{const file=e.target.files[0];if(!file)return;const r=new FileReader();r.onload=async ev=>{try{await importRhymeData(JSON.parse(ev.target.result));}catch(err){importRhymeFailed('файл не читается как JSON: '+err.message);}};r.readAsText(file);};f.click();}
function clearRhymeDatabase(){if(!confirm('Очистить словарь рифм?'))return;pushDictHistory('Очистка словаря рифм');rhymeDatabase={};rhymeGroups={};saveRhymeDatabase();updateRhymeDbInfo();updateRhymeSuggestions();updateDictUndoButtons();document.getElementById('rhymeLoadStatus').textContent='';}

function rebuildRhymeParts(){
  if(!confirm('Пересчитать rhymePart у всех слов в базе? Группы не изменятся.')) return;
  pushDictHistory('Пересборка rhymePart');
  let fixed = 0, total = 0;
  for (const w in rhymeDatabase){
    const e = rhymeDatabase[w];
    if (!e || !e.stress) continue;
    total++;
    const withStress = applyStressBySyllable(w, e.stress);
    if (!withStress) continue;
    const newRp = getRhymePart(withStress);
    if (newRp && newRp !== e.rhymePart){
      e.rhymePart = newRp;
      fixed++;
    }
  }
  saveRhymeDatabase();
  updateRhymeDbInfo();
  updateRhymeSuggestions();
  updateDictUndoButtons();
  alert(`Пересобрано. Всего со stress: ${total}. Обновлено rhymePart: ${fixed}.`);
}

function applyStressBySyllable(word, stressN){
  const nfd = word.normalize('NFD');
  const chars = Array.from(nfd);
  const vowelRegex = /[аеёиоуыэюя]/i;
  let count = 0;
  for (let i = 0; i < chars.length; i++){
    if (vowelRegex.test(chars[i])){
      count++;
      if (count === stressN){
        chars.splice(i + 1, 0, '\u0301');
        return chars.join('').normalize('NFC');
      }
    }
  }
  return null;
}

function splitGroupsByRhymePart(){
  if(!confirm('Разбить все группы заново по rhymePart?')) return;
  pushDictHistory('Разбивка групп по rhymePart');
  const byRp = {};
  let noRp = 0;
  for (const w in rhymeDatabase){
    const e = rhymeDatabase[w];
    if (!e) continue;
    let rp = e.rhymePart;
    if (!rp && e.stress){
      const withStress = applyStressBySyllable(w, e.stress);
      if (withStress) rp = getRhymePart(withStress);
    }
    if (!rp){ noRp++; continue; }
    e.rhymePart = rp;
    if (!byRp[rp]) byRp[rp] = [];
    byRp[rp].push(w);
  }
  const newGroups = {};
  let i = 0;
  for (const rp in byRp){
    const gid = 'g_' + Date.now() + '_rp' + (++i);
    newGroups[gid] = byRp[rp];
    for (const w of byRp[rp]) rhymeDatabase[w].groupId = gid;
  }
  rhymeGroups = newGroups;
  saveRhymeDatabase();
  updateRhymeDbInfo();
  updateRhymeSuggestions();
  updateDictUndoButtons();
  alert(`Разбито на ${Object.keys(newGroups).length} групп по rhymePart. Слов без rhymePart: ${noRp}.`);
}

function applyRhymeDisplayMode(mode){const p=document.getElementById('rhymeSearchPanel');if(!p)return;p.classList.remove('mode-sticky','mode-inline','mode-bottom','mode-overlay');p.classList.add('mode-'+mode);p.classList.remove('hidden');const s=document.getElementById('rhymeDisplayMode');if(s)s.value=mode;const b=document.getElementById('rhymeShowBtn');if(b)b.style.display='none';try{localStorage.setItem('rhyme_display_mode',mode);}catch(e){}}
function changeRhymeDisplayMode(m){applyRhymeDisplayMode(m);}
function hideRhymePanel(){const p=document.getElementById('rhymeSearchPanel');if(p)p.classList.add('hidden');const b=document.getElementById('rhymeShowBtn');if(b)b.style.display='block';}
function showRhymePanel(){const p=document.getElementById('rhymeSearchPanel');if(p)p.classList.remove('hidden');const b=document.getElementById('rhymeShowBtn');if(b)b.style.display='none';}

/* ИСТОРИЯ */
const DICT_HISTORY_MAX=30;
const DICT_HISTORY_MAX_CHARS=3000000;
let dictHistory=[];
let dictHistoryChars=0;
let dictHistoryBusy=false;
function snapshotDictionaries(){return{wordDatabase:JSON.parse(JSON.stringify(wordDatabase)),rhymeDatabase:JSON.parse(JSON.stringify(rhymeDatabase)),rhymeGroups:JSON.parse(JSON.stringify(rhymeGroups))};}
function dictCloneEntry(v){ return v===undefined||v===null ? null : JSON.parse(JSON.stringify(v)); }
/* Запись истории для загрузки/импорта: запоминаем только те слова и группы,
   которые это действие меняет. Раньше при большом словаре снимок не влезал
   в лимит и отмена молча не записывалась — кнопка оставалась мёртвой. */
function makeDictDelta(keys, groupIds){
  const rec={kind:'delta',rhyme:{},word:{},groups:{}};
  const uk=Array.from(new Set(keys||[])).filter(Boolean);
  for(const k of uk){ rec.rhyme[k]=dictCloneEntry(rhymeDatabase[k]); rec.word[k]=dictCloneEntry(wordDatabase[k]); }
  for(const g of Array.from(new Set(groupIds||[])).filter(Boolean)) rec.groups[g]=dictCloneEntry(rhymeGroups[g]);
  return rec;
}
/* Снимок всего словаря перед действием — тяжёлая штука. На телефоне десятки
   таких копий переполняли память. Там, где известно, что именно меняется,
   пишем маленькую запись-разницу; полный снимок остаётся для редких действий. */
function pushDictHistory(label,opts){if(dictHistoryBusy)return;try{let rec;if(opts&&(opts.rhymeKeys||opts.wordKeys||opts.groupIds)){rec=makeDictDelta([].concat(opts.rhymeKeys||[],opts.wordKeys||[]),opts.groupIds||[]);}else{const snap=snapshotDictionaries();rec={kind:'snapshot',...snap};}let size=0;try{size=JSON.stringify(rec).length;}catch(e){size=0;}if(size>DICT_HISTORY_MAX_CHARS&&rec.kind==='snapshot'){/* словарь огромный: вторая копия его в памяти только мешает работе */return;}rec._size=size;dictHistory.push({label,...rec,ts:Date.now()});dictHistoryChars+=size;while(dictHistory.length>DICT_HISTORY_MAX||(dictHistoryChars>DICT_HISTORY_MAX_CHARS&&dictHistory.length>1)){const old=dictHistory.shift();dictHistoryChars-=old&&old._size||0;}updateDictUndoButtons();}catch(e){console.error('pushDictHistory:',e);}}
function updateDictUndoButtons(){const btns=[document.getElementById('rhymeUndoBtn'),document.getElementById('rhymeUndoBtn2')];const has=dictHistory.length>0;for(const b of btns){if(!b)continue;b.disabled=!has;b.textContent=has?`↩️ Отменить: ${dictHistory[dictHistory.length-1].label} (${dictHistory.length})`:'↩️ Отменить действие со словарём';}}
function undoDictionaryAction(){
  if(!dictHistory.length){alert('Нечего отменять.');return;}
  const last=dictHistory.pop();
  dictHistoryChars-=last&&last._size||0;
  dictHistoryBusy=true;
  try{
    if(last.kind==='delta'){
      for(const k in last.rhyme){ if(last.rhyme[k]===null) delete rhymeDatabase[k]; else rhymeDatabase[k]=last.rhyme[k]; }
      for(const k in last.word){ if(last.word[k]===null) delete wordDatabase[k]; else wordDatabase[k]=last.word[k]; }
      for(const g in last.groups){ if(last.groups[g]===null) delete rhymeGroups[g]; else rhymeGroups[g]=last.groups[g]; }
    }else{
      wordDatabase=last.wordDatabase||{};
      rhymeDatabase=last.rhymeDatabase||{};
      rhymeGroups=last.rhymeGroups||{};
    }
    saveDatabase();
    saveRhymeDatabase();
    updateRhymeDbInfo();
    updateInfoAndSuggestions();
    updateRhymeSuggestions();
    const status=document.getElementById('rhymeLoadStatus');
    if(status){status.textContent=`↩️ Отменено: «${last.label}».`;status.style.color='var(--accent)';}
  }finally{dictHistoryBusy=false;updateDictUndoButtons();}
}
