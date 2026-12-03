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

function buildSoundGrid() {
  const grid = document.getElementById('soundGrid');
  if (!grid) return;
  grid.innerHTML = '';
  solfeggioFreqs.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'sound-btn';
    b.dataset.freq = f.freq;
    b.innerHTML = `<span class="snd-hz">${f.freq}</span><span class="snd-nm">${f.name}</span>`;
    b.addEventListener('mousedown', (e) => { e.preventDefault(); playSolfTone(f.freq, i); });
    b.addEventListener('mouseup', () => releaseSolfTone(f.freq));
    b.addEventListener('mouseleave', () => { if (activeSolfOsc.has(f.freq)) releaseSolfTone(f.freq); });
    b.addEventListener('touchstart', (e) => { e.preventDefault(); playSolfTone(f.freq, i); });
    b.addEventListener('touchend', (e) => { e.preventDefault(); releaseSolfTone(f.freq); });
    grid.appendChild(b);
  });
}

function playSolfTone(freq, idx) {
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
  if (cur) cur.textContent = `Звучит: ${freq} Hz — ${solfeggioFreqs[idx].name}`;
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
