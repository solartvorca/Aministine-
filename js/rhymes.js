"use strict";

/* ============ RHYMES ============ */
let rhymeDatabase={},rhymeGroups={};
function saveRhymeDatabase(){try{localStorage.setItem('rhymeDatabase',JSON.stringify(rhymeDatabase));localStorage.setItem('rhymeGroups',JSON.stringify(rhymeGroups));}catch(e){}}
function loadRhymeDatabase(){try{const d=localStorage.getItem('rhymeDatabase');const g=localStorage.getItem('rhymeGroups');if(d)rhymeDatabase=JSON.parse(d)||{};if(g)rhymeGroups=JSON.parse(g)||{};}catch(e){rhymeDatabase={};rhymeGroups={};}}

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

function processRhymeText(text){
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

  pushDictHistory(`Загрузка ${parsed.length} слов в рифмы`);

  const newGroupId = 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
  const newWords = [];
  for (const p of parsed){
    const ex = rhymeDatabase[p.word];
    rhymeDatabase[p.word] = {
      value: p.value,
      stress: p.stress || (ex && ex.stress) || null,
      syllables: p.syllables || (ex && ex.syllables) || null,
      rhymePart: p.rhymePart || (ex && ex.rhymePart) || null,
      groupId: (ex && ex.groupId) || newGroupId
    };
    if (!ex) newWords.push(p.word);
  }
  rhymeGroups[newGroupId] = newWords;

  for (const p of parsed){
    if (!wordDatabase[p.word] || typeof wordDatabase[p.word] === 'number'){
      if (p.stress){
        wordDatabase[p.word] = { value: p.value, meter: determineMeter(p.stress, p.syllables), stress: p.stress, syllables: p.syllables };
      } else {
        wordDatabase[p.word] = p.value;
      }
    }
  }
  saveDatabase();
  saveRhymeDatabase();
  document.getElementById('rhymeLoadStatus').textContent =
    `✅ Загружено ${parsed.length} слов (новых: ${newWords.length}). Всего: ${Object.keys(rhymeDatabase).length} слов, ${Object.keys(rhymeGroups).length} групп.`;
  updateRhymeDbInfo();
  updateRhymeSuggestions();
  updateDictUndoButtons();
}

function findRhymesForWord(word){
  const key = (word||'').toLowerCase().normalize('NFC').replace(/\u0301/g,'').replace(/[^а-яё]/g,'');
  if (!key) return { word: key, rhymes: [] };
  const entry = rhymeDatabase[key];
  const rhymes = new Set();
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
function updateRhymeDbInfo(){const i=document.getElementById('rhymeDbInfo');if(!i)return;const wc=Object.keys(rhymeDatabase).length;const gc=Object.keys(rhymeGroups).length;i.textContent=`📚 Словарь рифм: ${wc} слов, ${gc} групп`;}

function exportRhymeDatabase(){const d={rhymeDatabase,rhymeGroups,exportedAt:new Date().toISOString()};const b=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download='rhyme_database.json';document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(u);alert('Экспортировано!');}
function importRhymeDatabase(){const f=document.createElement('input');f.type='file';f.accept='.json';f.onchange=e=>{const file=e.target.files[0];if(!file)return;const r=new FileReader();r.onload=ev=>{try{const d=JSON.parse(ev.target.result);pushDictHistory('Импорт словаря рифм');if(d.rhymeDatabase)Object.assign(rhymeDatabase,d.rhymeDatabase);if(d.rhymeGroups)Object.assign(rhymeGroups,d.rhymeGroups);saveRhymeDatabase();updateRhymeDbInfo();updateRhymeSuggestions();updateDictUndoButtons();alert('Импортировано!');}catch(e){alert('Ошибка: '+e.message);}};r.readAsText(file);};f.click();}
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
let dictHistory=[];
let dictHistoryBusy=false;
function snapshotDictionaries(){return{wordDatabase:JSON.parse(JSON.stringify(wordDatabase)),rhymeDatabase:JSON.parse(JSON.stringify(rhymeDatabase)),rhymeGroups:JSON.parse(JSON.stringify(rhymeGroups))};}
function pushDictHistory(label){if(dictHistoryBusy)return;try{const snap=snapshotDictionaries();dictHistory.push({label,...snap,ts:Date.now()});if(dictHistory.length>DICT_HISTORY_MAX)dictHistory.shift();updateDictUndoButtons();}catch(e){console.error('pushDictHistory:',e);}}
function updateDictUndoButtons(){const btns=[document.getElementById('rhymeUndoBtn'),document.getElementById('rhymeUndoBtn2')];const has=dictHistory.length>0;for(const b of btns){if(!b)continue;b.disabled=!has;b.textContent=has?`↩️ Отменить: ${dictHistory[dictHistory.length-1].label} (${dictHistory.length})`:'↩️ Отменить действие со словарём';}}
function undoDictionaryAction(){if(!dictHistory.length){alert('Нечего отменять.');return;}const last=dictHistory.pop();dictHistoryBusy=true;try{wordDatabase=last.wordDatabase||{};rhymeDatabase=last.rhymeDatabase||{};rhymeGroups=last.rhymeGroups||{};saveDatabase();saveRhymeDatabase();updateRhymeDbInfo();updateInfoAndSuggestions();updateRhymeSuggestions();const status=document.getElementById('rhymeLoadStatus');if(status){status.textContent=`↩️ Отменено: «${last.label}».`;status.style.color='var(--accent)';}}finally{dictHistoryBusy=false;updateDictUndoButtons();}}
