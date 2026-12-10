"use strict";

/* ===== ИГРА «СЛОГИ НА НОТАХ» =====
   Берём мелодию из редактора «Мелодия»: у каждой ноты есть слог и длина.
   Два режима разучивания:
   follow — мелодия играет сама, ноты падают сплошным потоком; нажимать
            надо в момент, когда нота коснулась золотой линии (поспевать).
   wait   — программа ждёт нажатия: слог падает, когда коснулся линии —
            нажми клавишу и держи, пока кольцо не замкнётся (кольцо = длительность). */

const SG_MIN_FALL = 900;      // самая быстрая скорость падения, мс
const SG_MAX_FALL = 2200;     // самая медленная
const SG_BUBBLE_START = -80;  // откуда кружок начинает падать
const SG_LINE_FROM_BOTTOM = 36;

let sgMode = 'follow';        // follow — мелодия играет сама · wait — ждёт нажатия
let sgNotes = [];             // снимок мелодии: { midi, len, syllable, step }
let sgKeys = [];              // клавиши: { id, name, oct }
let sgPcMode = false;         // нот больше 10 — клавиши по классам высоты
let sgIndex = 0;
let sgMistakes = 0;
let sgRunning = false;
let sgState = 'idle';         // idle | falling | waiting | holding | complete | done
let sgRAF = null;
let sgFallStart = 0;
let sgFallDur = 1500;
let sgHoldStart = 0;
let sgHoldNeed = 0;
let sgKeyRects = [];
let sgTone = null;
let sgPendingKey = null;   // нажатие пришло в момент вспышки — ждёт следующую ноту
let sgPointerDown = false;

function sgEl(id) { return document.getElementById(id); }

function sgBeatMs() {
  const bpm = (typeof melBPM === 'number' ? melBPM : 100) || 100;
  return 60000 / Math.max(40, Math.min(220, bpm));
}

function sgKeyOf(midi) {
  return sgPcMode ? (((midi % 12) + 12) % 12) : midi;
}

function sgKeyLabel(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const name = MEL_KEY_NAMES[pc];
  return sgPcMode ? name : name + ' ' + (Math.floor(midi / 12) - 1);
}

function sgCurrent() { return sgNotes[sgIndex] || null; }

/* ===== МЕЛОДИЯ ===== */

function sgLoadNotes() {
  if (typeof melMelody === 'undefined' || !Array.isArray(melMelody)) return [];
  return melMelody.slice()
    .filter(function (n) { return n && typeof n.midi === 'number'; })
    .sort(function (a, b) { return a.step - b.step || a.midi - b.midi; })
    .map(function (n) {
      return { midi: n.midi | 0, len: Math.max(1, n.len || 1), syllable: String(n.syllable || ''), step: Math.max(0, n.step | 0) };
    });
}

function sgBuildKeys(notes) {
  const uniq = [];
  notes.forEach(function (n) { if (uniq.indexOf(n.midi) < 0) uniq.push(n.midi); });
  uniq.sort(function (a, b) { return a - b; });
  sgPcMode = uniq.length > 10;
  if (sgPcMode) {
    const pcs = [];
    uniq.forEach(function (m) {
      const pc = ((m % 12) + 12) % 12;
      if (pcs.indexOf(pc) < 0) pcs.push(pc);
    });
    pcs.sort(function (a, b) { return a - b; });
    sgKeys = pcs.map(function (pc) {
      return { id: pc, name: MEL_KEY_NAMES[pc], oct: '' };
    });
  } else {
    sgKeys = uniq.map(function (m) {
      const pc = ((m % 12) + 12) % 12;
      return { id: m, name: MEL_KEY_NAMES[pc], oct: Math.floor(m / 12) - 1 };
    });
  }
}

/* ===== РИСОВАНИЕ ===== */

function sgRenderKeys() {
  const box = sgEl('sgKeys');
  if (!box) return;
  box.innerHTML = '';
  box.style.setProperty('--cols', String(Math.max(1, sgKeys.length)));
  sgKeys.forEach(function (k) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sg-key';
    const flat = k.name.indexOf('♯') >= 0 || k.name.indexOf('♭') >= 0;
    if (flat) b.classList.add('sg-key-sharp');
    b.dataset.sgKey = String(k.id);
    b.setAttribute('aria-label', 'Клавиша ' + k.name + (k.oct === '' ? '' : ' ' + k.oct));
    b.innerHTML = '<span class="sg-key-name">' + k.name + '</span>' +
      '<span class="sg-key-oct">' + (k.oct === '' ? '' : k.oct) + '</span>';
    b.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      sgPointerDown = true;
      sgPressKey(k.id);
    });
    box.appendChild(b);
  });
  sgLayoutKeys();
}

function sgLayoutKeys() {
  const stage = sgEl('sgStage');
  const box = sgEl('sgKeys');
  if (!stage || !box) return;
  const sr = stage.getBoundingClientRect();
  sgKeyRects = [];
  for (let i = 0; i < box.children.length; i++) {
    const r = box.children[i].getBoundingClientRect();
    sgKeyRects.push({ left: r.left - sr.left, width: r.width });
  }
  sgPlaceBubble();
  if (sgMode === 'follow') sgLayoutTrack();
}

function sgPlaceBubble() {
  const bubble = sgEl('sgBubble');
  const column = sgEl('sgColumn');
  if (sgMode === 'follow') {
    if (bubble) bubble.style.display = 'none';
    if (column) column.style.display = 'none';
    return;
  }
  const n = sgCurrent();
  const idx = n ? sgKeyIndexOf(n.midi) : -1;
  if (!bubble || idx < 0 || !sgKeyRects[idx]) {
    if (bubble) bubble.style.display = 'none';
    if (column) column.style.display = 'none';
    return;
  }
  const rect = sgKeyRects[idx];
  bubble.style.display = 'grid';
  bubble.style.left = (rect.left + rect.width / 2) + 'px';
  if (column) {
    column.style.display = 'block';
    column.style.left = rect.left + 'px';
    column.style.width = rect.width + 'px';
  }
}

function sgKeyIndexOf(midi) {
  const id = sgKeyOf(midi);
  for (let i = 0; i < sgKeys.length; i++) {
    if (sgKeys[i].id === id) return i;
  }
  return -1;
}

function sgRenderStrip() {
  const strip = sgEl('sgStrip');
  if (!strip) return;
  strip.innerHTML = '';
  sgNotes.forEach(function (n) {
    const s = document.createElement('span');
    s.className = 'sg-syll';
    s.textContent = n.syllable || '♪';
    strip.appendChild(s);
  });
  sgHighlightStrip();
}

function sgHighlightStrip() {
  if (sgMode === 'follow') return;
  const strip = sgEl('sgStrip');
  if (!strip) return;
  for (let i = 0; i < strip.children.length; i++) {
    strip.children[i].classList.toggle('cur', i === sgIndex);
    strip.children[i].classList.toggle('done', i < sgIndex);
  }
  const cur = strip.children[sgIndex];
  if (cur && cur.scrollIntoView) {
    try { cur.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
  }
}

function sgUpdateHud() {
  if (sgMode === 'follow') { sgUpdateTrackHud(); return; }
  const hud = sgEl('sgHud');
  if (!hud) return;
  if (!sgNotes.length) { hud.textContent = ''; return; }
  hud.textContent = 'Нота ' + Math.min(sgIndex + 1, sgNotes.length) + ' из ' + sgNotes.length +
    ' · ошибок: ' + sgMistakes;
}

function sgSay(text, kind) {
  const h = sgEl('sgHint');
  if (!h) return;
  h.textContent = text || '';
  h.className = 'sg-hint' + (kind ? ' sg-' + kind : '');
}

function sgUpdateRunBtn() {
  const btn = sgEl('sgRunBtn');
  if (!btn) return;
  if (sgMode === 'follow') {
    if (sgTrackRunning) btn.textContent = '⏸ Пауза';
    else if (sgTrackDone) btn.textContent = '▶ Ещё раз';
    else if (sgTrack.length) btn.textContent = '▶ Продолжить';
    else btn.textContent = '▶ Начать';
    return;
  }
  if (sgRunning) btn.textContent = '⏸ Пауза';
  else if (sgState === 'done' && sgNotes.length) btn.textContent = '▶ Ещё раз';
  else btn.textContent = '▶ Начать';
}

/* ===== ХОД ИГРЫ ===== */

function sgStart() {
  sgStop();
  sgPendingKey = null;
  if (sgMode === 'follow') { sgStartTrack(); return; }
  if (typeof melInit === 'function' && !window.__melReady) {
    try { melInit(); } catch (e) {}
  }
  sgNotes = sgLoadNotes();
  sgIndex = 0;
  sgMistakes = 0;
  const empty = sgEl('sgEmpty');
  sgRenderStrip();
  sgUpdateHud();

  if (!sgNotes.length) {
    sgKeys = [];
    sgRenderKeys();
    if (empty) empty.style.display = 'block';
    const bubble = sgEl('sgBubble');
    if (bubble) bubble.style.display = 'none';
    sgSay('В мелодии пока нет нот — играть нечего.', 'warn');
    sgUpdateRunBtn();
    return;
  }
  if (empty) empty.style.display = 'none';
  sgBuildKeys(sgNotes);
  sgRenderKeys();
  sgRunning = true;
  sgBeginNote();
  sgUpdateRunBtn();
}

function sgBeginNote() {
  const bubble = sgEl('sgBubble');
  const n = sgCurrent();
  if (!n) { sgFinish(); return; }
  if (!bubble) return;
  const text = sgEl('sgBubbleText');
  if (text) text.textContent = n.syllable || '♪';
  bubble.classList.remove('sg-popping', 'sg-waiting', 'sg-holding', 'sg-bad');
  bubble.style.setProperty('--p', 0);
  bubble.style.display = 'grid';
  sgState = 'falling';
  sgFallDur = Math.max(SG_MIN_FALL, Math.min(SG_MAX_FALL, sgBeatMs() * 2));
  sgFallStart = performance.now();
  sgPlaceBubble();
  bubble.style.top = SG_BUBBLE_START + 'px';
  const len = n.len;
  sgSay('Слог «' + (n.syllable || '♪') + '» — нажми ' + sgKeyLabel(n.midi) +
    ' и держи ' + len + ' ' + melLenWord(len) + '.');
  sgHighlightStrip();
  sgUpdateHud();
  sgLoop();
}

function sgLoop() {
  if (sgRAF) cancelAnimationFrame(sgRAF);
  sgRAF = requestAnimationFrame(sgFrame);
}

function sgBubbleEndTop() {
  const stage = sgEl('sgStage');
  const bubble = sgEl('sgBubble');
  if (!stage || !bubble) return 0;
  /* кружок останавливается так, чтобы его нижний край коснулся струны */
  return stage.clientHeight - SG_LINE_FROM_BOTTOM - bubble.offsetHeight;
}

function sgFrame(ts) {
  sgRAF = null;
  if (!sgRunning) return;
  const bubble = sgEl('sgBubble');
  if (!bubble) return;

  if (sgState === 'falling') {
    const p = Math.min(1, (ts - sgFallStart) / sgFallDur);
    const endTop = sgBubbleEndTop();
    bubble.style.top = (SG_BUBBLE_START + (endTop - SG_BUBBLE_START) * p) + 'px';
    if (p >= 1) {
      sgState = 'waiting';
      bubble.classList.add('sg-waiting');
      const n = sgCurrent();
      if (n) sgSay('Жду тебя: нажми ' + sgKeyLabel(n.midi) +
        ' и держи. Без нажатия музыка дальше не пойдёт.', 'warn');
    }
  } else if (sgState === 'holding') {
    const p = Math.min(1, (ts - sgHoldStart) / sgHoldNeed);
    bubble.style.setProperty('--p', (p * 100).toFixed(1));
    if (p >= 1) { sgComplete(); return; }
  }

  if (sgRunning) sgRAF = requestAnimationFrame(sgFrame);
}

function sgPressKey(id) {
  if (sgMode === 'follow') { sgTrackPress(id); return; }
  if (!sgRunning) {
    if (!sgNotes.length) sgStart();
    else if (sgState === 'done') sgStart();
    return;
  }
  if (sgState === 'complete') {
    /* вспышка засчитанной ноты: если палец ещё держат, нажатие сработает
       сразу на следующей ноте, без рывка */
    if (sgPointerDown) sgPendingKey = id;
    return;
  }
  const n = sgCurrent();
  if (!n) return;
  const keyEl = sgKeyEl(id);

  if (sgKeyOf(n.midi) !== id) {
    sgMistakes++;
    sgUpdateHud();
    if (keyEl) {
      keyEl.classList.add('sg-shake');
      setTimeout(function () { keyEl.classList.remove('sg-shake'); }, 420);
    }
    sgWrongTone();
    sgSay('Это другая клавиша. Слог «' + (n.syllable || '♪') + '» ждёт ' + sgKeyLabel(n.midi) + '.', 'bad');
    return;
  }

  if (sgState === 'holding') return;

  const bubble = sgEl('sgBubble');
  sgState = 'holding';
  sgHoldStart = performance.now();
  sgHoldNeed = Math.max(320, n.len * sgBeatMs());
  if (bubble) {
    bubble.classList.remove('sg-waiting', 'sg-bad');
    bubble.classList.add('sg-holding');
    bubble.style.setProperty('--p', 0);
    bubble.style.top = sgBubbleEndTop() + 'px';
  }
  if (keyEl) keyEl.classList.add('sg-key-active');
  sgToneStart(n.midi);
  sgSay('Держи — ещё ' + n.len + ' ' + melLenWord(n.len) + '.', 'good');
  if (!sgRAF) sgLoop();
}

function sgReleaseKey() {
  sgPointerDown = false;
  sgPendingKey = null;
  if (sgMode === 'follow') return;
  if (sgState !== 'holding') return;
  const n = sgCurrent();
  const bubble = sgEl('sgBubble');
  const p = Math.min(1, (performance.now() - sgHoldStart) / sgHoldNeed);
  sgToneStop();
  const act = document.querySelectorAll('.sg-key-active');
  for (let i = 0; i < act.length; i++) act[i].classList.remove('sg-key-active');
  if (p >= 1) return;
  sgState = 'waiting';
  if (bubble) {
    bubble.classList.remove('sg-holding');
    bubble.classList.add('sg-waiting');
    bubble.style.setProperty('--p', 0);
  }
  if (n) sgSay('Отпустил раньше времени. Нажми ' + sgKeyLabel(n.midi) +
    ' и держи, пока кольцо не замкнётся.', 'warn');
}

function sgComplete() {
  sgState = 'complete';
  sgToneStop();
  const bubble = sgEl('sgBubble');
  const act = document.querySelectorAll('.sg-key-active');
  for (let i = 0; i < act.length; i++) act[i].classList.remove('sg-key-active');
  if (bubble) {
    bubble.style.setProperty('--p', 100);
    bubble.classList.remove('sg-holding', 'sg-waiting');
    bubble.classList.add('sg-popping');
  }
  sgSay('Хорошо!', 'good');
  if (sgRAF) { cancelAnimationFrame(sgRAF); sgRAF = null; }
  const wait = Math.max(120, sgBeatMs() * 0.3);
  setTimeout(function () {
    if (!sgRunning) return;
    if (bubble) bubble.classList.remove('sg-popping');
    sgIndex++;
    if (sgIndex >= sgNotes.length) { sgFinish(); return; }
    sgBeginNote();
    if (sgPendingKey !== null) {
      const pending = sgPendingKey;
      sgPendingKey = null;
      if (sgRunning && sgPointerDown) sgPressKey(pending);
    }
  }, wait);
}

function sgFinish() {
  sgRunning = false;
  sgState = 'done';
  if (sgRAF) { cancelAnimationFrame(sgRAF); sgRAF = null; }
  sgToneStop();
  const bubble = sgEl('sgBubble');
  if (bubble) bubble.style.display = 'none';
  const column = sgEl('sgColumn');
  if (column) column.style.display = 'none';
  sgUpdateRunBtn();
  sgSay(sgMistakes
    ? 'Мелодия пройдена! Ошибок: ' + sgMistakes + '. Нажми «⏮ С начала», чтобы повторить.'
    : 'Мелодия пройдена без ошибок! 🎉', 'good');
}

function sgStop() {
  if (sgMode === 'follow') sgAbortTrack();
  sgRunning = false;
  sgState = 'idle';
  if (sgRAF) { cancelAnimationFrame(sgRAF); sgRAF = null; }
  sgToneStop();
  const act = document.querySelectorAll('.sg-key-active');
  for (let i = 0; i < act.length; i++) act[i].classList.remove('sg-key-active');
  const bubble = sgEl('sgBubble');
  if (bubble) bubble.classList.remove('sg-holding', 'sg-waiting', 'sg-popping');
  sgUpdateRunBtn();
}

function sgPause() {
  if (!sgRunning) return;
  sgRunning = false;
  sgState = 'idle';
  if (sgRAF) { cancelAnimationFrame(sgRAF); sgRAF = null; }
  sgToneStop();
  const act = document.querySelectorAll('.sg-key-active');
  for (let i = 0; i < act.length; i++) act[i].classList.remove('sg-key-active');
  sgSay('Пауза. Нажми «▶ Продолжить» — слог снова начнёт падать.', 'info');
  sgUpdateRunBtn();
}

function sgResume() {
  if (sgRunning) return;
  if (!sgNotes.length || sgState === 'done' || !sgCurrent()) { sgStart(); return; }
  sgRunning = true;
  const bubble = sgEl('sgBubble');
  if (bubble) {
    bubble.classList.remove('sg-holding', 'sg-popping');
    bubble.classList.add('sg-waiting');
    bubble.style.setProperty('--p', 0);
    bubble.style.display = 'grid';
    bubble.style.top = sgBubbleEndTop() + 'px';
  }
  sgState = 'waiting';
  const n = sgCurrent();
  if (n) sgSay('Нажми ' + sgKeyLabel(n.midi) + ' и держи — мелодия продолжит идти.', 'warn');
  sgUpdateRunBtn();
  if (!sgRAF) sgLoop();
}

function sgToggleRun() {
  if (sgMode === 'follow') {
    if (sgTrackRunning) sgTrackPause();
    else if (sgTrack.length && !sgTrackDone) sgTrackResume();
    else sgStartTrack();
    return;
  }
  if (sgRunning) sgPause();
  else sgResume();
}

function sgRestart() {
  sgStart();
}

/* ===== РЕЖИМ «ВМЕСТЕ»: МЕЛОДИЯ ИГРАЕТ САМА ===== */

const SG_HIT_MIN = 170;       // самое узкое окно попадания, мс
const SG_HIT_BEAT = 0.6;      // окно попадания в долях шага

let sgTrack = [];             // ноты потока: { midi, len, syllable, startMs, durMs, hit, played, missed, el }
let sgTrackRunning = false;
let sgTrackDone = false;
let sgTrackRAF = null;
let sgTrackTime = 0;          // сколько уже прошло, мс
let sgTrackStart = 0;
let sgTrackTotal = 0;
let sgTrackHits = 0;
let sgTrackErrors = 0;
let sgTrackFall = 1800;       // сколько летит нота до линии, мс
let sgTrackLastCur = -1;
let sgLoopOn = false;         // кнопка «🔁 По кругу»: трек повторяется сам
let sgLoopRound = 0;          // сколько кругов уже пройдено
let sgLoopTimer = null;

function sgLoadMode() {
  try {
    const m = LS.get('singer_mode_v1', '');
    if (m === 'follow' || m === 'wait') sgMode = m;
  } catch (e) {}
}

function sgHitWindow() {
  return Math.max(SG_HIT_MIN, sgBeatMs() * SG_HIT_BEAT);
}

function sgTrackBox() {
  const stage = sgEl('sgStage');
  if (!stage) return null;
  let box = sgEl('sgTrack');
  if (!box) {
    box = document.createElement('div');
    box.className = 'sg-track';
    box.id = 'sgTrack';
    stage.insertBefore(box, stage.firstChild);
  }
  return box;
}

/* Раскладываем мелодию по времени: шаг = доля, длина ноты = её длительность.
   Поэтому в этом режиме слышен настоящий ритм мелодии. */
function sgBuildTrack() {
  const beat = sgBeatMs();
  sgTrackFall = Math.max(1200, Math.min(2600, beat * 2.2));
  sgTrack = sgNotes.map(function (n) {
    const len = Math.max(1, n.len || 1);
    return {
      midi: n.midi,
      len: len,
      syllable: n.syllable || '',
      startMs: Math.max(0, n.step || 0) * beat,
      durMs: len * beat,
      hit: false, played: false, missed: false, el: null
    };
  });
  let end = 0;
  sgTrack.forEach(function (n) { end = Math.max(end, n.startMs + n.durMs); });
  sgTrackTotal = end + beat * 1.5;
}

function sgRenderTrack() {
  const box = sgTrackBox();
  if (!box) return;
  box.innerHTML = '';
  sgTrack.forEach(function (n, i) {
    const el = document.createElement('div');
    el.className = 'sg-fnote';
    el.dataset.idx = String(i);
    const text = document.createElement('span');
    text.className = 'sg-fnote-text';
    text.textContent = n.syllable || '♪';
    el.appendChild(text);
    box.appendChild(el);
    n.el = el;
  });
  sgLayoutTrack();
}

function sgLayoutTrack() {
  const stage = sgEl('sgStage');
  if (!stage || !sgTrack.length) return;
  const lineY = stage.clientHeight - SG_LINE_FROM_BOTTOM;
  /* нота «касается» струны нижним краем: центр на полкорпуса выше линии */
  const travel = (lineY - 32) - SG_BUBBLE_START;
  sgTrack.forEach(function (n) {
    if (!n.el) return;
    const idx = sgKeyIndexOf(n.midi);
    const rect = sgKeyRects[idx];
    if (!rect) { n.el.style.display = 'none'; return; }
    n.el.style.display = '';
    n.el.style.left = (rect.left + rect.width / 2) + 'px';
    n.el.style.setProperty('--tail', Math.max(6, n.durMs * travel / sgTrackFall) + 'px');
  });
  sgDrawTrack(sgTrackTime);
}

function sgDrawTrack(time) {
  const stage = sgEl('sgStage');
  if (!stage) return;
  const lineY = stage.clientHeight - SG_LINE_FROM_BOTTOM;
  const endY = lineY - 32;
  const travel = endY - SG_BUBBLE_START;
  sgTrack.forEach(function (n) {
    if (!n.el) return;
    const centerY = endY - (n.startMs - time) * travel / sgTrackFall;
    n.el.style.top = centerY + 'px';
    const far = centerY < -90 || centerY > stage.clientHeight + 120;
    n.el.style.opacity = far ? '0' : '';
    n.el.classList.toggle('hit', !!n.hit);
    n.el.classList.toggle('miss', !!n.missed && !n.hit);
  });
}

function sgTrackFrame(ts) {
  sgTrackRAF = null;
  if (!sgTrackRunning) return;
  if (!sgTrackStart) sgTrackStart = ts - sgTrackTime;
  sgTrackTime = ts - sgTrackStart;
  sgDrawTrack(sgTrackTime);
  const tol = sgHitWindow();
  sgTrack.forEach(function (n) {
    if (!n.played && sgTrackTime >= n.startMs) {
      n.played = true;
      if (!n.hit) sgTrackPlayNote(n.midi, n.durMs);
      if (n.el) {
        n.el.classList.add('sounding');
        setTimeout(function () { if (n.el) n.el.classList.remove('sounding'); }, Math.min(700, n.durMs));
      }
    }
    if (!n.hit && !n.missed && sgTrackTime > n.startMs + tol) {
      n.missed = true;
      sgTrackErrors++;
      sgUpdateTrackHud();
    }
  });
  sgHighlightTrackStrip();
  if (sgTrackTime >= sgTrackTotal) { sgFinishTrack(); return; }
  sgTrackRAF = requestAnimationFrame(sgTrackFrame);
}

/* Тем же голосом, что в «Мелодии»: мягкий треугольник с затуханием */
function sgTrackPlayNote(midi, durMs) {
  const dur = Math.max(0.16, (durMs || 0) / 1000 * 0.92);
  if (typeof melTone === 'function') { melTone(midi, dur, 0.18); return; }
  try { initAudioEngine(); } catch (e) { return; }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  gain.connect(analyserNode);
  const osc = audioCtx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(midiToFreq(midi), now);
  osc.connect(gain);
  osc.start(now);
  osc.stop(now + dur + 0.05);
}

function sgUpdateTrackHud() {
  const hud = sgEl('sgHud');
  if (!hud) return;
  if (!sgNotes.length) { hud.textContent = ''; return; }
  if (!sgTrack.length) {
    hud.textContent = 'Нот в мелодии: ' + sgNotes.length + ' · режим «Вместе»';
    return;
  }
  hud.textContent = 'Верно: ' + sgTrackHits + ' из ' + sgTrack.length + ' · промахов: ' + sgTrackErrors +
    (sgLoopOn ? ' · круг ' + (sgLoopRound + 1) : '');
}

function sgHighlightTrackStrip() {
  const strip = sgEl('sgStrip');
  if (!strip) return;
  let curIdx = -1;
  for (let i = 0; i < strip.children.length; i++) {
    const n = sgTrack[i];
    const isCur = !!n && sgTrackTime >= n.startMs && sgTrackTime < n.startMs + n.durMs;
    if (isCur) curIdx = i;
    strip.children[i].classList.toggle('done', !!n && (n.hit || n.missed));
    strip.children[i].classList.toggle('cur', isCur);
  }
  if (curIdx >= 0 && curIdx !== sgTrackLastCur) {
    sgTrackLastCur = curIdx;
    const cur = strip.children[curIdx];
    if (cur && cur.scrollIntoView) {
      try { cur.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
    }
  }
}

function sgStartTrack() {
  sgStop();
  sgTrackLastCur = -1;
  sgNotes = sgLoadNotes();
  sgRenderStrip();
  const empty = sgEl('sgEmpty');

  if (!sgNotes.length) {
    sgKeys = [];
    sgRenderKeys();
    if (empty) empty.style.display = 'block';
    sgSay('В мелодии пока нет нот — играть нечего.', 'warn');
    if (sgLoopOn) { sgLoopOn = false; sgLoopRound = 0; sgUpdateLoopBtn(); }
    sgUpdateRunBtn();
    return;
  }
  if (empty) empty.style.display = 'none';
  sgBuildKeys(sgNotes);
  sgRenderKeys();
  sgBuildTrack();
  sgRenderTrack();
  sgTrackHits = 0;
  sgTrackErrors = 0;
  sgTrackTime = 0;
  sgTrackStart = 0;
  sgTrackDone = false;
  sgTrackRunning = true;
  sgUpdateTrackHud();
  sgUpdateRunBtn();
  sgSay('Мелодия играет сама. Нажимай клавишу, когда нота коснётся золотой линии.', 'info');
  sgTrackRAF = requestAnimationFrame(sgTrackFrame);
}

function sgTrackPress(id) {
  if (!sgTrackRunning) {
    if (!sgTrack.length || sgTrackDone) sgStartTrack();
    return;
  }
  const tol = sgHitWindow();
  let best = null;
  sgTrack.forEach(function (n) {
    if (n.hit || sgKeyOf(n.midi) !== id) return;
    const d = Math.abs(sgTrackTime - n.startMs);
    if (d <= tol && (!best || d < best.d)) best = { n: n, d: d };
  });
  const keyEl = sgKeyEl(id);
  if (!best) {
    sgTrackErrors++;
    sgUpdateTrackHud();
    if (keyEl) {
      keyEl.classList.add('sg-shake');
      setTimeout(function () { keyEl.classList.remove('sg-shake'); }, 420);
    }
    sgWrongTone();
    let next = null;
    sgTrack.forEach(function (n) {
      if (n.hit || n.startMs + tol < sgTrackTime) return;
      if (!next || n.startMs < next.startMs) next = n;
    });
    sgSay(next
      ? 'Другая клавиша. Дальше нужна ' + sgKeyLabel(next.midi) + ' — «' + (next.syllable || '♪') + '».'
      : 'Здесь пауза в мелодии — подожди следующую ноту.', 'bad');
    return;
  }
  const n = best.n;
  n.hit = true;
  if (!n.played) { n.played = true; sgTrackPlayNote(n.midi, n.durMs); }
  if (n.el) n.el.classList.add('hit');
  if (keyEl) {
    keyEl.classList.add('sg-key-active');
    setTimeout(function () { keyEl.classList.remove('sg-key-active'); }, 160);
  }
  sgTrackHits++;
  sgUpdateTrackHud();
  sgSay(best.d > tol * 0.55 ? 'Попал, но чуть в сторону.' : 'Точно в струну!', 'good');
}

function sgTrackPause() {
  if (!sgTrackRunning) return;
  sgTrackRunning = false;
  if (sgTrackRAF) { cancelAnimationFrame(sgTrackRAF); sgTrackRAF = null; }
  sgSay('Пауза. Нажми «▶ Продолжить» — мелодия пойдёт дальше.', 'info');
  sgUpdateRunBtn();
}

function sgTrackResume() {
  if (sgTrackRunning || !sgTrack.length) return;
  sgTrackRunning = true;
  sgTrackStart = 0;
  sgUpdateRunBtn();
  sgTrackRAF = requestAnimationFrame(sgTrackFrame);
}

function sgFinishTrack() {
  sgTrackRunning = false;
  sgTrackDone = true;
  if (sgTrackRAF) { cancelAnimationFrame(sgTrackRAF); sgTrackRAF = null; }
  sgDrawTrack(sgTrackTime);
  const total = sgTrack.length;
  /* «По кругу»: считаем этот проход и через короткую паузу начинаем заново */
  if (sgLoopOn) {
    sgLoopRound++;
    sgUpdateTrackHud();
    sgSay('Круг ' + sgLoopRound + ' готов. В струну: ' + sgTrackHits + ' из ' + total +
      ' · промахов: ' + sgTrackErrors + '. Мелодия начнётся снова.',
      sgTrackErrors === 0 ? 'good' : 'info');
    sgLoopTimer = setTimeout(function () {
      sgLoopTimer = null;
      if (sgLoopOn && sgTrackDone) sgStartTrack();
    }, 900);
    return;
  }
  sgUpdateTrackHud();
  sgUpdateRunBtn();
  sgSay(sgTrackErrors === 0
    ? 'Вся мелодия в струну! Точно: ' + sgTrackHits + ' из ' + total + ' 🎉'
    : 'Мелодия проиграна. В струну: ' + sgTrackHits + ' из ' + total + ' · промахов: ' + sgTrackErrors + '.',
    sgTrackErrors === 0 ? 'good' : 'info');
}

/* ===== КНОПКА «ПО КРУГУ» ===== */

function sgUpdateLoopBtn() {
  const btn = sgEl('sgLoopBtn');
  if (!btn) return;
  btn.style.display = sgMode === 'follow' ? '' : 'none';
  btn.classList.toggle('active', sgLoopOn);
  btn.textContent = sgLoopOn ? '⏹ Стоп круг' : '🔁 По кругу';
  btn.title = sgLoopOn ? 'Остановить игру по кругу' : 'Играть мелодию без остановки';
}

function sgToggleLoop() {
  if (sgLoopOn) { sgStopLoop('Круг остановлен.'); return; }
  if (sgMode !== 'follow') {
    sgMode = 'follow';
    try { LS.set('singer_mode_v1', 'follow'); } catch (e) {}
  }
  sgStop();
  sgLoopOn = true;
  sgLoopRound = 0;
  sgApplyModeUI();
  sgStartTrack();
  sgUpdateLoopBtn();
  sgSay('Мелодия играет по кругу и повторяется сама. Нажми «⏹ Стоп круг», когда закончишь.', 'info');
}

function sgStopLoop(message) {
  sgLoopOn = false;
  sgLoopRound = 0;
  if (sgLoopTimer) { clearTimeout(sgLoopTimer); sgLoopTimer = null; }
  sgStop();
  sgUpdateLoopBtn();
  sgUpdateTrackHud();
  if (message) sgSay(message, 'info');
}

function sgAbortTrack() {
  if (sgLoopTimer) { clearTimeout(sgLoopTimer); sgLoopTimer = null; }
  sgTrackRunning = false;
  sgTrackDone = false;
  if (sgTrackRAF) { cancelAnimationFrame(sgTrackRAF); sgTrackRAF = null; }
  sgTrackTime = 0;
  sgTrackStart = 0;
  sgTrack = [];
  sgTrackHits = 0;
  sgTrackErrors = 0;
  sgTrackLastCur = -1;
  const box = sgEl('sgTrack');
  if (box) box.innerHTML = '';
}

function sgApplyModeUI() {
  const chips = document.querySelectorAll('.sg-mode-btn');
  for (let i = 0; i < chips.length; i++) {
    chips[i].classList.toggle('active', chips[i].dataset.mode === sgMode);
  }
  const stage = sgEl('sgStage');
  if (stage) stage.classList.toggle('sg-mode-follow', sgMode === 'follow');
  const hint = sgEl('sgModeHint');
  if (hint) {
    hint.textContent = sgMode === 'follow'
      ? '«Вместе»: мелодия играет сама и не ждёт. Ноты падают на золотую линию — нажимай клавишу в момент касания.'
      : '«Жду тебя»: мелодия стоит и ждёт нажатия. Держи клавишу столько, сколько длится нота, — так слышна её длительность.';
  }
  const bubble = sgEl('sgBubble');
  if (bubble) {
    bubble.style.display = 'none';
    bubble.style.top = SG_BUBBLE_START + 'px';
    bubble.classList.remove('sg-holding', 'sg-waiting', 'sg-popping');
  }
  const column = sgEl('sgColumn');
  if (column) column.style.display = 'none';
  sgUpdateLoopBtn();
  sgUpdateRunBtn();
}

function sgSetMode(mode) {
  if (mode !== 'follow' && mode !== 'wait') return;
  if (mode === sgMode) return;
  sgStop();
  sgLoopOn = false;
  sgLoopRound = 0;
  if (sgLoopTimer) { clearTimeout(sgLoopTimer); sgLoopTimer = null; }
  sgMode = mode;
  try { LS.set('singer_mode_v1', mode); } catch (e) {}
  sgApplyModeUI();
  sgInit();
}

/* ===== ЗВУК ===== */

function sgToneStart(midi) {
  sgToneStop();
  try { initAudioEngine(); } catch (e) { return; }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const freq = midiToFreq(midi);
  /* Тот же голос, что в игре «Мелодия»: мягкий треугольник, громкость 0.18.
     Звук тянется, пока держишь клавишу, — поэтому слышна длительность ноты. */
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
  gain.connect(analyserNode);

  const osc = audioCtx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.connect(gain);

  osc.start(now);
  sgTone = { gain: gain, osc: osc };
  if (window.__vizHold) window.__vizHold(400);
}

function sgToneStop() {
  if (!sgTone) return;
  const t = sgTone;
  sgTone = null;
  try {
    const now = audioCtx.currentTime;
    t.gain.gain.cancelScheduledValues(now);
    t.gain.gain.setValueAtTime(t.gain.gain.value, now);
    t.gain.gain.linearRampToValueAtTime(0, now + 0.12);
    t.osc.stop(now + 0.14);
    setTimeout(function () {
      try { t.osc.disconnect(); t.gain.disconnect(); } catch (e) {}
    }, 400);
  } catch (e) {}
}

function sgWrongTone() {
  try { initAudioEngine(); } catch (e) { return; }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(196, now);
  osc.frequency.linearRampToValueAtTime(110, now + 0.18);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  osc.connect(gain);
  gain.connect(analyserNode);
  osc.start(now);
  osc.stop(now + 0.24);
}

function sgKeyEl(id) {
  const box = sgEl('sgKeys');
  if (!box) return null;
  return box.querySelector('[data-sg-key="' + id + '"]');
}

/* ===== ВХОД В РЕЖИМ ===== */

function sgInit() {
  sgLoadMode();
  sgApplyModeUI();
  if (typeof melInit === 'function' && !window.__melReady) {
    try { melInit(); } catch (e) {}
  }
  const keys = sgEl('sgKeys');
  if (keys && !keys.dataset.sgReady) {
    keys.dataset.sgReady = '1';
    window.addEventListener('pointerup', sgReleaseKey);
    window.addEventListener('pointercancel', sgReleaseKey);
    window.addEventListener('blur', sgReleaseKey);
    window.addEventListener('resize', function () { sgLayoutKeys(); });
  }

  if (!sgRunning) {
    sgNotes = sgLoadNotes();
    if (sgIndex >= sgNotes.length) sgIndex = 0;
    if (sgNotes.length) {
      sgBuildKeys(sgNotes);
      sgRenderKeys();
    } else {
      sgKeys = [];
      sgRenderKeys();
    }
    sgRenderStrip();
    sgUpdateHud();
  }
  const empty = sgEl('sgEmpty');
  if (empty) empty.style.display = sgNotes.length ? 'none' : 'block';
  const bubble = sgEl('sgBubble');
  if (bubble && !sgRunning) {
    bubble.classList.remove('sg-holding', 'sg-waiting', 'sg-popping');
    bubble.style.setProperty('--p', 0);
    bubble.style.top = SG_BUBBLE_START + 'px';
    sgSay('', '');
  }
  sgUpdateRunBtn();
  sgLayoutKeys();
  setTimeout(sgLayoutKeys, 60);
}
