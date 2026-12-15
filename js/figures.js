"use strict";

/* ===== РЕЖИМ «БУКВЫ В ФИГУРЫ» =====
   Отдельный режим: пишешь текст или нажимаешь буквы алфавита — под полем
   вместо каждой буквы встаёт её фигура с числом. Число берётся из той же
   таблицы перевода букв в числа, что в «Угадай Букву», форма и цвет — из
   таблицы Нейро-Кодов. Форму и цвет можно выбрать свои. */

const FG_KEY = 'figures_mode_v1';
const FG_SHAPES = ['table', 'circle', 'square', 'triangle', 'diamond'];
const FG_COLORS = ['table', 'custom'];
const FG_DEFAULT_COLOR = '#ef6067';
const FG_SHAPE_NAMES = {
  table: 'как в таблице',
  circle: 'круг',
  square: 'квадрат',
  triangle: 'треугольник',
  diamond: 'ромб'
};

let fgShapeChoice = 'table';
let fgColorChoice = 'table';
let fgCustomColor = FG_DEFAULT_COLOR;
let fgBuilt = false;

function fgAlphabet(){
  if (typeof ALPHABET !== 'undefined' && Array.isArray(ALPHABET)) return ALPHABET;
  return ('АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ').split('');
}

function fgLoad(){
  let saved = {};
  try { saved = JSON.parse(LS.get(FG_KEY, '') || '{}') || {}; } catch (e) { saved = {}; }
  if (FG_SHAPES.indexOf(saved.shape) >= 0) fgShapeChoice = saved.shape;
  if (FG_COLORS.indexOf(saved.color) >= 0) fgColorChoice = saved.color;
  if (typeof saved.customColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.customColor)) {
    fgCustomColor = saved.customColor;
  }
  const ta = document.getElementById('fgInput');
  if (ta && typeof saved.text === 'string') ta.value = saved.text;
}

function fgSave(){
  const ta = document.getElementById('fgInput');
  LS.set(FG_KEY, JSON.stringify({
    shape: fgShapeChoice,
    color: fgColorChoice,
    customColor: fgCustomColor,
    text: ta ? (ta.value || '') : ''
  }));
}

/* Число буквы и её фигура с цветом */
function fgLetterData(letter){
  const ch = String(letter || '').toUpperCase();
  let number = 0;
  if (typeof NEURO_VALUES !== 'undefined' && NEURO_VALUES[ch]) number = NEURO_VALUES[ch];
  else if (typeof letter_values !== 'undefined' && letter_values[ch]) number = letter_values[ch];
  if (!number) return null;
  const shape = fgShapeChoice !== 'table'
    ? fgShapeChoice
    : ((typeof NEURO_SHAPES !== 'undefined' && NEURO_SHAPES[ch]) || 'circle');
  const color = fgColorChoice === 'custom'
    ? fgCustomColor
    : ((typeof NEURO_COLORS !== 'undefined' && NEURO_COLORS[number]) || FG_DEFAULT_COLOR);
  return { letter: ch, number: number, shape: shape, color: color };
}

/* Светлый ли цвет: для светлого фона цифру пишем тёмной */
function fgIsLightColor(hex){
  const m = /^#?([0-9a-fA-F]{6})$/.exec(String(hex || ''));
  if (!m) return false;
  const v = parseInt(m[1], 16);
  const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 175;
}

function fgMakeFigure(d){
  const fig = document.createElement('div');
  fig.className = 'fg-fig fg-fig-' + d.shape;
  fig.title = d.letter + ' — число ' + d.number + ', ' + (FG_SHAPE_NAMES[d.shape] || d.shape);
  if (d.shape === 'triangle') fig.style.setProperty('--fg-color', d.color);
  else fig.style.background = d.color;
  const num = document.createElement('span');
  num.textContent = d.number;
  if (fgIsLightColor(d.color)) num.classList.add('fg-num-dark');
  fig.appendChild(num);
  return fig;
}

function fgRender(){
  const ta = document.getElementById('fgInput');
  const out = document.getElementById('fgOutput');
  const status = document.getElementById('fgStatus');
  if (!ta || !out) return;
  const text = ta.value || '';
  out.innerHTML = '';
  let count = 0;

  const lines = text.split(/\r?\n/);
  lines.forEach(function(line){
    const row = document.createElement('div');
    row.className = 'fg-line';
    for (let i = 0; i < line.length; i++){
      const ch = line.charAt(i);
      const d = fgLetterData(ch);
      if (d){
        const item = document.createElement('div');
        item.className = 'fg-item';
        item.appendChild(fgMakeFigure(d));
        row.appendChild(item);
        count++;
      } else if (ch === ' ' || ch === '\t'){
        const gap = document.createElement('span');
        gap.className = 'fg-space';
        row.appendChild(gap);
      } else {
        const other = document.createElement('span');
        other.className = 'fg-other';
        other.textContent = ch;
        row.appendChild(other);
      }
    }
    if (row.childNodes.length) out.appendChild(row);
  });

  if (status){
    status.textContent = count
      ? 'Букв превращено в фигуры: ' + count + '. Наведи на фигуру — увидишь букву.'
      : 'Нажми буквы алфавита или напиши текст — под полем появятся фигуры с числами.';
  }
}

function fgUpdateUI(){
  const shapeSel = document.getElementById('fgShape');
  if (shapeSel && shapeSel.value !== fgShapeChoice) shapeSel.value = fgShapeChoice;
  const colorSel = document.getElementById('fgColor');
  if (colorSel && colorSel.value !== fgColorChoice) colorSel.value = fgColorChoice;
  const pick = document.getElementById('fgColorPick');
  if (pick){
    if (pick.value.toLowerCase() !== fgCustomColor.toLowerCase()) pick.value = fgCustomColor;
    pick.classList.toggle('fg-pick-off', fgColorChoice !== 'custom');
  }
}

function fgSetShape(value){
  if (FG_SHAPES.indexOf(value) < 0) return;
  fgShapeChoice = value;
  fgUpdateUI();
  fgSave();
  fgRender();
}

function fgSetColor(value){
  if (FG_COLORS.indexOf(value) < 0) return;
  fgColorChoice = value;
  fgUpdateUI();
  fgSave();
  fgRender();
}

function fgSetCustomColor(value){
  if (!/^#[0-9a-fA-F]{6}$/.test(String(value))) return;
  fgCustomColor = value;
  fgColorChoice = 'custom';
  fgUpdateUI();
  fgSave();
  fgRender();
}

/* Нажатие на букву алфавита: буква встаёт в поле в место курсора */
function fgAddLetter(letter){
  const ta = document.getElementById('fgInput');
  if (!ta) return;
  const ch = String(letter || '').toUpperCase();
  if (fgAlphabet().indexOf(ch) < 0) return;
  const value = ta.value || '';
  let start = typeof ta.selectionStart === 'number' ? ta.selectionStart : value.length;
  let end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : value.length;
  if (start > value.length) start = value.length;
  if (end > value.length) end = value.length;
  if (end < start) end = start;
  ta.value = value.slice(0, start) + ch + value.slice(end);
  const pos = start + 1;
  if (typeof ta.setSelectionRange === 'function'){
    try { ta.focus(); ta.setSelectionRange(pos, pos); } catch (e) {}
  }
  fgSave();
  fgRender();
}

function fgBackspace(){
  const ta = document.getElementById('fgInput');
  if (!ta) return;
  const value = ta.value || '';
  if (!value.length) return;
  let start = typeof ta.selectionStart === 'number' ? ta.selectionStart : value.length;
  let end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : value.length;
  if (end > start){
    ta.value = value.slice(0, start) + value.slice(end);
  } else {
    if (start <= 0) return;
    start -= 1;
    if (value.charAt(start) === '\n' && start > 0 && value.charAt(start - 1) === '\r') start -= 1;
    ta.value = value.slice(0, start) + value.slice(start + 1);
  }
  if (typeof ta.setSelectionRange === 'function'){
    try { ta.focus(); ta.setSelectionRange(start, start); } catch (e) {}
  }
  fgSave();
  fgRender();
}

function fgClear(){
  const ta = document.getElementById('fgInput');
  if (ta) ta.value = '';
  fgSave();
  fgRender();
}

function fgBuildAlphabet(){
  const box = document.getElementById('fgAlphabet');
  if (!box || fgBuilt) return;
  fgBuilt = true;
  box.innerHTML = '';
  fgAlphabet().forEach(function(letter){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fg-letter-btn';
    b.textContent = letter;
    b.onclick = function(){ fgAddLetter(letter); };
    box.appendChild(b);
  });
}

function fgInit(){
  fgLoad();
  fgBuildAlphabet();
  fgUpdateUI();
  fgRender();
}
