/**
 * IndexedDB persistence layer for FitPulse V1 Offline PWA.
 * Supports atomic single-transaction overwrite/merge import with rollback on error.
 */
(function (root) {
  'use strict';

  var DB_NAME = 'FitPulseDB';
  var DB_VERSION = 3;
  var ENTITY_STORES = [
    'profileSnapshots',
    'dietLogs',
    'dietCompletions',
    'customFoods',
    'presetCombos',
    'workoutLogs',
    'customExercises',
    'workoutTemplates',
    'bodyLogs',
    'sleepLogs',
    'waterLogs'
  ];
  var ALL_STORES = ['meta'].concat(ENTITY_STORES);

  function openDB(customName) {
    var dbName = customName || DB_NAME;
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        return reject(new Error('当前浏览器不支持 IndexedDB'));
      }
      var req = indexedDB.open(dbName, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        ENTITY_STORES.forEach(function (store) {
          if (!db.objectStoreNames.contains(store)) {
            db.createObjectStore(store, { keyPath: 'id' });
          }
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('打开 IndexedDB 失败')); };
    });
  }

  function reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('事务执行失败')); };
      tx.onabort = function () { reject(tx.error || new Error('事务已回滚')); };
    });
  }

  function loadAllState(db) {
    var tx = db.transaction(ALL_STORES, 'readonly');
    var metaReq = tx.objectStore('meta').getAll();
    var storeReqs = {};
    ENTITY_STORES.forEach(function (s) {
      storeReqs[s] = tx.objectStore(s).getAll();
    });

    return txDone(tx).then(function () {
      var metaList = metaReq.result || [];
      var metaMap = {};
      metaList.forEach(function (item) { metaMap[item.key] = item.value; });

      var state = {
        schemaVersion: 1,
        cycleSettings: metaMap.cycleSettings || {
          mode: 'natural_week',
          customStartDate: null
        },
        lastBackupAt: metaMap.lastBackupAt || null
      };
      ENTITY_STORES.forEach(function (s) {
        state[s] = storeReqs[s].result || [];
      });
      return state;
    });
  }

  function putRecord(db, storeName, record) {
    var tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).put(record);
    return txDone(tx);
  }

  function putRecords(db, storeName, records) {
    var tx = db.transaction([storeName], 'readwrite');
    var os = tx.objectStore(storeName);
    records.forEach(function (r) { os.put(r); });
    return txDone(tx);
  }

  function deleteRecord(db, storeName, id) {
    var tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).delete(id);
    return txDone(tx);
  }

  function putMeta(db, key, value) {
    var tx = db.transaction(['meta'], 'readwrite');
    tx.objectStore('meta').put({ key: key, value: value });
    return txDone(tx);
  }

  function clearAllData(db) {
    var tx = db.transaction(ALL_STORES, 'readwrite');
    ALL_STORES.forEach(function (s) {
      tx.objectStore(s).clear();
    });
    return txDone(tx);
  }

  /**
   * Atomically import validated JSON backup payload in a single readwrite transaction.
   * mode: 'overwrite' | 'merge'. Any failure aborts the transaction cleanly (rollback).
   */
  function importPayloadAtomic(db, payload, mode) {
    var Calc = root.FitCalc;
    var check = Calc.validateBackupPayload(payload, 1);
    if (!check.valid) {
      return Promise.reject(new Error(check.error));
    }

    if (mode === 'merge') {
      return loadAllState(db).then(function (existing) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(ALL_STORES, 'readwrite');
          tx.oncomplete = function () { resolve(check.counts); };
          tx.onerror = function () { reject(tx.error || new Error('合并导入事务失败，已回滚')); };
          tx.onabort = function () { reject(tx.error || new Error('合并导入已回滚')); };

          try {
            if (payload.cycleSettings) {
              tx.objectStore('meta').put({ key: 'cycleSettings', value: payload.cycleSettings });
            }
            if (typeof payload.lastBackupAt === 'string' && payload.lastBackupAt &&
                (!existing.lastBackupAt || payload.lastBackupAt > existing.lastBackupAt)) {
              tx.objectStore('meta').put({ key: 'lastBackupAt', value: payload.lastBackupAt });
            }
            ENTITY_STORES.forEach(function (storeName) {
              var incoming = Array.isArray(payload[storeName]) ? payload[storeName] : [];
              var existList = existing[storeName] || [];
              var merged = Calc.mergeTableById(existList, incoming, storeName);
              var os = tx.objectStore(storeName);
              if (storeName === 'bodyLogs' || storeName === 'dietCompletions' || storeName === 'profileSnapshots' || storeName === 'waterLogs') {
                os.clear();
              }
              merged.forEach(function (rec) { os.put(rec); });
            });
          } catch (err) {
            try { tx.abort(); } catch (_) {}
            reject(err);
          }
        });
      });
    }

    // Overwrite mode: clear + put all inside one atomic transaction
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(ALL_STORES, 'readwrite');
      tx.oncomplete = function () { resolve(check.counts); };
      tx.onerror = function () { reject(tx.error || new Error('覆盖导入事务失败，已回滚')); };
      tx.onabort = function () { reject(tx.error || new Error('覆盖导入已回滚')); };

      try {
        ALL_STORES.forEach(function (s) { tx.objectStore(s).clear(); });
        if (payload.cycleSettings) {
          tx.objectStore('meta').put({ key: 'cycleSettings', value: payload.cycleSettings });
        }
        if (typeof payload.lastBackupAt === 'string' && payload.lastBackupAt) {
          tx.objectStore('meta').put({ key: 'lastBackupAt', value: payload.lastBackupAt });
        }
        ENTITY_STORES.forEach(function (storeName) {
          var list = Array.isArray(payload[storeName]) ? payload[storeName] : [];
          var os = tx.objectStore(storeName);
          list.forEach(function (rec) { os.put(rec); });
        });
      } catch (err) {
        try { tx.abort(); } catch (_) {}
        reject(err);
      }
    });
  }

  function requestPersistence() {
    if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persist !== 'function') {
      return Promise.resolve('unsupported');
    }
    return navigator.storage.persisted()
      .then(function (already) {
        if (already) return 'granted';
        return navigator.storage.persist().then(function (ok) { return ok ? 'granted' : 'denied'; });
      })
      .catch(function () { return 'unsupported'; });
  }

  root.FitDB = {
    DB_NAME: DB_NAME,
    ENTITY_STORES: ENTITY_STORES,
    openDB: openDB,
    reqToPromise: reqToPromise,
    loadAllState: loadAllState,
    putRecord: putRecord,
    putRecords: putRecords,
    deleteRecord: deleteRecord,
    putMeta: putMeta,
    clearAllData: clearAllData,
    importPayloadAtomic: importPayloadAtomic,
    requestPersistence: requestPersistence
  };
})(typeof self !== 'undefined' ? self : this);
