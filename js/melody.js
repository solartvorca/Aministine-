"use strict";

/* ===== МЕЛОДИЯ: две страницы друг над другом =====
   Задняя страница — аккорды, передняя — мелодия.
   Аккорды видны полосой над нотами, чтобы писать мелодию по гармонии.
   Мелодию и аккорды можно сохранить в MIDI и загрузить из MIDI. */

let melSteps = 16;             // шагов (четвертей); растёт под длину текста
const MEL_MAX_STEPS = 256;     // предел длины мелодии (64 такта)
const MEL_BARS = 4;            // базовый аккордовый ряд — 4 такта
const MEL_MAX_BARS = 16;       // предел аккордового ряда
const MEL_BEATS = 4;           // шагов в такте
const MEL_DIVISION = 480;      // тиков MIDI на четверть
const MEL_COL_W = 44;          // ширина шага на экране
const MEL_ROW_H = 24;          // высота строки нот
const MEL_TOP_MIDI = 83;       // Си 5-й октавы — верхняя строка
const MEL_BOTTOM_MIDI = 48;    // До 3-й октавы — нижняя строка по умолчанию (для низкого голоса)
const MEL_MAX_LEN = 16;        // самая длинная нота — 16 шагов (4 такта)
const MEL_CHORD_BASE = 60;     // аккорды звучат от До 4-й — рядом с мелодией
const MEL_CHORD_ROW_H = 28;    // высота строки в редакторе аккордов
/* Нижняя граница сетки: опускается, если в мелодии есть ноты ниже.
   Так загруженный MIDI с низкими нотами тоже видно. */
let melLowMidi = MEL_BOTTOM_MIDI;

const MEL_KEY_NAMES = ['До', 'До♯', 'Ре', 'Ми♭', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Ля♭', 'Ля', 'Си♭', 'Си'];
const MEL_NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const MEL_BLACK_PCS = [1, 3, 6, 8, 10];

const MEL_MODES = {
  major:      { name: 'Мажор',           steps: [0, 2, 4, 5, 7, 9, 11] },
  minor:      { name: 'Минор',           steps: [0, 2, 3, 5, 7, 8, 10] },
  dorian:     { name: 'Дорийский',       steps: [0, 2, 3, 5, 7, 9, 10] },
  phrygian:   { name: 'Фригийский',      steps: [0, 1, 3, 5, 7, 8, 10] },
  lydian:     { name: 'Лидийский',       steps: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: 'Миксолидийский',  steps: [0, 2, 4, 5, 7, 9, 10] },
  locrian:    { name: 'Локрийский',      steps: [0, 1, 3, 5, 6, 8, 10] }
};

const MEL_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

let melBPM = 100;
let melSoundMode = 'soft';      // 'soft' — мягкий звук, 'piano' — как пианино
let melChordSound = true;        // true — аккорды звучат, false — только мелодия
let melKey = 0;                 // 0 = До
let melMode = 'major';
let melMelody = [];             // { step, midi, syllable }
let melChords = [];             // { degree } или { pc, quality }
let melBars = MEL_BARS;         // сколько тактов в аккордовом ряду
let melChordAppend = false;     // загрузка MIDI пристраивается в конец ряда
let melPage = 'melody';
let melSelected = null;
let melPlaying = false;
let melTimer = null;
let melCurrentStep = -1;
let melLoop = false;            // повторять выбранные такты
let melLoopFrom = 0;            // такт начала лупа (с нуля)
let melLoopTo = 0;              // такт конца лупа (с нуля)

/* ===== СОСТОЯНИЕ ===== */

function melSaveState() {
  if (!melUndoBusy) {
    const cur = melSnapshot();
    const prevJson = melLastSnapshot ? JSON.stringify(melLastSnapshot) : '';
    const curJson = JSON.stringify(cur);
    if (melLastSnapshot && prevJson !== curJson) {
      melUndoStack.push(melLastSnapshot);
      if (melUndoStack.length > 50) melUndoStack.shift();
      melRedoStack = [];
    }
    melLastSnapshot = cur;
  }
  melPersistState();
  melUpdateUndoButtons();
}

function melLoadState() {
  const raw = LS.get('melody_state_v1', '');
  let savedBars = 0;
  if (raw) {
    try {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (typeof s.bpm === 'number') melBPM = Math.min(220, Math.max(40, s.bpm));
        if (typeof s.key === 'number') melKey = ((s.key % 12) + 12) % 12;
        if (s.mode && MEL_MODES[s.mode]) melMode = s.mode;
        if (s.soundMode === 'piano' || s.soundMode === 'soft') melSoundMode = s.soundMode;
        if (typeof s.chordSound === 'boolean') melChordSound = s.chordSound;
        if (Array.isArray(s.melody)) {
          melMelody = s.melody.filter(function (n) {
            return n && typeof n.step === 'number' && typeof n.midi === 'number';
          }).map(function (n) {
            return { step: Math.max(0, Math.min(MEL_MAX_STEPS - 1, n.step | 0)), midi: n.midi | 0, syllable: String(n.syllable || ''), len: melClampLen(n.len) };
          });
        }
        if (typeof s.steps === 'number') melSteps = Math.max(16, Math.min(MEL_MAX_STEPS, Math.ceil(s.steps / 4) * 4));
        if (typeof s.loop === 'boolean') melLoop = s.loop;
        if (typeof s.loopFrom === 'number') melLoopFrom = Math.max(0, s.loopFrom | 0);
        if (typeof s.loopTo === 'number') melLoopTo = Math.max(0, s.loopTo | 0);
        if (Array.isArray(s.chords)) {
          melChords = s.chords.slice(0, MEL_MAX_BARS).map(function (c) {
            if (!c) return null;
            if (typeof c.degree === 'number') return { degree: ((c.degree % 7) + 7) % 7 };
            if (typeof c.pc === 'number') return { pc: ((c.pc % 12) + 12) % 12, quality: c.quality || 'maj' };
            return null;
          });
          if (typeof s.bars === 'number') savedBars = s.bars;
        }
      }
    } catch (e) { console.warn('Мелодия: не удалось прочитать сохранение', e); }
  }
  melEnsureBars(savedBars || Math.max(MEL_BARS, melChords.length));
  if (!melChords.some(Boolean)) {
    [0, 5, 3, 4].forEach(function (d, i) { melChords[i] = { degree: d }; });
  }
  melFitSteps();
  melFitRange();
  const maxBar = Math.max(1, Math.ceil(melSteps / MEL_BEATS));
  melLoopFrom = Math.max(0, Math.min(maxBar - 1, melLoopFrom));
  melLoopTo = Math.max(melLoopFrom, Math.min(maxBar - 1, melLoopTo));
}

/* Опускаем нижнюю границу сетки, если есть низкие ноты */
function melFitRange() {
  let low = MEL_BOTTOM_MIDI;
  melMelody.forEach(function (n) { if (n.midi < low) low = n.midi; });
  melLowMidi = Math.max(24, Math.min(MEL_BOTTOM_MIDI, Math.floor(low / 12) * 12));
}

/* Сколько тактов в аккордовом ряду: минимум 4, максимум 16.
   Массив аккордов всегда ровно этой длины. */
function melEnsureBars(n) {
  const want = Math.max(MEL_BARS, Math.min(MEL_MAX_BARS, Math.round(Number(n) || MEL_BARS)));
  melBars = want;
  while (melChords.length < melBars) melChords.push(null);
  if (melChords.length > melBars) melChords.length = melBars;
  return melBars;
}

/* Последний такт, в котором вообще есть аккорд (-1 — ряд пустой) */
function melLastChordBar() {
  let last = -1;
  for (let i = 0; i < melChords.length; i++) if (melChords[i]) last = i;
  return last;
}

/* Подгоняем длину мелодии под самую дальнюю ноту */
function melFitSteps() {
  let maxStep = 0;
  melMelody.forEach(function (n) {
    const end = n.step + (n.len || 1) - 1;
    if (end > maxStep) maxStep = end;
  });
  melSteps = Math.max(16, Math.min(MEL_MAX_STEPS, Math.ceil((maxStep + 1) / MEL_BEATS) * MEL_BEATS));
}

/* Длина под нужное число нот (кратно такту) */
function melEnsureSteps(count) {
  melSteps = Math.max(16, Math.min(MEL_MAX_STEPS, Math.ceil(count / MEL_BEATS) * MEL_BEATS));
  return count <= melSteps;
}

/* ===== ЛАД И АККОРДЫ ===== */

function melScalePcs() {
  return MEL_MODES[melMode].steps.map(function (s) { return (melKey + s) % 12; });
}

/* Трезвучия на ступенях лада */
function melDiatonicChords() {
  const sc = MEL_MODES[melMode].steps;
  const out = [];
  for (let i = 0; i < 7; i++) {
    const rootSemi = sc[i];
    const thirdSemi = sc[(i + 2) % 7] + ((i + 2) >= 7 ? 12 : 0);
    const fifthSemi = sc[(i + 4) % 7] + ((i + 4) >= 7 ? 12 : 0);
    const quality = (thirdSemi - rootSemi === 4) ? 'maj' : ((fifthSemi - rootSemi === 6) ? 'dim' : 'min');
    out.push({ degree: i, pc: (melKey + rootSemi) % 12, quality: quality });
  }
  return out;
}

function melChordInfo(chord) {
  if (!chord) return null;
  let pc = chord.pc;
  let quality = chord.quality || 'maj';
  if (typeof chord.degree === 'number') {
    const d = melDiatonicChords()[chord.degree] || null;
    if (!d) return null;
    pc = d.pc;
    quality = d.quality;
  }
  if (typeof pc !== 'number') return null;
  const third = quality === 'dim' ? 3 : (quality === 'min' ? 3 : 4);
  const fifth = quality === 'dim' ? 6 : 7;
  return {
    pc: pc,
    quality: quality,
    pcs: [pc, (pc + third) % 12, (pc + fifth) % 12],
    label: MEL_KEY_NAMES[pc] + (quality === 'min' ? 'm' : (quality === 'dim' ? 'dim' : ''))
  };
}

/* Аккорд по возрастанию: основной тон, терция, квинта */
function melChordMidis(info, base) {
  if (!info) return [];
  const root = (base || MEL_CHORD_BASE) + info.pcs[0];
  let third = (info.pcs[1] - info.pcs[0] + 12) % 12;
  let fifth = (info.pcs[2] - info.pcs[0] + 12) % 12;
  if (!third) third = 4;
  if (!fifth) fifth = 7;
  return [root, root + third, root + fifth];
}

/* ===== РИСОВАНИЕ ===== */

function melInit() {
  if (window.__melReady) return;
  window.__melReady = true;
  melLoadState();
  melLastSnapshot = melSnapshot();
  melUpdateUndoButtons();
  melFillSelects();
  melRenderAll();
  melInitDrag();
  melInitHold();
  melInitChordDrag();
  const loopFrom = document.getElementById('melLoopFrom');
  if (loopFrom) loopFrom.addEventListener('change', function () {
    const to = document.getElementById('melLoopTo');
    melSetLoopRange(loopFrom.value, to ? to.value : loopFrom.value);
  });
  const loopTo = document.getElementById('melLoopTo');
  if (loopTo) loopTo.addEventListener('change', function () {
    const from = document.getElementById('melLoopFrom');
    melSetLoopRange(from ? from.value : loopTo.value, loopTo.value);
  });
  melUpdateLoopUI();
  melUpdatePauseFab();
  /* Сразу показываем средний регистр, где обычно пишется мелодия.
     Через задержку — чтобы размеры сетки уже были посчитаны. */
  setTimeout(function () {
    const sc = document.getElementById('melScroll');
    if (!sc || sc.scrollTop > 4) return;
    /* низ сетки — первая октава, там чаще всего и пишется мелодия */
    sc.scrollTop = sc.scrollHeight;
  }, 150);
  const fileInput = document.getElementById('melMidiFile');
  if (fileInput) fileInput.addEventListener('change', melHandleFile);
  const tempo = document.getElementById('melTempo');
  if (tempo) {
    tempo.value = melBPM;
    tempo.addEventListener('input', function () {
      const v = parseInt(tempo.value, 10);
      if (isNaN(v)) return;
      melBPM = Math.min(220, Math.max(40, v));
      melSaveState();
    });
  }
  const textArea = document.getElementById('melTextInput');
  if (textArea) {
    textArea.value = LS.get('melody_text_v1', '');
    textArea.addEventListener('input', function () {
      LS.set('melody_text_v1', textArea.value);
      clearTimeout(melTextHistoryTimer);
      melTextHistoryTimer = setTimeout(function () { melSaveState(); }, 600);
    });
  }
  const syllable = document.getElementById('melSyllable');
  if (syllable) {
    syllable.addEventListener('input', function () {
      if (!melSelected) return;
      melSelected.syllable = syllable.value.slice(0, 8);
      melSaveState();
      melRefreshLabels();
    });
  }
}

function melFillSelects() {
  const keySel = document.getElementById('melKey');
  if (keySel) {
    keySel.innerHTML = '';
    MEL_KEY_NAMES.forEach(function (name, i) {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = name;
      keySel.appendChild(o);
    });
    keySel.value = String(melKey);
  }
  const modeSel = document.getElementById('melMode');
  if (modeSel) {
    modeSel.innerHTML = '';
    Object.keys(MEL_MODES).forEach(function (id) {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = MEL_MODES[id].name;
      modeSel.appendChild(o);
    });
    modeSel.value = melMode;
  }
  const soundSel = document.getElementById('melSoundMode');
  if (soundSel) soundSel.value = melSoundMode;
  const chordSel = document.getElementById('melChordSound');
  if (chordSel) chordSel.value = melChordSound ? 'on' : 'off';
}

/* Режим звучания нот: мягкий или как пианино */
function melSetSoundMode(mode) {
  melSoundMode = mode === 'piano' ? 'piano' : 'soft';
  const sel = document.getElementById('melSoundMode');
  if (sel) sel.value = melSoundMode;
  melSaveState();
  const st = document.getElementById('melStatus');
  if (st) st.textContent = melSoundMode === 'piano'
    ? 'Звук: пианино. Ноты звучат как на фортепиано.'
    : 'Звук: мягкий.';
  melTone(60, 0.9, 0.16);
}

/* Звук аккордов: включён или только мелодия по нотам */
function melSetChordSound(val) {
  melChordSound = val === 'on';
  const sel = document.getElementById('melChordSound');
  if (sel) sel.value = melChordSound ? 'on' : 'off';
  melSaveState();
  const st = document.getElementById('melStatus');
  if (st) st.textContent = melChordSound
    ? 'Звук аккордов включён.'
    : 'Звук аккордов выключен. Играет только мелодия по нотам.';
}

function melRenderAll() {
  melRenderGhost();
  melRenderRoll();
  melRenderKeyboard();
  melRenderChordRoll();
  melRenderChordEditor();
  melRenderKaraoke();
  melRenderEditor();
  melRenderScaleHint();
  melUpdateLoopUI();
  melRenderSylBank();
}

function melShowPage(page) {
  melPage = page === 'chords' ? 'chords' : 'melody';
  const melodyPage = document.getElementById('melPageMelody');
  const chordsPage = document.getElementById('melPageChords');
  if (melodyPage) melodyPage.style.display = melPage === 'melody' ? 'block' : 'none';
  if (chordsPage) chordsPage.style.display = melPage === 'chords' ? 'block' : 'none';
  const tabM = document.getElementById('melTabMelody');
  const tabC = document.getElementById('melTabChords');
  if (tabM) tabM.classList.toggle('active', melPage === 'melody');
  if (tabC) tabC.classList.toggle('active', melPage === 'chords');
  if (melPage === 'chords') {
    melRenderKeyboard();
    melRenderChordRoll();
    melRenderChordEditor();
  } else {
    melRenderGhost();
    melRenderRoll();
    melRenderKaraoke();
  }
}

function melRenderScaleHint() {
  const names = MEL_MODES[melMode].steps.map(function (s) { return MEL_KEY_NAMES[(melKey + s) % 12]; });
  const chordList = melDiatonicChords().map(function (c) {
    const info = melChordInfo({ degree: c.degree });
    return MEL_ROMAN[c.degree] + ' ' + (info ? info.label : '');
  });
  const el = document.getElementById('melScaleHint');
  if (el) {
    el.innerHTML = '<strong>' + MEL_KEY_NAMES[melKey] + ' ' + MEL_MODES[melMode].name.toLowerCase() + ':</strong> ' +
      names.join(' – ') + '<br><span class="mel-hint-small">Аккорды лада: ' + chordList.join(', ') + '</span>';
  }
}

function melRenderGhost() {
  const ghost = document.getElementById('melChordGhost');
  if (!ghost) return;
  ghost.innerHTML = '';
  ghost.style.paddingLeft = '46px';
  const barCount = Math.ceil(melSteps / MEL_BEATS);
  for (let bar = 0; bar < barCount; bar++) {
    const chordAtBar = melChords[bar % melBars];
    const info = melChordInfo(chordAtBar);
    const block = document.createElement('div');
    block.className = 'mel-ghost-block' + (info ? '' : ' empty');
    block.style.width = (MEL_COL_W * MEL_BEATS) + 'px';
    if (!info) block.textContent = '—';
    else if (chordAtBar && typeof chordAtBar.degree === 'number') block.textContent = MEL_ROMAN[chordAtBar.degree] + ' · ' + info.label;
    else block.textContent = info.label;
    block.title = 'Аккорд такта ' + (bar + 1) + ' — правится на странице «Аккорды»';
    block.addEventListener('click', function () { melShowPage('chords'); });
    ghost.appendChild(block);
  }
}

function melRenderRoll() {
  const roll = document.getElementById('melRoll');
  if (!roll) return;
  roll.innerHTML = '';
  const scalePcs = melScalePcs();
  /* ноты аккордов каждого такта — рисуем их фоном под мелодией */
  const barTones = [];
  for (let b = 0; b < Math.ceil(melSteps / MEL_BEATS); b++) {
    const info = melChordInfo(melChords[b % melBars]);
    barTones.push(info ? melChordMidis(info) : []);
  }
  for (let midi = MEL_TOP_MIDI; midi >= melLowMidi; midi--) {
    const row = document.createElement('div');
    row.className = 'mel-row';
    const pc = midi % 12;

    const label = document.createElement('div');
    label.className = 'mel-row-label';
    label.textContent = MEL_NOTE_NAMES[pc] + (Math.floor(midi / 12) - 1);
    if (MEL_BLACK_PCS.indexOf(pc) >= 0) label.classList.add('black');
    if (scalePcs.indexOf(pc) >= 0) label.classList.add('in-scale');
    row.appendChild(label);

    const cells = document.createElement('div');
    cells.className = 'mel-cells';
    for (let step = 0; step < melSteps; step++) {
      const cell = document.createElement('div');
      cell.className = 'mel-cell';
      cell.dataset.step = String(step);
      cell.dataset.midi = String(midi);
      if (MEL_BLACK_PCS.indexOf(pc) >= 0) cell.classList.add('black-row');
      if (scalePcs.indexOf(pc) >= 0) cell.classList.add('in-scale');
      if (step % MEL_BEATS === 0) cell.classList.add('bar-start');
      const barIdx = Math.floor(step / MEL_BEATS);
      if (barTones[barIdx] && barTones[barIdx].indexOf(midi) >= 0) {
        cell.classList.add('chord-tone');
        if (step % MEL_BEATS === 0) cell.classList.add('chord-bar-start');
        if (step % MEL_BEATS === MEL_BEATS - 1) cell.classList.add('chord-bar-end');
      }
      const note = melNoteAt(step, midi);
      if (note) {
        cell.classList.add('on');
        cell.textContent = note.syllable || '♪';
        if (note === melSelected) cell.classList.add('sel');
        if ((note.len || 1) > 1) cell.classList.add('on-long');
      } else {
        const cover = melNoteCover(step, midi);
        if (cover) {
          cell.classList.add('tail');
          if (step === cover.step + (cover.len || 1) - 1) {
            /* на последней клетке хвоста пишем длину — видно, что нота удлинена */
            cell.classList.add('tail-end');
            cell.textContent = String(cover.len || 1);
          }
          if (cover === melSelected) cell.classList.add('sel');
        }
      }
      cell.addEventListener('click', function () { melCellClick(step, midi); });
      cells.appendChild(cell);
    }
    row.appendChild(cells);
    roll.appendChild(row);
  }
}

function melRenderKeyboard() {
  const kb = document.getElementById('melKeyboard');
  if (!kb) return;
  kb.innerHTML = '';
  const scalePcs = melScalePcs();
  const activeBar = melCurrentStep >= 0 ? Math.floor(melCurrentStep / MEL_BEATS) : 0;
  const chord = melChordInfo(melChords[activeBar % melBars]);
  const chordPcs = chord ? chord.pcs : [];

  const whites = [];
  for (let o = 0; o < 2; o++) {
    [0, 2, 4, 5, 7, 9, 11].forEach(function (pc) { whites.push({ pc: pc, oct: o }); });
  }
  const whiteWrap = document.createElement('div');
  whiteWrap.className = 'mel-keys-white';
  const whiteW = 100 / whites.length;
  whites.forEach(function (w) {
    const key = document.createElement('div');
          key.className = 'mel-key white';
      key.dataset.pc = String(w.pc);
      key.textContent = MEL_NOTE_NAMES[w.pc] + (4 + w.oct);
    if (scalePcs.indexOf(w.pc) >= 0) key.classList.add('in-scale');
    if (chordPcs.indexOf(w.pc) >= 0) key.classList.add('chord-tone');
    key.addEventListener('click', function () {
      melTone(60 + 12 * w.oct + w.pc, 1.2, 0.16);
      melPreviewKey(w.pc);
    });
    whiteWrap.appendChild(key);
  });
  kb.appendChild(whiteWrap);

  for (let o = 0; o < 2; o++) {
    [1, 3, 6, 8, 10].forEach(function (pc) {
      const whiteIndex = [0, 2, 4, 5, 7, 9, 11].filter(function (p) { return p < pc; }).length;
      const key = document.createElement('div');
      key.className = 'mel-key black';
      key.dataset.pc = String(pc);
      key.style.left = ((whiteIndex + o * 7) * whiteW) + '%';
      key.style.width = (whiteW * 0.62) + '%';
      if (scalePcs.indexOf(pc) >= 0) key.classList.add('in-scale');
      if (chordPcs.indexOf(pc) >= 0) key.classList.add('chord-tone');
      key.addEventListener('click', function () {
        melTone(60 + 12 * o + pc, 1.2, 0.16);
        melPreviewKey(pc);
      });
      kb.appendChild(key);
    });
  }
}

function melPreviewKey(pc) {
  const kb = document.getElementById('melKeyboard');
  if (!kb) return;
  kb.querySelectorAll('.mel-key').forEach(function (k) {
    k.classList.toggle('pressed', k.dataset.pc === String(pc));
  });
  setTimeout(function () {
    kb.querySelectorAll('.mel-key.pressed').forEach(function (k) { k.classList.remove('pressed'); });
  }, 250);
}

/* ===== РЕДАКТОР АККОРДОВ: такая же сетка, только ноты крупные ===== */
let melChordSelected = null;   // такт выбранного аккорда

/* Ноты аккорда такта в том виде, в каком они звучат */
function melChordVoicing(bar) {
  const info = melChordInfo(melChords[bar % melBars]);
  return info ? melChordMidis(info) : [];
}

function melRenderChordRoll() {
  const roll = document.getElementById('melChordRoll');
  if (!roll) return;
  roll.innerHTML = '';
  const barW = MEL_COL_W * MEL_BEATS;
  const scalePcs = melScalePcs();

  const head = document.getElementById('melChordBars');
  if (head) {
    head.innerHTML = '';
    head.style.paddingLeft = '46px';
    for (let bar = 0; bar < melBars; bar++) {
      const info = melChordInfo(melChords[bar]);
      const b = document.createElement('div');
      b.className = 'mel-ghost-block';
      b.style.width = barW + 'px';
      b.textContent = 'Такт ' + (bar + 1) + (info ? ' · ' + info.label : '');
      b.addEventListener('click', function () {
        melChordSelected = bar;
        melRenderChordRoll();
        melRenderChordEditor();
      });
      head.appendChild(b);
    }
  }

  for (let midi = MEL_TOP_MIDI; midi >= melLowMidi; midi--) {
    const row = document.createElement('div');
    row.className = 'mel-row';
    const pc = midi % 12;

    const label = document.createElement('div');
    label.className = 'mel-row-label';
    label.textContent = MEL_NOTE_NAMES[pc] + (Math.floor(midi / 12) - 1);
    if (MEL_BLACK_PCS.indexOf(pc) >= 0) label.classList.add('black');
    if (scalePcs.indexOf(pc) >= 0) label.classList.add('in-scale');
    row.appendChild(label);

    const cells = document.createElement('div');
    cells.className = 'mel-cells';
    for (let bar = 0; bar < melBars; bar++) {
      const cell = document.createElement('div');
      cell.className = 'mel-chord-cell';
      cell.style.width = barW + 'px';
      cell.style.flexBasis = barW + 'px';
      cell.dataset.bar = String(bar);
      cell.dataset.midi = String(midi);
      if (MEL_BLACK_PCS.indexOf(pc) >= 0) cell.classList.add('black-row');
      if (scalePcs.indexOf(pc) >= 0) cell.classList.add('in-scale');
      const tones = melChordVoicing(bar);
      const toneIdx = tones.indexOf(midi);
      if (toneIdx >= 0) {
        cell.classList.add('chord-tone');
        if (toneIdx === 0) cell.classList.add('chord-root');
        cell.textContent = MEL_NOTE_NAMES[pc] + (Math.floor(midi / 12) - 1);
      }
      if (bar === melChordSelected) cell.classList.add('bar-sel');
      cell.addEventListener('click', function () { melChordCellClick(bar, midi); });
      cells.appendChild(cell);
    }
    row.appendChild(cells);
    roll.appendChild(row);
  }
}

function melRenderChordEditor() {
  const name = document.getElementById('melChordName');
  const up = document.getElementById('melChordUp');
  const down = document.getElementById('melChordDown');
  const del = document.getElementById('melChordDelete');
  const has = typeof melChordSelected === 'number' && !!melChordInfo(melChords[melChordSelected]);
  if (up) up.disabled = !has;
  if (down) down.disabled = !has;
  if (del) del.disabled = !has;
  if (!name) return;
  if (has) {
    const info = melChordInfo(melChords[melChordSelected]);
    name.textContent = 'Такт ' + (melChordSelected + 1) + ': ' + info.label + ' · ' +
      info.pcs.map(function (pc) { return MEL_NOTE_NAMES[pc]; }).join(' · ');
  } else {
    name.textContent = 'Выбери аккорд на сетке';
  }
}

/* Округляем основную ноту аккорда до ноты лада — чтобы аккорд
   не вылетал из тональности при перетаскивании. */
function melSnapChordRoot(desiredMidi) {
  const steps = MEL_MODES[melMode].steps;
  const pcWant = ((desiredMidi % 12) + 12) % 12;
  let bestPc = (melKey + steps[0]) % 12;
  let bestDist = 99;
  steps.forEach(function (s) {
    const pc = (melKey + s) % 12;
    let dist = Math.abs(pc - pcWant);
    dist = Math.min(dist, 12 - dist);
    if (dist < bestDist) { bestDist = dist; bestPc = pc; }
  });
  const deg = steps.indexOf(((bestPc - melKey) % 12 + 12) % 12);
  const dia = melDiatonicChords()[deg < 0 ? 0 : deg];
  return { pc: bestPc, quality: dia ? dia.quality : 'maj' };
}

function melSetChordRoot(bar, desiredMidi) {
  melEnsureBars(melBars);
  melChords[bar % melBars] = melSnapChordRoot(desiredMidi);
}

function melPlayChord(bar, dur) {
  const info = melChordInfo(melChords[bar % melBars]);
  if (!info) return;
  melChordMidis(info).forEach(function (m) { melTone(m, dur || 1, 0.075, 'sine'); });
}

function melAfterChordChange() {
  melRenderChordRoll();
  melRenderChordEditor();
  melRenderGhost();
  melRenderKeyboard();
  melRenderRoll();
  melRenderScaleHint();
}

function melChordCellClick(bar, midi) {
  if (Date.now() - (window.__melChordDropAt || 0) < 350) return;
  const tones = melChordVoicing(bar);
  melChordSelected = bar;
  if (tones.indexOf(midi) < 0) {
    melSetChordRoot(bar, midi);
    melPlayChord(bar, 0.9);
  } else {
    melPlayChord(bar, 1.1);
  }
  melSaveState();
  melAfterChordChange();
}

function melShiftChord(dir) {
  if (typeof melChordSelected !== 'number') return;
  const info = melChordInfo(melChords[melChordSelected]);
  if (!info) return;
  const root = melChordMidis(info)[0];
  melSetChordRoot(melChordSelected, root + dir);
  melPlayChord(melChordSelected, 0.9);
  melSaveState();
  melAfterChordChange();
}

function melDeleteChord() {
  if (typeof melChordSelected !== 'number') return;
  melChords[melChordSelected] = null;
  melSaveState();
  melAfterChordChange();
}

/* Перетаскиваем аккорд вверх-вниз, как ноту */
let melChordDrag = null;

function melInitChordDrag() {
  const roll = document.getElementById('melChordRoll');
  if (!roll || roll.dataset.dragReady) return;
  roll.dataset.dragReady = '1';
  roll.addEventListener('pointerdown', melChordDragStart);
  window.addEventListener('pointermove', melChordDragMove, { passive: false });
  window.addEventListener('pointerup', melChordDragEnd);
  window.addEventListener('pointercancel', melChordDragEnd);
}

function melChordDragStart(e) {
  if (e.button !== undefined && e.button !== 0) return;
  const cell = e.target && e.target.closest ? e.target.closest('.mel-chord-cell.chord-tone') : null;
  if (!cell) return;
  const bar = parseInt(cell.dataset.bar, 10);
  const info = melChordInfo(melChords[bar]);
  if (!info) return;
  melChordSelected = bar;
  melChordDrag = {
    bar: bar,
    root: melChordMidis(info)[0],
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    ghost: null,
    label: info.label
  };
}

function melChordDragMove(e) {
  if (!melChordDrag) return;
  const dy = e.clientY - melChordDrag.startY;
  if (!melChordDrag.moved) {
    if (Math.abs(dy) < 6) return;
    melChordDrag.moved = true;
    window.__melChordDropAt = 0;
    document.body.classList.add('mel-dragging');
    const ghost = document.createElement('div');
    ghost.className = 'mel-drag-ghost';
    document.body.appendChild(ghost);
    melChordDrag.ghost = ghost;
  }
  if (e.cancelable) e.preventDefault();
  melChordDrag.ghost.style.left = e.clientX + 'px';
  melChordDrag.ghost.style.top = e.clientY + 'px';
  const rows = -Math.round(dy / MEL_CHORD_ROW_H);
  const prev = melSnapChordRoot(melChordDrag.root + rows);
  melChordDrag.ghost.textContent = MEL_KEY_NAMES[prev.pc] +
    (prev.quality === 'min' ? 'm' : (prev.quality === 'dim' ? 'dim' : ''));
}

function melChordDragEnd(e) {
  if (!melChordDrag) return;
  const drag = melChordDrag;
  melChordDrag = null;
  document.body.classList.remove('mel-dragging');
  if (drag.ghost) drag.ghost.remove();
  if (!drag.moved) return;
  window.__melChordDropAt = Date.now();
  const rows = -Math.round((e.clientY - drag.startY) / MEL_CHORD_ROW_H);
  if (rows) {
    melSetChordRoot(drag.bar, drag.root + rows);
    melSaveState();
    melAfterChordChange();
    melPlayChord(drag.bar, 0.9);
  }
}

/* ===== ЛУП: играем по кругу тот кусок, который правим ===== */

function melLoopBounds() {
  const maxBar = Math.max(1, Math.ceil(melSteps / MEL_BEATS));
  const from = Math.max(0, Math.min(maxBar - 1, melLoopFrom));
  const to = Math.max(from, Math.min(maxBar - 1, melLoopTo));
  return { start: from * MEL_BEATS, end: Math.min(melSteps, (to + 1) * MEL_BEATS) };
}

function melUpdateLoopUI() {
  const btn = document.getElementById('melLoopBtn');
  if (btn) {
    btn.classList.toggle('active', melLoop);
    btn.textContent = melLoop ? '🔁 Луп вкл' : '🔁 Луп';
    btn.title = melLoop ? 'Выбранные такты играют по кругу' : 'Повторять выбранные такты';
  }
  const from = document.getElementById('melLoopFrom');
  const to = document.getElementById('melLoopTo');
  if (from && document.activeElement !== from) from.value = String(melLoopFrom + 1);
  if (to && document.activeElement !== to) to.value = String(melLoopTo + 1);
}

function melToggleLoop() {
  melLoop = !melLoop;
  if (melLoop && melSelected) {
    melLoopFrom = Math.floor(melSelected.step / MEL_BEATS);
    melLoopTo = melLoopFrom;
    const b = melLoopBounds();
    melLoopFrom = Math.floor(b.start / MEL_BEATS);
    melLoopTo = Math.max(melLoopFrom, Math.floor((b.end - 1) / MEL_BEATS));
  }
  melSaveState();
  melUpdateLoopUI();
  const st = document.getElementById('melStatus');
  if (st) {
    st.textContent = melLoop
      ? 'Луп: такты ' + (melLoopFrom + 1) + '–' + (melLoopTo + 1) + '. Жми «Играть» — этот кусок будет повторяться.'
      : 'Луп выключен.';
  }
}

function melSetLoopRange(fromVal, toVal) {
  const maxBar = Math.max(1, Math.ceil(melSteps / MEL_BEATS));
  let f = parseInt(fromVal, 10);
  let t = parseInt(toVal, 10);
  if (isNaN(f)) f = melLoopFrom + 1;
  if (isNaN(t)) t = melLoopTo + 1;
  f = Math.max(1, Math.min(maxBar, f));
  t = Math.max(1, Math.min(maxBar, t));
  if (t < f) t = f;
  melLoopFrom = f - 1;
  melLoopTo = t - 1;
  melSaveState();
  melUpdateLoopUI();
}

function melLoopFromSelected() {
  const st = document.getElementById('melStatus');
  if (!melSelected) {
    if (st) st.textContent = 'Сначала выбери ноту на сетке — луп встанет на её такт.';
    return;
  }
  melLoopFrom = Math.floor(melSelected.step / MEL_BEATS);
  melLoopTo = melLoopFrom;
  melLoop = true;
  if (melPlaying) melStop();
  melSaveState();
  melUpdateLoopUI();
  if (st) st.textContent = 'Луп: такт ' + (melLoopFrom + 1) + '. Жми «Играть» — будет повторяться.';
}

function melRenderKaraoke() {
  const bar = document.getElementById('melKaraoke');
  if (!bar) return;
  bar.innerHTML = '';
  const notes = melMelody.slice().sort(function (a, b) { return a.step - b.step; });
  if (!notes.length) {
    bar.innerHTML = '<span class="mel-karaoke-empty">Нажимай на клетки — появятся ноты. Слоги вводи ниже.</span>';
    return;
  }
  notes.forEach(function (n) {
    const span = document.createElement('span');
    span.className = 'mel-syll';
    span.dataset.step = String(n.step);
    span.textContent = n.syllable || '♪';
    bar.appendChild(span);
  });
}

function melRenderEditor() {
  const wrap = document.getElementById('melNoteEditor');
  if (!wrap) return;
  const nameEl = document.getElementById('melNoteName');
  const sylEl = document.getElementById('melSyllable');
  const delBtn = document.getElementById('melDeleteNote');
  if (!melMelody.length) {
    if (nameEl) nameEl.textContent = 'Ноты пока нет';
  }
  const note = melSelected && melMelody.indexOf(melSelected) >= 0 ? melSelected : null;
  const upBtn = document.getElementById('melNoteUp');
  const downBtn = document.getElementById('melNoteDown');
  if (upBtn) upBtn.disabled = !note;
  if (downBtn) downBtn.disabled = !note;
  if (note) {
    if (nameEl) nameEl.textContent = 'Нота: ' + MEL_NOTE_NAMES[note.midi % 12] + (Math.floor(note.midi / 12) - 1) + ' · шаг ' + (note.step + 1) +
      ' · длина ' + (note.len || 1) + ' ' + melLenWord(note.len || 1);
    if (sylEl) {
      sylEl.disabled = false;
      if (document.activeElement !== sylEl) sylEl.value = note.syllable || '';
    }
    if (delBtn) delBtn.disabled = false;
  } else {
    if (nameEl) nameEl.textContent = 'Выбери ноту на сетке';
    if (sylEl) { sylEl.disabled = true; sylEl.value = ''; }
    if (delBtn) delBtn.disabled = true;
  }
}

function melRefreshLabels() {
  const roll = document.getElementById('melRoll');
  if (roll) {
    roll.querySelectorAll('.mel-cell.on').forEach(function (cell) {
      const step = parseInt(cell.dataset.step, 10);
      const midi = parseInt(cell.dataset.midi, 10);
      const note = melNoteAt(step, midi);
      if (note) cell.textContent = note.syllable || '♪';
    });
  }
  melRenderKaraoke();
}

/* ===== РЕДАКТИРОВАНИЕ ===== */

function melNoteAt(step, midi) {
  for (let i = 0; i < melMelody.length; i++) {
    if (melMelody[i].step === step && melMelody[i].midi === midi) return melMelody[i];
  }
  return null;
}

function melCellClick(step, midi) {
  /* после перетаскивания не считаем отпускание пальца кликом */
  if (Date.now() - (window.__melDropAt || 0) < 350) return;
  const existing = melNoteAt(step, midi) || melNoteCover(step, midi);
  let target = existing;
  if (existing) {
    melSelected = existing;
  } else {
    target = { step: step, midi: midi, syllable: '', len: 1 };
    melMelody.push(target);
    melSelected = target;
    melTone(midi, 0.7, 0.15);
  }
  /* ручной режим: если слоги взяты из текста — вешаем следующий на эту ноту */
  if (melSylBank.length && melSylAssignTo(target)) melTone(midi, 0.35, 0.12);
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
}

/* Двигаем выбранный слог на ступень лада выше или ниже */
function melShiftSelected(dir) {
  if (!melSelected) return;
  const scalePcs = melScalePcs();
  const limit = dir > 0 ? MEL_TOP_MIDI : melLowMidi;
  let target = null;
  for (let m = melSelected.midi + dir; (dir > 0 ? m <= limit : m >= limit); m += dir) {
    if (scalePcs.indexOf(((m % 12) + 12) % 12) >= 0) { target = m; break; }
  }
  if (target === null) return;
  const other = melNoteAt(melSelected.step, target);
  if (other) {
    melSelected = other;
  } else {
    melSelected.midi = target;
    melTone(target, 0.5, 0.14);
  }
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  melScrollToSelected();
}

/* Держим выбранную ноту в поле зрения */
function melScrollToSelected() {
  if (!melSelected) return;
  const sc = document.getElementById('melScroll');
  if (!sc) return;
  const rowTop = (MEL_TOP_MIDI - melSelected.midi) * MEL_ROW_H;
  if (rowTop < sc.scrollTop + 10 || rowTop + MEL_ROW_H > sc.scrollTop + sc.clientHeight - 10) {
    sc.scrollTo({ top: Math.max(0, rowTop - sc.clientHeight / 2), behavior: 'smooth' });
  }
}

/* ===== ПЕРЕТАСКИВАНИЕ НОТ ===== */
let melDrag = null;
/* Прокрутка сетки пальцем или мышью: тянем за пустое место, где нет нот */
let melPan = null;

function melInitDrag() {
  const roll = document.getElementById('melRoll');
  if (!roll || roll.dataset.dragReady) return;
  roll.dataset.dragReady = '1';
  roll.addEventListener('pointerdown', melDragStart);
  window.addEventListener('pointermove', melDragMove, { passive: false });
  window.addEventListener('pointerup', melDragEnd);
  window.addEventListener('pointercancel', melDragEnd);
}

function melCellAtPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el || !el.closest) return null;
  return el.closest('.mel-cell');
}

function melDragStart(e) {
  if (e.button !== undefined && e.button !== 0) return;
  /* ноту можно схватить за её начало или за любой шаг её хвоста */
  let cell = e.target && e.target.closest ? e.target.closest('.mel-cell.on') : null;
  let note = cell ? melNoteAt(parseInt(cell.dataset.step, 10), parseInt(cell.dataset.midi, 10)) : null;
  if (!note) {
    const anyCell = e.target && e.target.closest ? e.target.closest('.mel-cell') : null;
    if (anyCell) {
      const s = parseInt(anyCell.dataset.step, 10);
      const m = parseInt(anyCell.dataset.midi, 10);
      note = melNoteAt(s, m) || melNoteCover(s, m);
      if (note) cell = anyCell;
    }
  }
  if (!note || !cell) {
    /* Пустое место — не нота, а «холст»: тянем и сдвигаем сетку в любую сторону */
    const sc = document.getElementById('melScroll');
    if (!sc) return;
    melPan = { sc: sc, x: e.clientX, y: e.clientY, left: sc.scrollLeft, top: sc.scrollTop, moved: false };
    return;
  }
  melDrag = {
    note: note,
    startX: e.clientX,
    startY: e.clientY,
    moved: false,
    ghost: null,
    target: null
  };
}

function melDragMove(e) {
  if (melHold && melHold.editing) { melDrag = null; melPan = null; return; }
  if (melPan) {
    const px = e.clientX - melPan.x;
    const py = e.clientY - melPan.y;
    if (!melPan.moved && Math.sqrt(px * px + py * py) < 5) return;
    if (e.cancelable) e.preventDefault();
    melPan.moved = true;
    document.body.classList.add('mel-panning');
    melPan.sc.scrollLeft = melPan.left - px;
    melPan.sc.scrollTop = melPan.top - py;
    return;
  }
  if (!melDrag) return;
  const dx = e.clientX - melDrag.startX;
  const dy = e.clientY - melDrag.startY;
  /* заранее гасим прокрутку страницы, чтобы вертикальное перетаскивание работало на телефоне */
  if (Math.sqrt(dx * dx + dy * dy) > 4 && e.cancelable) e.preventDefault();
  if (!melDrag.moved) {
    if (Math.sqrt(dx * dx + dy * dy) < 6) return;
    melDrag.moved = true;
    window.__melDropAt = 0;
    document.body.classList.add('mel-dragging');
    const ghost = document.createElement('div');
    ghost.className = 'mel-drag-ghost';
    ghost.textContent = melDrag.note.syllable || '♪';
    document.body.appendChild(ghost);
    melDrag.ghost = ghost;
  }
  if (e.cancelable) e.preventDefault();
  melDrag.ghost.style.left = e.clientX + 'px';
  melDrag.ghost.style.top = e.clientY + 'px';

  const cell = melCellAtPoint(e.clientX, e.clientY);
  if (melDrag.target && melDrag.target !== cell) melDrag.target.classList.remove('drop-target');
  melDrag.target = cell;
  if (cell) cell.classList.add('drop-target');
}

function melDragEnd(e) {
  if (melPan) {
    const panned = melPan.moved;
    melPan = null;
    document.body.classList.remove('mel-panning');
    /* после прокрутки не считаем отпускание пальца кликом по клетке */
    if (panned) window.__melDropAt = Date.now();
    return;
  }
  if (!melDrag) return;
  if (melHold && melHold.editing) { melDrag = null; return; }
  const drag = melDrag;
  melDrag = null;
  document.body.classList.remove('mel-dragging');
  if (drag.ghost) drag.ghost.remove();
  if (drag.target) drag.target.classList.remove('drop-target');
  if (!drag.moved) return;

  window.__melDropAt = Date.now();
  const cell = melCellAtPoint(e.clientX, e.clientY);
  if (!cell) return;
  const step = parseInt(cell.dataset.step, 10);
  const midi = parseInt(cell.dataset.midi, 10);
  const note = drag.note;
  if (step === note.step && midi === note.midi) return;

  /* если клетка занята — ноты меняются местами */
  const other = melNoteAt(step, midi) || melNoteCover(step, midi);
  if (other) {
    other.step = note.step;
    other.midi = note.midi;
  }
  note.step = step;
  note.midi = midi;
  melSelected = note;
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  melTone(note.midi, 0.45, 0.14);
}

/* ===== ДОЛГОЕ НАЖАТИЕ НА НОТУ: длительность и сдвиг всей мелодии =====
   Держишь ноту и ведёшь палец вправо — нота звучит дольше, влево — короче.
   Отпустил палец — панель остаётся с кнопками сдвига всей мелодии. */
const MEL_HOLD_MS = 520;        // сколько держать палец, чтобы включилось изменение длины
const MEL_LEN_STEP_PX = 32;     // столько вести палец, чтобы длина изменилась на шаг
let melHold = null;             // палец держит ноту: { note, x, y, timer, editing, startLen }
let melHoldMenu = null;         // открытая панель

/* ===== ИСТОРИЯ ОТМЕНЫ / ПОВТОРА ===== */
let melUndoStack = [];
let melRedoStack = [];
let melUndoBusy = false;
let melLastSnapshot = null;
let melTextHistoryTimer = null;

function melSnapshot() {
  const ta = document.getElementById('melTextInput');
  return {
    bpm: melBPM, soundMode: melSoundMode, chordSound: melChordSound, key: melKey, mode: melMode, steps: melSteps,
    melody: (melMelody || []).map(function (n) {
      return { step: n.step | 0, midi: n.midi | 0, syllable: String(n.syllable || ''), len: (n.len || 1) | 0 };
    }),
    chords: (melChords || []).map(function (c) {
      if (!c) return null;
      if (typeof c.degree === 'number') return { degree: c.degree | 0 };
      return { pc: c.pc | 0, quality: c.quality || 'maj' };
    }), bars: melBars,
    loop: !!melLoop, loopFrom: melLoopFrom | 0, loopTo: melLoopTo | 0,
    text: ta ? ta.value : LS.get('melody_text_v1', '')
  };
}

function melPersistState() {
  LS.set('melody_state_v1', JSON.stringify({
    bpm: melBPM, soundMode: melSoundMode, chordSound: melChordSound, key: melKey, mode: melMode, steps: melSteps,
    melody: melMelody, chords: melChords, bars: melBars,
    loop: melLoop, loopFrom: melLoopFrom, loopTo: melLoopTo,
    text: (document.getElementById('melTextInput') || {}).value || ''
  }));
}

function melApplySnapshot(s) {
  if (!s || typeof s !== 'object') return;
  melUndoBusy = true;
  try {
    if (typeof s.bpm === 'number') melBPM = Math.min(220, Math.max(40, s.bpm));
    if (typeof s.key === 'number') melKey = ((s.key % 12) + 12) % 12;
    if (s.mode && MEL_MODES[s.mode]) melMode = s.mode;
    if (s.soundMode === 'piano' || s.soundMode === 'soft') melSoundMode = s.soundMode;
        if (typeof s.chordSound === 'boolean') melChordSound = s.chordSound;
    if (Array.isArray(s.melody)) {
      melMelody = s.melody.filter(function (n) {
        return n && typeof n.step === 'number' && typeof n.midi === 'number';
      }).map(function (n) {
        return { step: Math.max(0, Math.min(MEL_MAX_STEPS - 1, n.step | 0)), midi: n.midi | 0, syllable: String(n.syllable || ''), len: melClampLen(n.len) };
      });
    }
    if (typeof s.steps === 'number') melSteps = Math.max(16, Math.min(MEL_MAX_STEPS, Math.ceil(s.steps / 4) * 4));
    if (typeof s.loop === 'boolean') melLoop = s.loop;
    if (typeof s.loopFrom === 'number') melLoopFrom = Math.max(0, s.loopFrom | 0);
    if (typeof s.loopTo === 'number') melLoopTo = Math.max(0, s.loopTo | 0);
    if (Array.isArray(s.chords)) {
      melChords = s.chords.slice(0, MEL_MAX_BARS).map(function (c) {
        if (!c) return null;
        if (typeof c.degree === 'number') return { degree: ((c.degree % 7) + 7) % 7 };
        if (typeof c.pc === 'number') return { pc: ((c.pc % 12) + 12) % 12, quality: c.quality || 'maj' };
        return null;
      });
    }
    melEnsureBars(typeof s.bars === 'number' ? s.bars : Math.max(MEL_BARS, melChords.length));
    const ta = document.getElementById('melTextInput');
    if (ta) { ta.value = (typeof s.text === 'string') ? s.text : ''; LS.set('melody_text_v1', ta.value); }
    melSelected = null;
    melChordSelected = null;
    melFitSteps();
    melFitRange();
    const maxBar = Math.max(1, Math.ceil(melSteps / MEL_BEATS));
    melLoopFrom = Math.max(0, Math.min(maxBar - 1, melLoopFrom));
    melLoopTo = Math.max(melLoopFrom, Math.min(maxBar - 1, melLoopTo));
    const tempo = document.getElementById('melTempo');
    if (tempo) tempo.value = melBPM;
    melFillSelects();
    melRenderAll();
    melUpdateLoopUI();
  } finally {
    melUndoBusy = false;
  }
  melPersistState();
  melLastSnapshot = melSnapshot();
  melUpdateUndoButtons();
}

function melUndo() {
  const st = document.getElementById('melStatus');
  if (!melUndoStack.length) {
    if (st) st.textContent = 'Нечего отменять.';
    return;
  }
  melRedoStack.push(melSnapshot());
  const prev = melUndoStack.pop();
  melApplySnapshot(prev);
  if (st) st.textContent = '↩️ Изменение отменено.';
}

function melRedo() {
  const st = document.getElementById('melStatus');
  if (!melRedoStack.length) {
    if (st) st.textContent = 'Нечего повторять.';
    return;
  }
  melUndoStack.push(melSnapshot());
  const next = melRedoStack.pop();
  melApplySnapshot(next);
  if (st) st.textContent = '↪️ Изменение повторено.';
}

function melUpdateUndoButtons() {
  const undo = document.getElementById('melUndoBtn');
  const redo = document.getElementById('melRedoBtn');
  if (undo) undo.disabled = !melUndoStack.length;
  if (redo) redo.disabled = !melRedoStack.length;
  const undoFab = document.getElementById('melUndoFab');
  const redoFab = document.getElementById('melRedoFab');
  if (undoFab) undoFab.disabled = !melUndoStack.length;
  if (redoFab) redoFab.disabled = !melRedoStack.length;
}

/* Сколько шагов длится нота (старые сохранения без длины — один шаг) */
function melClampLen(v) {
  const n = Math.round(Number(v) || 1);
  return Math.max(1, Math.min(MEL_MAX_LEN, n));
}

function melLenWord(n) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return 'шаг';
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 'шага';
  return 'шагов';
}

/* Нота, которая звучит и на этом шаге (хвост длинной ноты) */
function melNoteCover(step, midi) {
  for (let i = 0; i < melMelody.length; i++) {
    const n = melMelody[i];
    if (n.midi !== midi) continue;
    if (step >= n.step && step < n.step + (n.len || 1)) return n;
  }
  return null;
}

/* До какой длины можно тянуть ноту: до следующей ноты на этой же строке */
function melNoteMaxLen(note) {
  let max = MEL_MAX_LEN;
  melMelody.forEach(function (n) {
    if (n === note || n.midi !== note.midi || n.step <= note.step) return;
    max = Math.min(max, n.step - note.step);
  });
  max = Math.min(max, MEL_MAX_STEPS - note.step);
  return Math.max(1, max);
}

function melInitHold() {
  const roll = document.getElementById('melRoll');
  if (!roll || roll.dataset.holdReady) return;
  roll.dataset.holdReady = '1';
  roll.addEventListener('pointerdown', melHoldStart);
  window.addEventListener('pointermove', melHoldMove, { passive: true });
  window.addEventListener('pointerup', melHoldEnd);
  window.addEventListener('pointercancel', melHoldEnd);
  window.addEventListener('scroll', function () { if (!melHold) melCloseHoldMenu(); }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') melCloseHoldMenu();
  });
}

function melHoldStart(e) {
  if (e.button !== undefined && e.button !== 0) return;
  const cell = e.target && e.target.closest ? e.target.closest('.mel-cell.on') : null;
  if (!cell) return;
  const note = melNoteAt(parseInt(cell.dataset.step, 10), parseInt(cell.dataset.midi, 10));
  if (!note) return;
  melHoldCancel();
  melCloseHoldMenu();
  const x = e.clientX;
  const y = e.clientY;
  melHold = {
    note: note,
    x: x,
    y: y,
    editing: false,
    startLen: melClampLen(note.len),
    timer: setTimeout(function () { melOpenHoldPanel(note, x, y); }, MEL_HOLD_MS)
  };
}

/* Палец поехал раньше времени — это перетаскивание ноты, а не долгое нажатие */
function melHoldMove(e) {
  if (!melHold) return;
  if (!melHold.editing) {
    const dx = e.clientX - melHold.x;
    const dy = e.clientY - melHold.y;
    if (Math.sqrt(dx * dx + dy * dy) > 10) melHoldCancel();
    return;
  }
  /* палец уже держит ноту: влево — короче, вправо — длиннее */
  const steps = Math.round((e.clientX - melHold.x) / MEL_LEN_STEP_PX);
  melSetNoteLen(melHold.note, melHold.startLen + steps);
}

function melHoldCancel() {
  if (!melHold) return;
  clearTimeout(melHold.timer);
  melHold = null;
}

function melHoldEnd() {
  if (!melHold) return;
  const hold = melHold;
  melHold = null;
  clearTimeout(hold.timer);
  if (!hold.editing) return;
  /* палец отпущен — панель с кнопками сдвига остаётся на экране */
  window.__melDropAt = Date.now();
  melSaveState();
  melRenderEditor();
  document.addEventListener('pointerdown', melHoldOutside, true);
}

function melHoldOutside(e) {
  if (melHoldMenu && !melHoldMenu.contains(e.target)) melCloseHoldMenu();
}

function melCloseHoldMenu() {
  if (!melHoldMenu) return;
  melHoldMenu.remove();
  melHoldMenu = null;
  document.removeEventListener('pointerdown', melHoldOutside, true);
}

/* Меняем длину ноты: не меньше одного шага и не внахлёст со следующей нотой */
function melSetNoteLen(note, want) {
  const len = Math.max(1, Math.min(melNoteMaxLen(note), Math.round(Number(want) || 1)));
  if (len === (note.len || 1)) return;
  note.len = len;
  if (note.step + len > melSteps) {
    melSteps = Math.min(MEL_MAX_STEPS, Math.max(melSteps, Math.ceil((note.step + len) / MEL_BEATS) * MEL_BEATS));
  }
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  if (melHoldMenu && melHoldMenu.__note === note && melHoldMenu.__title) {
    melHoldMenu.__title.textContent = melLenTitle(note);
  }
  const st = document.getElementById('melStatus');
  if (st) st.textContent = 'Длительность ноты: ' + len + ' ' + melLenWord(len) +
    ' — веди палец влево или вправо и отпусти.';
  melTone(note.midi, 0.14, 0.1);
}

function melLenTitle(note) {
  return 'Длительность: ' + (note.len || 1) + ' ' + melLenWord(note.len || 1);
}

function melOpenHoldPanel(note, x, y) {
  if (!melHold) return;
  melHold.editing = true;
  melHold.startLen = melClampLen(note.len);
  melSelected = note;
  melRenderRoll();
  melRenderEditor();
  melCloseHoldMenu();

  const menu = document.createElement('div');
  menu.className = 'mel-hold-menu';
  menu.__note = note;
  const title = document.createElement('div');
  title.className = 'mel-hold-title';
  title.textContent = melLenTitle(note);
  menu.appendChild(title);
  menu.__title = title;

  const hint = document.createElement('div');
  hint.className = 'mel-hold-hint';
  hint.textContent = '← короче · веди палец · длиннее →';
  menu.appendChild(hint);

  const sub = document.createElement('div');
  sub.className = 'mel-hold-sub';
  sub.textContent = 'Ноты после этой — для паузы';
  menu.appendChild(sub);

  [[-1, '⏪ Раньше на шаг'], [1, '⏩ Позже на шаг']].forEach(function (item) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mel-hold-btn';
    btn.textContent = item[1];
    btn.addEventListener('click', function () { melShiftAfterNote(note, item[0]); });
    menu.appendChild(btn);
  });

  const subPitch = document.createElement('div');
  subPitch.className = 'mel-hold-sub';
  subPitch.textContent = 'Вся мелодия — по высоте';
  menu.appendChild(subPitch);

  const pitchRow = document.createElement('div');
  pitchRow.className = 'mel-hold-row';
  [[1, '⬆ Выше'], [-1, '⬇ Ниже']].forEach(function (item) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mel-hold-btn';
    btn.textContent = item[1];
    btn.addEventListener('click', function () { melShiftAllPitch(item[0]); });
    pitchRow.appendChild(btn);
  });
  menu.appendChild(pitchRow);

  document.body.appendChild(menu);
  melHoldMenu = menu;

  /* ставим панель рядом с нотой и не выпускаем за край экрана */
  const pad = 8;
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  let left = x - w / 2;
  let top = y - h - 16;
  if (top < pad) top = y + 26;
  left = Math.max(pad, Math.min(window.innerWidth - w - pad, left));
  top = Math.max(pad, Math.min(window.innerHeight - h - pad, top));
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';

  melTone(note.midi, 0.35, 0.12);
}

/* Двигаем ВСЮ мелодию на шаг вверх или вниз по выбранному ладу.
   Шаг — по нотам лада (как кнопки «Выше»/«Ниже» у одной ноты). */
const MEL_LOW_LIMIT = 24;       /* ниже До 1-й октавы не опускаемся */

function melShiftAllPitch(dir) {
  melCloseHoldMenu();
  const st = document.getElementById('melStatus');
  if (!dir) return;
  if (!melMelody.length) {
    if (st) st.textContent = 'Мелодия пустая — сдвигать нечего.';
    return;
  }
  const scalePcs = melScalePcs();
  const targets = [];
  for (let i = 0; i < melMelody.length; i++) {
    const n = melMelody[i];
    let target = null;
    for (let m = n.midi + dir; (dir > 0 ? m <= MEL_TOP_MIDI : m >= MEL_LOW_LIMIT); m += dir) {
      if (scalePcs.indexOf(((m % 12) + 12) % 12) >= 0) { target = m; break; }
    }
    if (target === null) {
      if (st) st.textContent = dir > 0 ? 'Выше двигать уже некуда.' : 'Ниже двигать уже некуда.';
      return;
    }
    targets.push(target);
  }
  /* две ноты не должны попасть в одну клетку */
  const seen = {};
  for (let i = 0; i < melMelody.length; i++) {
    const key = melMelody[i].step + ':' + targets[i];
    if (seen[key]) {
      if (st) st.textContent = 'На одном шаге ноты сойдутся в одну строку — сдвиг отменён.';
      return;
    }
    seen[key] = true;
  }
  melMelody.forEach(function (n, i) { n.midi = targets[i]; });
  melFitRange();
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  if (melSelected) melScrollToSelected();
  if (st) st.textContent = 'Вся мелодия сдвинута на шаг ' + (dir > 0 ? 'выше.' : 'ниже.');
  melTone(targets[0], 0.35, 0.12);
}

/* Сдвигаем на один шаг только ту часть мелодии, что идёт ПОСЛЕ нажатой ноты.
   Так между нотой и остальным появляется пауза (dir = 1) или она сокращается (dir = -1). */
function melShiftAfterNote(note, dir) {
  melCloseHoldMenu();
  const st = document.getElementById('melStatus');
  if (!note || melMelody.indexOf(note) < 0) return;
  if (!dir) return;
  const group = melMelody.filter(function (n) { return n.step > note.step; });
  if (!group.length) {
    if (st) st.textContent = 'После этой ноты нот нет — сдвигать нечего.';
    return;
  }
  let minStep = Infinity;
  let maxEnd = -Infinity;
  group.forEach(function (n) {
    if (n.step < minStep) minStep = n.step;
    const end = n.step + (n.len || 1) - 1;
    if (end > maxEnd) maxEnd = end;
  });
  /* левее этой границы остальные ноты не пускаем, иначе налезут на нажатую */
  const limit = note.step + (note.len || 1);
  if (dir < 0 && minStep - 1 < limit) {
    if (st) st.textContent = 'Остальные ноты уже вплотную к этой — влево двигать некуда.';
    return;
  }
  if (dir > 0 && maxEnd + 1 >= MEL_MAX_STEPS) {
    if (st) st.textContent = 'Мелодия уже во всю длину (64 такта) — вправо двигать некуда.';
    return;
  }
  group.forEach(function (n) { n.step += dir; });
  maxEnd += dir;
  /* сдвиг вправо удлиняет сетку, чтобы последняя нота осталась видна */
  if (maxEnd + 1 > melSteps) {
    melSteps = Math.min(MEL_MAX_STEPS, Math.ceil((maxEnd + 1) / MEL_BEATS) * MEL_BEATS);
  }
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  if (st) {
    st.textContent = dir > 0
      ? 'Ноты после этой сдвинуты на шаг вправо — между ними и этой нотой появилась пауза.'
      : 'Ноты после этой сдвинуты на шаг влево — пауза после этой ноты стала короче.';
  }
}

/* ===== ТЕКСТ ПЕСНИ ===== */

function melTextSyllables() {
  const ta = document.getElementById('melTextInput');
  const text = String(ta ? ta.value : '');
  const lines = text.split(/\n/);
  const out = [];
  lines.forEach(function (line) {
    const words = line.split(/[^А-Яа-яЁё]+/).filter(Boolean);
    if (!words.length) return;
    words.forEach(function (w) {
      melSplitSyllables(w).forEach(function (s) { out.push(s); });
    });
    /* пауза после каждой строчки: пропускаем один шаг (нет ноты) */
    out.push(null);
  });
  return out;
}

function melSplitTextToNotes() {
  const status = document.getElementById('melTextStatus');
  const syllables = melTextSyllables();
  if (!syllables.length) {
    if (status) status.textContent = 'Впиши или вставь текст песни.';
    return;
  }
  if (melMelody.length && !confirm('Заменить текущую мелодию на этот текст?')) return;
  melEnsureSteps(syllables.length);
  const limited = syllables.slice(0, melSteps);
  const sylCount = limited.filter(function (s) { return s !== null; }).length;
  const pauseCount = limited.filter(function (s) { return s === null; }).length;
  const notes = [];
  limited.forEach(function (s, i) {
    if (s === null) return; /* пауза: пропускаем шаг */
    notes.push({ step: i, midi: 64, syllable: s, len: 1 });
  });
  melMelody = notes;
  melSelected = melMelody[0] || null;
  /* мелодия заменена — старые слоги в ручном режиме больше не нужны */
  melSylBank = [];
  melSylPick = -1;
  melRenderSylBank();
  melSaveState();
  melRenderAll();
  melScrollToSelected();
  if (status) {
    status.textContent = 'Слогов: ' + sylCount +
      (pauseCount ? ' + паузы: ' + pauseCount : '') +
      (syllables.length > melSteps ? ' (взял первые ' + melSteps + ')' : '') +
      '. Выбирай слог и двигай ▲ ▼ — получится мелодия.';
  }
}

/* Раскладываем весь текст по уже стоящим нотам — слева направо.
   Удобно, когда мелодия загружена из MIDI и слогов в тексте ровно столько же:
   ноты, высоты и длительности не трогаем, только подписываем слоги. */
function melApplyTextToNotes() {
  const status = document.getElementById('melTextStatus');
  const syllables = melTextSyllables().filter(function (s) { return s !== null; });
  if (!syllables.length) {
    if (status) status.textContent = 'Впиши или вставь текст песни.';
    return;
  }
  const notes = melMelody.slice().sort(function (a, b) {
    return a.step - b.step || a.midi - b.midi;
  });
  if (!notes.length) {
    if (status) status.textContent = 'В мелодии пока нет нот — сначала загрузи MIDI или поставь ноты на сетке.';
    return;
  }
  const count = Math.min(syllables.length, notes.length);
  for (let i = 0; i < count; i++) notes[i].syllable = syllables[i];
  melSelected = notes[0];
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  melScrollToSelected();
  if (status) {
    if (syllables.length === notes.length) {
      status.textContent = 'Разложил ' + count + ' слогов по ' + notes.length + ' нотам — по порядку. Ноты и длительности остались как были.';
    } else if (syllables.length > notes.length) {
      status.textContent = 'Слогов ' + syllables.length + ', а нот ' + notes.length +
        ' — по нотам легли первые ' + count + ', ещё ' + (syllables.length - notes.length) + ' не поместилось.';
    } else {
      status.textContent = 'Нот ' + notes.length + ', а слогов ' + count +
        ' — разложил все слоги, последние ' + (notes.length - count) + ' нот не тронул.';
    }
  }
}

function melClearText() {
  const ta = document.getElementById('melTextInput');
  const status = document.getElementById('melTextStatus');
  if (ta) ta.value = '';
  if (status) status.textContent = '';
  melSaveState();
}

function melDeleteSelected() {
  if (!melSelected) return;
  const i = melMelody.indexOf(melSelected);
  if (i >= 0) melMelody.splice(i, 1);
  melSelected = null;
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
}

function melClearMelody() {
  if (!melMelody.length) return;
  if (!confirm('Убрать все ноты мелодии?')) return;
  melMelody = [];
  melSelected = null;
  melSylBank = [];
  melSylPick = -1;
  melSaveState();
  melRenderAll();
}

function melClearChords() {
  if (!confirm('Убрать все аккорды?')) return;
  melEnsureBars(MEL_BARS);
  melChords = [null, null, null, null];
  melSaveState();
  melRenderAll();
}

function melSetKey(value) {
  const v = parseInt(value, 10);
  if (isNaN(v)) return;
  melKey = ((v % 12) + 12) % 12;
  melSaveState();
  melRenderAll();
  melRenderScaleHint();
}

function melSetMode(value) {
  if (!MEL_MODES[value]) return;
  melMode = value;
  melSaveState();
  melRenderAll();
}

/* Раскладываем слово на слоги и раздаём их нотам по порядку */
function melSplitSyllables(word) {
  const w = String(word || '').toLowerCase().replace(/[^а-яё]/g, '');
  if (!w) return [];
  const vowels = 'аеёиоуыэюя';
  const out = [];
  let i = 0;
  while (i < w.length) {
    const start = i;
    /* согласные перед гласной */
    while (i < w.length && vowels.indexOf(w[i]) < 0) i++;
    if (i >= w.length) {
      /* остаток без гласной приклеиваем к последнему слогу, чтобы буквы не терялись */
      if (out.length) out[out.length - 1] += w.slice(start);
      else out.push(w.slice(start));
      break;
    }
    i++; /* включаем гласную */
    out.push(w.slice(start, i));
  }
  return out;
}

function melApplyWord() {
  const input = document.getElementById('melWordInput');
  const status = document.getElementById('melWordStatus');
  const syllables = melSplitSyllables(input ? input.value : '');
  if (!syllables.length) {
    if (status) status.textContent = 'Впиши слово русскими буквами.';
    return;
  }
  const notes = melMelody.slice().sort(function (a, b) {
    return a.step - b.step || a.midi - b.midi;
  });
  if (!notes.length) {
    if (status) status.textContent = 'Сначала поставь ноты на сетке.';
    return;
  }
  notes.forEach(function (n, i) { n.syllable = syllables[i] || ''; });
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
  if (status) status.textContent = 'Слогов: ' + syllables.length + ' — разложены по ' + notes.length + ' нотам.';
}

/* ===== РУЧНОЙ РЕЖИМ: СЛОГИ НА НОТАХ ===== */

let melSylBank = [];   // слоги из текста: { syl, done }
let melSylPick = -1;   // какой слог сейчас выбран

function melManualSay(text) {
  const st = document.getElementById('melManualStatus');
  if (st) st.textContent = text;
}

/* Берём слоги из текста и показываем их рядом с сеткой */
function melManualBuild() {
  const list = melTextSyllables().filter(function (s) { return s !== null; });
  if (!list.length) {
    melManualSay('Сначала вставь текст песни в поле под сеткой.');
    return;
  }
  melSylBank = list.map(function (s) { return { syl: s, done: false }; });
  melSylPick = 0;
  melRenderSylBank();
  melManualSay('Слогов: ' + list.length + '. Выбран «' + list[0] + '» — щёлкай по нотам по порядку, слоги пойдут сами.');
}

function melManualReset() {
  melSylBank.forEach(function (s) { s.done = false; });
  melSylPick = melSylBank.length ? 0 : -1;
  melRenderSylBank();
  melManualSay(melSylBank.length
    ? 'Отметки сняты — можно раскладывать слоги заново.'
    : 'Слогов пока нет: вставь текст и нажми «Взять слоги из текста».');
}

function melManualNextFree() {
  for (let i = 0; i < melSylBank.length; i++) if (!melSylBank[i].done) return i;
  return -1;
}

function melRenderSylBank() {
  const bank = document.getElementById('melSylBank');
  if (!bank) return;
  bank.innerHTML = '';
  if (!melSylBank.length) {
    const empty = document.createElement('span');
    empty.className = 'mel-syl-empty';
    empty.textContent = 'Слоги ещё не взяты из текста.';
    bank.appendChild(empty);
    return;
  }
  melSylBank.forEach(function (item, i) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'mel-syl-chip';
    chip.textContent = item.syl;
    if (item.done) chip.classList.add('done');
    if (i === melSylPick) chip.classList.add('pick');
    chip.title = 'Поставить «' + item.syl + '» на выбранную ноту';
    chip.addEventListener('click', function () { melSylChipClick(i); });
    bank.appendChild(chip);
  });
  const left = melSylBank.filter(function (s) { return !s.done; }).length;
  const info = document.createElement('span');
  info.className = 'mel-syl-left';
  info.textContent = 'осталось ' + left + ' из ' + melSylBank.length;
  bank.appendChild(info);
}

/* Щелчок по слогу: если нота уже выбрана — сразу вешаем слог на неё */
function melSylChipClick(i) {
  if (i < 0 || i >= melSylBank.length) return;
  const note = melSelected && melMelody.indexOf(melSelected) >= 0 ? melSelected : null;
  melSylPick = i;
  if (!note) {
    melRenderSylBank();
    melManualSay('Выбран «' + melSylBank[i].syl + '» — теперь щёлкни по ноте на сетке.');
    return;
  }
  melSylAssignTo(note, i);
  melSaveState();
  melRenderRoll();
  melRenderKaraoke();
  melRenderEditor();
}

/* Кладём слог на ноту и сразу берём следующий свободный */
function melSylAssignTo(note, idx) {
  if (!note || !melSylBank.length) return false;
  /* слог, выбранный щелчком по нему, ставим именно его — даже если он уже был где-то */
  let i = (typeof idx === 'number' && idx >= 0) ? idx : melSylPick;
  if (typeof idx !== 'number' && (i < 0 || i >= melSylBank.length || melSylBank[i].done)) i = melManualNextFree();
  if (i < 0 || i >= melSylBank.length) i = melManualNextFree();
  if (i < 0) {
    melManualSay('Все слоги уже разложены. Нажми «Сбросить», чтобы начать заново.');
    return false;
  }
  note.syllable = melSylBank[i].syl;
  melSylBank[i].done = true;
  const next = melManualNextFree();
  melSylPick = next;
  melRenderSylBank();
  melManualSay(next < 0
    ? 'Все слоги разложены.'
    : '«' + melSylBank[i].syl + '» на ноте. Дальше — «' + melSylBank[next].syl + '».');
  return true;
}

/* ===== ЗВУК ===== */

/* Звук пианино: несколько обертонов с чуть растянутой настройкой,
   короткая атака молоточка и затухание, как у струны. */
function melPianoTone(midi, durSec, vol) {
  const length = Math.max(0.22, durSec || 0.6);
  const now = audioCtx.currentTime;
  const f0 = midiToFreq(midi);
  const level = vol || 0.15;
  const out = audioCtx.createGain();
  out.gain.setValueAtTime(1, now);
  out.gain.setValueAtTime(1, now + length);
  out.gain.exponentialRampToValueAtTime(0.0008, now + length + 0.14);
  out.connect(analyserNode);
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(6500, f0 * 10 + 2200), now);
  lp.Q.setValueAtTime(0.5, now);
  lp.connect(out);
  const partials = [
    { m: 1, g: 1.00, d: 1.20 },
    { m: 2, g: 0.44, d: 0.85 },
    { m: 3, g: 0.22, d: 0.58 },
    { m: 4, g: 0.12, d: 0.42 },
    { m: 5, g: 0.065, d: 0.32 },
    { m: 6, g: 0.035, d: 0.25 }
  ];
  const nodes = [];
  partials.forEach(function (p, i) {
    const tryFreq = f0 * p.m * (1 + 0.00035 * i * i);
    if (tryFreq > 12000) return;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(tryFreq, now);
    const g = audioCtx.createGain();
    const decay = Math.max(0.1, length * p.d);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(level * p.g * 0.6, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.012 + decay);
    osc.connect(g);
    g.connect(lp);
    osc.start(now);
    osc.stop(now + decay + 0.2);
    nodes.push(osc, g);
  });
  nodes.push(lp, out);
  setTimeout(function () {
    nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} });
  }, (length + 0.7) * 1000);
  if (window.__vizHold) window.__vizHold(length * 1000 + 200);
}

function melTone(midi, durSec, vol, type) {
  if (!midi) return;
  try { initAudioEngine(); } catch (e) { return; }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (melSoundMode === 'piano') { melPianoTone(midi, durSec, vol); return; }
  const length = durSec || 0.6;
  const now = audioCtx.currentTime;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(vol || 0.15, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + length);
  gain.connect(analyserNode);
  const osc = audioCtx.createOscillator();
  osc.type = type || 'triangle';
  osc.frequency.setValueAtTime(midiToFreq(midi), now);
  osc.connect(gain);
  osc.start(now);
  osc.stop(now + length + 0.05);
  setTimeout(function () {
    try { osc.disconnect(); gain.disconnect(); } catch (e) {}
  }, (length + 0.4) * 1000);
  if (window.__vizHold) window.__vizHold(length * 1000 + 150);
}

/* ===== ПРОИГРЫВАНИЕ ===== */

/* Кнопка в углу: одна и та же и включает, и останавливает мелодию.
   Видна всё время, пока открыт режим «Мелодия». */
function melUpdatePauseFab() {
  const fab = document.getElementById('melPauseFab');
  if (!fab) return;
  const panel = document.getElementById('appMelody');
  const onMelody = !panel || panel.style.display !== 'none';
  fab.style.display = onMelody ? 'flex' : 'none';
  fab.textContent = melPlaying ? '⏸' : '▶';
  const label = melPlaying ? 'Пауза' : 'Играть мелодию';
  fab.setAttribute('aria-label', label);
  fab.title = label;
  fab.classList.toggle('is-playing', !!melPlaying);
}

function melTogglePlay() {
  if (melPlaying) { melStop(); return; }
  melPlay();
}

function melPlay() {
  if (melPlaying) return;
  melPlaying = true;
  const first = melLoop ? melLoopBounds() : null;
  melCurrentStep = first ? first.start - 1 : -1;
  const btn = document.getElementById('melPlayBtn');
  if (btn) btn.textContent = '⏸ Пауза';
  melUpdatePauseFab();
  const stepMs = 60000 / melBPM;

  function tick() {
    if (!melPlaying) return;
    melCurrentStep++;
    const loop = melLoop ? melLoopBounds() : null;
    if (loop) {
      if (melCurrentStep >= loop.end) melCurrentStep = loop.start;
    } else if (melCurrentStep >= melSteps) { melStop(); return; }
    melApplyPlayhead(melCurrentStep);
    melPlayStep(melCurrentStep, stepMs / 1000);
    melTimer = setTimeout(tick, stepMs);
  }
  tick();
}

function melPlayStep(step, stepSec) {
  melMelody.forEach(function (n) {
    if (n.step === step) melTone(n.midi, Math.max(0.18, stepSec * 0.95 * (n.len || 1)), 0.18);
  });
  if (melChordSound && step % MEL_BEATS === 0) {
    const info = melChordInfo(melChords[Math.floor(step / MEL_BEATS) % melBars]);
    if (info) {
      melChordMidis(info).forEach(function (midi) {
        melTone(midi, stepSec * MEL_BEATS * 0.92, 0.06, 'sine');
      });
    }
  }
}

function melApplyPlayhead(step) {
  const roll = document.getElementById('melRoll');
  const scroll = document.getElementById('melScroll');
  if (roll) {
    roll.querySelectorAll('.mel-cell.playing').forEach(function (c) { c.classList.remove('playing'); });
    roll.querySelectorAll('.mel-cells').forEach(function (cells) {
      const cell = cells.children[step];
      if (cell) cell.classList.add('playing');
    });
  }
  if (scroll) {
    const target = 46 + step * MEL_COL_W - (scroll.clientWidth - MEL_COL_W) / 2;
    if (scroll.scrollLeft + scroll.clientWidth < 46 + step * MEL_COL_W + MEL_COL_W ||
        scroll.scrollLeft > 46 + step * MEL_COL_W) {
      scroll.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
    }
  }
  /* Вертикально ведём к звучащей ноте */
  const notes = melMelody.filter(function (n) { return n.step === step; });
  if (notes.length && roll) {
    const midi = notes[0].midi;
    const rowIndex = MEL_TOP_MIDI - midi;
    const rowTop = rowIndex * MEL_ROW_H;
    const rowBottom = rowTop + MEL_ROW_H;
    if (scroll) {
      if (rowTop < scroll.scrollTop + 40 || rowBottom > scroll.scrollTop + scroll.clientHeight - 20) {
        scroll.scrollTo({ top: Math.max(0, rowTop - scroll.clientHeight / 2), behavior: 'smooth' });
      }
    }
  }
  const karaoke = document.getElementById('melKaraoke');
  if (karaoke) {
    karaoke.querySelectorAll('.mel-syll.current').forEach(function (s) { s.classList.remove('current'); });
    const notesNow = melMelody.filter(function (n) { return n.step === step; });
    if (notesNow.length) {
      const sylls = karaoke.querySelectorAll('.mel-syll');
      const notesSorted = melMelody.slice().sort(function (a, b) { return a.step - b.step; });
      const idx = notesSorted.indexOf(notesNow[0]);
      if (sylls[idx]) {
        sylls[idx].classList.add('current');
        sylls[idx].scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    }
  }
}

function melStop() {
  melPlaying = false;
  if (melTimer) { clearTimeout(melTimer); melTimer = null; }
  melCurrentStep = -1;
  const btn = document.getElementById('melPlayBtn');
  if (btn) btn.textContent = '▶️ Играть';
  melUpdatePauseFab();
  const roll = document.getElementById('melRoll');
  if (roll) roll.querySelectorAll('.mel-cell.playing').forEach(function (c) { c.classList.remove('playing'); });
  const karaoke = document.getElementById('melKaraoke');
  if (karaoke) karaoke.querySelectorAll('.mel-syll.current').forEach(function (s) { s.classList.remove('current'); });
}

/* ===== MIDI: ЗАПИСЬ ===== */

function melVlq(n) {
  const out = [n & 0x7f];
  n = Math.floor(n / 128);
  while (n > 0) {
    out.unshift((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  return out;
}

function melAscii(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0x7f);
  return out;
}

function melMetaText(type, text) {
  const bytes = melAscii(text);
  return [0xFF, type, bytes.length].concat(bytes);
}

function melBuildTrack(events) {
  events.sort(function (a, b) { return a.tick - b.tick; });
  const out = [];
  let last = 0;
  events.forEach(function (ev) {
    out.push.apply(out, melVlq(Math.max(0, ev.tick - last)));
    last = ev.tick;
    out.push.apply(out, ev.bytes);
  });
  out.push(0x00, 0xFF, 0x2F, 0x00);
  return out;
}

function melUint32(n) {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function melUint16(n) {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function melBuildMidiBytes() {
  const tempo = Math.round(60000000 / melBPM);
  const melodyEvents = [
    { tick: 0, bytes: melMetaText(0x03, 'Melody') },
    { tick: 0, bytes: [0xFF, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff] },
    { tick: 0, bytes: [0xFF, 0x58, 0x04, 4, 2, 24, 8] }
  ];
  melMelody.slice().sort(function (a, b) { return a.step - b.step; }).forEach(function (n) {
    const start = n.step * MEL_DIVISION;
    const dur = Math.round(MEL_DIVISION * (n.len || 1) * 0.92);
    melodyEvents.push({ tick: start, bytes: [0x90, n.midi & 0x7f, 100] });
    melodyEvents.push({ tick: start + dur, bytes: [0x80, n.midi & 0x7f, 0] });
  });

  const chordEvents = [
    { tick: 0, bytes: melMetaText(0x03, 'Chords') }
  ];
  const exportBars = Math.max(Math.ceil(melSteps / MEL_BEATS), melLastChordBar() + 1);
  for (let bar = 0; bar < exportBars; bar++) {
    const info = melChordInfo(melChords[bar % melBars]);
    if (!info) continue;
    const start = bar * MEL_BEATS * MEL_DIVISION;
    const dur = Math.round(MEL_BEATS * MEL_DIVISION * 0.95);
    melChordMidis(info).forEach(function (midi) {
      chordEvents.push({ tick: start, bytes: [0x91, midi & 0x7f, 80] });
      chordEvents.push({ tick: start + dur, bytes: [0x81, midi & 0x7f, 0] });
    });
  }

  const track1 = melBuildTrack(melodyEvents);
  const track2 = melBuildTrack(chordEvents);
  let out = [].concat(
    melAscii('MThd'), melUint32(6), melUint16(1), melUint16(2), melUint16(MEL_DIVISION),
    melAscii('MTrk'), melUint32(track1.length)
  );
  out = out.concat(track1);
  out = out.concat(melAscii('MTrk'), melUint32(track2.length));
  out = out.concat(track2);
  return new Uint8Array(out);
}

function melExportMidi() {
  try {
    const bytes = melBuildMidiBytes();
    const blob = new Blob([bytes], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'melody-' + MEL_NOTE_NAMES[melKey] + '-' + melBPM + 'bpm.mid';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    const st = document.getElementById('melStatus');
    if (st) st.textContent = 'MIDI-файл сохранён: ' + bytes.length + ' байт.';
  } catch (e) {
    console.error('MIDI export failed', e);
    const st = document.getElementById('melStatus');
    if (st) st.textContent = 'Не удалось сохранить MIDI: ' + e.message;
  }
}

/* ===== MIDI: ЧТЕНИЕ ===== */

function melParseMidi(buffer) {
  const data = new Uint8Array(buffer);
  let p = 0;
  function str(len) {
    let s = '';
    for (let i = 0; i < len; i++) s += String.fromCharCode(data[p + i]);
    p += len;
    return s;
  }
  function u32() { const v = (data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]; p += 4; return v >>> 0; }
  function u16() { const v = (data[p] << 8) | data[p + 1]; p += 2; return v; }

  if (str(4) !== 'MThd') throw new Error('Это не MIDI-файл');
  const headerLen = u32();
  const format = u16();
  const trackCount = u16();
  const division = u16();
  p = 8 + headerLen;

  const notes = [];
  let bpm = null;

  for (let t = 0; t < trackCount && p < data.length; t++) {
    if (str(4) !== 'MTrk') break;
    const trackLen = u32();
    const end = p + trackLen;
    let tick = 0;
    let status = 0;
    const active = {};

    while (p < end) {
      let delta = 0;
      let b;
      do {
        b = data[p++];
        delta = (delta << 7) | (b & 0x7f);
      } while (b & 0x80);
      tick += delta;

      let byte = data[p];
      if (byte & 0x80) { status = byte; p++; }
      if (status === 0xFF) {
        const type = data[p++];
        let len = 0;
        let b2;
        do {
          b2 = data[p++];
          len = (len << 7) | (b2 & 0x7f);
        } while (b2 & 0x80);
        if (type === 0x51 && len === 3) {
          const micro = (data[p] << 16) | (data[p + 1] << 8) | data[p + 2];
          if (micro > 0) bpm = Math.round(60000000 / micro);
        }
        p += len;
      } else if (status === 0xF0 || status === 0xF7) {
        let len = 0;
        let b2;
        do {
          b2 = data[p++];
          len = (len << 7) | (b2 & 0x7f);
        } while (b2 & 0x80);
        p += len;
      } else {
        const type = status & 0xF0;
        const channel = status & 0x0F;
        if (type === 0x90 || type === 0x80) {
          const note = data[p++];
          const vel = data[p++];
          if (type === 0x90 && vel > 0) {
            active[channel + ':' + note] = { tick: tick, note: note };
          } else if (active[channel + ':' + note]) {
            const started = active[channel + ':' + note];
            notes.push({ tick: started.tick, note: note, dur: Math.max(1, tick - started.tick), channel: channel });
            delete active[channel + ':' + note];
          }
        } else if (type === 0xC0 || type === 0xD0) {
          p += 1;
        } else {
          p += 2;
        }
      }
    }
    p = end;
  }

  if (format === 2) console.warn('MIDI формата 2: беру только первую часть');
  Object.keys(notes).length;
  return { division: division || MEL_DIVISION, bpm: bpm, notes: notes };
}

function melImportClick() {
  const input = document.getElementById('melMidiFile');
  if (input) input.click();
}

function melHandleFile(e) {
  const file = e.target && e.target.files ? e.target.files[0] : null;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    try {
      const parsed = melParseMidi(reader.result);
      melApplyImport(parsed);
    } catch (err) {
      console.error(err);
      const st = document.getElementById('melStatus');
      if (st) st.textContent = 'Не получилось прочитать MIDI: ' + err.message;
    }
    e.target.value = '';
  };
  reader.readAsArrayBuffer(file);
}

/* Выбираем дорожку с мелодией: в наших файлах это канал 0,
   во внешних — самый наполненный канал (без ударных). */
function melPickMelodyNotes(notes) {
  const byChannel = {};
  notes.forEach(function (n) {
    const ch = (typeof n.channel === 'number') ? n.channel : 0;
    if (ch === 9) return;
    if (!byChannel[ch]) byChannel[ch] = [];
    byChannel[ch].push(n);
  });
  const chans = Object.keys(byChannel);
  if (!chans.length) return notes;
  if (chans.length === 2 && chans.indexOf('0') >= 0 && chans.indexOf('1') >= 0) return byChannel[0];
  let bestCh = chans[0];
  let bestLen = -1;
  chans.forEach(function (ch) {
    if (byChannel[ch].length > bestLen) { bestLen = byChannel[ch].length; bestCh = ch; }
  });
  return byChannel[bestCh];
}

/* Определяем тональность и лад по нотам: сравниваем услышанные ноты
   с классическими профилями мажора и минора во всех 12 тональностях.
   Первая и особенно последняя ноты весят больше — песня обычно
   заканчивается на тонике. */
const MEL_MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MEL_MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function melDetectKey(notes) {
  if (!notes || !notes.length) return null;
  const weights = new Array(12).fill(0);
  notes.forEach(function (n) {
    weights[((n.note % 12) + 12) % 12] += 1;
  });
  const sorted = notes.slice().sort(function (a, b) { return a.tick - b.tick; });
  weights[((sorted[0].note % 12) + 12) % 12] += 1.5;
  weights[((sorted[sorted.length - 1].note % 12) + 12) % 12] += 3;

  let best = null;
  [['major', MEL_MAJOR_PROFILE], ['minor', MEL_MINOR_PROFILE]].forEach(function (pair) {
    const mode = pair[0];
    const profile = pair[1];
    for (let k = 0; k < 12; k++) {
      let score = 0;
      for (let pc = 0; pc < 12; pc++) {
        score += weights[pc] * profile[((pc - k) % 12 + 12) % 12];
      }
      if (!best || score > best.score) best = { score: score, key: k, mode: mode };
    }
  });
  return best;
}

/* Аккорды из MIDI: разбираем файл по тактам и решаем, заменить ряд
   или пристроить новые такты в конец (режим «Продолжить ряд»). */
function melApplyChordImport(parsed) {
  const status = document.getElementById('melStatus');
  const quarter = Math.max(1, parsed.division || MEL_DIVISION);
  const channel1 = parsed.notes.filter(function (n) { return n.channel === 1; });
  const chordSource = channel1.length ? channel1 : parsed.notes;

  let lastTick = 0;
  chordSource.forEach(function (n) {
    const end = n.tick + (n.dur || 0);
    if (end > lastTick) lastTick = end;
  });
  const fileBars = Math.max(1, Math.ceil(lastTick / (MEL_BEATS * quarter)));

  const loaded = [];
  for (let bar = 0; bar < fileBars; bar++) {
    const from = bar * MEL_BEATS * quarter;
    const to = (bar + 1) * MEL_BEATS * quarter;
    const inBar = chordSource.filter(function (n) { return n.tick >= from && n.tick < to; });
    if (!inBar.length) { loaded.push(null); continue; }
    inBar.sort(function (a, b) { return a.note - b.note; });
    const root = inBar[0].note;
    const pcs = inBar.map(function (n) { return n.note % 12; });
    const hasMajor = pcs.indexOf((root + 4) % 12) >= 0;
    const hasMinor = pcs.indexOf((root + 3) % 12) >= 0;
    const hasDim = pcs.indexOf((root + 6) % 12) >= 0;
    loaded.push({
      pc: root % 12,
      quality: hasMajor ? 'maj' : (hasMinor && hasDim ? 'dim' : (hasMinor ? 'min' : 'maj'))
    });
  }
  while (loaded.length && !loaded[loaded.length - 1]) loaded.pop();
  if (!loaded.length) {
    if (status) status.textContent = 'В этом MIDI не нашлось аккордов — попробуй другой файл.';
    return;
  }

  const append = !!melChordAppend;
  const startBar = append ? melLastChordBar() + 1 : 0;
  if (startBar >= MEL_MAX_BARS) {
    if (status) status.textContent = 'Аккордовый ряд уже самый длинный (' + MEL_MAX_BARS + ' тактов).';
    return;
  }

  /* Сколько тактов реально влезет */
  const room = MEL_MAX_BARS - startBar;
  const cut = loaded.length > room;
  const part = cut ? loaded.slice(0, room) : loaded;

  if (append) {
    melEnsureBars(startBar + part.length);
    part.forEach(function (c, i) { melChords[startBar + i] = c; });
  } else {
    melEnsureBars(Math.max(MEL_BARS, part.length));
    melChords = part.slice();
    melEnsureBars(Math.max(MEL_BARS, part.length));
  }

  melChordSelected = append ? startBar : 0;
  melSaveState();
  melRenderAll();
  melScrollChordsToBar(melChordSelected);

  if (status) {
    const firstBar = startBar + 1;
    const lastBar = startBar + part.length;
    let msg = append
      ? 'Ряд продолжен: такты ' + firstBar + '–' + lastBar + ', всего ' + melBars + ' тактов аккордов.'
      : 'Аккорды загружены из MIDI: ' + part.length + ' такт(ов), всего ' + melBars + ' тактов.';
    if (cut) msg += ' В файле ещё есть аккорды, но дальше ' + MEL_MAX_BARS + ' тактов ряд не растёт.';
    status.textContent = msg;
  }
}

/* Прокрутить сетку аккордов к нужному такту */
function melScrollChordsToBar(bar) {
  const cell = document.querySelector('#melChordRoll .mel-chord-cell[data-bar="' + bar + '"]');
  if (cell && cell.scrollIntoView) cell.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* Включить/выключить режим «Продолжить ряд» */
function melSetChordAppend(on) {
  melChordAppend = !!on;
  const box = document.getElementById('melChordAppend');
  if (box) box.checked = melChordAppend;
  const status = document.getElementById('melStatus');
  if (status) {
    status.textContent = melChordAppend
      ? 'Загрузка MIDI теперь добавляет такты в конец аккордового ряда.'
      : 'Загрузка MIDI снова заменяет аккордовый ряд файлом.';
  }
}

function melApplyImport(parsed) {
  const status = document.getElementById('melStatus');
  if (parsed.bpm) {
    melBPM = Math.min(220, Math.max(40, parsed.bpm));
    const tempo = document.getElementById('melTempo');
    if (tempo) tempo.value = melBPM;
  }
  const quarter = Math.max(1, parsed.division || MEL_DIVISION);
  const channel0 = parsed.notes.filter(function (n) { return n.channel === 0; });
  const channel1 = parsed.notes.filter(function (n) { return n.channel === 1; });
  const melodySource = channel0.length ? channel0 : parsed.notes;

  if (melPage === 'chords') {
    melApplyChordImport(parsed);
    return;
  }

  const seen = {};
  const imported = [];
  const melodyNotes = melPickMelodyNotes(melodySource);
  let maxImportedStep = 0;
  melodyNotes.forEach(function (n) {
    const s = Math.round(n.tick / quarter);
    if (s > maxImportedStep) maxImportedStep = s;
  });
  melEnsureSteps(maxImportedStep + 1);
  melodyNotes.slice().sort(function (a, b) { return a.tick - b.tick; }).forEach(function (n) {
    const step = Math.round(n.tick / quarter);
    if (step < 0 || step >= melSteps) return;
    const key = step + ':' + n.note;
    if (seen[key]) return;
    seen[key] = true;
    const len = melClampLen(Math.round((n.dur || quarter) / quarter));
    imported.push({ step: step, midi: n.note, syllable: '', len: len });
  });
  if (!imported.length) {
    if (status) status.textContent = 'В этом MIDI нет нот для мелодии.';
    return;
  }
  melMelody = imported;
  melFitSteps();
  melFitRange();

  /* Тональность и лад определяем по загруженным нотам */
  const detected = melDetectKey(imported.map(function (n) { return { note: n.midi, tick: n.step * 480 }; }));
  if (detected) {
    melKey = detected.key;
    melMode = detected.mode;
    const keySel = document.getElementById('melKey');
    const modeSel = document.getElementById('melMode');
    if (keySel) keySel.value = String(melKey);
    if (modeSel) modeSel.value = melMode;
  }

  imported.sort(function (a, b) { return a.step - b.step; });
  melSelected = imported[0] || null;
  melSaveState();
  melRenderAll();
  melScrollToSelected();
  const lowNote = melMelody.reduce(function (m, n) { return Math.min(m, n.midi); }, 127);
  if (status) {
    const keyName = MEL_KEY_NAMES[melKey] + ' ' + MEL_MODES[melMode].name.toLowerCase();
    const overflow = maxImportedStep + 1 > melSteps;
    status.textContent = 'Мелодия загружена из MIDI: ' + imported.length + ' нот, нижняя нота ' +
      MEL_NOTE_NAMES[lowNote % 12] + (Math.floor(lowNote / 12) - 1) +
      '. Определились: ' + keyName + '. Слоги можно вписать вручную.' +
      (overflow ? ' Показаны первые ' + (melSteps / MEL_BEATS) + ' тактов — файл длиннее сетки.' : '');
  }
}
