"use strict";

/* ===== ИГРА «СТРОКИ И ЦИФРЫ» =====
   На экране одна строка загруженного текста. У каждой буквы строки есть цифра
   (1–9, по порядку первого появления буквы в строке). Нажимаешь цифры по
   порядку букв — строка проходит. Ошибся: в строгом режиме строка начинается
   заново, в лёгком даётся три попытки. Третий режим — клавиши с самими буквами. */

const DT_DEFAULT_TEXT = `Чистый дух
Всё и ничто
Истина пустота
И ничего
Живо бытие

Ибо Свобода Простора
Отсутствие я
Осознание
своей природы дома

Звука неделимого
О Единое
В центре Господь
Простора

Север Юг
Запад восток
Присутствие
Вечное
Сил совершенное

Сей Ничто
что возможно
почувствовать
И познать
направить внимание
описав

Чистое осознавание
истиной природы
тишина
Безмолвие
Простора

Эй Чем ты осознаёшь
всё и ничто
Осознавание
осознания себя есть

Просто есть сердце
Нежно Свидетель
чувств настоящего
Не рождённое ничего

Потенциал чистый дух
Просто Ра
Свет знания
Квантовое сознание

Кто Абсолют
Единое космическое
Осознание
магнетизм

Точка света
Которое Точка
нулевого магнетизма
есть`;

const DT_ATTEMPTS = 3;

/* ===== ГАРМОНИЯ =====
   Три способа звучания цифр: 1) частоты вознесения, 2) квинтовый круг —
   каждой цифре свой аккорд, 3) ноты выбранного лада и тональности. */
const DT_KEYS = ['До','До♯','Ре','Ми♭','Ми','Фа','Фа♯','Соль','Ля♭','Ля','Си♭','Си'];
const DT_SHARP_KEYS = ['До','До♯','Ре','Ре♯','Ми','Фа','Фа♯','Соль','Соль♯','Ля','Ля♯','Си'];
const DT_SHARP_KEY_PCS = [7, 2, 9, 4, 11, 6, 1];

/* Имя ноты: в диезных тональностях — с диезами, в остальных — с бемолями */
function dtPcName(pc){
  const idx = ((pc % 12) + 12) % 12;
  return (DT_SHARP_KEY_PCS.indexOf(dtHKey) !== -1) ? DT_SHARP_KEYS[idx] : DT_KEYS[idx];
}
const DT_MODES = {
  major:      { name: 'Мажор',          steps: [0, 2, 4, 5, 7, 9, 11] },
  minor:      { name: 'Минор',          steps: [0, 2, 3, 5, 7, 8, 10] },
  dorian:     { name: 'Дорийский',      steps: [0, 2, 3, 5, 7, 9, 10] },
  phrygian:   { name: 'Фригийский',     steps: [0, 1, 3, 5, 7, 8, 10] },
  lydian:     { name: 'Лидийский',      steps: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: 'Миксолидийский', steps: [0, 2, 4, 5, 7, 9, 10] },
  locrian:    { name: 'Локрийский',     steps: [0, 1, 3, 5, 6, 8, 10] }
};
/* Порядок ступеней по квинтам вверх: I → V → ii → vi → iii → vii → IV */
const DT_FIFTH_DEGREES = [0, 4, 1, 5, 2, 6, 3];

/* 9 частот вознесения — по одной на каждую цифру клавиши */
function dtFreqOf(digit){
  const i = parseInt(digit, 10) - 1;
  if (typeof solfeggioFreqs !== 'undefined' && solfeggioFreqs[i]) return solfeggioFreqs[i].freq;
  return [174, 285, 369, 417, 528, 639, 741, 852, 963][i] || 0;
}

/* короткий звук частоты при нажатии клавиши */
function dtPlayFreq(digit){
  const f = dtFreqOf(digit);
  if (!f || typeof playTone !== 'function') return;
  try{
    playTone(f, f + ' Hz');
    setTimeout(function(){ if (typeof releaseSolfTone === 'function') releaseSolfTone(f); }, 450);
  }catch(e){}
}

let dtLines = [];
let dtLineIdx = 0;
let dtPos = 0;
let dtMistakes = 0;
let dtDone = 0;
let dtErrors = 0;
let dtHard = true;
let dtLetterKeys = false;
let dtMapLetters = [];
let dtSound = 'solf';          // 'solf' | 'circle' | 'scale'
let dtHKey = 0;                // тональность: 0 = До
let dtHMode = 'major';         // лад
let dtChordMap = {};           // цифра → аккорд квинтового круга
let dtScaleMap = {};           // цифра → нота лада
let dtHarmOrder = [];          // порядок цифр по квинтовому кругу

function dtIsLetter(ch){
  return /^[А-ЯЁ]$/i.test(ch || '');
}

function dtSplitLines(text){
  return String(text || '').split(/\r?\n/)
    .map(function(s){ return s.trim(); })
    .map(function(s){ return s.replace(/\s+/g, ' '); })
    .filter(function(s){ return s.length > 0 && /[А-ЯЁ]/i.test(s); });
}

function dtCurrentLine(){
  return dtLines[dtLineIdx] || '';
}

function dtNextLetterIndex(chars, from){
  for (let i = from; i < chars.length; i++){
    if (dtIsLetter(chars[i])) return i;
  }
  return chars.length;
}

function dtLoadText(){
  let saved = LS.get('digits_text', '');
  if (!saved) saved = DT_DEFAULT_TEXT;
  dtLines = dtSplitLines(saved);
  const ta = document.getElementById('dtTextInput');
  if (ta) ta.value = saved;
  const savedLine = parseInt(LS.get('digits_line', '0'), 10);
  dtLineIdx = (!isNaN(savedLine) && savedLine >= 0 && savedLine < dtLines.length) ? savedLine : 0;
  dtPos = 0;
  dtMistakes = 0;
}

function dtInit(){
  if (window.__dtReady) { dtRender(); return; }
  window.__dtReady = true;
  dtHard = LS.get('digits_hard', '1') !== '0';
  dtLetterKeys = LS.get('digits_keys', 'digits') === 'letters';
  dtSound = LS.get('digits_sound', 'solf');
  if (dtSound !== 'circle' && dtSound !== 'scale') dtSound = 'solf';
  const hk = parseInt(LS.get('digits_hkey', '0'), 10);
  dtHKey = (!isNaN(hk) && hk >= 0 && hk < 12) ? hk : 0;
  if (DT_MODES[LS.get('digits_hmode', 'major')]) dtHMode = LS.get('digits_hmode', 'major');
  dtLoadText();
  dtApplySettings();
  dtRenderTable();
  dtRender();
}

function dtApplySettings(){
  const diffBtns = document.querySelectorAll('#appDigits .dt-diff');
  diffBtns.forEach(function(b){
    b.classList.toggle('active', (b.dataset.diff === 'hard') === dtHard);
  });
  const keyBtns = document.querySelectorAll('#appDigits .dt-keys');
  keyBtns.forEach(function(b){
    b.classList.toggle('active', (b.dataset.keys === 'letters') === dtLetterKeys);
  });
  const soundBtns = document.querySelectorAll('#appDigits .dt-sound');
  soundBtns.forEach(function(b){
    b.classList.toggle('active', b.dataset.sound === dtSound);
  });
  const hRow = document.getElementById('dtHarmonyRow');
  if (hRow) hRow.classList.toggle('dt-hidden', dtSound === 'solf');
}

function dtSetDiff(hard){
  dtHard = !!hard;
  dtMistakes = 0;
  LS.set('digits_hard', dtHard ? '1' : '0');
  dtApplySettings();
  dtStatus(dtHard ? 'Строгий режим: одна ошибка — и строка начнётся сначала.' : 'Лёгкий режим: три промаха на строку, потом она начнётся сначала.', 'info');
}

function dtSetKeys(letters){
  dtLetterKeys = !!letters;
  LS.set('digits_keys', dtLetterKeys ? 'letters' : 'digits');
  dtApplySettings();
  dtRender();
  dtStatus(dtLetterKeys ? 'Клавиши показывают сами буквы.' : 'Клавиши показывают цифры.', 'info');
}

function dtBuildMap(line){
  const seen = [];
  Array.from(line).forEach(function(ch){
    if (!dtIsLetter(ch)) return;
    const up = ch.toUpperCase();
    if (seen.indexOf(up) === -1) seen.push(up);
  });
  return seen;
}

/* Цифра буквы берётся из общей таблицы перевода чисел в буквы:
   Ч=8, И=1, С=1, Т=2 и так далее — одна таблица на всю игру. */
function dtDigitOf(letter){
  const v = (typeof letter_values !== 'undefined') ? letter_values[letter] : null;
  return v ? String(v) : '';
}

function dtStatus(text, kind){
  const el = document.getElementById('dtStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'dt-status' + (kind ? ' dt-' + kind : '');
}

function dtRender(){
  if (!dtLines.length){
    const emptyLine = document.getElementById('dtLine');
    if (emptyLine) emptyLine.textContent = '';
    const emptyPad = document.getElementById('dtKeypad');
    if (emptyPad) emptyPad.textContent = '';
    const emptyHarm = document.getElementById('dtHarmony');
    if (emptyHarm) emptyHarm.textContent = '';
    dtStatus('Текст не загружен — открой «📜 Текст» и вставь строки.', 'bad');
    return;
  }
  const line = dtCurrentLine();
  const chars = Array.from(line);
  dtMapLetters = dtBuildMap(line);
  dtBuildHarmony();
  if (dtPos !== chars.length) dtPos = dtNextLetterIndex(chars, dtPos);

  /* строка */
  const box = document.getElementById('dtLine');
  if (box){
    box.textContent = '';
    chars.forEach(function(ch, i){
      const span = document.createElement('span');
      span.className = 'dt-ch';
      if (!dtIsLetter(ch)) span.classList.add('dt-sep');
      else if (i < dtPos) span.classList.add('dt-done');
      else if (i === dtPos) span.classList.add('dt-cur');
      span.textContent = ch;
      box.appendChild(span);
    });
  }

  /* клавиши */
  const pad = document.getElementById('dtKeypad');
  if (pad){
    pad.textContent = '';
    pad.classList.toggle('dt-pad-letters', dtLetterKeys);
            if (dtLetterKeys){
      dtMapLetters.forEach(function(L){
        const b = document.createElement('button');
        b.className = 'dt-key dt-key-letter';
        b.textContent = L;
        b.onclick = function(){ dtPress(L); };
        pad.appendChild(b);
      });
    } else {
      for (let d = 1; d <= 9; d++){
        const b = document.createElement('button');
        b.className = 'dt-key';
        const num = document.createElement('span');
        num.className = 'dt-key-num';
        num.textContent = String(d);
        b.appendChild(num);
        const fr = document.createElement('span');
        fr.className = 'dt-key-freq';
        if (dtSound === 'circle' && dtChordMap[d]){
          fr.className = 'dt-key-freq dt-key-harm';
          fr.textContent = dtChordMap[d].label;
        } else if (dtSound === 'scale' && dtScaleMap[d]){
          fr.className = 'dt-key-freq dt-key-harm';
          fr.textContent = dtScaleMap[d].label;
        } else {
          fr.textContent = dtFreqOf(d) + ' Гц';
        }
        b.appendChild(fr);
        b.onclick = function(){ dtPress(String(d)); };
        pad.appendChild(b);
      }
    }
  }

  /* гармония: аккорды или ноты лада у клавиш */
  dtUpdateHarmony();

  /* счётчики */
  const prog = document.getElementById('dtProgress');
  if (prog) prog.textContent = 'Строка ' + (dtLineIdx + 1) + ' из ' + dtLines.length;
  const score = document.getElementById('dtScore');
  if (score) score.textContent = '✅ Пройдено строк: ' + dtDone + ' · ❌ Ошибок: ' + dtErrors;

  /* сколько попыток осталось в лёгком режиме */
  const attEl = document.getElementById('dtAttempts');
  if (attEl){
    attEl.textContent = dtHard ? '' : 'Попытки на строку: ' + Math.max(0, DT_ATTEMPTS - dtMistakes);
  }

  LS.set('digits_line', String(dtLineIdx));
}

function dtResetLine(msg){
  dtPos = 0;
  dtMistakes = 0;
  const box = document.getElementById('dtLine');
  if (box){
    box.classList.remove('dt-shake');
    void box.offsetWidth;
    box.classList.add('dt-shake');
  }
  dtRender();
  if (msg) dtStatus(msg, 'bad');
}

function dtWrong(){
  dtErrors++;
  const wrongWord = dtLetterKeys ? 'Не та буква' : 'Не та цифра';
  if (dtHard){
    dtResetLine(wrongWord + ' — строка начинается сначала.');
    return;
  }
  dtMistakes++;
  if (dtMistakes >= DT_ATTEMPTS){
    dtResetLine('Попытки кончились — строка начинается сначала.');
    return;
  }
  const box = document.getElementById('dtLine');
  if (box){
    box.classList.remove('dt-shake');
    void box.offsetWidth;
    box.classList.add('dt-shake');
  }
  dtRender();
  dtStatus(wrongWord + '. Осталось попыток: ' + (DT_ATTEMPTS - dtMistakes), 'warn');
}

function dtPress(value){
  if (!dtLines.length) return;
  const chars = Array.from(dtCurrentLine());
  if (dtPos >= chars.length) return;
  const cur = chars[dtPos].toUpperCase();
  const ok = dtLetterKeys
    ? String(value).toUpperCase() === cur
    : String(value) === dtDigitOf(cur);

  const soundDigit = dtLetterKeys ? dtDigitOf(String(value).toUpperCase()) : String(value);
  if (soundDigit) dtPlaySound(soundDigit);
  if (!ok){ dtWrong(); return; }

  dtPos = dtNextLetterIndex(chars, dtPos + 1);
  dtMistakes = 0;

  if (dtPos >= chars.length){
    dtDone++;
    const finished = dtLineIdx + 1 >= dtLines.length;
    dtLineIdx = finished ? 0 : dtLineIdx + 1;
    dtPos = 0;
    dtMistakes = 0;
    dtRender();
    dtStatus(finished ? '✅ Всё стихотворение пройдено — начинаем сначала.' : '✅ Строка пройдена.', 'good');
    return;
  }
  dtRender();
  dtStatus('Верно.', 'good');
}

/* таблица перевода чисел в буквы — та же, что в игре «Угадай Букву» */
function dtRenderTable(){
  const box = document.getElementById('dtTableGrid');
  if (!box || typeof letter_values === 'undefined') return;
  box.textContent = '';
  for (let d = 1; d <= 9; d++){
    const row = document.createElement('div');
    row.className = 'dt-table-row';
    const num = document.createElement('div');
    num.className = 'dt-table-num';
    num.textContent = String(d);
    row.appendChild(num);
    const letters = document.createElement('div');
    letters.className = 'dt-table-letters';
    letters.textContent = Object.keys(letter_values).filter(function(L){ return letter_values[L] === d; }).join(' ');
    row.appendChild(letters);
    const fr = document.createElement('div');
    fr.className = 'dt-table-freq';
    fr.textContent = dtFreqOf(d) + ' Гц';
    row.appendChild(fr);
    box.appendChild(row);
  }
}

function dtToggleTable(btn){
  const panel = document.getElementById('dtTablePanel');
  if (!panel) return;
  const open = panel.classList.toggle('open');
  if (open) dtRenderTable();
  if (btn) btn.textContent = open ? '📖 Скрыть таблицу' : '📖 Таблица чисел';
}

function dtRestartText(){
  dtLineIdx = 0;
  dtPos = 0;
  dtMistakes = 0;
  dtRender();
  dtStatus('Начинаем текст с первой строки.', 'info');
}

function dtToggleTextPanel(btn){
  const panel = document.getElementById('dtTextPanel');
  if (!panel) return;
  const open = panel.classList.toggle('open');
  if (btn) btn.textContent = open ? '📜 Скрыть текст' : '📜 Текст';
}

function dtApplyText(){
  const ta = document.getElementById('dtTextInput');
  if (!ta) return;
  const value = ta.value || '';
  const lines = dtSplitLines(value);
  if (!lines.length){
    dtStatus('В тексте не нашлось строк с буквами — проверь текст.', 'bad');
    return;
  }
  LS.set('digits_text', value);
  dtLines = lines;
  dtLineIdx = 0;
  dtPos = 0;
  dtMistakes = 0;
  dtRender();
  dtStatus('Текст взят: строк ' + dtLines.length + '.', 'good');
}

function dtResetText(){
  LS.set('digits_text', DT_DEFAULT_TEXT);
  const ta = document.getElementById('dtTextInput');
  if (ta) ta.value = DT_DEFAULT_TEXT;
  dtLines = dtSplitLines(DT_DEFAULT_TEXT);
  dtLineIdx = 0;
  dtPos = 0;
  dtMistakes = 0;
  dtRender();
  dtStatus('Вернул исходный текст.', 'good');
}

function dtClearText(){
  const ta = document.getElementById('dtTextInput');
  if (ta) ta.value = '';
  LS.set('digits_text', '');
  dtLines = [];
  dtRender();
  dtStatus('Текст очищен — открой «📜 Текст» и вставь свой.', 'info');
}

function dtLoadFile(input){
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    const ta = document.getElementById('dtTextInput');
    if (ta) ta.value = String(reader.result || '');
    dtApplyText();
  };
  reader.readAsText(file, 'UTF-8');
  input.value = '';
}

/* печать на обычной клавиатуре: цифры 1–9 всегда, буквы — в режиме букв */
document.addEventListener('keydown', function(e){
  const app = document.getElementById('appDigits');
  if (!app || app.style.display === 'none') return;
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (/^[1-9]$/.test(k)){ dtPress(k); e.preventDefault(); return; }
  if (dtLetterKeys && /^[А-ЯЁ]$/i.test(k)){ dtPress(k.toUpperCase()); e.preventDefault(); }
});

/* ===== ЗВУК: ЧАСТОТЫ, КВИНТОВЫЙ КРУГ, НОТЫ ЛАДА ===== */

/* Цифры строки по частоте: самая частая цифра становится тоникой,
   остальные идут по квинтовому кругу. */
function dtDigitInfo(line){
  const counts = {};
  const order = [];
  const letters = {};
  Array.from(String(line || '')).forEach(function(ch){
    if (!dtIsLetter(ch)) return;
    const up = ch.toUpperCase();
    const d = dtDigitOf(up);
    if (!d) return;
    if (!counts[d]){ counts[d] = 0; order.push(d); }
    counts[d]++;
    if (!letters[d]) letters[d] = [];
    if (letters[d].indexOf(up) === -1) letters[d].push(up);
  });
  const sorted = order.slice().sort(function(a, b){
    if (counts[b] !== counts[a]) return counts[b] - counts[a];
    return order.indexOf(a) - order.indexOf(b);
  });
  return { counts: counts, order: order, sorted: sorted, letters: letters };
}

/* Трезвучия на ступенях выбранного лада */
function dtDiatonicChords(){
  const steps = DT_MODES[dtHMode].steps;
  const out = [];
  for (let i = 0; i < 7; i++){
    const rootSemi = steps[i];
    const thirdSemi = steps[(i + 2) % 7] + ((i + 2) >= 7 ? 12 : 0);
    const fifthSemi = steps[(i + 4) % 7] + ((i + 4) >= 7 ? 12 : 0);
    const quality = (thirdSemi - rootSemi === 4) ? 'maj' : ((fifthSemi - rootSemi === 6) ? 'dim' : 'min');
    out.push({ degree: i, pc: (dtHKey + rootSemi) % 12, quality: quality });
  }
  return out;
}

function dtBuildHarmony(){
  dtChordMap = {};
  dtScaleMap = {};
  dtHarmOrder = [];

  const info = dtDigitInfo(dtCurrentLine());
  const chain = info.sorted.slice();
  for (let d = 1; d <= 9; d++){
    const s = String(d);
    if (chain.indexOf(s) === -1) chain.push(s);
  }
  dtHarmOrder = chain.slice();

  const chords = dtDiatonicChords();
  chain.forEach(function(d, i){
    const deg = DT_FIFTH_DEGREES[i % 7];
    const oct = Math.floor(i / 7);
    const c = chords[deg];
    if (!c) return;
    const third = c.quality === 'maj' ? 4 : 3;
    const fifth = c.quality === 'dim' ? 6 : 7;
    const root = 48 + c.pc + oct * 12;
    dtChordMap[d] = {
      label: dtPcName(c.pc) + (c.quality === 'min' ? 'm' : (c.quality === 'dim' ? 'dim' : '')) + (oct ? '′' : ''),
      degree: deg,
      root: root,
      midis: [root, root + third, root + fifth],
      letters: (info.letters[d] || []).join(' ')
    };
  });

  const steps = DT_MODES[dtHMode].steps;
  for (let d = 1; d <= 9; d++){
    const semi = steps[(d - 1) % 7] + 12 * Math.floor((d - 1) / 7);
    const midi = 60 + dtHKey + semi;
    const pc = ((midi % 12) + 12) % 12;
    dtScaleMap[d] = {
      midi: midi,
      freq: (typeof midiToFreq === 'function' ? midiToFreq(midi) : 440 * Math.pow(2, (midi - 69) / 12)),
      name: dtPcName(pc),
      label: dtPcName(pc) + (Math.floor(midi / 12) - 1)
    };
  }
}

function dtFillHarmonySelects(){
  const ks = document.getElementById('dtHKey');
  if (ks){
    if (!ks.options.length){
      DT_KEYS.forEach(function(n, i){
        const o = document.createElement('option');
        o.value = String(i);
        o.textContent = n;
        ks.appendChild(o);
      });
    }
    ks.value = String(dtHKey);
  }
  const ms = document.getElementById('dtHMode');
  if (ms){
    if (!ms.options.length){
      Object.keys(DT_MODES).forEach(function(id){
        const o = document.createElement('option');
        o.value = id;
        o.textContent = DT_MODES[id].name;
        ms.appendChild(o);
      });
    }
    ms.value = dtHMode;
  }
}

/* Панель гармонии: колесо квинтового круга и звучание строки по буквам */
function dtUpdateHarmony(){
  dtFillHarmonySelects();
  const panel = document.getElementById('dtHarmony');
  if (!panel) return;
  panel.textContent = '';
  panel.classList.toggle('dt-hidden', dtSound === 'solf');
  if (dtSound === 'solf') return;

  const modeName = DT_MODES[dtHMode].name.toLowerCase();
  const title = document.createElement('div');
  title.className = 'dt-harm-title';
  title.innerHTML = dtSound === 'circle'
    ? 'Каждой цифре — свой аккорд в <strong>' + DT_KEYS[dtHKey] + ' ' + modeName + '</strong>. Цифры идут по квинтовому кругу: каждая следующая на квинту выше, поэтому соседние цифры звучат согласно. Самая частая цифра строки — тоника (золотая).'
    : 'Каждой цифре — ступень лада в <strong>' + DT_KEYS[dtHKey] + ' ' + modeName + '</strong>: 1–7 — ступени, 8 — тоника октавой выше, 9 — вторая ступень октавой выше.';
  panel.appendChild(title);

  const wheel = document.createElement('div');
  wheel.className = 'dt-harm-wheel';
  const ringOrder = dtSound === 'circle' ? dtHarmOrder : ['1','2','3','4','5','6','7','8','9'];
  ringOrder.forEach(function(d, i){
    const info = dtSound === 'circle' ? dtChordMap[d] : dtScaleMap[d];
    if (!info) return;
    const ang = (-90 + i * 40) * Math.PI / 180;
    const isHome = dtSound === 'circle' ? (i === 0) : (Number(d) === 1);
    const node = document.createElement('button');
    node.className = 'dt-harm-node' + (isHome ? ' dt-harm-tonic' : '');
    node.style.left = (50 + 37 * Math.cos(ang)) + '%';
    node.style.top = (50 + 37 * Math.sin(ang)) + '%';
    node.title = 'Цифра ' + d + ' — ' + (dtSound === 'circle' ? 'аккорд ' : 'нота ') + info.label;
    const nodeText = dtSound === 'circle' ? info.label : (info.name + (Number(d) >= 8 ? '⁺' : ''));
    node.innerHTML = '<span class="dt-harm-num">' + d + '</span><span class="dt-harm-chord">' + nodeText + '</span>';
    node.onclick = function(){ dtWheelPlay(d); };
    wheel.appendChild(node);
  });
  const center = document.createElement('div');
  center.className = 'dt-harm-center';
  center.innerHTML = '<span class="dt-harm-center-key">' + DT_KEYS[dtHKey] + '</span>' +
    '<span class="dt-harm-center-mode">' + DT_MODES[dtHMode].name + '</span>';
  wheel.appendChild(center);
  panel.appendChild(wheel);

  const line = dtCurrentLine();
  const prog = document.createElement('div');
  prog.className = 'dt-prog';
  const plabel = document.createElement('div');
  plabel.className = 'dt-prog-label';
  plabel.textContent = dtSound === 'circle' ? 'Так звучит строка по буквам:' : 'Ноты строки по буквам:';
  prog.appendChild(plabel);
  const row = document.createElement('div');
  row.className = 'dt-prog-row';
  Array.from(line).forEach(function(ch){
    if (!dtIsLetter(ch)) return;
    const d = dtDigitOf(ch.toUpperCase());
    const cell = document.createElement('span');
    cell.className = 'dt-prog-cell';
    const val = dtSound === 'circle' ? (dtChordMap[d] || {}).label : (dtScaleMap[d] || {}).label;
    cell.innerHTML = '<span class="dt-prog-txt">' + ch + '</span>' +
      '<span class="dt-prog-ch">' + (val || '') + '</span>';
    row.appendChild(cell);
  });
  prog.appendChild(row);
  panel.appendChild(prog);
}

/* Звук одного аккорда: три голоса с мягким затуханием */
function dtChordPlay(midis){
  if (typeof initAudioEngine !== 'function' || !midis || !midis.length) return;
  initAudioEngine();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  midis.forEach(function(m, idx){
    const f = (typeof midiToFreq === 'function') ? midiToFreq(m) : 440 * Math.pow(2, (m - 69) / 12);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f, now);
    const peak = idx === 0 ? 0.16 : 0.10;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.3);
    osc.connect(gain);
    gain.connect(analyserNode || audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.35);
    setTimeout(function(){
      try { osc.disconnect(); gain.disconnect(); } catch(e){}
    }, 1500);
  });
}

/* Звук одной ноты лада */
function dtScalePlay(note){
  if (!note || typeof playTone !== 'function') return;
  try{
    playTone(note.freq, note.label);
    setTimeout(function(){
      if (typeof releaseSolfTone === 'function') releaseSolfTone(note.freq);
    }, 700);
  }catch(e){}
}

function dtPlaySound(digit){
  const key = String(digit);
  if (dtSound === 'circle' && dtChordMap[key]){ dtChordPlay(dtChordMap[key].midis); return; }
  if (dtSound === 'scale' && dtScaleMap[key]){ dtScalePlay(dtScaleMap[key]); return; }
  dtPlayFreq(key);
}

function dtWheelPlay(digit){
  dtPlaySound(String(digit));
}

function dtSetSound(mode){
  dtSound = (mode === 'circle' || mode === 'scale') ? mode : 'solf';
  LS.set('digits_sound', dtSound);
  dtApplySettings();
  dtRender();
  dtStatus(dtSound === 'circle'
    ? 'Квинтовый круг: у каждой цифры свой аккорд, соседние цифры — на квинту друг от друга.'
    : (dtSound === 'scale'
      ? 'Ноты лада: цифры стали ступенями выбранной тональности.'
      : 'Частоты вознесения: у каждой цифры своя частота.'), 'info');
}

function dtSetKey(value){
  const v = parseInt(value, 10);
  if (isNaN(v) || v < 0 || v > 11) return;
  dtHKey = v;
  LS.set('digits_hkey', String(dtHKey));
  dtRender();
  dtStatus('Тональность: ' + DT_KEYS[dtHKey] + '.', 'info');
}

function dtSetMode(value){
  if (!DT_MODES[value]) return;
  dtHMode = value;
  LS.set('digits_hmode', dtHMode);
  dtRender();
  dtStatus('Лад: ' + DT_MODES[dtHMode].name + '.', 'info');
}

/* Кубик: случайная тональность и лад */
function dtDice(){
  const modes = Object.keys(DT_MODES);
  dtHKey = Math.floor(Math.random() * 12);
  dtHMode = modes[Math.floor(Math.random() * modes.length)];
  LS.set('digits_hkey', String(dtHKey));
  LS.set('digits_hmode', dtHMode);
  dtRender();
  dtStatus('🎲 Выпало: ' + DT_KEYS[dtHKey] + ' ' + DT_MODES[dtHMode].name.toLowerCase() + '.', 'good');
}
