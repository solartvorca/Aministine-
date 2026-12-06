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
    dtStatus('Текст не загружен — открой «📜 Текст» и вставь строки.', 'bad');
    return;
  }
  const line = dtCurrentLine();
  const chars = Array.from(line);
  dtMapLetters = dtBuildMap(line);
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
        fr.textContent = dtFreqOf(d) + ' Гц';
        b.appendChild(fr);
        b.onclick = function(){ dtPress(String(d)); };
        pad.appendChild(b);
      }
    }
  }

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

  if (!dtLetterKeys) dtPlayFreq(value);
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
