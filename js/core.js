"use strict";

const letter_values = {'А':2,'Б':3,'В':4,'Г':8,'Д':5,'Е':6,'Ё':7,'Ж':9,'З':3,'И':1,'Й':2,'К':4,'Л':5,'М':3,'Н':7,'О':6,'П':2,'Р':9,'С':1,'Т':2,'У':8,'Ф':4,'Х':5,'Ц':6,'Ч':8,'Ш':9,'Щ':8,'Ъ':7,'Ы':5,'Ь':6,'Э':1,'Ю':3,'Я':4};

/* Безопасная работа с localStorage: если браузер запрещает хранилище
   (например, при открытии файла с диска), игра всё равно запускается. */
const LS = {
  get: function (key, fallback) {
    try { const v = window.localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  },
  set: function (key, value) {
    try { window.localStorage.setItem(key, String(value)); } catch (e) {}
  }
};

function switchApp(app){
  const apps=['vechnoe','combinator','rhymes','game'];
  const ids={vechnoe:'appVechnoe',combinator:'appCombinator',rhymes:'appRhymes',game:'appGame'};
  const navIds={vechnoe:'navVechnoe',combinator:'navCombinator',rhymes:'navRhymes',game:'navGame'};
  for(const a of apps){
    const el = document.getElementById(ids[a]);
    if(el) el.style.display=(a===app)?'block':'none';
    const navEl = document.getElementById(navIds[a]);
    if(navEl) navEl.classList.toggle('active',a===app);
  }
  try{localStorage.setItem('active_app',app);}catch(e){}
  if(app==='rhymes' && typeof updateRhymeSuggestions==='function'){
    updateRhymeDbInfo();
    updateRhymeSuggestions();
  }
  if(app==='game'){
    /* Таблица Нейро-Кодов строится один раз и только при первом открытии игры */
    if(typeof buildNeuroTable==='function' && !window.__neuroTableReady){
      window.__neuroTableReady = true;
      buildNeuroTable();
    }
    if(typeof startNewGame==='function' && !document.querySelector('.letter-btn')) startNewGame();
  }
}
