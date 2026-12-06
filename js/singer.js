"use strict";

/* ===== ИГРА «СЛОГИ НА НОТАХ» =====
   Берём мелодию из редактора «Мелодия»: у каждой ноты есть слог и длина.
   Слог падает кружком на свою клавишу. Когда кружок коснулся линии, надо
   нажать эту клавишу и держать, пока кольцо не замкнётся (кольцо = длительность
   ноты). Музыка сама дальше не идёт: ждёт нажатия. */

const SG_MIN_FALL = 900;      // самая быстрая скорость падения, мс
const SG_MAX_FALL = 2200;     // самая медленная
const SG_BUBBLE_START = -80;  // откуда кружок начинает падать
const SG_LINE_FROM_BOTTOM = 36;

let sgNotes = [];             // снимок мелодии: { midi, len, syllable }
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
      return { midi: n.midi | 0, len: Math.max(1, n.len || 1), syllable: String(n.syllable || '') };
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
}

function sgPlaceBubble() {
  const bubble = sgEl('sgBubble');
  const column = sgEl('sgColumn');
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
  if (sgRunning) btn.textContent = '⏸ Пауза';
  else if (sgState === 'done' && sgNotes.length) btn.textContent = '▶ Ещё раз';
  else btn.textContent = '▶ Начать';
}

/* ===== ХОД ИГРЫ ===== */

function sgStart() {
  sgStop();
  sgPendingKey = null;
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
  return stage.clientHeight - SG_LINE_FROM_BOTTOM - bubble.offsetHeight / 2;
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
  if (sgRunning) sgPause();
  else sgResume();
}

function sgRestart() {
  sgStart();
}

/* ===== ЗВУК ===== */

function sgToneStart(midi) {
  sgToneStop();
  try { initAudioEngine(); } catch (e) { return; }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const freq = midiToFreq(midi);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.03);
  gain.connect(analyserNode);

  const osc = audioCtx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.connect(gain);

  const osc2 = audioCtx.createOscillator();
  const g2 = audioCtx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, now);
  g2.gain.setValueAtTime(0.22, now);
  osc2.connect(g2);
  g2.connect(gain);

  osc.start(now);
  osc2.start(now);
  sgTone = { gain: gain, osc: osc, osc2: osc2, g2: g2 };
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
    t.osc2.stop(now + 0.14);
    setTimeout(function () {
      try {
        t.osc.disconnect(); t.osc2.disconnect(); t.g2.disconnect(); t.gain.disconnect();
      } catch (e) {}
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
