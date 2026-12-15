"use strict";

/* ===== GAME: GUESS THE LETTER ===== */
const ALPHABET = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ".split("");
const FEEDBACK_WORDS = ["Великолепно", "Браво", "Гениально", "Восторг", "Совершенно верно", "Абсолютно", "Чудотворно", "Ура"];

/* Цвета как на картинках с Нейро-Кодами */
const NEURO_COLORS = {
  1: "#ef6067",
  2: "#f4d01e",
  3: "#54b65a",
  4: "#2fc0b0",
  5: "#3aa6e0",
  6: "#8fd39b",
  7: "#cfcfcf",
  8: "#f9526f",
  9: "#8b5cf6"
};

const NEURO_MAP = {
  1: ["И", "С", "Э"],
  2: ["А", "Й", "П", "Т"],
  3: ["Б", "З", "М", "Ю"],
  4: ["В", "К", "Ф", "Я"],
  5: ["Д", "Л", "Х", "Ы"],
  6: ["Е", "О", "Ц", "Ь"],
  7: ["Ё", "Н", "Ъ"],
  8: ["Г", "У", "Ч", "Ш"],
  9: ["Ж", "Р", "Щ"]
};

/* Форма каждой буквы — та же, что в таблице на картинках:
   круг → скруглённый квадрат → треугольник → ромб */
const NEURO_SHAPE_ORDER = ["circle", "square", "triangle", "diamond"];
const NEURO_SHAPES = {};
const NEURO_VALUES = {};
Object.keys(NEURO_MAP).forEach(function(n){
  NEURO_MAP[n].forEach(function(letter, i){
    NEURO_SHAPES[letter] = NEURO_SHAPE_ORDER[i] || "circle";
    NEURO_VALUES[letter] = Number(n);
  });
});

/* ===== РЕЖИМ МЕДИТАЦИИ ===== */
const MEDITATION_PHRASES = [
  "🔔 Я ничто из того на что возможно обратить внимание.",
  "Что осознаёт этот сон?",
  "Что есть источник самого внимания?",
  "Единое космическое сознание квантовый океан разумной любви и доброты",
  "Чувствуй вибрации",
  "Чувствуй пульсации",
  "Чувствуй как воздух касается кожи",
  "Чувствуй все звуки как тот же голос в голове",
  "Чувствуй звук тишины",
  "Чувствуй кончики пальцев и как они вибрируют",
  "Чувствуй горизонт",
  "Чувствуй источник света за солнцем",
  "Улыбайся",
  "Расслабься",
  "Расслабь живот",
  "Не дыши",
  "Дыхание происходит само",
  "Чувствуй мысли",
  "Люби квантово и многомерно",
  "Осознай любовь и доброту единого космического сознания"
];

let meditationMode = false;

function setMeditation(on, btn){
  /* два режима одновременно не нужны: включаешь один — второй гаснет */
  if (on && poetryMode) setPoetry(false);
  meditationMode = !!on;
  LS.set('meditation_mode', meditationMode ? '1' : '0');
  const b = btn || document.getElementById('meditationToggle');
  if (b) {
    b.classList.toggle('active', meditationMode);
    b.textContent = meditationMode ? '🧘 Медитация: вкл' : '🧘 Медитация';
  }
  const card = document.getElementById('meditationCard');
  if (!card) return;
  if (meditationMode) {
    /* чтобы включение было заметно сразу — показываем первую надпись */
    showMeditationPhrase();
  } else {
    card.classList.remove('show');
  }
}

function toggleMeditation(btn){
  setMeditation(!meditationMode, btn);
}

/* ===== ПОЭТИЧЕСКИЙ РЕЖИМ =====
   В отличие от медитации, где надписи случайные, здесь на каждый верный ответ
   выходит следующая строка загруженного текста — по порядку. */
function splitPoetryText(text){
  const out = [];
  String(text || '').split(/\r?\n/).forEach(function(line){
    const s = line.trim();
    if (!s) return;
    if (s.length <= 200){
      out.push(s);
      return;
    }
    /* очень длинную строку режем на предложения */
    const parts = s.match(/[^.!?…]+[.!?…]*/g) || [s];
    parts.forEach(function(p){
      const t = p.trim();
      if (t) out.push(t);
    });
  });
  return out;
}

function loadPoetryText(){
  const saved = LS.get('poetry_text', '') || '';
  poetryLines = splitPoetryText(saved);
  const ta = document.getElementById('poetryTextInput');
  if (ta) ta.value = saved;
  const savedOn = LS.get('poetry_mode', '0') === '1';
  if (savedOn) setPoetry(true);
}

function setPoetry(on, btn){
  poetryMode = !!on;
  LS.set('poetry_mode', poetryMode ? '1' : '0');
  if (poetryMode && meditationMode) setMeditation(false);
  const b = btn || document.getElementById('poetryToggle');
  if (b){
    b.classList.toggle('active', poetryMode);
    b.textContent = poetryMode ? '🪶 Поэтический: вкл' : '🪶 Поэтический';
  }
  const panel = document.getElementById('poetryPanel');
  if (panel) panel.classList.toggle('open', poetryMode);
  const card = document.getElementById('poetryCard');
  if (card && !poetryMode) card.classList.remove('show');
  updatePoetryStatus();
}

function togglePoetry(btn){
  setPoetry(!poetryMode, btn);
}

function showPoetryPhrase(){
  const card = document.getElementById('poetryCard');
  if (!card) return;
  if (!poetryLines.length){
    card.textContent = 'Загрузи текст стихотворения — его строки будут появляться по порядку.';
  } else {
    if (poetryPos >= poetryLines.length) poetryPos = 0;
    card.textContent = poetryLines[poetryPos];
    poetryPos++;
  }
  card.classList.remove('show');
  void card.offsetHeight; // перезапуск анимации появления
  card.classList.add('show');
  updatePoetryStatus();
}

function updatePoetryStatus(){
  const status = document.getElementById('poetryStatus');
  if (!status) return;
  if (!poetryLines.length){
    status.textContent = 'Текст пока не загружен — вставь его в поле выше и нажми «Взять текст».';
    return;
  }
  const shown = Math.min(poetryPos, poetryLines.length);
  status.textContent = 'Строк загружено: ' + poetryLines.length + ' · следующий ответ — строка ' + (shown + 1);
}

function applyPoetryText(){
  const ta = document.getElementById('poetryTextInput');
  if (!ta) return;
  const value = ta.value || '';
  LS.set('poetry_text', value);
  poetryLines = splitPoetryText(value);
  poetryPos = 0;
  updatePoetryStatus();
  if (!poetryLines.length){
    const status = document.getElementById('poetryStatus');
    if (status) status.textContent = 'В тексте не нашлось строк — проверь текст.';
    return;
  }
  if (!poetryMode) setPoetry(true);
}

function clearPoetryText(){
  const ta = document.getElementById('poetryTextInput');
  if (ta) ta.value = '';
  LS.set('poetry_text', '');
  poetryLines = [];
  poetryPos = 0;
  const status = document.getElementById('poetryStatus');
  if (status) status.textContent = 'Текст очищен.';
}

function loadPoetryFile(input){
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    const ta = document.getElementById('poetryTextInput');
    if (ta) ta.value = String(reader.result || '');
    applyPoetryText();
  };
  reader.readAsText(file, 'UTF-8');
  input.value = '';
}

/* Показываем одну случайную надпись при каждом правильном ответе */
function showMeditationPhrase(){
  const card = document.getElementById('meditationCard');
  if (!card) return;
  card.textContent = getRandomItem(MEDITATION_PHRASES);
  card.classList.remove('show');
  void card.offsetHeight; // перезапуск анимации появления
  card.classList.add('show');
}

let currentGameNumber = 1;
let currentGameLetter = "И";
let gameScore = 0;
let gameErrors = 0;

/* ☀️ Копилка лучиков. Правильный ответ прибавляет, ошибка убирает,
   счёт не уходит в минус и сохраняется в браузере с прошлых дней. */
const RAYS_FOR_CORRECT = 1;
const RAYS_FOR_ERROR = 1;
let gameRays = 0;

function updateRaysDisplay(){
  const el = document.getElementById('gameRays');
  if (el) el.textContent = gameRays;
}

function changeGameRays(delta){
  gameRays = Math.max(0, gameRays + delta);
  LS.set('game_rays', String(gameRays));
  updateRaysDisplay();
  const el = document.getElementById('gameRays');
  if (el){
    el.classList.remove('rays-flash');
    void el.offsetWidth;
    el.classList.add('rays-flash');
  }
}

function loadGameRays(){
  const saved = parseInt(LS.get('game_rays', '0'), 10);
  gameRays = (isNaN(saved) || saved < 0) ? 0 : saved;
  updateRaysDisplay();
}

loadGameRays();

/* ===== ЗВУК ИГРЫ =====
   mute   — без звука
   notes  — у каждой буквы своя нота (по умолчанию)
   melody — ноты идут по порядку из загруженного MIDI
   sum    — прежний отклик: 528 Гц за верный ответ, 174 Гц за ошибку */
const GAME_SOUND_MODES = ["mute", "notes", "melody", "sum"];
let gameSoundMode = "notes";

/* Каждой букве алфавита — своя ступень: 33 ноты подряд от До 3-й октавы.
   Диапазон получается от ~131 до ~830 Гц — спокойно для слуха. */
const GAME_NOTE_BASE = 48; // MIDI: До 3-й октавы
const LETTER_NOTE = {};
ALPHABET.forEach(function(letter, i){ LETTER_NOTE[letter] = GAME_NOTE_BASE + i; });

/* Пентатоника (До Ре Ми Соль Ля) — без резких полутонов */
const PENTATONIC_CLASSES = [0, 2, 4, 7, 9];
let lastGameLetter = null;
let recentGameLetters = [];

/* Ноты мелодии из MIDI идут по порядку: каждая следующая буква получает
   следующую ноту. Кончилась мелодия — начинаем её снова. */
let gameMelodyPos = 0;
let gameMelodyMidi = null;

/* Свой MIDI только для игры «Угадай Букву». Он не трогает мелодию
   и аккорды из раздела «Мелодия» — это отдельный файл. */
const GAME_MIDI_KEY = 'game_midi_v1';
let gameMidiTrack = [];   // ноты своего файла: { step, midi }, по порядку
let gameMidiName = '';

function gameLoadMidiTrack(){
  const raw = LS.get(GAME_MIDI_KEY, '');
  if (!raw) { gameMidiTrack = []; gameMidiName = ''; return; }
  try {
    const s = JSON.parse(raw);
    gameMidiName = (s && s.name) ? String(s.name) : '';
    gameMidiTrack = (s && Array.isArray(s.notes)) ? s.notes
      .filter(function(n){ return n && typeof n.midi === 'number' && n.midi > 0; })
      .map(function(n, i){ return { step: (typeof n.step === 'number' ? n.step : i), midi: n.midi }; })
      .sort(function(a, b){ return a.step - b.step; }) : [];
  } catch (e) { gameMidiTrack = []; gameMidiName = ''; }
}

/* Кнопка «Загрузить MIDI для игры» */
function gameLoadMidiClick(){
  const input = document.getElementById('gameMidiFile');
  if (input) input.click();
}

function gameLoadMidiFile(input){
  const file = input && input.files ? input.files[0] : null;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    try {
      if (typeof melParseMidi !== 'function') throw new Error('нет разбора MIDI');
      const parsed = melParseMidi(reader.result);
      let notes = (parsed && Array.isArray(parsed.notes)) ? parsed.notes.slice() : [];
      if (typeof melPickMelodyNotes === 'function') notes = melPickMelodyNotes(notes);
      notes = notes
        .filter(function(n){ return n && typeof n.note === 'number'; })
        .sort(function(a, b){ return (a.tick || 0) - (b.tick || 0); });
      if (!notes.length) throw new Error('в файле нет нот');
      gameMidiTrack = notes.map(function(n, i){ return { step: i, midi: n.note }; });
      gameMidiName = file.name || 'MIDI';
      LS.set(GAME_MIDI_KEY, JSON.stringify({ name: gameMidiName, notes: gameMidiTrack }));
      updateGameMidiName();
      if (gameSoundMode !== 'melody') setGameSoundMode('melody');
      else resetGameMelody();
    } catch (err) {
      const el = document.getElementById('gameMelodyStatus');
      if (el){
        el.classList.add('show');
        el.textContent = 'Не получилось прочитать MIDI: ' + err.message;
      }
    }
    input.value = '';
  };
  reader.readAsArrayBuffer(file);
}

function gameClearMidi(){
  gameMidiTrack = [];
  gameMidiName = '';
  LS.set(GAME_MIDI_KEY, '');
  resetGameMelody();
  updateGameMidiName();
}

function updateGameMidiName(){
  const el = document.getElementById('gameMidiName');
  if (!el) return;
  if (gameMidiTrack.length){
    el.textContent = 'Свой файл: ' + (gameMidiName || 'MIDI') + ' · нот ' + gameMidiTrack.length;
  } else {
    el.textContent = 'Свой файл не загружен — игра берёт мелодию из раздела «Мелодия».';
  }
}

function gameMelodyNotes(){
  /* 1) свой MIDI игры — он главнее */
  if (gameMidiTrack.length) return gameMidiTrack.slice();
  /* 2) иначе мелодия из раздела «Мелодия» */
  if (typeof melMelody !== 'undefined' && Array.isArray(melMelody) && melMelody.length){
    return melMelody
      .filter(function(n){ return n && typeof n.midi === 'number' && n.midi > 0; })
      .slice()
      .sort(function(a, b){ return (a.step || 0) - (b.step || 0); });
  }
  /* страница «Мелодия» ещё не открывалась — берём сохранение из браузера */
  const raw = LS.get('melody_state_v1', '');
  if (!raw) return [];
  try {
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.melody)) return [];
    return s.melody
      .filter(function(n){ return n && typeof n.midi === 'number' && n.midi > 0; })
      .slice()
      .sort(function(a, b){ return (a.step || 0) - (b.step || 0); });
  } catch (e) { return []; }
}

function resetGameMelody(){
  gameMelodyPos = 0;
  gameMelodyMidi = null;
  updateGameMelodyStatus();
}

/* Берём следующую ноту мелодии для новой буквы */
function nextGameMelodyMidi(){
  const notes = gameMelodyNotes();
  if (!notes.length){
    gameMelodyMidi = null;
  } else {
    if (gameMelodyPos >= notes.length) gameMelodyPos = 0;
    gameMelodyMidi = notes[gameMelodyPos].midi;
    gameMelodyPos++;
  }
  updateGameMelodyStatus();
  return gameMelodyMidi;
}

function updateGameMelodyStatus(){
  const el = document.getElementById('gameMelodyStatus');
  if (!el) return;
  const on = gameSoundMode === 'melody';
  el.classList.toggle('show', on);
  if (!on) return;
  const notes = gameMelodyNotes();
  if (!notes.length){
    el.textContent = 'Мелодии пока нет. Нажми «📂 Загрузить MIDI для игры» — или загрузи MIDI в разделе «Мелодия». Новая буква получит следующую ноту по порядку.';
    return;
  }
  const pos = gameMelodyPos > 0 ? gameMelodyPos : 1;
  const midi = gameMelodyMidi;
  const name = (typeof MEL_NOTE_NAMES !== 'undefined' && typeof midi === 'number')
    ? MEL_NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1)
    : '';
  const source = gameMidiTrack.length
    ? 'своему MIDI для игры' + (gameMidiName ? ' («' + gameMidiName + '»)' : '')
    : 'мелодии из раздела «Мелодия»';
  el.textContent = 'Звук по ' + source + ': нот всего ' + notes.length + ', сейчас звучит ' +
    Math.min(pos, notes.length) + '-я' + (name ? ' (' + name + ')' : '') + '.';
}

function loadGameSoundMode(){
  const saved = LS.get('game_sound', 'notes');
  gameSoundMode = GAME_SOUND_MODES.indexOf(saved) >= 0 ? saved : 'notes';
  gameLoadMidiTrack();
  applyGameSoundModeButtons();
  updateGameMidiName();
  updateGameMelodyStatus();
}

function setGameSoundMode(mode){
  if (GAME_SOUND_MODES.indexOf(mode) < 0) return;
  gameSoundMode = mode;
  LS.set('game_sound', mode);
  applyGameSoundModeButtons();
  if (mode === 'melody') resetGameMelody();
  else updateGameMelodyStatus();
}

function applyGameSoundModeButtons(){
  document.querySelectorAll('.sound-mode-chip').forEach(function(b){
    b.classList.toggle('active', b.dataset.gmode === gameSoundMode);
  });
}

function playGameLetterSound(letter, isCorrect){
  if (gameSoundMode === 'mute') return;
  if (gameSoundMode === 'sum'){
    playSumTone(isCorrect ? 528 : 174);
    return;
  }
  if (gameSoundMode === 'melody'){
    /* нота из мелодии; ошибка — та же нота октавой ниже и тише */
    const melMidi = gameMelodyMidi || LETTER_NOTE[letter] || GAME_NOTE_BASE;
    if (isCorrect) playGameNote(melMidi, 1.1, 0.16);
    else playGameNote(melMidi - 12, 0.7, 0.1);
    return;
  }
  const midi = LETTER_NOTE[letter] || GAME_NOTE_BASE;
  /* ошибка — та же нота буквы, но ниже и тише */
  if (isCorrect) playGameNote(midi, 1.1, 0.16);
  else playGameNote(midi - 24, 0.7, 0.1);
}

loadGameSoundMode();

/* ===== ОТКУДА БЕРУТСЯ БУКВЫ ДЛЯ ОТГАДЫВАНИЯ =====
   random — все 33 буквы по очереди: буква не повторится, пока не выпадут все
   text   — буквы идут строго по порядку из загруженного текста
   custom — только отмеченные буквы, тоже по очереди без повторов */
const GAME_MODES = ["random", "text", "custom"];
let gameMode = "random";
let letterBag = [];
let gameTextValue = "";
let gameTextLetters = [];
let gameTextPos = 0;
let customGameLetters = [];

/* Поэтический режим: строки загруженного текста появляются по порядку */
let poetryMode = false;
let poetryLines = [];
let poetryPos = 0;

function splitGameTextLetters(text){
  const out = [];
  for (let i = 0; i < text.length; i++){
    const ch = text.charAt(i).toUpperCase();
    if (ALPHABET.indexOf(ch) >= 0) out.push({ letter: ch, index: i });
  }
  return out;
}

function loadGameMode(){
  const saved = LS.get('game_mode', 'random');
  gameMode = GAME_MODES.indexOf(saved) >= 0 ? saved : 'random';
  gameTextValue = LS.get('game_text', '') || '';
  gameTextLetters = splitGameTextLetters(gameTextValue);
  const savedLetters = LS.get('game_custom_letters', '') || '';
  customGameLetters = ALPHABET.filter(function(l){ return savedLetters.indexOf(l) >= 0; });
}

/* Какой набор букв сейчас в игре */
function gameModePool(){
  if (gameMode === 'custom' && customGameLetters.length) return customGameLetters.slice();
  return ALPHABET.slice();
}

/* Мешок: буквы выпадают по одной, каждая — ровно один раз за круг */
function nextLetterFromBag(){
  const pool = gameModePool();
  letterBag = letterBag.filter(function(l){ return pool.indexOf(l) >= 0; });
  if (!letterBag.length){
    letterBag = pool.slice();
    for (let i = letterBag.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      const t = letterBag[i]; letterBag[i] = letterBag[j]; letterBag[j] = t;
    }
  }
  return letterBag.pop();
}

/* Следующая буква раунда. Возвращает null, если взять её негде (пустой текст). */
function nextGameLetter(){
  if (gameMode === 'text'){
    if (!gameTextLetters.length) return null;
    if (gameTextPos >= gameTextLetters.length){
      gameTextPos = 0;
      updateGameTextProgress(-1, 'Текст пройден до конца — начинаем его сначала.');
    }
    const item = gameTextLetters[gameTextPos];
    gameTextPos++;
    updateGameTextProgress(gameTextPos - 1);
    return item.letter;
  }
  return nextLetterFromBag();
}

/* Показываем кусочек текста вокруг текущей буквы: пройденное гаснет,
   текущая подсвечивается. */
function updateGameTextProgress(activeIndex, notice){
  const box = document.getElementById('gameTextProgress');
  const status = document.getElementById('gameTextStatus');
  if (!box) return;
  box.innerHTML = '';
  if (!gameTextLetters.length){
    if (status) status.textContent = notice || 'Текст пока не загружен — вставь его в поле выше и нажми «Взять текст».';
    return;
  }
  const idx = (typeof activeIndex === 'number') ? activeIndex : gameTextPos - 1;
  const activeItem = idx >= 0 ? gameTextLetters[idx] : null;
  const target = activeItem ? activeItem.index : -1;

  const map = {};
  const winStart = Math.max(0, target - 320);
  const winEnd = Math.min(gameTextValue.length, target + 320);
  gameTextLetters.forEach(function(item, k){
    if (item.index >= winStart && item.index < winEnd) map[item.index] = k;
  });

  const frag = document.createDocumentFragment();
  if (winStart > 0) frag.appendChild(ellipsisSpan('…'));
  let currentEl = null;
  for (let i = winStart; i < winEnd; i++){
    const span = document.createElement('span');
    span.className = 'gt-char';
    span.textContent = gameTextValue.charAt(i);
    if (Object.prototype.hasOwnProperty.call(map, i)){
      const k = map[i];
      if (k === idx){ span.className = 'gt-char gt-cur'; currentEl = span; }
      else if (k < idx){ span.className = 'gt-char gt-done'; }
    }
    frag.appendChild(span);
  }
  if (winEnd < gameTextValue.length) frag.appendChild(ellipsisSpan('…'));
  box.appendChild(frag);

  if (status){
    status.textContent = notice || ('Буква ' + (idx + 1) + ' из ' + gameTextLetters.length);
  }
  if (currentEl){
    box.scrollTop = Math.max(0, currentEl.offsetTop - box.clientHeight / 2);
  }
}

function ellipsisSpan(text){
  const span = document.createElement('span');
  span.className = 'gt-char gt-done';
  span.textContent = text;
  return span;
}

function setGameMode(mode){
  if (GAME_MODES.indexOf(mode) < 0) return;
  gameMode = mode;
  LS.set('game_mode', mode);
  letterBag = [];
  gameTextPos = 0;
  applyGameModeUI();
  updateGameTextProgress(-1);
  startNewGame();
}

function applyGameModeUI(){
  document.querySelectorAll('.game-mode-chip').forEach(function(b){
    b.classList.toggle('active', b.dataset.gamemode === gameMode);
  });
  const textPanel = document.getElementById('gameTextPanel');
  const lettersPanel = document.getElementById('gameLettersPanel');
  if (textPanel) textPanel.classList.toggle('open', gameMode === 'text');
  if (lettersPanel) lettersPanel.classList.toggle('open', gameMode === 'custom');
}

function applyGameText(){
  const ta = document.getElementById('gameTextInput');
  if (!ta) return;
  gameTextValue = ta.value || '';
  LS.set('game_text', gameTextValue);
  gameTextLetters = splitGameTextLetters(gameTextValue);
  gameTextPos = 0;
  updateGameTextProgress(-1);
  if (!gameTextLetters.length){
    updateGameTextProgress(-1, 'В тексте не нашлось русских букв — проверь текст.');
    return;
  }
  if (gameMode !== 'text') setGameMode('text');
  else startNewGame();
}

function clearGameText(){
  const ta = document.getElementById('gameTextInput');
  if (ta) ta.value = '';
  gameTextValue = '';
  LS.set('game_text', '');
  gameTextLetters = [];
  gameTextPos = 0;
  updateGameTextProgress(-1, 'Текст очищен.');
}

function loadGameTextFile(input){
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    const ta = document.getElementById('gameTextInput');
    if (ta) ta.value = String(reader.result || '');
    applyGameText();
  };
  reader.readAsText(file, 'UTF-8');
  input.value = '';
}

function renderGameLetterPicker(){
  const box = document.getElementById('gameLetterPicker');
  if (!box) return;
  box.innerHTML = '';
  ALPHABET.forEach(function(letter){
    const b = document.createElement('button');
    b.className = 'game-letter-chip' + (customGameLetters.indexOf(letter) >= 0 ? ' active' : '');
    b.textContent = letter;
    b.title = customGameLetters.indexOf(letter) >= 0 ? 'Убрать букву из игры' : 'Добавить букву в игру';
    b.onclick = function(){ toggleCustomGameLetter(letter); };
    box.appendChild(b);
  });
  const info = document.getElementById('gameLettersInfo');
  if (info){
    info.textContent = customGameLetters.length
      ? 'Отмечено букв: ' + customGameLetters.length + ' — игра будет брать только их, по очереди.'
      : 'Пока ничего не отмечено — игра возьмёт все буквы.';
  }
}

function toggleCustomGameLetter(letter){
  if (ALPHABET.indexOf(letter) < 0) return;
  const i = customGameLetters.indexOf(letter);
  if (i >= 0) customGameLetters.splice(i, 1);
  else customGameLetters.push(letter);
  LS.set('game_custom_letters', customGameLetters.join(''));
  letterBag = [];
  renderGameLetterPicker();
  if (gameMode !== 'custom') setGameMode('custom');
  else startNewGame();
}

function selectAllGameLetters(){
  customGameLetters = ALPHABET.slice();
  LS.set('game_custom_letters', customGameLetters.join(''));
  letterBag = [];
  renderGameLetterPicker();
  if (gameMode !== 'custom') setGameMode('custom');
  else startNewGame();
}

function clearGameLetters(){
  customGameLetters = [];
  LS.set('game_custom_letters', '');
  letterBag = [];
  renderGameLetterPicker();
  updateGameTextProgress(-1);
}

(function initGameLetterModes(){
  loadGameMode();
  const ta = document.getElementById('gameTextInput');
  if (ta) ta.value = gameTextValue;
  applyGameModeUI();
  renderGameLetterPicker();
  updateGameTextProgress(-1);
  loadPoetryText();
  setPoetry(LS.get('poetry_mode', '0') === '1');
})();

let gameActive = false;
let breathTimeout = null;
let autoNextTimeout = null;
let breathRunning = false;

function getRandomItem(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// Функция запуска анимации дыхания
// force=true — перезапустить ритм (например, после смены настроек).
// Обычный вызов не сбивает дыхание: при смене фигуры ритм продолжается.
function startBreathing(force) {
  const figure = document.getElementById('gameFigure');
  if (!figure) return;
  if (breathRunning && !force) return;

  // Отменяем предыдущую анимацию только при настоящем перезапуске
  if (breathTimeout) {
    clearTimeout(breathTimeout);
    breathTimeout = null;
  }
  // Ромб повёрнут на 45°, поэтому поворот берём текущий — фигура могла смениться
  const rotNow = () => figure.classList.contains('figure-diamond') ? 'rotate(45deg) ' : '';
  figure.style.transition = 'none';
  figure.style.transform = rotNow() + 'scale(1)';
  
  let inSec = parseFloat(document.getElementById('breathIn').value) || 4;
  let hold1Sec = parseFloat(document.getElementById('breathHold1').value) || 0;
  let outSec = parseFloat(document.getElementById('breathOut').value) || 4;
  let hold2Sec = parseFloat(document.getElementById('breathHold2').value) || 0;

  breathRunning = true;

  function breatheCycle() {
    if (!breathRunning) return; // дыхание выключено — вкладка игры закрыта

    // Вдох (расширение)
    figure.style.transition = `transform ${inSec}s ease-in-out`;
    figure.style.transform = rotNow() + 'scale(1.4)';

    // Цикл: вдох + задержка + выдох + задержка
    breathTimeout = setTimeout(() => {
      // Задержка после вдоха
      breathTimeout = setTimeout(() => {
        // Выдох (сужение)
        figure.style.transition = `transform ${outSec}s ease-in-out`;
        figure.style.transform = rotNow() + 'scale(1)';

        breathTimeout = setTimeout(() => {
          // Задержка после выдоха и начало нового цикла
          breathTimeout = setTimeout(breatheCycle, hold2Sec * 1000);
        }, outSec * 1000);

      }, hold1Sec * 1000);
    }, inSec * 1000);
  }

  breatheCycle();
}

function stopBreathing(){
  breathRunning = false;
  if (breathTimeout) {
    clearTimeout(breathTimeout);
    breathTimeout = null;
  }
}

function startNewGame() {
  gameActive = true;
  
  if (autoNextTimeout) {
    clearTimeout(autoNextTimeout);
    autoNextTimeout = null;
  }

  document.getElementById('gameFeedback').style.animation = 'none';
  document.getElementById('gameFeedback').offsetHeight; // reflow
  document.getElementById('gameFeedback').style.animation = 'fadeInOut 2s ease forwards';
  document.getElementById('gameFeedback').textContent = "";

  // Берём букву, а из неё — число, цвет и форму: так Нейро-Код совпадает с таблицей
  const picked = nextGameLetter();
  if (!picked){
    gameActive = false;
    updateGameTextProgress(-1, 'Сначала вставь текст в поле выше и нажми «Взять текст».');
    return;
  }
  currentGameLetter = picked;
  lastGameLetter = currentGameLetter;
  if (gameSoundMode === 'melody') nextGameMelodyMidi();
  currentGameNumber = NEURO_VALUES[currentGameLetter] || 1;
  const color = NEURO_COLORS[currentGameNumber];
  const shape = NEURO_SHAPES[currentGameLetter] || 'circle';

  const figure = document.getElementById('gameFigure');
  const figureNum = document.getElementById('figureNumber');
  figureNum.textContent = currentGameNumber;
  // Цифра должна быть видна в каждом раунде
  figureNum.style.opacity = '1';
  
  figure.className = 'figure-shape';
  figure.style.borderBottomColor = '';
  figure.style.borderLeftColor = '';
  figure.style.borderRightColor = '';
  figure.style.background = '';
  figure.style.border = '';
  /* transform не сбрасываем: фигура продолжает дышать в том же ритме */

  if (shape === 'circle') {
    figure.classList.add('figure-circle');
    figure.style.background = color;
  } else if (shape === 'diamond') {
    figure.classList.add('figure-diamond');
    figure.style.background = color;
  } else if (shape === 'triangle') {
    figure.classList.add('figure-triangle');
    figure.style.borderBottomColor = color;
    figure.style.background = 'transparent';
  } else {
    figure.classList.add('figure-square');
    figure.style.background = color;
  }

  if (currentGameNumber === 7) {
    figureNum.style.color = '#333';
    figureNum.style.textShadow = 'none';
  } else {
    figureNum.style.color = '#fff';
    figureNum.style.textShadow = '0 2px 10px rgba(0,0,0,0.4)';
  }

  const grid = document.getElementById('lettersGrid');
  grid.innerHTML = '';
  ALPHABET.forEach(letter => {
    const btn = document.createElement('button');
    btn.className = 'letter-btn';
    btn.textContent = letter;
    btn.onclick = () => handleLetterClick(letter, btn);
    grid.appendChild(btn);
  });

  // Запускаем дыхание
  startBreathing();
}

function handleLetterClick(letter, btn) {
  if (!gameActive) return;


  const isCorrect = (letter === currentGameLetter);

  if (isCorrect) {
    gameActive = false; // Блокируем дальнейшие клики
    
    // Цифра остаётся на фигуре — ответ виден и после угадывания
    document.getElementById('figureNumber').style.opacity = '1';
    
    document.querySelectorAll('.letter-btn').forEach(b => { 
      if(b !== btn) b.disabled = true; 
      b.classList.remove('hint-glow');
    });
    
    btn.classList.add('correct');
    gameScore++;
    document.getElementById('gameScore').textContent = gameScore;
    changeGameRays(RAYS_FOR_CORRECT);
    
    playGameLetterSound(currentGameLetter, true);

    const fb = document.getElementById('gameFeedback');
    fb.textContent = meditationMode ? '🔔' : (poetryMode ? '🪶' : getRandomItem(FEEDBACK_WORDS));
    fb.style.animation = 'none';
    fb.offsetHeight;
    fb.style.animation = 'fadeInOut 2s ease forwards';

      if (meditationMode) showMeditationPhrase();
    if (poetryMode) showPoetryPhrase();

    // Автоматический переход к следующей игре
    autoNextTimeout = setTimeout(() => {
      startNewGame();
    }, 1500);

  } else {
    btn.classList.add('wrong');
    btn.disabled = true;
    gameErrors++;
    document.getElementById('gameErrors').textContent = gameErrors;
    changeGameRays(-RAYS_FOR_ERROR);
    playGameLetterSound(currentGameLetter, false);
  }
}

function showHint() {
  if (!gameActive) return;
  const randomLetter = currentGameLetter;
  
  document.querySelectorAll('.letter-btn').forEach(b => {
    if(b.textContent === randomLetter && !b.disabled) {
      b.classList.add('hint-glow');
      // Подсветим на 2 секунды
      setTimeout(() => b.classList.remove('hint-glow'), 2000);
    }
  });
}

/* Таблица Нейро-Кодов — подсказка-ответ по картинкам */
function buildNeuroTable() {
  const grid = document.getElementById('neuroTableGrid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let n = 1; n <= 9; n++) {
    NEURO_MAP[n].forEach(letter => {
      const color = NEURO_COLORS[n];
      const shape = NEURO_SHAPES[letter] || 'circle';

      const card = document.createElement('div');
      card.className = 'neuro-card';

      const letterEl = document.createElement('div');
      letterEl.className = 'neuro-card-letter';
      letterEl.textContent = letter;

      const fig = document.createElement('div');
      fig.className = 'neuro-fig neuro-fig-' + shape + (n === 7 ? ' neuro-fig-dark' : '');
      if (shape === 'triangle') {
        fig.style.borderBottomColor = color;
      } else {
        fig.style.background = color;
      }

      const num = document.createElement('span');
      num.textContent = n;
      fig.appendChild(num);

      card.appendChild(letterEl);
      card.appendChild(fig);
      grid.appendChild(card);
    });
  }
}

function toggleNeuroTable(btn) {
  const panel = document.getElementById('neuroTablePanel');
  if (!panel) return;
  const open = panel.classList.toggle('open');
  if (btn) btn.textContent = open ? '📖 Скрыть таблицу' : '📖 Таблица Нейро-Кодов';
}

/* ===== МЕТРОНОМ ИГРЫ =====
   Ровный счёт под игру: четыре доли в такте.
   Звук выбирается: мягкий, щелчок, деревянный или колокольчик.
   Первую долю можно выделять (выше и громче) или оставить все доли ровными.
   Темп настраивается ползунком или кнопкой «В такт» — метроном подстроится
   под твои нажатия. Темп, звук и выделение запоминаются в браузере. */
const GAME_METRO_KEY = 'game_metro_v1';
const GAME_METRO_MIN = 40;
const GAME_METRO_MAX = 200;
const GAME_METRO_BEATS = 4;
/* Виды звука метронома */
const GAME_METRO_SOUNDS = ['soft', 'click', 'wood', 'bell'];
/* Соль 5-й октавы для обычной доли, До 6-й — для сильной: чистая кварта, спокойно для слуха */
const GAME_METRO_MIDI = 79;
const GAME_METRO_ACCENT_MIDI = 84;

let gameMetroOn = false;
let gameMetroBpm = 80;
let gameMetroSoundType = 'soft';
let gameMetroAccent = 'first'; /* 'first' — выделять первую долю, 'none' — без выделения */
let gameMetroTimer = null;
let gameMetroBeat = 0;
let gameMetroNextAt = 0;
let gameMetroTapTimes = [];

function gameMetroAccentOn(){
  return gameMetroAccent !== 'none';
}

function gameMetroIsAccent(beat){
  return gameMetroAccentOn() && beat === 1;
}

function gameMetroLoad(){
  let saved = {};
  try {
    saved = JSON.parse(LS.get(GAME_METRO_KEY, '') || '{}') || {};
  } catch (e) {}
  let bpm = 80;
  if (typeof saved.bpm === 'number') bpm = saved.bpm;
  gameMetroBpm = Math.min(GAME_METRO_MAX, Math.max(GAME_METRO_MIN, Math.round(bpm)));
  if (GAME_METRO_SOUNDS.indexOf(saved.sound) >= 0) gameMetroSoundType = saved.sound;
  if (saved.accent === 'first' || saved.accent === 'none') gameMetroAccent = saved.accent;
  gameMetroOn = false; /* звук включается только по нажатию — так требуют браузеры */
  gameMetroUpdateUI();
}

function gameMetroSave(){
  LS.set(GAME_METRO_KEY, JSON.stringify({ bpm: gameMetroBpm, sound: gameMetroSoundType, accent: gameMetroAccent }));
}

function gameMetroHighlightBeat(){
  const box = document.getElementById('gameMetroBeats');
  if (!box) return;
  const dots = box.children;
  for (let i = 0; i < dots.length; i++){
    const on = gameMetroOn && gameMetroBeat === i + 1;
    dots[i].className = on ? (i === 0 && gameMetroAccentOn() ? 'on accent' : 'on') : '';
  }
}

function gameMetroUpdateUI(){
  const btn = document.getElementById('gameMetroBtn');
  if (btn){
    btn.classList.toggle('active', gameMetroOn);
    btn.textContent = gameMetroOn ? '⏹ Стоп' : '▶️ Включить';
  }
  const range = document.getElementById('gameMetroRange');
  if (range && String(range.value) !== String(gameMetroBpm)) range.value = gameMetroBpm;
  const label = document.getElementById('gameMetroBpm');
  if (label) label.textContent = gameMetroBpm;
  const soundSel = document.getElementById('gameMetroSound');
  if (soundSel && soundSel.value !== gameMetroSoundType) soundSel.value = gameMetroSoundType;
  const accentSel = document.getElementById('gameMetroAccent');
  if (accentSel && accentSel.value !== gameMetroAccent) accentSel.value = gameMetroAccent;
  const beats = document.getElementById('gameMetroBeats');
  if (beats) beats.title = gameMetroAccentOn() ? 'Доли такта: первая — выделена' : 'Доли такта: без выделения';
  gameMetroHighlightBeat();
}

/* Удар метронома. Вид звука берётся из gameMetroSoundType:
   soft — мягкий синус, click — щелчок, wood — деревянный стук, bell — колокольчик.
   accent — выделенный удар (выше и громче). */
function gameMetroSound(accent){
  initAudioEngine();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  const beatSec = 60 / gameMetroBpm;
  const type = gameMetroSoundType;
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  const nodes = [];
  let length = Math.min(0.26, Math.max(0.06, beatSec * 0.7));

  if (type === 'click'){
    /* Короткий щелчок, как у механического метронома */
    length = 0.05;
    const freq = accent ? 2100 : 1400;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.15 : 0.1, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + length);
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(400, now);
    const osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + length);
    osc.connect(gain);
    nodes.push(osc);
  } else if (type === 'wood'){
    /* Деревянный «тук»: короткий звук с падением высоты */
    length = 0.11;
    const freq = accent ? 1000 : 720;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.16 : 0.11, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + length);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accent ? 1500 : 1100, now);
    filter.Q.setValueAtTime(1.2, now);
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, now + length);
    osc.connect(gain);
    nodes.push(osc);
  } else if (type === 'bell'){
    /* Колокольчик: недолгий звон с обертонами */
    length = Math.min(0.42, Math.max(0.2, beatSec * 0.85));
    const freq = midiToFreq(accent ? GAME_METRO_ACCENT_MIDI : GAME_METRO_MIDI);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.09 : 0.06, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + length);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4200, now);
    const ratios = [1, 2.76, 5.4];
    const peaks = [1, 0.35, 0.15];
    for (let i = 0; i < ratios.length; i++){
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratios[i], now);
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(peaks[i], now);
      osc.connect(g);
      g.connect(gain);
      nodes.push(osc, g);
    }
  } else {
    /* Мягкий синус — прежний звук по умолчанию */
    length = Math.min(0.26, Math.max(0.06, beatSec * 0.7));
    const freq = midiToFreq(accent ? GAME_METRO_ACCENT_MIDI : GAME_METRO_MIDI);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.1 : 0.065, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + length);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    gain2.gain.setValueAtTime(0.1, now);
    osc.connect(gain);
    osc2.connect(gain2);
    gain2.connect(gain);
    nodes.push(osc, osc2, gain2);
  }

  gain.connect(filter);
  filter.connect(analyserNode || audioCtx.destination);
  for (let i = 0; i < nodes.length; i++){
    if (nodes[i].start){
      nodes[i].start(now);
      nodes[i].stop(now + length + 0.05);
    }
  }
  setTimeout(function(){
    for (let i = 0; i < nodes.length; i++){ try { nodes[i].disconnect(); } catch (e) {} }
    try { gain.disconnect(); filter.disconnect(); } catch (e) {}
  }, (length + 0.4) * 1000);
}

function gameMetroStep(){
  if (!gameMetroOn) return;
  gameMetroBeat = (gameMetroBeat % GAME_METRO_BEATS) + 1;
  gameMetroSound(gameMetroIsAccent(gameMetroBeat));
  gameMetroHighlightBeat();
  gameMetroNextAt += 60000 / gameMetroBpm;
  const delay = Math.max(0, gameMetroNextAt - performance.now());
  gameMetroTimer = setTimeout(gameMetroStep, delay);
}

function startGameMetronome(){
  if (gameMetroOn) return;
  gameMetroOn = true;
  gameMetroBeat = 0;
  gameMetroNextAt = performance.now();
  gameMetroUpdateUI();
  gameMetroStep();
}

function stopGameMetronome(){
  if (gameMetroTimer){
    clearTimeout(gameMetroTimer);
    gameMetroTimer = null;
  }
  if (!gameMetroOn && gameMetroBeat === 0) return;
  gameMetroOn = false;
  gameMetroBeat = 0;
  gameMetroTapTimes = [];
  gameMetroUpdateUI();
}

function toggleGameMetronome(){
  if (gameMetroOn) stopGameMetronome();
  else startGameMetronome();
}

function setGameMetronomeTempo(value){
  const v = Math.round(Number(value));
  if (!isFinite(v)) return;
  const bpm = Math.min(GAME_METRO_MAX, Math.max(GAME_METRO_MIN, v));
  if (bpm === gameMetroBpm){ gameMetroUpdateUI(); return; }
  gameMetroBpm = bpm;
  gameMetroSave();
  gameMetroUpdateUI();
  if (gameMetroOn){
    /* не ждём старый удар — считаем заново от нового темпа */
    if (gameMetroTimer) clearTimeout(gameMetroTimer);
    gameMetroNextAt = performance.now();
    gameMetroTimer = setTimeout(gameMetroStep, 60000 / gameMetroBpm);
  }
}

/* Проиграть образец звука, чтобы было слышно, что выбрано */
function gameMetroPreview(){
  if (gameMetroOn) return; /* во время игры новый звук прозвучит на следующей доле */
  gameMetroSound(gameMetroIsAccent(1));
}

function setGameMetronomeSound(value){
  if (GAME_METRO_SOUNDS.indexOf(value) < 0) return;
  gameMetroSoundType = value;
  gameMetroSave();
  gameMetroUpdateUI();
  gameMetroPreview();
}

function setGameMetronomeAccent(value){
  if (value !== 'first' && value !== 'none') return;
  gameMetroAccent = value;
  gameMetroSave();
  gameMetroUpdateUI();
  gameMetroPreview();
}

/* «В такт»: два-четыре нажатия подряд задают темп */
function gameMetroTap(){
  const now = performance.now();
  gameMetroTapTimes = gameMetroTapTimes.filter(function(t){ return now - t < 3000; });
  gameMetroTapTimes.push(now);
  if (gameMetroTapTimes.length < 2){
    if (!gameMetroOn) gameMetroSound(gameMetroIsAccent(1));
    return;
  }
  let sum = 0;
  for (let i = 1; i < gameMetroTapTimes.length; i++){
    sum += gameMetroTapTimes[i] - gameMetroTapTimes[i - 1];
  }
  const avg = sum / (gameMetroTapTimes.length - 1);
  if (avg < 200) return; /* слишком часто — это не темп */
  setGameMetronomeTempo(Math.round(60000 / avg));
}

gameMetroLoad();
