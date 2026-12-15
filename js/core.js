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
  const apps=['vechnoe','combinator','rhymes','game','digits','melody','singer','figures'];
  const ids={vechnoe:'appVechnoe',combinator:'appCombinator',rhymes:'appRhymes',game:'appGame',digits:'appDigits',melody:'appMelody',singer:'appSinger',figures:'appFigures'};
  const navIds={vechnoe:'navVechnoe',combinator:'navCombinator',rhymes:'navRhymes',game:'navGame',digits:'navDigits',melody:'navMelody',singer:'navSinger',figures:'navFigures'};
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
    else if(typeof startBreathing==='function') startBreathing();
  } else if(typeof stopBreathing==='function'){
    stopBreathing();
  }
  /* Метроном игры не стучит, когда страница игры закрыта */
  if(app!=='game' && typeof stopGameMetronome==='function') stopGameMetronome();
  /* Мелодия: при уходе со страницы останавливаем проигрывание */
  if(app!=='melody' && typeof melStop==='function') melStop();
  if(app==='digits' && typeof dtInit==='function') dtInit();
  if(app!=='singer' && typeof sgStop==='function') sgStop();
  if(app==='singer' && typeof sgInit==='function') sgInit();
  if(app==='melody' && typeof melInit==='function') melInit();
  if(app==='figures' && typeof fgInit==='function') fgInit();
  /* Кнопка «играть/пауза» в углу показывается только в режиме мелодии */
  if(typeof melUpdatePauseFab==='function') melUpdatePauseFab();
}

/* ===== НАДЁЖНОЕ СОХРАНЕНИЕ СЛОВАРЕЙ =====
   Раньше ошибки записи в localStorage (переполнение ~5 МБ, запрет хранилища,
   обрыв записи) молча проглатывались: слова появлялись на странице, а после
   перезагрузки возвращался старый сохранённый словарь. Теперь об ошибке
   сообщается, а слова сразу скачиваются файлом-копией. */
let __storageAlertShown = false;
function storageUsedBytes(){
  let bytes = 0;
  try{
    for (let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      bytes += (k.length + v.length) * 2;
    }
  }catch(e){}
  return bytes;
}
function formatStorageKb(bytes){ return Math.max(0, Math.round((bytes || 0) / 1024)); }
function storageFailureMessage(what){
  return `⚠️ ${what} не сохранил${what === 'рифм' ? '' : 'ся'} в памяти браузера. Слова на этой странице есть, но после перезагрузки пропадут. Резервная копия скачивается файлом — сохрани её и верни через «Импорт».`;
}
function notifyStorageFailure(err, needBytes, what){
  console.error('Не удалось сохранить', what, err, 'нужно ≈', formatStorageKb(needBytes), 'КБ');
  window.__storageSaveFailed = true;
  const msg = storageFailureMessage(what || 'словарь');
  const st = document.getElementById('rhymeLoadStatus');
  if (st){ st.textContent = msg; st.style.color = '#ff6b6b'; }
  if (!__storageAlertShown){ __storageAlertShown = true; alert(msg); }
  return false;
}
