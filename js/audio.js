"use strict";

/* ========== AUDIO ENGINE ========== */
const solfeggioFreqs = [
  { freq: 174, name: 'Foundation' },
  { freq: 285, name: 'Quantum' },
  { freq: 369, name: 'Universe' },
  { freq: 417, name: 'Transmutation' },
  { freq: 528, name: 'Miracle' },
  { freq: 639, name: 'Connection' },
  { freq: 741, name: 'Expression' },
  { freq: 852, name: 'Intuition' },
  { freq: 963, name: 'Divine' }
];

let audioCtx = null;
let analyserNode = null;
let activeSolfOsc = new Map();
let soundPanelOpen = false;

function initAudioEngine() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 2048;
    analyserNode.connect(audioCtx.destination);
    buildSoundGrid();
  } catch (e) {
    console.warn('Audio init failed', e);
  }
}

/* Классические ноты: 9 ступеней от тоники выбранной октавы.
   Частоты — равномерная темперация, Ля первой октавы (A4) = 440 Гц. */
const NOTE_NAMES = ['До', 'До♯', 'Ре', 'Ре♯', 'Ми', 'Фа', 'Фа♯', 'Соль', 'Соль♯', 'Ля', 'Ля♯', 'Си'];
const NOTE_LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NOTE_STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14];
const NOTE_OCTAVE_MIN = 1;
const NOTE_OCTAVE_MAX = 7;

let soundMode = 'solf';
let noteOctave = 4;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function buildNoteSet(oct) {
  return NOTE_STEPS.map((semi) => {
    const midi = 12 * (oct + 1) + semi;
    const degree = semi % 12;
    const freq = midiToFreq(midi);
    return {
      freq,
      name: NOTE_NAMES[degree],
      letter: NOTE_LETTERS[degree],
      octLabel: oct + Math.floor(semi / 12),
      label: NOTE_NAMES[degree] + (oct + Math.floor(semi / 12)),
      hzText: freq.toFixed(1)
    };
  });
}

function buildSoundGrid() {
  const grid = document.getElementById('soundGrid');
  if (!grid) return;
  releaseAllSolfTones();
  grid.innerHTML = '';

  const items = soundMode === 'notes'
    ? buildNoteSet(noteOctave).map(n => ({
        freq: n.freq,
        main: n.label,
        sub: n.hzText + ' Гц',
        label: n.label + ' (' + n.letter + ') — ' + n.hzText + ' Гц'
      }))
    : solfeggioFreqs.map(f => ({
        freq: f.freq,
        main: String(f.freq),
        sub: f.name,
        label: f.freq + ' Hz — ' + f.name
      }));

  items.forEach((item) => {
    const b = document.createElement('button');
    b.className = 'sound-btn';
    b.dataset.freq = item.freq;
    b.title = item.label;
    b.innerHTML = `<span class="snd-hz">${item.main}</span><span class="snd-nm">${item.sub}</span>`;
    b.addEventListener('mousedown', (e) => { e.preventDefault(); playTone(item.freq, item.label); });
    b.addEventListener('mouseup', () => releaseSolfTone(item.freq));
    b.addEventListener('mouseleave', () => { if (activeSolfOsc.has(item.freq)) releaseSolfTone(item.freq); });
    b.addEventListener('touchstart', (e) => { e.preventDefault(); playTone(item.freq, item.label); });
    b.addEventListener('touchend', (e) => { e.preventDefault(); releaseSolfTone(item.freq); });
    grid.appendChild(b);
  });
}

function playTone(freq, label) {
  initAudioEngine();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (activeSolfOsc.has(freq)) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 4, audioCtx.currentTime);
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.35);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(analyserNode);
  osc.start();
  activeSolfOsc.set(freq, { osc, gain });
  if (window.__startViz) window.__startViz();

  document.querySelectorAll(`.sound-btn[data-freq="${freq}"]`).forEach(b => b.classList.add('active'));
  const cur = document.getElementById('soundCurrent');
  if (cur) cur.textContent = `Звучит: ${label}`;
}

function releaseSolfTone(freq) {
  if (!activeSolfOsc.has(freq)) return;
  const { osc, gain } = activeSolfOsc.get(freq);
  const now = audioCtx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
  osc.stop(now + 1.6);
  setTimeout(() => { try { osc.disconnect(); gain.disconnect(); } catch(e){} }, 1700);
  activeSolfOsc.delete(freq);
  document.querySelectorAll(`.sound-btn[data-freq="${freq}"]`).forEach(b => b.classList.remove('active'));
  const cur = document.getElementById('soundCurrent');
  if (cur && activeSolfOsc.size === 0) cur.textContent = '';
}

function releaseAllSolfTones() {
  Array.from(activeSolfOsc.keys()).forEach(f => releaseSolfTone(f));
}

/* Переключение режимов звукового окна: 9 струн ↔ 9 нот */
function setSoundMode(mode) {
  soundMode = mode === 'notes' ? 'notes' : 'solf';
  releaseAllSolfTones();
  document.querySelectorAll('.sound-mode-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === soundMode));
  const octBar = document.getElementById('soundOctaveBar');
  if (octBar) octBar.style.display = soundMode === 'notes' ? 'flex' : 'none';
  const title = document.getElementById('soundPanelTitle');
  if (title) title.textContent = soundMode === 'notes' ? '9 Нот · Классические ноты' : '9 Струн Восхождения';
  const hint = document.getElementById('soundHint');
  if (hint) hint.textContent = soundMode === 'notes'
    ? 'Ноты с частотой в герцах. Стрелки меняют октаву, нажатие на ноту звучит, пока не отпустишь.'
    : 'Нажми на частоту — звук будет держаться, пока не отпустишь. Используй для настройки гармонии.';
  const cur = document.getElementById('soundCurrent');
  if (cur) cur.textContent = '';
  updateNoteOctaveLabel();
  buildSoundGrid();
}

function changeNoteOctave(dir) {
  const next = noteOctave + dir;
  if (next < NOTE_OCTAVE_MIN || next > NOTE_OCTAVE_MAX) return;
  noteOctave = next;
  updateNoteOctaveLabel();
  buildSoundGrid();
}

function updateNoteOctaveLabel() {
  const el = document.getElementById('soundOctaveValue');
  if (el) el.textContent = 'Октава ' + noteOctave;
  const nums = document.getElementById('soundOctaveNums');
  if (nums) nums.textContent = 'Ля = ' + midiToFreq(12 * (noteOctave + 1) + 9).toFixed(1) + ' Гц';
  const prev = document.getElementById('soundOctDown');
  const next = document.getElementById('soundOctUp');
  if (prev) prev.disabled = noteOctave <= NOTE_OCTAVE_MIN;
  if (next) next.disabled = noteOctave >= NOTE_OCTAVE_MAX;
}

function toggleSoundPanel() {
  const panel = document.getElementById('soundPanel');
  const fab = document.getElementById('soundFab');
  initAudioEngine();
  soundPanelOpen = !soundPanelOpen;
  panel.classList.toggle('open', soundPanelOpen);
  fab.classList.toggle('active', soundPanelOpen);
  if (soundPanelOpen) fab.textContent = '🔊';
  else { fab.textContent = '🔊'; }
}

/* Нота для игры: мягкий колокольчик — основной тон плюс тихая октава сверху.
   midi — номер ноты, dur — сколько секунд затухает, vol — громкость. */
function playGameNote(midi, dur, vol) {
  if (!midi) return;
  initAudioEngine();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const length = dur || 1;
  const now = audioCtx.currentTime;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(vol || 0.15, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  gain.connect(analyserNode);

  const freq = midiToFreq(midi);
  const osc = audioCtx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  osc.connect(gain);

  const osc2 = audioCtx.createOscillator();
  const gain2 = audioCtx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, now);
  gain2.gain.setValueAtTime(0.22, now);
  osc2.connect(gain2);
  gain2.connect(gain);

  osc.start(now);
  osc2.start(now);
  osc.stop(now + length + 0.1);
  osc2.stop(now + length + 0.1);
  setTimeout(function(){ try { osc.disconnect(); osc2.disconnect(); gain2.disconnect(); gain.disconnect(); } catch(e){} }, (length + 0.4) * 1000);
  if (window.__vizHold) window.__vizHold(length * 1000 + 200);
}

function playSumTone(sum) {
  if (!sum || sum <= 0) return;
  initAudioEngine();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  let best = solfeggioFreqs[0];
  let minDiff = Infinity;
  for (const f of solfeggioFreqs) {
    const d = Math.abs(f.freq - sum);
    if (d < minDiff) { minDiff = d; best = f; }
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(best.freq, audioCtx.currentTime);
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.15, now + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
  osc.connect(gain);
  gain.connect(analyserNode);
  osc.start(now);
  osc.stop(now + 2.1);
  if (window.__vizHold) window.__vizHold(2100);
  const cur = document.getElementById('soundCurrent');
  if (cur) cur.textContent = `Сумма ${sum} → ${best.freq} Hz (${best.name})`;
  setTimeout(() => { if (cur && cur.textContent.includes(String(sum))) cur.textContent = ''; }, 2200);
}

function addSoundTrigger(container, sumFn, label) {
  if (!container) return;
  const btn = document.createElement('button');
  btn.className = 'sound-trigger';
  btn.title = label || 'Озвучить';
  btn.textContent = '🔊';
  btn.type = 'button';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const s = typeof sumFn === 'function' ? sumFn() : sumFn;
    playSumTone(s);
  });
  container.appendChild(btn);
}

/* Визуализатор рисует кадры только пока звучит тон.
   Нет звука — нет кадров: процессор и батарея свободны. */
const VIZ_BARS = 72;
let vizRAF = null;
let vizData = null;
let vizGrad = null;
let vizW = 0;
const vizH = 80;
let vizUntil = 0;

function startVisualizer() {
  const canvas = document.getElementById('solfVisualizer');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (!vizData) vizData = new Uint8Array(1024);

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    if (w === vizW) return;
    vizW = w;
    canvas.width = w;
    canvas.height = vizH;
    vizGrad = ctx.createLinearGradient(0, vizH, 0, 0);
    vizGrad.addColorStop(0, 'rgba(138,180,255,0.02)');
    vizGrad.addColorStop(1, 'rgba(138,180,255,0.25)');
  }

  function draw() {
    resize();
    ctx.clearRect(0, 0, vizW, vizH);
    if (!analyserNode || !vizData) return;
    analyserNode.getByteFrequencyData(vizData);
    const step = Math.max(1, ((vizData.length / 2) / VIZ_BARS) | 0);
    const barW = vizW / VIZ_BARS;
    ctx.fillStyle = vizGrad;
    for (let i = 0; i < VIZ_BARS; i++) {
      const h = vizData[i * step] * vizH / 255 * 0.9;
      if (h > 0.5) ctx.fillRect(i * barW, vizH - h, barW - 1, h);
    }
  }

  function loop() {
    if (activeSolfOsc.size === 0 && Date.now() > vizUntil) {
      vizRAF = null;
      ctx.clearRect(0, 0, vizW, vizH);
      return;
    }
    draw();
    vizRAF = requestAnimationFrame(loop);
  }

  window.__startViz = function () {
    if (vizRAF !== null) return;
    vizRAF = requestAnimationFrame(loop);
  };
  window.__vizHold = function (ms) {
    vizUntil = Date.now() + ms;
    window.__startViz();
  };
  window.addEventListener('resize', function () {
    vizW = 0;
    if (vizRAF === null) { resize(); ctx.clearRect(0, 0, vizW, vizH); }
  }, { passive: true });
}

/* ========== END AUDIO ENGINE ========== */
