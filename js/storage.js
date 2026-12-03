"use strict";

/* ===== БОЛЬШОЕ ХРАНИЛИЩЕ СЛОВАРЕЙ =====
   localStorage даёт всего около 5 МБ, а словарь рифм у активного автора бывает
   больше 10 МБ: браузер отказывался записывать слова, и после перезагрузки
   страница показывала старую сохранённую копию. Теперь большие словари живут
   в IndexedDB — там сотни мегабайт. Маленькие настройки остаются в localStorage:
   их читать мгновенно. */

const DICT_STORE_DB = 'aministine_dictionaries';
const DICT_STORE_TABLE = 'dictionaries';
const DICT_STORE_VERSION = 1;
const DICT_BIG_KEYS = ['wordDatabase', 'rhymeDatabase', 'rhymeGroups'];
const DICT_MIGRATED_FLAG = 'dict_big_store_migrated';

let __dictDbPromise = null;
let __dictFallback = false;

function dictUsingSmallStore() { return __dictFallback; }

function dictStoreLabel() {
  return __dictFallback ? 'маленьком хранилище браузера' : 'большом хранилище браузера';
}

function dictOpenDb() {
  if (__dictDbPromise) return __dictDbPromise;
  __dictDbPromise = new Promise(function (resolve, reject) {
    if (typeof indexedDB === 'undefined') { reject(new Error('большое хранилище не поддерживается')); return; }
    let req;
    try { req = indexedDB.open(DICT_STORE_DB, DICT_STORE_VERSION); }
    catch (e) { reject(e); return; }
    req.onupgradeneeded = function () {
      const db = req.result;
      if (!db.objectStoreNames.contains(DICT_STORE_TABLE)) db.createObjectStore(DICT_STORE_TABLE);
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error || new Error('большое хранилище не открылось')); };
    req.onblocked = function () { reject(new Error('большое хранилище занято другой вкладкой')); };
  });
  __dictDbPromise.catch(function () { /* останемся на маленьком хранилище */ });
  return __dictDbPromise;
}

function dictTx(db, mode, work) {
  return new Promise(function (resolve, reject) {
    let tx;
    try { tx = db.transaction(DICT_STORE_TABLE, mode); }
    catch (e) { reject(e); return; }
    let request = null;
    try { request = work(tx.objectStore(DICT_STORE_TABLE)); }
    catch (e) { reject(e); return; }
    tx.oncomplete = function () { resolve(request ? request.result : undefined); };
    tx.onerror = function () { reject(tx.error || new Error('ошибка большого хранилища')); };
    tx.onabort = function () { reject(tx.error || new Error('запись в большое хранилище прервана')); };
  });
}

/* Чтение: сначала большое хранилище, при его отсутствии — маленькое */
async function dictRead(key) {
  if (!__dictFallback) {
    try {
      const db = await dictOpenDb();
      const value = await dictTx(db, 'readonly', s => s.get(key));
      return value === undefined ? null : value;
    } catch (e) {
      __dictFallback = true;
      console.warn('Большое хранилище недоступно, работаю с маленьким:', e);
    }
  }
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

/* Запись: одна операция на все ключи, с проверкой чтением после записи.
   Если большое хранилище недоступно — падаем назад в localStorage, но там
   по-прежнему проверяем запись и откатываем к предыдущей версии. */
async function dictWriteMany(values) {
  if (!__dictFallback) {
    try {
      const db = await dictOpenDb();
      await dictTx(db, 'readwrite', s => {
        for (const k in values) s.put(values[k], k);
        return null;
      });
      for (const k in values) {
        const back = await dictTx(db, 'readonly', s => s.get(k));
        if (back !== values[k]) throw new Error('запись не подтвердилась: ' + k);
      }
      return 'big';
    } catch (e) {
      if (e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')) throw e;
      __dictFallback = true;
      console.warn('Большое хранилище не приняло данные, работаю с маленьким:', e);
    }
  }
  const prev = {};
  for (const k in values) {
    try { prev[k] = localStorage.getItem(k); } catch (e) { prev[k] = null; }
  }
  try {
    for (const k in values) localStorage.setItem(k, values[k]);
    for (const k in values) {
      if (localStorage.getItem(k) !== values[k]) throw new Error('запись не подтвердилась: ' + k);
    }
    return 'small';
  } catch (e) {
    try {
      for (const k in values) {
        if (prev[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, prev[k]);
      }
    } catch (e2) {}
    throw e;
  }
}

/* Однократный перенос словарей из маленького хранилища в большое.
   Старые копии удаляем только после того, как запись проверена чтением. */
async function dictMigrateFromSmallStore() {
  if (LS.get(DICT_MIGRATED_FLAG, '0') === '1') return false;
  try { await dictOpenDb(); }
  catch (e) { console.warn('Перенос словаря отложен:', e); return false; }
  if (__dictFallback) return false;

  const toCopy = {};
  for (const key of DICT_BIG_KEYS) {
    let raw = null;
    try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
    if (!raw) continue;
    const existing = await dictRead(key);
    if (existing === null) toCopy[key] = raw;
  }
  if (!Object.keys(toCopy).length) {
    LS.set(DICT_MIGRATED_FLAG, '1');
    return false;
  }

  await dictWriteMany(toCopy);
  if (__dictFallback) return false; // данные остались в маленьком хранилище — не трогаем их
  for (const key in toCopy) {
    const back = await dictRead(key);
    if (back !== toCopy[key]) throw new Error('перенос не подтвердился: ' + key);
  }

  for (const key in toCopy) {
    try { localStorage.removeItem(key); } catch (e) {}
  }
  LS.set(DICT_MIGRATED_FLAG, '1');
  console.log('Словари перенесены в большое хранилище:', Object.keys(toCopy).join(', '));
  return true;
}

/* Просим браузер не вычищать данные сайта автоматически. Не гарантия,
   поэтому файлы экспорта всё равно нужны. */
function requestPersistentStorage() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(function () {});
    }
  } catch (e) {}
}
