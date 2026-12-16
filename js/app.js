/**
 * FitPulse V1 Offline PWA Controller
 * Powered by IndexedDB (FitDB), expanded libraries (FitCatalog), pure calculation engine (FitCalc),
 * and Service Worker (sw.js) for true offline use.
 */
(function () {
  'use strict';

  var Calc = window.FitCalc;
  var Cat = window.FitCatalog;
  var DB = window.FitDB;
  var Mock = window.FitMockData;
  var Charts = window.FitCharts;
  var Timer = window.FitTimer;
  var Insights = window.FitInsights;

  var APP_VERSION = 'v26';
  var APP_CACHE_NAME = 'fitpulse-v1-shell-26';

  var MEAL_LABELS = {
    breakfast: '早餐',
    lunch: '午餐',
    dinner: '晚餐',
    snack: '加餐'
  };

  var SLEEP_TAGS = ['深睡', '易醒', '多梦', '熬夜', '午休'];

  var dbConn = null;
  var appState = null;
  var appStateIndex = null;
  var swRegistration = null;
  var persistenceStatus = 'checking'; // 'granted' | 'denied' | 'unsupported'

  var ui = {
    tab: 'today',
    todaySubTab: 'overview', // 'overview' | 'capability' | 'alldata'
    todayDate: Calc.formatDateStr(new Date()),
    activeDate: Calc.formatDateStr(new Date()),
    cycleOffset: 0, // 0 = current cycle, -1, -2, ... unlimited history
    recordsSubTab: 'body',
    weightRangeDays: 7, // 7 | 30 | 90
    muscleDays: 7, // 7 | 30
    allDataFilter: 'all', // 'all' | 'workout' | 'body' | 'sleep'
    bodyDetailRange: 30, // 7 | 30 | 90
    progressExercise: null,
    progressMetric: 'maxWeightKg' // 'maxWeightKg' | 'est1RM' | 'volumeKg'
  };

  var mainView = document.getElementById('mainView');
  var activeDateLabel = document.getElementById('activeDateLabel');
  var dateNavBar = document.getElementById('dateNavBar');
  var weekStrip = document.getElementById('weekStrip');
  var tabDockWrap = document.getElementById('tabDockWrap');
  var mainTabBar = document.getElementById('mainTabBar');
  var fabQuickAdd = document.getElementById('btnFabQuickAdd');
  var restTimerPill = document.getElementById('restTimerPill');
  var restTimerPillText = document.getElementById('restTimerPillText');
  var sheet = document.getElementById('appSheet');
  var sheetTitle = document.getElementById('sheetTitle');
  var sheetBody = document.getElementById('sheetBody');
  var toastEl = document.getElementById('toast');
  var toastMsgEl = document.getElementById('toastMsg');
  var toastActionBtn = document.getElementById('toastActionBtn');
  var toastCloseBtn = document.getElementById('toastCloseBtn');
  var toastTimer = null;
  var toastActionHandler = null;
  var sheetCleanupFn = null;
  var supportsPopover = typeof HTMLElement !== 'undefined' &&
    Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover') &&
    Boolean(toastEl && typeof toastEl.showPopover === 'function');

  function uuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastTimer = null;
    toastActionHandler = null;
    if (supportsPopover) {
      try {
        if (toastEl.matches(':popover-open')) toastEl.hidePopover();
      } catch (_) {}
    } else if (toastEl) {
      toastEl.classList.remove('show');
    }
  }

  function scheduleToastDismiss(delayMs) {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl && document.activeElement && toastEl.contains(document.activeElement)) {
        return;
      }
      hideToast();
    }, delayMs);
  }

  function showToast(msg, opts) {
    var options = opts || {};
    var hasAction = Boolean(options.actionLabel && typeof options.onAction === 'function');
    var duration = options.duration || (hasAction ? 4600 : 2500);

    if (toastMsgEl) {
      toastMsgEl.textContent = msg;
    } else if (toastEl) {
      toastEl.textContent = msg;
    }

    toastActionHandler = hasAction ? options.onAction : null;
    if (toastActionBtn) {
      if (hasAction) {
        toastActionBtn.textContent = options.actionLabel;
        toastActionBtn.hidden = false;
      } else {
        toastActionBtn.hidden = true;
      }
    }

    if (supportsPopover) {
      try {
        // Re-promote to top of the Top Layer so toast always renders above open <dialog> modals
        if (toastEl.matches(':popover-open')) toastEl.hidePopover();
        toastEl.showPopover();
      } catch (_) {
        toastEl.classList.add('show');
      }
    } else if (toastEl) {
      toastEl.classList.add('show');
    }

    if (typeof document.ariaNotify === 'function') {
      try {
        document.ariaNotify(hasAction ? (msg + '，可执行操作') : msg);
      } catch (_) {}
    }

    scheduleToastDismiss(duration);
  }

  if (toastActionBtn) {
    toastActionBtn.addEventListener('click', function () {
      var fn = toastActionHandler;
      hideToast();
      if (typeof fn === 'function') fn();
    });
  }
  if (toastCloseBtn) {
    toastCloseBtn.addEventListener('click', hideToast);
  }
  if (toastEl) {
    toastEl.addEventListener('focusout', function () {
      setTimeout(function () {
        if (!toastEl.contains(document.activeElement)) {
          scheduleToastDismiss(1600);
        }
      }, 0);
    });
  }

  var ICONS = {
    sun: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    scale: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 9a4 4 0 0 1 8 0"/><path d="M12 9l1.5-2"/></svg>',
    bed: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  };

  function bindPillGroups(scopeEl) {
    if (!scopeEl) return;
    scopeEl.querySelectorAll('[data-pill-target]').forEach(function (group) {
      var targetId = group.getAttribute('data-pill-target');
      var hidden = scopeEl.querySelector('#' + targetId) || document.getElementById(targetId);
      group.querySelectorAll('button[data-pval]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          group.querySelectorAll('button[data-pval]').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          if (hidden) {
            hidden.value = btn.getAttribute('data-pval');
            hidden.dispatchEvent(new Event('change'));
          }
        });
      });
    });
  }

  function setPillValue(scopeEl, targetId, val) {
    var root = scopeEl || document;
    var hidden = root.querySelector('#' + targetId) || document.getElementById(targetId);
    if (hidden) hidden.value = String(val);
    var group = root.querySelector('[data-pill-target="' + targetId + '"]');
    if (group) {
      group.querySelectorAll('button[data-pval]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-pval') === String(val));
      });
    }
  }

  function openSheet(title, htmlContent, onBind) {
    if (typeof sheetCleanupFn === 'function') {
      try { sheetCleanupFn(); } catch (_) {}
      sheetCleanupFn = null;
    }
    sheet.classList.remove('closing');
    sheetTitle.textContent = title;
    sheetBody.innerHTML = htmlContent;
    if (typeof sheet.showModal === 'function') {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute('open', '');
    }
    bindPillGroups(sheetBody);
    if (typeof onBind === 'function') {
      var maybeCleanup = onBind(sheetBody);
      if (typeof maybeCleanup === 'function') sheetCleanupFn = maybeCleanup;
    }
  }

  function openConfirmSheet(opts) {
    var title = opts.title || '请确认';
    var message = opts.message || '';
    var confirmLabel = opts.confirmLabel || '确认';
    var cancelLabel = opts.cancelLabel || '取消';
    var btnClass = opts.danger ? 'btn btn-danger' : 'btn btn-primary';
    var html = '' +
      '<div class="alert-box ' + (opts.danger ? 'alert-rose' : 'alert-amber') + '">' + escapeHtml(message) + '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn btn-secondary" style="flex:1" id="btnConfirmCancel" autofocus>' + escapeHtml(cancelLabel) + '</button>' +
        '<button type="button" class="' + btnClass + '" style="flex:1" id="btnConfirmOk">' + escapeHtml(confirmLabel) + '</button>' +
      '</div>';

    openSheet(title, html, function (root) {
      var cancelBtn = root.querySelector('#btnConfirmCancel');
      var okBtn = root.querySelector('#btnConfirmOk');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', closeSheet);
      }
      if (okBtn) {
        okBtn.addEventListener('click', function () {
          closeSheet();
          if (typeof opts.onConfirm === 'function') {
            setTimeout(opts.onConfirm, 170);
          }
        });
      }
    });
  }

  function deleteRecordWithUndo(storeName, record, deletedMsg, shouldCloseSheet) {
    if (!record || !record.id) return Promise.resolve();
    var snapshot = JSON.parse(JSON.stringify(record));
    return DB.deleteRecord(dbConn, storeName, record.id)
      .then(function () {
        if (shouldCloseSheet) closeSheet();
        return reloadFromDB();
      })
      .then(function () {
        showToast(deletedMsg, {
          actionLabel: '撤销',
          duration: 4600,
          onAction: function () {
            DB.putRecord(dbConn, storeName, snapshot)
              .then(reloadFromDB)
              .then(function () { showToast('已撤销删除'); });
          }
        });
      });
  }

  var pendingSwReload = false;
  var sheetCloseTimer = null;

  function closeSheet() {
    if (typeof sheetCleanupFn === 'function') {
      try { sheetCleanupFn(); } catch (_) {}
      sheetCleanupFn = null;
    }
    if (!sheet.open && !sheet.hasAttribute('open')) return;
    sheet.classList.add('closing');
    clearTimeout(sheetCloseTimer);
    sheetCloseTimer = setTimeout(function () {
      sheet.classList.remove('closing');
      if (typeof sheet.close === 'function' && sheet.open) {
        sheet.close();
      } else {
        sheet.removeAttribute('open');
      }
      if (pendingSwReload) {
        pendingSwReload = false;
        setTimeout(function () { window.location.reload(); }, 100);
      }
    }, 150);
  }

  function formatShortDate(dateStr) {
    var parts = dateStr.split('-');
    var suffix = dateStr === ui.todayDate ? ' 今日' : '';
    return parts[1] + '/' + parts[2] + suffix;
  }

  function formatDuration(min) {
    if (!min || min <= 0) return '—';
    var h = Math.floor(min / 60);
    var m = min % 60;
    return h + 'h ' + String(m).padStart(2, '0') + 'm';
  }

  function getAllFoods() {
    return Cat.BUILTIN_FOODS.concat(appState.customFoods || []);
  }

  function getAllStrengthExercises() {
    return Cat.BUILTIN_STRENGTH.concat(appState.customExercises || []);
  }

  function getAllCombos() {
    return Cat.PRESET_COMBOS.concat(appState.presetCombos || []);
  }

  function reloadFromDB() {
    return DB.loadAllState(dbConn).then(function (loaded) {
      appState = loaded;
      appStateIndex = Calc.buildStateIndex(appState);
      render();
    });
  }

  // Register Service Worker for offline PWA support + safe auto-update without losing open forms
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    var hadController = Boolean(navigator.serviceWorker.controller);
    var swRefreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || swRefreshing) return;
      var activeEl = document.activeElement;
      var isEditingInput = activeEl && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName);
      var isSheetOpen = Boolean(sheet && (sheet.open || sheet.hasAttribute('open')));
      if (isSheetOpen || isEditingInput) {
        pendingSwReload = true;
        showToast('新版本已就绪，关闭弹窗后将自动更新');
        return;
      }
      swRefreshing = true;
      window.location.reload();
    });

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        swRegistration = reg;
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') {
            reg.update().catch(function () {});
          }
        });
      }).catch(function () {
        // Ignore registration error in restricted preview contexts
      });
    });
  }

  function checkForAppUpdate() {
    if (!('serviceWorker' in navigator)) {
      return showToast('当前环境不支持离线自动更新（' + APP_VERSION + '）');
    }
    var regPromise = swRegistration ? Promise.resolve(swRegistration) : navigator.serviceWorker.getRegistration();
    regPromise.then(function (reg) {
      if (!reg) {
        showToast('当前版本 ' + APP_VERSION + '（离线缓存未启用）');
        return;
      }
      swRegistration = reg;
      return reg.update().then(function () {
        if (reg.installing || reg.waiting) {
          showToast('发现新版本，正在后台更新…');
        } else {
          showToast('当前已是最新版本（' + APP_VERSION + '）');
        }
      });
    }).catch(function () {
      showToast('检查更新失败，请确认网络连接');
    });
  }

  // =========================================================================
  // ONBOARDING (when IndexedDB has no profile yet)
  // =========================================================================
  function renderOnboarding() {
    var topLvBtn = document.getElementById('btnTopLevel');
    if (topLvBtn) topLvBtn.style.display = 'none';
    if (Timer) Timer.stop();
    if (restTimerPill) restTimerPill.hidden = true;
    dateNavBar.style.display = 'none';
    if (weekStrip) weekStrip.style.display = 'none';
    if (tabDockWrap) tabDockWrap.style.display = 'none';
    if (fabQuickAdd) fabQuickAdd.style.display = 'none';
    mainTabBar.style.display = 'none';

    mainView.innerHTML = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">欢迎使用 FitPulse</h2>' +
            '<div class="card-subtitle">数据仅保存在本机，支持离线记录与备份恢复</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>性别</label>' +
            '<input type="hidden" id="obGender" value="male" />' +
            '<div class="pill-group" data-pill-target="obGender">' +
              '<button type="button" class="active" data-pval="male">男</button>' +
              '<button type="button" data-pval="female">女</button>' +
            '</div>' +
          '</div>' +
          '<div class="form-field"><label>年龄</label><input class="input num" id="obAge" type="number" min="12" max="100" value="26" /></div>' +
          '<div class="form-field"><label>身高 (cm)</label><input class="input num" id="obHeight" type="number" min="100" max="240" value="175" /></div>' +
          '<div class="form-field"><label>初始体重 (kg)</label><input class="input num" id="obWeight" type="number" step="0.1" min="25" max="250" value="75.0" /></div>' +
          '<div class="form-field full"><label>日常活动量</label>' +
            '<select class="input" id="obActivity">' +
              Calc.ACTIVITY_LEVELS.map(function (a) {
                return '<option value="' + a.value + '"' + (a.value === 1.3 ? ' selected' : '') + '>' + a.value + ' · ' + a.label + '（' + a.desc + '，不含训练）</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="form-field full"><label>阶段目标</label>' +
            '<input type="hidden" id="obGoal" value="fat_loss" />' +
            '<div class="pill-group" data-pill-target="obGoal">' +
              '<button type="button" class="active" data-pval="fat_loss">减脂 (-400)</button>' +
              '<button type="button" data-pval="muscle_gain">增肌 (+250)</button>' +
              '<button type="button" data-pval="maintain">维持</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:14px" id="btnStartFresh">开始记录</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">已有备份或先体验？</h3></div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnObImport">导入备份</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnObLoadSample">载入示例体验</button>' +
        '</div>' +
      '</section>';

    bindPillGroups(mainView);

    document.getElementById('btnStartFresh').addEventListener('click', function () {
      var age = Number(document.getElementById('obAge').value);
      var heightCm = Number(document.getElementById('obHeight').value);
      var initialWeightKg = Number(document.getElementById('obWeight').value);
      var activityFactor = Number(document.getElementById('obActivity').value);
      var bounds = Calc.validateProfileInputs({
        age: age,
        heightCm: heightCm,
        initialWeightKg: initialWeightKg,
        activityFactor: activityFactor
      });
      if (!bounds.valid) {
        return showToast(bounds.message);
      }
      var ts = nowIso();
      var profile = {
        id: uuid(),
        effectiveDate: ui.todayDate,
        gender: document.getElementById('obGender').value,
        age: Math.round(age),
        heightCm: heightCm,
        initialWeightKg: initialWeightKg,
        activityFactor: Number(document.getElementById('obActivity').value) || 1.3,
        goalMode: document.getElementById('obGoal').value,
        customKcalDelta: null,
        customProteinG: null,
        customFatG: null,
        createdAt: ts,
        updatedAt: ts
      };
      DB.putRecord(dbConn, 'profileSnapshots', profile)
        .then(function () {
          return DB.putMeta(dbConn, 'cycleSettings', { mode: 'natural_week', customStartDate: ui.todayDate });
        })
        .then(reloadFromDB)
        .then(function () { showToast('个人档案已创建，开始记录吧！'); });
    });

    document.getElementById('btnObImport').addEventListener('click', openImportSheet);

    document.getElementById('btnObLoadSample').addEventListener('click', function () {
      var sample = Mock.createSampleState(ui.todayDate);
      DB.importPayloadAtomic(dbConn, sample, 'overwrite')
        .then(reloadFromDB)
        .then(function () { showToast('已载入 14 天示例数据'); });
    });
  }

  function toggleDietComplete(dateStr) {
    var existing = appState.dietCompletions.find(function (c) { return c.date === dateStr; });
    var willComplete = !(existing && existing.isComplete);
    var hasMeals = appState.dietLogs.some(function (x) { return x.date === dateStr; });
    if (willComplete && !hasMeals) {
      showToast('当日尚无饮食记录，请先记录至少一项饮食后再标记完成');
      return;
    }
    var ts = nowIso();
    var rec = existing
      ? Object.assign({}, existing, { isComplete: willComplete, updatedAt: ts })
      : { id: uuid(), date: dateStr, isComplete: true, createdAt: ts, updatedAt: ts };
    DB.putRecord(dbConn, 'dietCompletions', rec)
      .then(reloadFromDB)
      .then(function () {
        showToast(willComplete ? '已标记当日饮食完成，将计入正式周报' : '已取消完成标记，恢复为暂估状态');
      });
  }

  // =========================================================================
  // STYLE A HELPERS: 7-DAY WEEK STRIP, QUICK-ADD SHEET & BENTO MICRO-CHARTS
  // =========================================================================
  var WEEKDAY_NAMES = ['一', '二', '三', '四', '五', '六', '日'];

  function renderWeekStrip() {
    if (!weekStrip || !appState) return;
    if (ui.tab === 'cycle') {
      weekStrip.style.display = 'none';
      return;
    }
    weekStrip.style.display = 'grid';
    var range = Calc.getCycleRange(ui.activeDate, 'natural_week', ui.activeDate);
    var loggedDates = (appStateIndex && appStateIndex.loggedDates) || Calc.buildStateIndex(appState).loggedDates;

    var html = '';
    for (var i = 0; i < 7; i++) {
      var dStr = Calc.addDays(range.startDate, i);
      var dayNum = Number(dStr.slice(8));
      var cls = 'week-day-btn';
      if (dStr === ui.activeDate) cls += ' active';
      if (dStr === ui.todayDate) cls += ' is-today';
      if (loggedDates[dStr]) cls += ' has-log';
      html += '<button type="button" class="' + cls + '" data-week-date="' + dStr + '" aria-label="' + dStr + '">' +
        '<span class="wd-name">' + WEEKDAY_NAMES[i] + '</span>' +
        '<span class="wd-num num">' + dayNum + '</span>' +
        '<span class="wd-dot" aria-hidden="true"></span>' +
      '</button>';
    }
    weekStrip.innerHTML = html;
  }

  function openQuickAddSheet() {
    var html = '' +
      '<div class="quick-sheet-grid">' +
        '<button type="button" class="quick-sheet-btn" data-qact="diet">' +
          '<span class="quick-icon" style="background:var(--accent-teal-soft);color:var(--accent-teal)">' + ICONS.plus + '</span>' +
          '<div><div class="quick-sheet-title">记饮食</div><div class="quick-sheet-sub">搜索食物 / 套餐</div></div>' +
        '</button>' +
        '<button type="button" class="quick-sheet-btn" data-qact="workout">' +
          '<span class="quick-icon" style="background:var(--accent-amber-soft);color:var(--accent-amber)">' + ICONS.bolt + '</span>' +
          '<div><div class="quick-sheet-title">记训练</div><div class="quick-sheet-sub">力量组数 / 有氧</div></div>' +
        '</button>' +
        '<button type="button" class="quick-sheet-btn" data-qact="body">' +
          '<span class="quick-icon" style="background:var(--accent-rose-soft);color:var(--accent-rose)">' + ICONS.scale + '</span>' +
          '<div><div class="quick-sheet-title">记体重</div><div class="quick-sheet-sub">体重 / 体脂 / 围度</div></div>' +
        '</button>' +
        '<button type="button" class="quick-sheet-btn" data-qact="sleep">' +
          '<span class="quick-icon" style="background:var(--accent-indigo-soft);color:var(--accent-indigo)">' + ICONS.bed + '</span>' +
          '<div><div class="quick-sheet-title">记睡眠</div><div class="quick-sheet-sub">跨日作息 / 质量</div></div>' +
        '</button>' +
      '</div>';

    openSheet('快速记录 · ' + formatShortDate(ui.activeDate), html, function (root) {
      root.querySelectorAll('[data-qact]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var act = btn.dataset.qact;
          closeSheet();
          setTimeout(function () {
            if (act === 'diet') {
              openAddFoodSheet(Calc.suggestMealTypeByHour(new Date().getHours()));
            } else if (act === 'workout') {
              openAddWorkoutSheet(null);
            } else if (act === 'body') {
              ui.recordsSubTab = 'body';
              switchTab('records');
            } else if (act === 'sleep') {
              ui.recordsSubTab = 'sleep';
              switchTab('records');
            }
          }, 170);
        });
      });
    });
  }

  function renderWorkoutMiniBarsSvg() {
    return Charts.renderWorkoutMiniBarsSvg(ui.activeDate, appState, appStateIndex);
  }

  function renderWeightSparklineSvg() {
    return Charts.renderWeightSparklineSvg(ui.activeDate, appState.bodyLogs);
  }

  function openRestTimerSheet() {
    if (!Timer) return;
    var st = Timer.getState();
    var html = '' +
      '<div class="rest-timer-stage">' +
        '<div class="rest-timer-big num" id="rtBigDisplay">' + st.formatted + '</div>' +
        '<div class="card-subtitle" id="rtStatusText">' + (st.running ? '计时中 · 切后台也会精准走时' : '点击下方预设一键开始组间休息') + '</div>' +
      '</div>' +
      '<div class="chip-row" style="justify-content:center" id="rtPresets">' +
        '<button type="button" class="chip" data-rt-preset="60">60 秒</button>' +
        '<button type="button" class="chip" data-rt-preset="90">90 秒</button>' +
        '<button type="button" class="chip" data-rt-preset="120">120 秒</button>' +
        '<button type="button" class="chip" data-rt-preset="180">180 秒</button>' +
      '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn btn-secondary" style="flex:1" id="btnRtMinus">-15s</button>' +
        '<button type="button" class="btn btn-primary" style="flex:1.6" id="btnRtToggle">' + (st.running ? '暂停' : '开始计时') + '</button>' +
        '<button type="button" class="btn btn-secondary" style="flex:1" id="btnRtPlus">+15s</button>' +
      '</div>' +
      '<button type="button" class="btn btn-secondary btn-block" id="btnRtStop">重置 / 关闭计时</button>';

    openSheet('组间休息倒计时', html, function (root) {
      var disp = root.querySelector('#rtBigDisplay');
      var stat = root.querySelector('#rtStatusText');
      var toggleBtn = root.querySelector('#btnRtToggle');

      function sync(s) {
        if (disp) disp.textContent = s.formatted;
        if (stat) stat.textContent = s.running ? '计时中 · 切后台也会精准走时' : '已暂停或待开始';
        if (toggleBtn) toggleBtn.textContent = s.running ? '暂停' : '开始计时';
      }

      var unsub = Timer.subscribe(sync);
      root.querySelectorAll('[data-rt-preset]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          Timer.start(Number(btn.dataset.rtPreset));
        });
      });
      root.querySelector('#btnRtMinus').addEventListener('click', function () { Timer.adjust(-15); });
      root.querySelector('#btnRtPlus').addEventListener('click', function () { Timer.adjust(15); });
      toggleBtn.addEventListener('click', function () {
        var cur = Timer.getState();
        if (cur.running) Timer.pause();
        else Timer.resume();
      });
      root.querySelector('#btnRtStop').addEventListener('click', function () {
        Timer.stop();
        closeSheet();
      });
      return unsub;
    });
  }

  // =========================================================================
  // v24 INSIGHTS, LEVELING, HYDRATION & POSITIVE FEEDBACK HELPERS
  // =========================================================================
  function loadAiConfig() {
    try {
      var raw = localStorage.getItem('fitpulse-ai-config');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '' };
  }

  function saveAiConfig(cfg) {
    try {
      localStorage.setItem('fitpulse-ai-config', JSON.stringify(cfg));
    } catch (_) {}
  }

  function clearAiConfig() {
    try {
      localStorage.removeItem('fitpulse-ai-config');
    } catch (_) {}
  }

  function hasValidWeight(b) {
    return Boolean(b && typeof b.weightKg === 'number' && Number.isFinite(b.weightKg) && b.weightKg > 0);
  }

  function formatBodyCircSummary(b) {
    if (!b) return [];
    var circ = [];
    if (b.waistCm) circ.push('腰 ' + b.waistCm);
    if (b.chestCm) circ.push('胸 ' + b.chestCm);
    if (b.hipCm) circ.push('臀 ' + b.hipCm);
    if (b.leftArmCm || b.rightArmCm) circ.push('臂 ' + (b.leftArmCm || '-') + '/' + (b.rightArmCm || '-'));
    else if (b.armCm) circ.push('臂 ' + b.armCm);
    if (b.leftThighCm || b.rightThighCm) circ.push('腿 ' + (b.leftThighCm || '-') + '/' + (b.rightThighCm || '-'));
    else if (b.thighCm) circ.push('腿 ' + b.thighCm);
    return circ;
  }

  function bindButtonActivation(el, handler) {
    if (!el || typeof handler !== 'function') return;
    el.addEventListener('click', handler);
    if (el.tagName && el.tagName.toLowerCase() === 'button') return;
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handler(e);
      } else if (e.key === ' ') {
        e.preventDefault();
      }
    });
    el.addEventListener('keyup', function (e) {
      if (e.key === ' ') {
        e.preventDefault();
        handler(e);
      }
    });
  }

  function captureProgressionSnapshot() {
    if (!Insights || !appState) return null;
    return Insights.computeProgression(ui.todayDate, appState, appStateIndex);
  }

  function openLevelUpSheet(oldLv, newProg) {
    var html = '' +
      '<div style="text-align:center;padding:4px 0 6px">' +
        '<div style="font-size:12px;font-weight:700;color:var(--accent-indigo);letter-spacing:0.5px">LEVEL UP · 成长升级</div>' +
        '<div class="lv-up-badge num">Lv.' + oldLv + ' → Lv.' + newProg.level + '</div>' +
        '<div style="font-size:16px;font-weight:800;margin-top:4px">恭喜晋级「' + escapeHtml(newProg.title) + '」</div>' +
        '<div class="card-subtitle" style="margin-top:6px">累计成长值已达 <strong class="num">' + newProg.totalXp + '</strong>，连续记录 <strong class="num">' + newProg.streakDays + '</strong> 天。每一次记录都在塑造更好的自己！</div>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnCloseLvUpSheet">继续保持</button>';
    openSheet('等级晋升', html, function (root) {
      root.querySelector('#btnCloseLvUpSheet').addEventListener('click', closeSheet);
    });
  }

  function announcePositiveFeedback(beforeProg, baseMsg, extra) {
    var opts = extra || {};
    var afterProg = captureProgressionSnapshot();
    var parts = [baseMsg];
    if (opts.prInfo && opts.prInfo.isPR) {
      parts.unshift('新纪录 PR！');
    }
    if (beforeProg && afterProg && afterProg.totalXp > beforeProg.totalXp) {
      parts.push('成长值 +' + (afterProg.totalXp - beforeProg.totalXp));
    }
    showToast(parts.join(' · '), opts.toastOpts);
    if (beforeProg && afterProg && afterProg.level > beforeProg.level) {
      setTimeout(function () {
        if (!sheet.open) openLevelUpSheet(beforeProg.level, afterProg);
      }, 420);
    }
  }

  var waterOpQueue = Promise.resolve();

  function adjustWaterMl(deltaMl) {
    var targetDate = ui.activeDate;
    waterOpQueue = waterOpQueue.then(function () {
      var beforeProg = captureProgressionSnapshot();
      var existing = (appState.waterLogs || []).find(function (w) { return w.date === targetDate; }) || null;
      var prevMl = existing ? (Number(existing.ml) || 0) : 0;
      var nextMl = Math.max(0, Math.min(8000, prevMl + deltaMl));
      var appliedDelta = nextMl - prevMl;
      if (appliedDelta === 0) return;

      var ts = nowIso();
      var rec = {
        id: existing ? existing.id : ('water-' + targetDate),
        date: targetDate,
        ml: nextMl,
        createdAt: existing ? existing.createdAt : ts,
        updatedAt: ts
      };
      return DB.putRecord(dbConn, 'waterLogs', rec)
        .then(reloadFromDB)
        .then(function () {
          var label = appliedDelta > 0 ? ('已喝水 +' + appliedDelta + ' ml（当日 ' + nextMl + ' ml）') : ('已调整饮水 ' + appliedDelta + ' ml');
          announcePositiveFeedback(beforeProg, label, {
            toastOpts: {
              actionLabel: '撤销',
              onAction: function () {
                waterOpQueue = waterOpQueue.then(function () {
                  var curRec = (appState.waterLogs || []).find(function (w) { return w.date === targetDate; }) || rec;
                  var curMl = curRec ? (Number(curRec.ml) || 0) : nextMl;
                  var restoredMl = Math.max(0, Math.min(8000, curMl - appliedDelta));
                  var restoreP = restoredMl > 0
                    ? DB.putRecord(dbConn, 'waterLogs', Object.assign({}, curRec, { ml: restoredMl, updatedAt: nowIso() }))
                    : DB.deleteRecord(dbConn, 'waterLogs', curRec.id);
                  return restoreP.then(reloadFromDB).then(function () { showToast('已撤销饮水变动'); });
                }).catch(function () {});
              }
            }
          });
        });
    }).catch(function () {});
    return waterOpQueue;
  }

  function renderAiInsightCardHtml(insight) {
    return '' +
      '<div class="ai-insight-box">' +
        '<div class="ai-tag-row">' +
          '<span class="ai-tag">✦ AI 洞察</span>' +
          '<button type="button" class="ai-link-btn" data-open-ai-probe="' + escapeHtml(insight.scope) + '">深度探查 ›</button>' +
        '</div>' +
        '<p class="ai-headline">' + escapeHtml(insight.headline) + '</p>' +
        '<p class="ai-detail">' + escapeHtml(insight.detail) + '</p>' +
      '</div>';
  }

  function openAiProbeSheet(scope) {
    var sc = scope || 'overview';
    var local = Insights.generateInsights(sc, ui.activeDate, appState, appStateIndex);
    var cfg = loadAiConfig();

    var html = '' +
      '<div class="ai-insight-box">' +
        '<div class="ai-tag-row"><span class="ai-tag">✦ 本地实时诊断</span><span class="ai-mode-pill">0延迟 · 离线可用</span></div>' +
        '<p class="ai-headline">' + escapeHtml(local.headline) + '</p>' +
        '<p class="ai-detail">' + escapeHtml(local.detail) + '</p>' +
        '<div style="margin-top:10px;border-top:1px solid var(--border-subtle);padding-top:8px;display:flex;flex-direction:column;gap:5px">' +
          local.bullets.map(function (b) { return '<div style="font-size:12px;color:var(--text-secondary)">• ' + escapeHtml(b) + '</div>'; }).join('') +
        '</div>' +
      '</div>' +
      '<div class="form-field">' +
        '<label for="aiPromptInput">可选 · 外部 AI 深度探查</label>' +
        '<div class="card-subtitle" style="margin-bottom:4px">发起探查时，你的提问与近 7 天体重/BMI/饮食/训练/睡眠摘要会发送到下方配置的外部 AI 接口；API Key 仅存于本机浏览器，不写入导出备份。</div>' +
        '<input class="input" id="aiPromptInput" placeholder="想问教练的问题（选填，如：今晚怎么补齐蛋白？）" />' +
      '</div>' +
      '<div class="chip-row" id="aiQuickPrompts">' +
        '<button type="button" class="chip" data-aiq="今晚怎么吃能补齐蛋白质且不超热量？">今晚怎么补蛋白？</button>' +
        '<button type="button" class="chip" data-aiq="结合近 7 天训练与肌群分布，下次练什么？">下次练什么部位？</button>' +
        '<button type="button" class="chip" data-aiq="结合近期体重与睡眠，给出一条减脂调整建议。">近期趋势复盘</button>' +
      '</div>' +
      '<details class="weekly-circ-box">' +
        '<summary><span>AI 接口配置（DeepSeek / OpenAI 兼容）</span><span class="badge ' + (cfg.apiKey ? 'badge-teal' : 'badge-muted') + '" id="aiCfgStatusBadge">' + (cfg.apiKey ? '已配置' : '未配置') + '</span></summary>' +
        '<div class="weekly-circ-inner" style="display:flex;flex-direction:column;gap:8px">' +
          '<div class="form-field"><label for="aiBaseUrl">接口地址 (Base URL，仅支持 http/https)</label><input class="input" id="aiBaseUrl" value="' + escapeHtml(cfg.baseUrl || 'https://api.deepseek.com/v1') + '" placeholder="https://api.deepseek.com/v1" /></div>' +
          '<div class="form-field"><label for="aiModel">模型名称</label><input class="input" id="aiModel" value="' + escapeHtml(cfg.model || 'deepseek-chat') + '" placeholder="deepseek-chat" /></div>' +
          '<div class="form-field"><label for="aiApiKey">API Key（仅存本机浏览器，不写入备份）</label><input class="input" id="aiApiKey" type="password" value="' + escapeHtml(cfg.apiKey || '') + '" placeholder="sk-..." /></div>' +
          '<div class="row-gap">' +
            '<button type="button" class="btn btn-secondary btn-sm" style="flex:1" id="btnSaveAiCfg">保存接口配置</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnClearAiCfg">清除 API Key</button>' +
          '</div>' +
        '</div>' +
      '</details>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnRunAiProbe">✦ 发起深度探查</button>' +
      '<div id="aiProbeResult"></div>';

    openSheet('✦ AI 深度探查', html, function (root) {
      var promptEl = root.querySelector('#aiPromptInput');
      var resEl = root.querySelector('#aiProbeResult');
      var runBtn = root.querySelector('#btnRunAiProbe');
      var statusBadge = root.querySelector('#aiCfgStatusBadge');

      root.querySelectorAll('#aiQuickPrompts button').forEach(function (ch) {
        ch.addEventListener('click', function () { promptEl.value = ch.dataset.aiq; });
      });

      function readCfg() {
        return {
          baseUrl: (root.querySelector('#aiBaseUrl').value || '').trim() || 'https://api.deepseek.com/v1',
          model: (root.querySelector('#aiModel').value || '').trim() || 'deepseek-chat',
          apiKey: (root.querySelector('#aiApiKey').value || '').trim()
        };
      }

      function syncCfgBadge(hasKey) {
        if (!statusBadge) return;
        statusBadge.textContent = hasKey ? '已配置' : '未配置';
        statusBadge.className = 'badge ' + (hasKey ? 'badge-teal' : 'badge-muted');
      }

      root.querySelector('#btnSaveAiCfg').addEventListener('click', function () {
        var nextCfg = readCfg();
        var urlCheck = Insights.validateAiBaseUrl(nextCfg.baseUrl);
        if (!urlCheck.valid) {
          showToast(urlCheck.error);
          return;
        }
        nextCfg.baseUrl = urlCheck.normalized;
        saveAiConfig(nextCfg);
        syncCfgBadge(Boolean(nextCfg.apiKey));
        showToast('AI 接口配置已保存在本机');
        render();
      });

      root.querySelector('#btnClearAiCfg').addEventListener('click', function () {
        clearAiConfig();
        var keyEl = root.querySelector('#aiApiKey');
        if (keyEl) keyEl.value = '';
        syncCfgBadge(false);
        showToast('已清除本机保存的 AI API Key');
        render();
      });

      runBtn.addEventListener('click', function () {
        var curCfg = readCfg();
        if (!curCfg.apiKey) {
          var localSummary = '尚未填入外部 API Key，已基于本地数据为你整理重点：\n' +
            local.bullets.map(function (b, i) { return (i + 1) + '. ' + b; }).join('\n') +
            '\n\n提示：展开上方「AI 接口配置」填入 DeepSeek / OpenAI Key 后即可实时调用大模型深度问答。';
          resEl.innerHTML = '<div class="ai-reply-box">' + escapeHtml(localSummary) + '</div>';
          return;
        }
        var urlCheck = Insights.validateAiBaseUrl(curCfg.baseUrl);
        if (!urlCheck.valid) {
          resEl.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(urlCheck.error) + '</div>';
          return;
        }
        curCfg.baseUrl = urlCheck.normalized;
        saveAiConfig(curCfg);
        syncCfgBadge(true);
        runBtn.disabled = true;
        runBtn.textContent = '正在探查分析中...';
        resEl.innerHTML = '<div class="card-subtitle">正在结合你近 7 天记录生成定制建议...</div>';
        Insights.requestRemoteAiInsight(curCfg, sc, ui.activeDate, appState, appStateIndex, promptEl.value)
          .then(function (txt) {
            runBtn.disabled = false;
            runBtn.textContent = '✦ 发起深度探查';
            resEl.innerHTML = '<div class="ai-reply-box">' + escapeHtml(txt) + '</div>';
          })
          .catch(function (err) {
            runBtn.disabled = false;
            runBtn.textContent = '✦ 发起深度探查';
            resEl.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(err.message || String(err)) + '</div>';
          });
      });
    });
  }

  function openLevelTasksSheet() {
    var prog = Insights.computeProgression(ui.todayDate, appState, appStateIndex);
    var html = '' +
      '<div class="lv-banner">' +
        '<div class="lv-banner-top">' +
          '<div class="lv-big num">Lv.' + prog.level + '</div>' +
          '<span class="lv-title-pill">' + escapeHtml(prog.title) + '</span>' +
        '</div>' +
        '<div class="lv-track-wrap">' +
          '<div class="lv-track-meta num"><span>当前成长值 ' + prog.totalXp + ' · 连续 ' + prog.streakDays + ' 天</span><span>距下级差 ' + prog.xpToNext + '</span></div>' +
          '<div class="lv-track-bg"><div class="lv-track-fill" style="width:' + prog.levelPct + '%"></div></div>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="row-between" style="margin-bottom:8px"><strong style="font-size:13.5px">成就徽章</strong><span class="card-subtitle num">已解锁 ' + prog.badges.filter(function (b) { return b.unlocked; }).length + '/' + prog.badges.length + '</span></div>' +
        '<div class="badge-wall">' +
          prog.badges.map(function (b) {
            return '<div class="badge-tile ' + b.tone + (b.unlocked ? '' : ' locked') + '">' +
              '<div class="badge-medal">' + (b.unlocked ? '★' : '🔒') + '</div>' +
              '<div class="badge-name">' + escapeHtml(b.name) + '</div>' +
              '<div class="badge-desc">' + escapeHtml(b.desc) + '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="row-between" style="margin-bottom:6px"><strong style="font-size:13.5px">每日动力任务</strong><span class="card-subtitle num">今日已获 +' + prog.todayEarnedXp + ' 成长值</span></div>' +
        '<div class="item-list">' +
          prog.dailyTasks.map(function (tk) {
            var xpMeta = (tk.earnedXp > 0 && !tk.done)
              ? ('已获 +' + tk.earnedXp + '/' + tk.xp + ' 成长值')
              : ('+' + tk.xp + ' 成长值');
            return '<div class="item-row">' +
              '<div class="item-main"><div class="item-title">' + escapeHtml(tk.title) + '</div><div class="item-meta num">' + xpMeta + ' · ' + escapeHtml(tk.progressText) + '</div></div>' +
              '<button type="button" class="btn ' + (tk.done ? 'btn-secondary' : 'btn-primary') + ' btn-sm" data-task-go="' + escapeHtml(tk.nav) + '"' + (tk.done ? ' disabled style="opacity:0.65"' : '') + '>' + (tk.done ? '已达成 ✓' : '去完成') + '</button>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="row-between" style="margin-bottom:6px"><strong style="font-size:13.5px">近 7 天习惯挑战</strong></div>' +
        '<div class="item-list">' +
          prog.weeklyTasks.map(function (wt) {
            return '<div class="item-row">' +
              '<div class="item-main"><div class="item-title">' + escapeHtml(wt.title) + '</div><div class="item-meta num">进度 ' + wt.current + '/' + wt.target + '</div></div>' +
              '<span class="badge ' + (wt.done ? 'badge-teal' : 'badge-muted') + '">' + (wt.done ? '已达成 ✓' : '进行中') + '</span>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';

    openSheet('成长等级与动力任务', html, function (root) {
      root.querySelectorAll('[data-task-go]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var nav = btn.dataset.taskGo;
          closeSheet();
          if (nav === 'water') {
            adjustWaterMl(250);
          } else if (nav === 'diet') {
            switchTab('diet');
          } else if (nav === 'workout') {
            switchTab('workout');
          } else if (nav === 'sleep') {
            ui.recordsSubTab = 'sleep';
            switchTab('records');
          } else if (nav === 'body') {
            ui.recordsSubTab = 'body';
            switchTab('records');
          }
        });
      });
    });
  }

  function openMuscleDetailSheet(muscleName) {
    var spanDays = ui.muscleDays || 7;
    var startDate = Calc.addDays(ui.activeDate, -(spanDays - 1));
    var matched = (appState.workoutLogs || []).filter(function (w) {
      return w && w.type === 'strength' && w.muscleGroup === muscleName && w.date >= startDate && w.date <= ui.activeDate;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var totalSets = matched.reduce(function (acc, w) { return acc + ((w.sets || []).length); }, 0);
    var totalVol = Math.round(matched.reduce(function (acc, w) { return acc + Calc.calculateStrengthVolume(w.sets, w.isUnilateral); }, 0));

    var html = '' +
      '<div class="alert-box alert-teal num">近 ' + spanDays + ' 天「' + escapeHtml(muscleName) + '」累计 <strong>' + totalSets + ' 组</strong> · 总容量 <strong>' + totalVol + ' kg</strong>（共 ' + matched.length + ' 项记录）</div>' +
      (matched.length === 0
        ? '<div class="empty-state">近 ' + spanDays + ' 天尚未训练「' + escapeHtml(muscleName) + '」，点击下方按钮去记录</div>'
        : '<div class="item-list">' + matched.slice(0, 10).map(function (w) {
            var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
            return '<div class="item-row item-row-tap" data-jump-mdate="' + escapeHtml(w.date) + '" role="button" tabindex="0">' +
              '<div class="item-main"><div class="item-title">' + escapeHtml(w.name) + '</div><div class="item-meta num">' + escapeHtml(w.date.slice(5).replace('-', '/')) + ' · ' + (w.sets || []).length + ' 组 · 容量 ' + vol + ' kg</div></div>' +
              '<span class="row-chevron">›</span>' +
            '</div>';
          }).join('') + '</div>') +
      '<button type="button" class="btn btn-primary btn-block" id="btnAddMuscleWorkout">+ 去记「' + escapeHtml(muscleName) + '」力量训练</button>';

    openSheet('「' + muscleName + '」训练明细', html, function (root) {
      root.querySelector('#btnAddMuscleWorkout').addEventListener('click', function () {
        openAddWorkoutSheet(null, muscleName);
      });
      root.querySelectorAll('[data-jump-mdate]').forEach(function (row) {
        bindButtonActivation(row, function () {
          ui.activeDate = row.dataset.jumpMdate;
          closeSheet();
          switchTab('workout');
        });
      });
    });
  }

  function openBodyWeightDetailSheet() {
    var sum = Calc.summarizeDay(ui.activeDate, appState, appStateIndex);
    var prof = sum.profile;
    var bmi = Insights.computeBmiStatus(prof.heightCm, sum.effectiveWeightKg);
    var targetW = typeof prof.targetWeightKg === 'number' && prof.targetWeightKg >= 25 ? prof.targetWeightKg : null;
    var wtTrend = Calc.getWeightTrendPoints(appState.bodyLogs, ui.activeDate, ui.bodyDetailRange);
    var recentBodies = (appState.bodyLogs || []).filter(hasValidWeight).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });

    var html = '' +
      '<div class="metric-4grid">' +
        '<div class="metric-tile active"><span>体重 (kg)</span><strong class="num">' + escapeHtml(sum.effectiveWeightKg) + '</strong></div>' +
        '<div class="metric-tile"><span>BMI</span><strong class="num">' + (bmi ? bmi.bmi : '--') + '</strong></div>' +
        '<div class="metric-tile"><span>体脂 (%)</span><strong class="num">' + (sum.bodyLog && sum.bodyLog.bodyFatPct != null ? escapeHtml(sum.bodyLog.bodyFatPct) : '--') + '</strong></div>' +
        '<div class="metric-tile"><span>身高 (cm)</span><strong class="num">' + escapeHtml(prof.heightCm) + '</strong></div>' +
      '</div>' +
      '<div class="row-between">' +
        '<div><div class="card-subtitle">当前' + (targetW ? ' / 目标（可在编辑目标自定义）' : '') + '</div><div style="font-size:24px;font-weight:800" class="num">' + escapeHtml(sum.effectiveWeightKg) + '<small style="font-size:12px;color:var(--text-muted);font-weight:500"> kg' + (targetW ? ' / ' + targetW + ' kg' : '') + '</small></div></div>' +
        '<div class="range-pills" id="bdRangePills">' +
          [7, 30, 90].map(function (d) { return '<button type="button" class="' + (ui.bodyDetailRange === d ? 'active' : '') + '" data-bdr="' + d + '">' + d + '天</button>'; }).join('') +
        '</div>' +
      '</div>' +
      Charts.renderWeightEditorialSvg(wtTrend.points, targetW) +
      (bmi ? '<div>' +
        '<div class="row-between" style="margin-bottom:6px"><strong style="font-size:13px">BMI 水平标尺 · ' + escapeHtml(bmi.levelLabel) + '</strong><span class="card-subtitle num">标准 ' + bmi.healthyMinKg + '~' + bmi.healthyMaxKg + ' kg</span></div>' +
        '<div class="seg-bar-wrap">' +
          '<div class="seg-bar-grid cols-4">' +
            ['c-sky', 'c-teal', 'c-amber', 'c-rose'].map(function (c, i) { return '<span class="seg-cell ' + c + (i === bmi.segIndex ? ' active' : '') + '"></span>'; }).join('') +
          '</div>' +
          '<div class="seg-pointer" style="left:' + bmi.markerPct + '%"></div>' +
          '<div class="seg-labels cols-4">' +
            ['偏瘦', '标准', '偏胖', '肥胖'].map(function (lb, i) { return '<span class="' + (i === bmi.segIndex ? 'active' : '') + '">' + lb + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
      '</div>' : '') +
      '<div>' +
        '<div class="row-between" style="margin-bottom:6px"><strong style="font-size:13px">近期称重记录</strong><span class="card-subtitle">点按跳转修改</span></div>' +
        (recentBodies.length === 0
          ? '<div class="empty-state">暂无体重记录</div>'
          : '<div class="item-list">' + recentBodies.slice(0, 6).map(function (b) {
              return '<div class="item-row item-row-tap" data-bd-jump="' + escapeHtml(b.date) + '" role="button" tabindex="0">' +
                '<div class="item-main"><div class="item-title num">' + escapeHtml(b.weightKg) + ' kg' + (b.bodyFatPct != null ? ' <span class="badge badge-muted">体脂 ' + escapeHtml(b.bodyFatPct) + '%</span>' : '') + '</div></div>' +
                '<span class="card-subtitle num">' + escapeHtml(b.date.slice(5).replace('-', '/')) + ' ›</span>' +
              '</div>';
            }).join('') + '</div>') +
      '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn btn-secondary" style="flex:1" id="btnBdEditTarget">设目标体重</button>' +
        '<button type="button" class="btn btn-primary" style="flex:1.4" id="btnBdGoRecord">+ 记录今日体重</button>' +
      '</div>';

    openSheet('身高体重详情', html, function (root) {
      function jumpToBodyDate(targetDate, toastLabel) {
        if (!targetDate) return;
        ui.activeDate = targetDate;
        ui.recordsSubTab = 'body';
        closeSheet();
        switchTab('records');
        if (toastLabel) showToast(toastLabel);
      }
      root.querySelectorAll('#bdRangePills button').forEach(function (b) {
        b.addEventListener('click', function () {
          ui.bodyDetailRange = Number(b.dataset.bdr) || 30;
          openBodyWeightDetailSheet();
        });
      });
      root.querySelectorAll('[data-chart-date]').forEach(function (hit) {
        bindButtonActivation(hit, function () {
          var d = hit.getAttribute('data-chart-date');
          jumpToBodyDate(d, '已跳转至 ' + d + ' 体重记录');
        });
      });
      root.querySelectorAll('[data-bd-jump]').forEach(function (row) {
        bindButtonActivation(row, function () {
          jumpToBodyDate(row.dataset.bdJump);
        });
      });
      root.querySelector('#btnBdEditTarget').addEventListener('click', function () {
        openProfileSheet();
      });
      root.querySelector('#btnBdGoRecord').addEventListener('click', function () {
        ui.recordsSubTab = 'body';
        closeSheet();
        switchTab('records');
      });
    });
  }

  // =========================================================================
  // TAB 1: TODAY (Editorial 3-View: 今日概览 / 身体能力 / 全部数据)
  // =========================================================================
  function renderTodayTab(cachedProg) {
    var subTabBar = '' +
      '<div class="today-sub-tabs" id="todaySubTabs">' +
        '<button type="button" class="today-sub-btn ' + (ui.todaySubTab === 'overview' ? 'active' : '') + '" data-tsub="overview">今日概览</button>' +
        '<button type="button" class="today-sub-btn ' + (ui.todaySubTab === 'capability' ? 'active' : '') + '" data-tsub="capability">身体能力</button>' +
        '<button type="button" class="today-sub-btn ' + (ui.todaySubTab === 'alldata' ? 'active' : '') + '" data-tsub="alldata">全部数据</button>' +
      '</div>';

    if (ui.todaySubTab === 'capability') {
      return subTabBar + renderTodayCapabilityView();
    }
    if (ui.todaySubTab === 'alldata') {
      return subTabBar + renderTodayAllDataView(cachedProg);
    }

    var insight = Insights.generateInsights('overview', ui.activeDate, appState, appStateIndex);
    var scores = insight.scores;
    var summary = scores.summary;
    var prog = cachedProg || Insights.computeProgression(ui.todayDate, appState, appStateIndex);
    var t = summary.targets;
    var goalInfo = Calc.GOAL_DEFAULTS[summary.profile.goalMode] || Calc.GOAL_DEFAULTS.maintain;

    var ratio = t.targetKcal > 0 ? Math.min(1, summary.intakeKcal / t.targetKcal) : 0;
    var radius = 58;
    var circum = 2 * Math.PI * radius;
    var dashOffset = circum * (1 - ratio);
    var isOver = summary.intakeKcal > t.targetKcal * 1.08;
    var ringColor = isOver ? 'var(--accent-rose)' : 'var(--accent-teal)';
    var remainKcal = t.targetKcal - summary.intakeKcal;

    var netSign = summary.netBalanceKcal > 0 ? '+' : '';
    var netBadgeClass = !summary.isDietComplete
      ? 'badge-amber'
      : (summary.netBalanceKcal <= 0 && summary.profile.goalMode === 'fat_loss') ||
        (summary.netBalanceKcal >= 0 && summary.profile.goalMode === 'muscle_gain')
        ? 'badge-teal'
        : 'badge-rose';

    var proteinPct = t.proteinG > 0 ? Math.min(100, Math.round((summary.proteinG / t.proteinG) * 100)) : 0;
    var carbsPct = t.carbsG > 0 ? Math.min(100, Math.round((summary.carbsG / t.carbsG) * 100)) : 0;
    var fatPct = t.fatG > 0 ? Math.min(100, Math.round((summary.fatG / t.fatG) * 100)) : 0;

    var mainSleepMin = summary.mainSleep
      ? (Calc.calculateSleepDurationMin(summary.mainSleep.bedTime, summary.mainSleep.wakeTime, summary.mainSleep.bedDate, summary.mainSleep.wakeDate) || 0)
      : 0;
    var sleepPct = Math.min(100, Math.round((mainSleepMin / 480) * 100));
    var latestBody = summary.bodyLog || null;
    var bfText = latestBody && latestBody.bodyFatPct != null
      ? '体脂 ' + escapeHtml(latestBody.bodyFatPct) + '%'
      : '';
    var targetW = typeof summary.profile.targetWeightKg === 'number' && summary.profile.targetWeightKg >= 25
      ? summary.profile.targetWeightKg
      : null;

    var icoDiet = '<path d="M2 8h12a1 1 0 0 1 1 1 6 6 0 0 1-14 0 1 1 0 0 1 1-1z" fill="var(--accent-teal)"/>';
    var icoWork = '<path d="M9 1L3 9h5l-1 6 6-8H8l1-6z" fill="var(--accent-emerald)"/>';
    var icoSleep = '<path d="M12.5 9.5A5.5 5.5 0 0 1 5.5 2.5a5.5 5.5 0 1 0 7 7z" fill="var(--accent-indigo)"/>';

    return subTabBar +
      '<section class="prog-strip" id="btnTodayProgStrip" role="button" tabindex="0">' +
        '<div class="prog-left">' +
          '<span class="prog-badge num">Lv.' + prog.level + '</span>' +
          '<div class="prog-info">' +
            '<div class="prog-top-line"><span>' + escapeHtml(prog.title) + '</span><span class="prog-sub-meta num">连续 ' + prog.streakDays + ' 天 · 距下级差 ' + prog.xpToNext + '</span></div>' +
            '<div class="prog-track"><div class="prog-fill" style="width:' + prog.levelPct + '%"></div></div>' +
          '</div>' +
        '</div>' +
        '<span class="prog-cta num">' + prog.dailyDoneCount + '/' + prog.dailyTasks.length + ' 任务 ›</span>' +
      '</section>' +

      '<section class="card hero-card-a">' +
        '<div class="hero-top-row">' +
          '<span class="badge badge-muted">' + escapeHtml(goalInfo.label) + ' · ' + escapeHtml(summary.effectiveWeightKg) + ' kg</span>' +
          '<button type="button" class="toggle-btn ' + (summary.isDietComplete ? 'active' : '') + '" id="btnToggleComplete">' +
            '<span class="toggle-dot">' + (summary.isDietComplete ? '✓' : '') + '</span>' +
            '<span>' + (summary.isDietComplete ? '已打卡' : '记完打卡') + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="hero-stage-a">' +
          '<div class="hero-side-stat">' +
            '<span class="hero-side-label">已摄入</span>' +
            '<span class="hero-side-val num">' + summary.intakeKcal + '</span>' +
            '<span class="hero-side-unit">kcal</span>' +
          '</div>' +
          '<div class="ring-wrap-a">' +
            '<svg viewBox="0 0 142 142" aria-hidden="true">' +
              '<circle cx="71" cy="71" r="' + radius + '" fill="none" stroke="var(--track-bg)" stroke-width="11" />' +
              '<circle cx="71" cy="71" r="' + radius + '" fill="none" stroke="' + ringColor + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + circum.toFixed(1) + '" stroke-dashoffset="' + dashOffset.toFixed(1) + '" />' +
            '</svg>' +
            '<div class="ring-center-a">' +
              '<span class="ring-value-a num" style="' + (remainKcal < 0 ? 'color:var(--accent-rose)' : '') + '">' + Math.abs(remainKcal) + '</span>' +
              '<span class="ring-label-a">' + (remainKcal >= 0 ? '剩余热量 kcal' : '超出目标 kcal') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="hero-side-stat">' +
            '<span class="hero-side-label">运动消耗</span>' +
            '<span class="hero-side-val num">' + summary.netExerciseKcal + '</span>' +
            '<span class="hero-side-unit">kcal</span>' +
          '</div>' +
        '</div>' +
        '<div class="hero-tdee-note num">' +
          '<span>目标 <strong>' + t.targetKcal + '</strong></span>' +
          '<span>总消耗 <strong>' + t.tdee + '</strong>（' + t.bmr + '+' + t.neatKcal + '+' + summary.netExerciseKcal + '）</span>' +
          '<span class="badge ' + netBadgeClass + '">' + (summary.isDietComplete ? '净 ' + netSign + summary.netBalanceKcal : '暂估 ' + netSign + summary.netBalanceKcal) + '</span>' +
        '</div>' +
        '<div class="hero-macro-row">' +
          '<div class="hero-macro-col">' +
            '<div class="hero-macro-top"><span class="hero-macro-name">蛋白质</span><span class="hero-macro-num num">' + summary.proteinG + '/' + t.proteinG + 'g</span></div>' +
            '<div class="hero-macro-track"><div class="hero-macro-fill" style="width:' + proteinPct + '%;background:var(--accent-teal)"></div><div class="progress-tick" style="left:90%" title="90% 达标线"></div></div>' +
          '</div>' +
          '<div class="hero-macro-col">' +
            '<div class="hero-macro-top"><span class="hero-macro-name">碳水</span><span class="hero-macro-num num">' + summary.carbsG + '/' + t.carbsG + 'g</span></div>' +
            '<div class="hero-macro-track"><div class="hero-macro-fill" style="width:' + carbsPct + '%;background:var(--accent-sky)"></div></div>' +
          '</div>' +
          '<div class="hero-macro-col">' +
            '<div class="hero-macro-top"><span class="hero-macro-name">脂肪</span><span class="hero-macro-num num">' + summary.fatG + '/' + t.fatG + 'g</span></div>' +
            '<div class="hero-macro-track"><div class="hero-macro-fill" style="width:' + fatPct + '%;background:var(--accent-amber)"></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="tri-rings">' +
          '<button type="button" class="ring-col" data-ring-nav="diet">' +
            Charts.renderMiniGaugeSvg(scores.diet.score, 'var(--accent-teal)', icoDiet) +
            '<span class="ring-label">饮食 <small>›</small></span>' +
          '</button>' +
          '<button type="button" class="ring-col" data-ring-nav="workout">' +
            Charts.renderMiniGaugeSvg(scores.workout.score, 'var(--accent-emerald)', icoWork) +
            '<span class="ring-label">训练 <small>›</small></span>' +
          '</button>' +
          '<button type="button" class="ring-col" data-ring-nav="sleep">' +
            Charts.renderMiniGaugeSvg(scores.sleep.score, 'var(--accent-indigo)', icoSleep) +
            '<span class="ring-label">睡眠 <small>›</small></span>' +
          '</button>' +
        '</div>' +
        renderAiInsightCardHtml(insight) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h2 class="card-title">每日饮水</h2><span class="card-subtitle num">达成 ' + scores.water.pct + '%</span></div>' +
        '<div class="water-band-body">' +
          '<div>' +
            '<div class="water-big num">' + scores.water.ml + '<small>/ ' + scores.water.targetMl + ' ml</small></div>' +
            '<div class="water-actions">' +
              '<button type="button" class="water-btn add" data-water-delta="250">+ 250ml</button>' +
              '<button type="button" class="water-btn add" data-water-delta="500">+ 500ml</button>' +
              '<button type="button" class="water-btn" data-water-delta="-250">− 250</button>' +
            '</div>' +
          '</div>' +
          Charts.renderWaterBottleSvg(scores.water.pct) +
        '</div>' +
      '</section>' +

      '<section class="bento-grid-2">' +
        '<button type="button" class="bento-tile" data-bento-nav="workout">' +
          '<div class="bento-tile-head"><span class="bento-tile-title">今日训练</span><span class="row-chevron">›</span></div>' +
          '<div>' +
            '<div class="bento-tile-big num">' + summary.netExerciseKcal + '<small>kcal</small></div>' +
            '<div class="bento-tile-sub num">' + summary.workoutCount + ' 项 · 容量 ' + summary.strengthVolumeKg + ' kg</div>' +
          '</div>' +
          renderWorkoutMiniBarsSvg() +
        '</button>' +
        '<button type="button" class="bento-tile" data-bento-nav="sleep">' +
          '<div class="bento-tile-head"><span class="bento-tile-title">昨晚睡眠</span><span class="row-chevron">›</span></div>' +
          '<div>' +
            '<div class="bento-tile-big num">' + formatDuration(mainSleepMin) + '</div>' +
            '<div class="bento-tile-sub">' + (summary.mainSleep ? escapeHtml(summary.mainSleep.bedTime) + ' → ' + escapeHtml(summary.mainSleep.wakeTime) + ' · ' + escapeHtml(summary.mainSleep.quality) + '分' : '点击记录睡眠') + '</div>' +
          '</div>' +
          '<div class="sleep-progress-wrap">' +
            '<div class="sleep-progress-track"><div class="sleep-progress-fill" style="width:' + sleepPct + '%"></div></div>' +
          '</div>' +
        '</button>' +
      '</section>' +

      '<section class="bento-weight-card" id="btnOpenBodyDetail" role="button" tabindex="0">' +
        '<div class="bento-tile-head">' +
          '<div>' +
            '<span class="bento-tile-title">体重趋势' + (targetW ? ' · 目标 ' + targetW + ' kg' : '') + '</span>' +
            '<div class="bento-tile-big num" style="margin-top:2px">' + escapeHtml(summary.effectiveWeightKg) + '<small>kg</small>' + (bfText ? ' <span class="badge badge-teal" style="vertical-align:middle">' + bfText + '</span>' : '') + '</div>' +
          '</div>' +
          '<span class="row-chevron">›</span>' +
        '</div>' +
        renderWeightSparklineSvg() +
      '</section>';
  }

  function renderTodayCapabilityView() {
    var cap = Insights.computeBodyCapability(ui.activeDate, appState, appStateIndex, ui.muscleDays);
    var load = cap.load;
    var eff = cap.efficiency;
    var mus = cap.muscle;
    var bmi = cap.bmi;

    return '' +
      '<section class="card">' +
        '<div class="card-header"><h2 class="card-title">运动状态</h2><span class="card-subtitle num">负荷比 ' + load.ratio + '</span></div>' +
        '<div class="eval-big-status ' + load.tone + '">' + escapeHtml(load.statusLabel) + '</div>' +
        '<div class="seg-bar-wrap">' +
          '<div class="seg-bar-grid cols-4">' +
            ['c-indigo', 'c-sky', 'c-teal', 'c-rose'].map(function (c, i) { return '<span class="seg-cell ' + c + (i === load.segIndex ? ' active' : '') + '"></span>'; }).join('') +
          '</div>' +
          '<div class="seg-pointer" style="left:' + load.markerPct + '%"></div>' +
          '<div class="seg-labels cols-4">' +
            ['体能下降中', '体能维持中', '体能提升中', '过度疲劳'].map(function (lb, i) { return '<span class="' + (i === load.segIndex ? 'active' : '') + '">' + lb + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
        '<div class="eval-foot"><div class="eval-foot-text">' + escapeHtml(load.desc) + '</div><button type="button" class="btn btn-secondary btn-sm" data-bento-nav="workout">去训练 ›</button></div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h2 class="card-title">减脂 / 增肌效率</h2><span class="card-subtitle">本周期净热量</span></div>' +
        '<div class="row-between" style="margin-bottom:8px">' +
          '<strong class="num" style="font-size:24px">' + (eff.netKcal != null ? (eff.netKcal > 0 ? '+' : '') + eff.netKcal : '--') + ' <small style="font-size:12px;color:var(--text-muted);font-weight:500">kcal</small></strong>' +
          '<span class="badge ' + (eff.netKcal == null ? 'badge-muted' : (eff.netKcal > 250 ? 'badge-rose' : 'badge-teal')) + '">' + escapeHtml(eff.label) + '</span>' +
        '</div>' +
        '<div class="seg-bar-wrap">' +
          '<div class="seg-bar-grid cols-2">' +
            '<span class="seg-cell c-rose ' + (eff.netKcal != null && eff.netKcal > 0 ? 'active' : '') + '"></span>' +
            '<span class="seg-cell c-teal ' + (eff.netKcal != null && eff.netKcal <= 0 ? 'active' : '') + '"></span>' +
          '</div>' +
          (eff.netKcal != null ? '<div class="seg-pointer" style="left:' + eff.markerPct + '%"></div>' : '') +
          '<div class="seg-labels cols-2"><span>增重方向（盈余）</span><span>减脂方向（缺口）</span></div>' +
        '</div>' +
        '<div class="eval-foot"><div class="eval-foot-text">' + escapeHtml(eff.desc) + '</div></div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<div><h2 class="card-title">肌肉能力 · 肌群分布</h2><div class="card-subtitle">点击部位查看明细（防误触）</div></div>' +
          '<div class="range-pills" id="muscleRangeTabs">' +
            '<button type="button" class="' + (ui.muscleDays === 7 ? 'active' : '') + '" data-mdays="7">近7天</button>' +
            '<button type="button" class="' + (ui.muscleDays === 30 ? 'active' : '') + '" data-mdays="30">近30天</button>' +
          '</div>' +
        '</div>' +
        '<div class="row-between" style="margin-bottom:4px">' +
          '<strong class="num" style="font-size:22px">' + mus.totalSets + ' <small style="font-size:12px;color:var(--text-muted);font-weight:500">有效组 · ' + mus.totalVolumeKg + ' kg</small></strong>' +
          '<span class="card-subtitle num">覆盖 ' + mus.trainedCount + '/6 部位</span>' +
        '</div>' +
        Charts.renderMuscleHeatmapSvg(mus.groups) +
        '<div class="muscle-chips">' +
          mus.list.map(function (m) {
            var dotCol = m.level === 3 ? 'var(--muscle-3)' : m.level === 2 ? 'var(--muscle-2)' : m.level === 1 ? 'var(--muscle-1)' : 'var(--muscle-0)';
            return '<button type="button" class="muscle-chip" data-inspect-muscle="' + escapeHtml(m.name) + '">' +
              '<span><i class="dot" style="background:' + dotCol + '"></i>' + escapeHtml(m.name) + '</span>' +
              '<strong class="num">' + m.sets + '组</strong>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</section>' +

      (bmi ? '<section class="card" id="btnCapBodyDetail" role="button" tabindex="0" style="cursor:pointer">' +
        '<div class="card-header"><h2 class="card-title">身体水平评估（BMI）</h2><span class="row-chevron">›</span></div>' +
        '<div class="row-between" style="margin-bottom:8px">' +
          '<strong class="num" style="font-size:24px">' + bmi.bmi + ' <small style="font-size:12px;color:var(--text-muted);font-weight:500">' + escapeHtml(bmi.levelLabel) + '</small></strong>' +
          '<span class="card-subtitle num">标准 ' + bmi.healthyMinKg + '~' + bmi.healthyMaxKg + ' kg</span>' +
        '</div>' +
        '<div class="seg-bar-wrap">' +
          '<div class="seg-bar-grid cols-4">' +
            ['c-sky', 'c-teal', 'c-amber', 'c-rose'].map(function (c, i) { return '<span class="seg-cell ' + c + (i === bmi.segIndex ? ' active' : '') + '"></span>'; }).join('') +
          '</div>' +
          '<div class="seg-pointer" style="left:' + bmi.markerPct + '%"></div>' +
          '<div class="seg-labels cols-4">' +
            ['偏瘦', '标准', '偏胖', '肥胖'].map(function (lb, i) { return '<span class="' + (i === bmi.segIndex ? 'active' : '') + '">' + lb + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
      '</section>' : '');
  }

  function renderTodayAllDataView(cachedProg) {
    var prog = cachedProg || Insights.computeProgression(ui.todayDate, appState, appStateIndex);
    var ad = prog.allData;

    var timeline = [];
    if (ui.allDataFilter === 'all' || ui.allDataFilter === 'workout') {
      (appState.workoutLogs || []).forEach(function (w) {
        var meta = w.type === 'strength'
          ? ((w.sets || []).length + ' 组 · 容量 ' + Calc.calculateStrengthVolume(w.sets, w.isUnilateral) + ' kg')
          : ((w.durationMin || 30) + ' 分钟 · 有氧');
        var isPr = prog.prList.some(function (p) { return p.workoutId === w.id; });
        timeline.push({ date: w.date, title: w.name, sub: meta, isPr: isPr, tab: 'workout' });
      });
    }
    if (ui.allDataFilter === 'all' || ui.allDataFilter === 'body') {
      (appState.bodyLogs || []).forEach(function (b) {
        var circ = formatBodyCircSummary(b);
        if (hasValidWeight(b)) {
          var subParts = [];
          if (b.bodyFatPct != null) subParts.push('体脂 ' + b.bodyFatPct + '%');
          if (circ.length) subParts.push(circ.join(' · ') + ' cm');
          timeline.push({ date: b.date, title: '体重 ' + b.weightKg + ' kg', sub: subParts.length ? subParts.join(' · ') : '身体记录', isPr: false, tab: 'body' });
        } else if (b.bodyFatPct != null || circ.length > 0) {
          timeline.push({
            date: b.date,
            title: b.bodyFatPct != null ? ('体脂 ' + b.bodyFatPct + '%') : '围度记录',
            sub: circ.length ? (circ.join(' · ') + ' cm') : '身体记录',
            isPr: false,
            tab: 'body'
          });
        }
      });
    }
    if (ui.allDataFilter === 'all' || ui.allDataFilter === 'sleep') {
      (appState.sleepLogs || []).forEach(function (s) {
        var dur = Calc.calculateSleepDurationMin(s.bedTime, s.wakeTime, s.bedDate, s.wakeDate);
        timeline.push({ date: s.date, title: '睡眠 ' + formatDuration(dur), sub: s.bedTime + ' → ' + s.wakeTime + ' · 质量 ' + s.quality + '/5', isPr: false, tab: 'sleep' });
      });
    }
    timeline.sort(function (a, b) { return a.date < b.date ? 1 : -1; });

    return '' +
      '<section class="card">' +
        '<div class="card-header"><h2 class="card-title">总运动累计</h2><span class="card-subtitle num">累计活跃 ' + ad.totalActiveDays + ' 天</span></div>' +
        '<div class="alldata-hero-num num">' + ad.totalWorkoutMin + '<small>分钟</small></div>' +
        '<div class="stat-3col">' +
          '<div><div class="stat-cell-lbl">总力量容量</div><div class="stat-cell-val num">' + ad.totalStrengthVolumeKg + ' kg</div></div>' +
          '<div><div class="stat-cell-lbl">训练次数</div><div class="stat-cell-val num">' + ad.totalWorkoutSessions + ' 次</div></div>' +
          '<div><div class="stat-cell-lbl">动作 PR 数</div><div class="stat-cell-val num">' + ad.prCount + ' 项</div></div>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h2 class="card-title">个人最佳 PR 墙</h2><span class="card-subtitle">点击跳至该日</span></div>' +
        (prog.prList.length === 0
          ? '<div class="empty-state">记录力量训练后自动生成 PR 荣誉墙</div>'
          : '<div class="item-list">' + prog.prList.slice(0, 10).map(function (p) {
              return '<div class="item-row item-row-tap" data-ad-jump-date="' + escapeHtml(p.date) + '" data-ad-jump-tab="workout" role="button" tabindex="0">' +
                '<div class="item-main"><div class="item-title">' + escapeHtml(p.name) + ' <span class="pr-tag">《PR》</span></div><div class="item-meta num">' + escapeHtml(p.date.slice(5).replace('-', '/')) + ' · 估测 1RM ' + p.est1RM + ' kg</div></div>' +
                '<div class="item-right"><div style="text-align:right"><strong class="num">' + p.maxWeightKg + ' kg</strong><div style="font-size:10.5px;color:var(--text-muted)" class="num">容量 ' + p.volumeKg + ' kg</div></div><span class="row-chevron">›</span></div>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">历史记录流</h2>' +
          '<div class="range-pills" id="allDataFilterTabs">' +
            ['all:全部', 'workout:训练', 'body:身体', 'sleep:睡眠'].map(function (pair) {
              var kv = pair.split(':');
              return '<button type="button" class="' + (ui.allDataFilter === kv[0] ? 'active' : '') + '" data-adfilter="' + kv[0] + '">' + kv[1] + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        (timeline.length === 0
          ? '<div class="empty-state">暂无历史记录</div>'
          : '<div class="item-list">' + timeline.slice(0, 16).map(function (row) {
              return '<div class="item-row item-row-tap" data-ad-jump-date="' + escapeHtml(row.date) + '" data-ad-jump-tab="' + escapeHtml(row.tab) + '" role="button" tabindex="0">' +
                '<div class="item-main"><div class="item-title">' + escapeHtml(row.title) + (row.isPr ? ' <span class="pr-tag">《PR》</span>' : '') + '</div><div class="item-meta num">' + escapeHtml(row.sub) + '</div></div>' +
                '<span class="card-subtitle num">' + escapeHtml(row.date.slice(5).replace('-', '/')) + ' ›</span>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>';
  }

  // =========================================================================
  // TAB 2: DIET (Expanded Catalog + Category Filter + Search)
  // =========================================================================
  function renderDietTab() {
    var summary = Calc.summarizeDay(ui.activeDate, appState, appStateIndex);
    var dayMeals = (appStateIndex && appStateIndex.dietByDate[ui.activeDate]) || appState.dietLogs.filter(function (x) { return x.date === ui.activeDate; });
    var mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    var allFoods = getAllFoods();

    var sectionsHtml = mealTypes.map(function (mt) {
      var list = dayMeals.filter(function (x) { return x.mealType === mt; });
      var mealKcal = list.reduce(function (acc, item) { return acc + item.kcal; }, 0);
      var rowsHtml = list.length === 0
        ? '<div class="empty-state">点右上角「+ 添加」记录' + MEAL_LABELS[mt] + '</div>'
        : '<div class="item-list">' + list.map(function (item) {
            return '<div class="item-row item-row-tap" data-edit-diet="' + escapeHtml(item.id) + '" role="button" tabindex="0">' +
              '<div class="item-main">' +
                '<div class="item-title">' + escapeHtml(item.foodName) + '</div>' +
                '<div class="item-meta num">' + escapeHtml(item.grams) + 'g · 蛋 ' + escapeHtml(item.proteinG) + ' · 碳 ' + escapeHtml(item.carbsG) + ' · 脂 ' + escapeHtml(item.fatG) + '</div>' +
              '</div>' +
              '<div class="item-right">' +
                '<span class="num" style="font-weight:600">' + escapeHtml(item.kcal) + ' <small style="font-weight:400;color:var(--text-muted)">kcal</small></span>' +
                '<span class="row-chevron" aria-hidden="true">›</span>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>';

      return '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">' + MEAL_LABELS[mt] + ' <span class="card-subtitle num">' + mealKcal + ' kcal</span></h3></div>' +
          '<div class="row-gap">' +
            (list.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" data-save-combo="' + mt + '">存套餐</button>' : '') +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-yesterday="' + mt + '">同昨日</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-add-food="' + mt + '">+ 添加</button>' +
          '</div>' +
        '</div>' +
        rowsHtml +
      '</section>';
    }).join('');

    var allCombos = getAllCombos();
    var comboCardsHtml = allCombos.map(function (c) {
      var m = /^([^（(]+)[（(]([^）)]+)[）)]$/.exec(c.name);
      var shortTitle = m ? m[1] : c.name;
      var subText = m ? m[2] : ((c.items || []).length + ' 项搭配');
      var totalComboKcal = (c.items || []).reduce(function (sum, ci) {
        if (typeof ci.kcal === 'number') return sum + ci.kcal;
        var fd = allFoods.find(function (x) { return x.id === ci.foodId; });
        return fd ? sum + Math.round(fd.kcalPer100g * (ci.grams / 100)) : sum;
      }, 0);
      return '<button type="button" class="combo-card" data-apply-combo="' + escapeHtml(c.id) + '">' +
        '<div>' +
          '<div class="combo-card-title">' + escapeHtml(shortTitle) + '</div>' +
          '<div class="combo-card-sub">' + escapeHtml(subText) + '</div>' +
        '</div>' +
        '<div class="combo-card-foot num"><span>' + escapeHtml(MEAL_LABELS[c.mealType] || '套餐') + '</span><span>+' + totalComboKcal + ' kcal</span></div>' +
      '</button>';
    }).join('');

    var dietIns = Insights.generateInsights('diet', ui.activeDate, appState, appStateIndex);
    var dietScores = dietIns.scores;
    var totMacroKcal = Math.max(1, summary.proteinG * 4 + summary.carbsG * 4 + summary.fatG * 9);

    return '' +
      '<section class="card">' +
        '<div class="hero-gauge-wrap">' +
          Charts.renderHeroGaugeSvg(dietScores.diet.score, '饮食', 'var(--accent-teal)') +
          '<div class="status-tag-strip">' +
            dietScores.diet.tags.map(function (tg) {
              return '<span class="status-tag">' + escapeHtml(tg.label) + '<b class="' + escapeHtml(tg.tone) + '">' + escapeHtml(tg.status) + '</b></span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div style="margin-top:10px">' + renderAiInsightCardHtml(dietIns) + '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="row-between">' +
          '<div>' +
            '<div class="card-subtitle">已摄入 / 目标</div>' +
            '<div style="font-size:20px;font-weight:800" class="num">' + summary.intakeKcal + ' <span style="font-size:12px;color:var(--text-secondary);font-weight:500">/ ' + summary.targets.targetKcal + ' kcal</span></div>' +
          '</div>' +
          '<button type="button" class="toggle-btn ' + (summary.isDietComplete ? 'active' : '') + '" id="btnToggleComplete">' +
            '<span class="toggle-dot">' + (summary.isDietComplete ? '✓' : '') + '</span>' +
            '<span>' + (summary.isDietComplete ? '已打卡' : '记完打卡') + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="donut-row" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle)">' +
          '<div class="donut-legend">' +
            '<div class="donut-legend-row"><span><i style="background:var(--accent-teal)"></i>蛋白质 ' + summary.proteinG + '/' + summary.targets.proteinG + 'g</span><strong class="num">' + Math.round((summary.proteinG * 4 / totMacroKcal) * 100) + '%</strong></div>' +
            '<div class="donut-legend-row"><span><i style="background:var(--accent-sky)"></i>碳水 ' + summary.carbsG + '/' + summary.targets.carbsG + 'g</span><strong class="num">' + Math.round((summary.carbsG * 4 / totMacroKcal) * 100) + '%</strong></div>' +
            '<div class="donut-legend-row"><span><i style="background:var(--accent-amber)"></i>脂肪 ' + summary.fatG + '/' + summary.targets.fatG + 'g</span><strong class="num">' + Math.round((summary.fatG * 9 / totMacroKcal) * 100) + '%</strong></div>' +
          '</div>' +
          Charts.renderMacroDonutSvg(summary.proteinG, summary.carbsG, summary.fatG) +
        '</div>' +
        '<div class="row-between" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border-subtle)">' +
          '<div><div class="card-subtitle">今日饮水</div><strong class="num" style="font-size:15px">' + dietScores.water.ml + ' / ' + dietScores.water.targetMl + ' ml</strong></div>' +
          '<div class="row-gap">' +
            '<button type="button" class="water-btn add" data-water-delta="250">+250ml</button>' +
            '<button type="button" class="water-btn" data-water-delta="-250">−250</button>' +
          '</div>' +
        '</div>' +
        '<div class="row-between" style="margin-top:12px;margin-bottom:8px;padding-top:10px;border-top:1px solid var(--border-subtle)">' +
          '<span class="card-subtitle">快捷套餐（左右滑动 · 点击即加）</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnManageCombos">管理</button>' +
        '</div>' +
        '<div class="combo-strip">' + comboCardsHtml + '</div>' +
      '</section>' +
      sectionsHtml;
  }

  function openAddFoodSheet(defaultMealType) {
    var foods = getAllFoods();
    var recentIds = Calc.getRecentFoodIds(appState.dietLogs, 16);
    var hasRecent = recentIds.length > 0;
    var selectedFood = (hasRecent && foods.find(function (x) { return x.id === recentIds[0]; })) || foods[0];
    var activeCat = hasRecent ? '最近常吃' : '全部';
    var unitMode = 'grams';
    var catChipsList = hasRecent
      ? ['全部', '最近常吃'].concat(Cat.FOOD_CATEGORIES.slice(1))
      : Cat.FOOD_CATEGORIES;

    var html = '' +
      '<div class="segmented" id="foodSheetMode">' +
        '<button type="button" class="active" data-fmode="pick">食物库（' + foods.length + '种）</button>' +
        '<button type="button" data-fmode="custom">新建自定义食物</button>' +
      '</div>' +
      '<div id="foodPickPane" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="form-field">' +
          '<label>餐次</label>' +
          '<input type="hidden" id="fMealType" value="' + escapeHtml(defaultMealType) + '" />' +
          '<div class="pill-group" data-pill-target="fMealType">' +
            '<button type="button" class="' + (defaultMealType === 'breakfast' ? 'active' : '') + '" data-pval="breakfast">早餐</button>' +
            '<button type="button" class="' + (defaultMealType === 'lunch' ? 'active' : '') + '" data-pval="lunch">午餐</button>' +
            '<button type="button" class="' + (defaultMealType === 'dinner' ? 'active' : '') + '" data-pval="dinner">晚餐</button>' +
            '<button type="button" class="' + (defaultMealType === 'snack' ? 'active' : '') + '" data-pval="snack">加餐</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field">' +
          '<input class="input" id="fSearch" placeholder="搜索食物，如：猪腱子 / 炸鸡排 / 巨无霸 / 鸡翅" />' +
        '</div>' +
        '<div class="chip-row" id="fCatChips">' +
          catChipsList.map(function (c) {
            return '<button type="button" class="chip ' + (c === activeCat ? 'active' : '') + '" data-fcat="' + escapeHtml(c) + '">' + escapeHtml(c) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="food-pick-list" id="fPickList"></div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>计量</label>' +
            '<input type="hidden" id="fUnitMode" value="grams" />' +
            '<div class="pill-group" data-pill-target="fUnitMode">' +
              '<button type="button" class="active" data-pval="grams">克数 g</button>' +
              '<button type="button" data-pval="unit">按份数</button>' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label id="fQtyLabel">食用克数 (g)</label>' +
            '<div class="stepper-wrap">' +
              '<button type="button" class="stepper-btn" id="btnFQtyMinus" aria-label="减少">−</button>' +
              '<input class="input num" id="fQty" type="number" min="0.5" step="1" style="text-align:center" value="' + (selectedFood && selectedFood.unitGrams ? selectedFood.unitGrams : 150) + '" />' +
              '<button type="button" class="stepper-btn" id="btnFQtyPlus" aria-label="增加">＋</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="fPreview"></div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary" style="flex:1" id="btnSaveFoodContinue">保存并继续</button>' +
          '<button type="button" class="btn btn-primary" style="flex:1.4" id="btnSaveFoodLog">添加到' + MEAL_LABELS[defaultMealType] + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="foodCustomPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label id="cfFormTitle">新建自定义食物（建议注明生/熟）</label><input class="input" id="cfName" placeholder="如：卤牛肉（熟）" /></div>' +
          '<div class="form-field"><label>热量 (kcal/100g)</label><input class="input num" id="cfKcal" type="number" min="0" value="180" /></div>' +
          '<div class="form-field"><label>蛋白质 (g/100g)</label><input class="input num" id="cfPro" type="number" min="0" step="0.1" value="28" /></div>' +
          '<div class="form-field"><label>碳水 (g/100g)</label><input class="input num" id="cfCarb" type="number" min="0" step="0.1" value="2" /></div>' +
          '<div class="form-field"><label>脂肪 (g/100g)</label><input class="input num" id="cfFat" type="number" min="0" step="0.1" value="6" /></div>' +
        '</div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-primary" style="flex:1" id="btnCreateCustomFood">保存并选择该食物</button>' +
          '<button type="button" class="btn btn-secondary" style="display:none" id="btnCancelEditCf">取消编辑</button>' +
        '</div>' +
        '<div class="card-subtitle" style="margin-top:4px">已保存的自定义食物（修改/删除不影响历史记录）</div>' +
        '<div class="food-pick-list" style="max-height:150px" id="cfManageList"></div>' +
      '</div>';

    openSheet('记录饮食（' + formatShortDate(ui.activeDate) + '）', html, function (root) {
      var listEl = root.querySelector('#fPickList');
      var searchEl = root.querySelector('#fSearch');
      var unitEl = root.querySelector('#fUnitMode');
      var qtyEl = root.querySelector('#fQty');
      var qtyLabel = root.querySelector('#fQtyLabel');
      var previewEl = root.querySelector('#fPreview');
      var mealEl = root.querySelector('#fMealType');
      var saveBtn = root.querySelector('#btnSaveFoodLog');

      function computeGrams() {
        var val = Number(qtyEl.value) || 0;
        if (unitMode === 'unit' && selectedFood.unitGrams) {
          return Math.round(val * selectedFood.unitGrams);
        }
        return Math.round(val);
      }

      function updatePreview() {
        if (!selectedFood) return;
        var g = computeGrams();
        var ratio = g / 100;
        var kcal = Math.round(selectedFood.kcalPer100g * ratio);
        var p = Math.round(selectedFood.proteinPer100g * ratio * 10) / 10;
        var c = Math.round(selectedFood.carbsPer100g * ratio * 10) / 10;
        var f = Math.round(selectedFood.fatPer100g * ratio * 10) / 10;
        previewEl.innerHTML = '已选：<strong>' + escapeHtml(selectedFood.name) + '</strong>（' + g + 'g）<br/>热量 ' + kcal + ' kcal · 蛋白 ' + p + 'g · 碳水 ' + c + 'g · 脂肪 ' + f + 'g';
        saveBtn.textContent = '确认添加到' + MEAL_LABELS[mealEl.value];
      }

      function renderFoodList(keyword) {
        var tokens = (keyword || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        var allList = getAllFoods();
        var baseList;
        if (tokens.length > 0 && activeCat === '最近常吃') {
          // Typing search while on Recent automatically searches the whole catalog
          baseList = allList;
        } else if (activeCat === '最近常吃') {
          var curRecentIds = Calc.getRecentFoodIds(appState.dietLogs, 16);
          baseList = curRecentIds
            .map(function (id) { return allList.find(function (x) { return x.id === id; }); })
            .filter(Boolean);
        } else {
          baseList = allList.filter(function (f) {
            return activeCat === '全部' || (f.category || '自定义') === activeCat;
          });
        }
        function matchesFoodTokens(f) {
          if (tokens.length === 0) return true;
          var haystack = (f.name + ' ' + (f.category || '') + ' ' + (f.aliases || '')).toLowerCase();
          return tokens.every(function (t) { return haystack.indexOf(t) !== -1; });
        }
        var filtered = baseList.filter(matchesFoodTokens);
        if (tokens.length > 0 && filtered.length === 0 && activeCat !== '全部') {
          filtered = allList.filter(matchesFoodTokens);
        }
        listEl.innerHTML = filtered.map(function (f) {
          var isSel = selectedFood && f.id === selectedFood.id;
          return '<button type="button" class="food-pick-item ' + (isSel ? 'selected' : '') + '" data-fid="' + escapeHtml(f.id) + '">' +
            '<span>' + escapeHtml(f.name) + ' <small style="color:var(--text-muted)">(' + escapeHtml(f.category || '自定义') + ')</small></span>' +
            '<span class="num" style="font-size:12px;color:var(--text-secondary)">' + escapeHtml(f.kcalPer100g) + ' kcal</span>' +
          '</button>';
        }).join('') || '<div class="empty-state">未找到匹配食物，可切换到“新建自定义食物”</div>';

        listEl.querySelectorAll('[data-fid]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            selectedFood = getAllFoods().find(function (x) { return x.id === btn.dataset.fid; });
            if (unitMode === 'unit') {
              qtyLabel.textContent = '份数（1' + (selectedFood.unitName || '份') + ' ≈ ' + (selectedFood.unitGrams || 100) + 'g）';
            } else {
              qtyEl.value = String(selectedFood.unitGrams || 150);
            }
            renderFoodList(searchEl.value);
            updatePreview();
          });
        });
      }

      root.querySelectorAll('#fCatChips button').forEach(function (cBtn) {
        cBtn.addEventListener('click', function () {
          root.querySelectorAll('#fCatChips button').forEach(function (b) { b.classList.remove('active'); });
          cBtn.classList.add('active');
          activeCat = cBtn.dataset.fcat;
          renderFoodList(searchEl.value);
        });
      });

      searchEl.addEventListener('input', function () { renderFoodList(searchEl.value); });
      mealEl.addEventListener('change', updatePreview);
      qtyEl.addEventListener('input', updatePreview);
      root.querySelector('#btnFQtyMinus').addEventListener('click', function () {
        var delta = unitMode === 'unit' ? 0.5 : 25;
        var minVal = unitMode === 'unit' ? 0.5 : 5;
        qtyEl.value = String(Math.max(minVal, Math.round(((Number(qtyEl.value) || 0) - delta) * 10) / 10));
        updatePreview();
      });
      root.querySelector('#btnFQtyPlus').addEventListener('click', function () {
        var delta = unitMode === 'unit' ? 0.5 : 25;
        qtyEl.value = String(Math.round(((Number(qtyEl.value) || 0) + delta) * 10) / 10);
        updatePreview();
      });
      unitEl.addEventListener('change', function () {
        unitMode = unitEl.value;
        if (unitMode === 'unit') {
          qtyEl.value = '1';
          qtyEl.step = '0.5';
          qtyLabel.textContent = '份数（1' + (selectedFood.unitName || '份') + ' ≈ ' + (selectedFood.unitGrams || 100) + 'g）';
        } else {
          qtyEl.value = String(selectedFood.unitGrams || 150);
          qtyEl.step = '1';
          qtyLabel.textContent = '食用克数（g）';
        }
        updatePreview();
      });

      root.querySelectorAll('#foodSheetMode button').forEach(function (tabBtn) {
        tabBtn.addEventListener('click', function () {
          root.querySelectorAll('#foodSheetMode button').forEach(function (b) { b.classList.remove('active'); });
          tabBtn.classList.add('active');
          var isCustom = tabBtn.dataset.fmode === 'custom';
          root.querySelector('#foodPickPane').style.display = isCustom ? 'none' : 'flex';
          root.querySelector('#foodCustomPane').style.display = isCustom ? 'flex' : 'none';
        });
      });

      var editingCustomFoodId = null;
      var cfManageList = root.querySelector('#cfManageList');
      var cfFormTitle = root.querySelector('#cfFormTitle');
      var cfSaveBtn = root.querySelector('#btnCreateCustomFood');
      var cfCancelBtn = root.querySelector('#btnCancelEditCf');

      function resetCfForm() {
        editingCustomFoodId = null;
        cfFormTitle.textContent = '新建自定义食物（建议注明生/熟）';
        cfSaveBtn.textContent = '保存并选择该食物';
        cfCancelBtn.style.display = 'none';
        root.querySelector('#cfName').value = '';
        root.querySelector('#cfKcal').value = '180';
        root.querySelector('#cfPro').value = '28';
        root.querySelector('#cfCarb').value = '2';
        root.querySelector('#cfFat').value = '6';
      }

      function renderCfManageList() {
        var list = appState.customFoods || [];
        if (list.length === 0) {
          cfManageList.innerHTML = '<div class="empty-state">暂无自定义食物</div>';
          return;
        }
        cfManageList.innerHTML = list.map(function (f) {
          return '<div class="item-row">' +
            '<div class="item-main"><div class="item-title">' + escapeHtml(f.name) + '</div><div class="item-meta num">' + escapeHtml(f.kcalPer100g) + ' kcal · 蛋 ' + escapeHtml(f.proteinPer100g) + 'g · 碳 ' + escapeHtml(f.carbsPer100g) + 'g · 脂 ' + escapeHtml(f.fatPer100g) + 'g</div></div>' +
            '<div class="item-right">' +
              '<button type="button" class="icon-del" data-edit-cf="' + escapeHtml(f.id) + '" title="编辑">✎</button>' +
              '<button type="button" class="icon-del" data-del-cf="' + escapeHtml(f.id) + '" title="删除">✕</button>' +
            '</div>' +
          '</div>';
        }).join('');

        cfManageList.querySelectorAll('[data-edit-cf]').forEach(function (b) {
          b.addEventListener('click', function () {
            var target = (appState.customFoods || []).find(function (x) { return x.id === b.dataset.editCf; });
            if (!target) return;
            editingCustomFoodId = target.id;
            cfFormTitle.textContent = '编辑自定义食物';
            cfSaveBtn.textContent = '保存修改';
            cfCancelBtn.style.display = 'inline-flex';
            root.querySelector('#cfName').value = target.name;
            root.querySelector('#cfKcal').value = target.kcalPer100g;
            root.querySelector('#cfPro').value = target.proteinPer100g;
            root.querySelector('#cfCarb').value = target.carbsPer100g;
            root.querySelector('#cfFat').value = target.fatPer100g;
          });
        });

        cfManageList.querySelectorAll('[data-del-cf]').forEach(function (b) {
          b.addEventListener('click', function () {
            var delId = b.dataset.delCf;
            DB.deleteRecord(dbConn, 'customFoods', delId).then(function () {
              appState.customFoods = appState.customFoods.filter(function (x) { return x.id !== delId; });
              if (editingCustomFoodId === delId) resetCfForm();
              renderCfManageList();
              renderFoodList(searchEl.value);
              showToast('已删除自定义食物（历史记录不受影响）');
            });
          });
        });
      }

      cfCancelBtn.addEventListener('click', resetCfForm);

      cfSaveBtn.addEventListener('click', function () {
        var name = root.querySelector('#cfName').value.trim();
        if (!name) return showToast('请输入食物名称');
        var kcal = Number(root.querySelector('#cfKcal').value);
        var pro = Number(root.querySelector('#cfPro').value);
        var carb = Number(root.querySelector('#cfCarb').value);
        var fat = Number(root.querySelector('#cfFat').value);
        if (!Number.isFinite(kcal) || !Number.isFinite(pro) || !Number.isFinite(carb) || !Number.isFinite(fat) ||
            kcal < 0 || pro < 0 || carb < 0 || fat < 0) {
          return showToast('热量与三大营养素必须为非负数字');
        }
        var ts = nowIso();
        var existing = editingCustomFoodId
          ? (appState.customFoods || []).find(function (x) { return x.id === editingCustomFoodId; })
          : null;
        var savedFood = {
          id: existing ? existing.id : uuid(),
          name: name,
          category: '自定义',
          kcalPer100g: kcal,
          proteinPer100g: pro,
          carbsPer100g: carb,
          fatPer100g: fat,
          unitName: '份',
          unitGrams: 100,
          createdAt: existing ? existing.createdAt : ts,
          updatedAt: ts
        };
        DB.putRecord(dbConn, 'customFoods', savedFood).then(function () {
          if (existing) {
            Object.assign(existing, savedFood);
          } else {
            appState.customFoods.push(savedFood);
          }
          selectedFood = savedFood;
          activeCat = '全部';
          resetCfForm();
          renderCfManageList();
          root.querySelector('#foodSheetMode button[data-fmode="pick"]').click();
          renderFoodList('');
          updatePreview();
          showToast(existing ? '已更新自定义食物' : '已保存到自定义食物库');
        });
      });
      renderCfManageList();

      function persistCurrentFood(keepOpen) {
        if (!selectedFood) return;
        var g = computeGrams();
        if (g <= 0) return showToast('请输入大于 0 的数量');
        var ratio = g / 100;
        var ts = nowIso();
        var rec = {
          id: uuid(),
          date: ui.activeDate,
          mealType: mealEl.value,
          foodId: selectedFood.id,
          foodName: selectedFood.name,
          grams: g,
          kcal: Math.round(selectedFood.kcalPer100g * ratio),
          proteinG: Math.round(selectedFood.proteinPer100g * ratio * 10) / 10,
          carbsG: Math.round(selectedFood.carbsPer100g * ratio * 10) / 10,
          fatG: Math.round(selectedFood.fatPer100g * ratio * 10) / 10,
          kcalPer100g: selectedFood.kcalPer100g,
          proteinPer100g: selectedFood.proteinPer100g,
          carbsPer100g: selectedFood.carbsPer100g,
          fatPer100g: selectedFood.fatPer100g,
          unitName: selectedFood.unitName || '份',
          unitGrams: selectedFood.unitGrams || 100,
          createdAt: ts,
          updatedAt: ts
        };
        var beforeProg = captureProgressionSnapshot();
        DB.putRecord(dbConn, 'dietLogs', rec)
          .then(function () {
            if (!keepOpen) closeSheet();
            return reloadFromDB();
          })
          .then(function () {
            announcePositiveFeedback(beforeProg, '已记录：' + selectedFood.name + '（' + g + 'g）');
            if (keepOpen) {
              searchEl.value = '';
              renderFoodList('');
            }
          });
      }

      saveBtn.addEventListener('click', function () { persistCurrentFood(false); });
      var contBtn = root.querySelector('#btnSaveFoodContinue');
      if (contBtn) contBtn.addEventListener('click', function () { persistCurrentFood(true); });

      renderFoodList('');
      updatePreview();
    });
  }

  function openEditDietSheet(item) {
    var catalogFood = getAllFoods().find(function (x) { return x.id === item.foodId; }) || null;
    var uName = item.unitName || (catalogFood && catalogFood.unitName) || '份';
    var uGrams = item.unitGrams || (catalogFood && catalogFood.unitGrams) || 100;

    var html = '' +
      '<div class="form-grid">' +
        '<div class="form-field full"><label>食物</label><input class="input" value="' + escapeHtml(item.foodName) + '" disabled style="opacity:0.75" /></div>' +
        '<div class="form-field full"><label>餐次</label>' +
          '<input type="hidden" id="edMealType" value="' + escapeHtml(item.mealType) + '" />' +
          '<div class="pill-group" data-pill-target="edMealType">' +
            '<button type="button" class="' + (item.mealType === 'breakfast' ? 'active' : '') + '" data-pval="breakfast">早餐</button>' +
            '<button type="button" class="' + (item.mealType === 'lunch' ? 'active' : '') + '" data-pval="lunch">午餐</button>' +
            '<button type="button" class="' + (item.mealType === 'dinner' ? 'active' : '') + '" data-pval="dinner">晚餐</button>' +
            '<button type="button" class="' + (item.mealType === 'snack' ? 'active' : '') + '" data-pval="snack">加餐</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field full"><label>计量方式</label>' +
          '<input type="hidden" id="edUnitMode" value="grams" />' +
          '<div class="pill-group" data-pill-target="edUnitMode">' +
            '<button type="button" class="active" data-pval="grams">按克数 (g)</button>' +
            '<button type="button" data-pval="unit">按份数（1' + escapeHtml(uName) + '≈' + escapeHtml(uGrams) + 'g）</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field full"><label id="edQtyLabel">食用克数 (g)</label>' +
          '<div class="stepper-wrap">' +
            '<button type="button" class="stepper-btn" id="btnEdQtyMinus" aria-label="减少">−</button>' +
            '<input class="input num" id="edGrams" type="number" min="0.5" step="1" value="' + escapeHtml(item.grams) + '" />' +
            '<button type="button" class="stepper-btn" id="btnEdQtyPlus" aria-label="增加">＋</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="alert-box alert-teal num" id="edPreview"></div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn btn-danger" id="btnDelDietInSheet">删除记录</button>' +
        '<button type="button" class="btn btn-primary" style="flex:1" id="btnSaveDietEdit">保存修改</button>' +
      '</div>';

    openSheet('编辑饮食', html, function (root) {
      var gramsEl = root.querySelector('#edGrams');
      var unitModeEl = root.querySelector('#edUnitMode');
      var qtyLabelEl = root.querySelector('#edQtyLabel');
      var mealEl = root.querySelector('#edMealType');
      var prevEl = root.querySelector('#edPreview');

      function computeTargetGrams() {
        var raw = Number(gramsEl.value) || 0;
        return unitModeEl.value === 'unit' ? Math.round(raw * uGrams) : Math.round(raw);
      }

      function calcScaled() {
        return Calc.scaleDietRecord(item, computeTargetGrams(), catalogFood);
      }

      function updatePrev() {
        var s = calcScaled();
        prevEl.innerHTML = '更新后（' + s.grams + 'g）：<strong>' + s.kcal + ' kcal</strong> · 蛋 ' + s.proteinG + 'g · 碳 ' + s.carbsG + 'g · 脂 ' + s.fatG + 'g';
      }

      root.querySelector('#btnEdQtyMinus').addEventListener('click', function () {
        var isUnit = unitModeEl.value === 'unit';
        var delta = isUnit ? 0.5 : 25;
        var minVal = isUnit ? 0.5 : 5;
        gramsEl.value = String(Math.max(minVal, Math.round(((Number(gramsEl.value) || 0) - delta) * 10) / 10));
        updatePrev();
      });
      root.querySelector('#btnEdQtyPlus').addEventListener('click', function () {
        var delta = unitModeEl.value === 'unit' ? 0.5 : 25;
        gramsEl.value = String(Math.round(((Number(gramsEl.value) || 0) + delta) * 10) / 10);
        updatePrev();
      });

      unitModeEl.addEventListener('change', function () {
        if (unitModeEl.value === 'unit') {
          gramsEl.step = '0.5';
          gramsEl.value = String(Math.max(0.5, Math.round((item.grams / uGrams) * 10) / 10));
          qtyLabelEl.textContent = '份数（1' + uName + ' ≈ ' + uGrams + 'g）';
        } else {
          gramsEl.step = '1';
          gramsEl.value = String(item.grams);
          qtyLabelEl.textContent = '食用克数 (g)';
        }
        updatePrev();
      });

      gramsEl.addEventListener('input', updatePrev);
      root.querySelector('#btnDelDietInSheet').addEventListener('click', function () {
        deleteRecordWithUndo('dietLogs', item, '已删除饮食记录', true);
      });
      root.querySelector('#btnSaveDietEdit').addEventListener('click', function () {
        var s = calcScaled();
        if (s.grams <= 0) return showToast('克数必须大于 0');
        var updated = Object.assign({}, item, {
          mealType: mealEl.value,
          grams: s.grams,
          kcal: s.kcal,
          proteinG: s.proteinG,
          carbsG: s.carbsG,
          fatG: s.fatG,
          kcalPer100g: s.kcalPer100g,
          proteinPer100g: s.proteinPer100g,
          carbsPer100g: s.carbsPer100g,
          fatPer100g: s.fatPer100g,
          unitName: uName,
          unitGrams: uGrams,
          updatedAt: nowIso()
        });
        DB.putRecord(dbConn, 'dietLogs', updated)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast('已更新饮食记录'); });
      });

      updatePrev();
    });
  }

  function openSaveComboSheet(mealType) {
    var list = appState.dietLogs.filter(function (x) { return x.date === ui.activeDate && x.mealType === mealType; });
    if (list.length === 0) return showToast('当前餐次暂无食物可存为套餐');

    var html = '' +
      '<div class="form-field"><label>套餐名称</label><input class="input" id="comboNameInput" placeholder="如：我的工作日减脂午餐" value="我的' + MEAL_LABELS[mealType] + '套餐" /></div>' +
      '<div class="card-subtitle">包含 ' + list.length + ' 项食物：</div>' +
      '<div class="item-list">' +
        list.map(function (i) {
          return '<div class="item-row"><span class="item-title">' + escapeHtml(i.foodName) + '</span><span class="num card-subtitle">' + escapeHtml(i.grams) + 'g · ' + escapeHtml(i.kcal) + ' kcal</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirmSaveCombo">保存到常用套餐</button>';

    openSheet('保存为常用套餐', html, function (root) {
      root.querySelector('#btnConfirmSaveCombo').addEventListener('click', function () {
        var name = root.querySelector('#comboNameInput').value.trim();
        if (!name) return showToast('请输入套餐名称');
        var ts = nowIso();
        var combo = {
          id: uuid(),
          name: name,
          mealType: mealType,
          isCustom: true,
          items: list.map(function (i) {
            return {
              foodId: i.foodId,
              foodName: i.foodName,
              grams: i.grams,
              kcal: i.kcal,
              proteinG: i.proteinG,
              carbsG: i.carbsG,
              fatG: i.fatG
            };
          }),
          createdAt: ts,
          updatedAt: ts
        };
        DB.putRecord(dbConn, 'presetCombos', combo)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast('已保存常用套餐：' + name); });
      });
    });
  }

  function openManageCombosSheet() {
    var customList = appState.presetCombos || [];
    var html = customList.length === 0
      ? '<div class="empty-state">你还没有保存过自定义套餐。<br/>在任意餐次添加食物后，点击该餐次右上角的「存为套餐」即可保存。</div>'
      : '<div class="item-list">' + customList.map(function (c) {
          return '<div class="item-row">' +
            '<div class="item-main"><div class="item-title">' + escapeHtml(c.name) + ' <span class="badge badge-muted">' + escapeHtml(MEAL_LABELS[c.mealType] || c.mealType) + '</span></div>' +
            '<div class="item-meta">共 ' + (c.items || []).length + ' 项食物</div></div>' +
            '<button type="button" class="icon-del" data-del-combo="' + escapeHtml(c.id) + '" title="删除">✕</button>' +
          '</div>';
        }).join('') + '</div>';

    openSheet('管理自定义常用套餐', html, function (root) {
      root.querySelectorAll('[data-del-combo]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          DB.deleteRecord(dbConn, 'presetCombos', btn.dataset.delCombo)
            .then(function () { return reloadFromDB(); })
            .then(function () { openManageCombosSheet(); showToast('已删除自定义套餐'); });
        });
      });
    });
  }

  // =========================================================================
  // TAB 3: WORKOUT (Searchable Strength + Custom Exercise + ACSM Cardio Pace/Incline)
  // =========================================================================
  function renderWorkoutTab() {
    var summary = Calc.summarizeDay(ui.activeDate, appState, appStateIndex);
    var list = (appStateIndex && appStateIndex.workoutByDate[ui.activeDate]) || appState.workoutLogs.filter(function (x) { return x.date === ui.activeDate; });
    var templates = appState.workoutTemplates || [];

    var tplCardsHtml = templates.length === 0
      ? '<div class="empty-state" style="padding:10px 0">记完一次训练后点「存模板」，下次练同肌群即可一键带入并沿用历史重量</div>'
      : '<div class="combo-strip">' + templates.map(function (tpl) {
          var names = (tpl.items || []).slice(0, 3).map(function (it) { return it.name; }).join(' · ');
          var sub = (tpl.items || []).length > 3 ? names + ' 等' + tpl.items.length + '项' : names;
          return '<button type="button" class="combo-card" data-apply-workout-tpl="' + escapeHtml(tpl.id) + '">' +
            '<div>' +
              '<div class="combo-card-title">' + escapeHtml(tpl.name) + '</div>' +
              '<div class="combo-card-sub">' + escapeHtml(sub) + '</div>' +
            '</div>' +
            '<div class="combo-card-foot num"><span>分化模板</span><span>' + (tpl.items || []).length + ' 项</span></div>' +
          '</button>';
        }).join('') + '</div>';

    var prIdMap = {};
    Insights.getAllStrengthPRs(appState.workoutLogs || []).forEach(function (p) {
      if (p && p.workoutId) prIdMap[p.workoutId] = true;
    });

    var rowsHtml = list.length === 0
      ? '<div class="empty-state">暂无训练记录，点击右上角添加力量或有氧</div>'
      : '<div class="item-list">' + list.map(function (w) {
          var kcal = Calc.getWorkoutNetKcal(w, summary.effectiveWeightKg);
          var isManual = typeof w.manualNetKcal === 'number';
          var detail = '';
          if (w.type === 'strength') {
            var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
            var setStr = (w.sets || []).map(function (s) { return (s.isDrop ? '↓' : '') + escapeHtml(s.weightKg) + 'kg×' + escapeHtml(s.reps); }).join(' / ');
            detail = (w.sets || []).length + ' 组 · 容量 ' + escapeHtml(vol) + ' kg' + (w.durationMin ? ' · ' + escapeHtml(w.durationMin) + '分' : '') + '<br/>' + setStr;
          } else if (typeof w.speedKmh === 'number' && w.speedKmh > 0) {
            var paceStr = Calc.formatPace(Calc.speedKmhToPaceSec(w.speedKmh));
            var distKm = Math.round(w.speedKmh * ((w.durationMin || 0) / 60) * 100) / 100;
            var metVal = Calc.calculateACSMMet(w.speedKmh, w.inclinePct || 0, w.acsmMode || 'auto');
            detail = escapeHtml(w.speedKmh) + ' km/h（' + escapeHtml(paceStr) + '）· 坡度 ' + escapeHtml(w.inclinePct || 0) + '%<br/>' +
              escapeHtml(w.durationMin) + ' 分钟 · 约 ' + escapeHtml(distKm) + ' km · MET ' + escapeHtml(metVal);
          } else {
            var intLabel = w.intensity === 'high' ? '高强度' : w.intensity === 'low' ? '低强度' : '中强度';
            detail = intLabel + '（MET ' + escapeHtml(w.met) + '） · ' + escapeHtml(w.durationMin) + ' 分钟';
          }
          var hasDropSet = w.type === 'strength' && Array.isArray(w.sets) && w.sets.some(function (s) { return Boolean(s.isDrop); });
          var isPrWo = prIdMap[w.id] === true;
          return '<div class="item-row item-row-tap" data-edit-workout="' + escapeHtml(w.id) + '" role="button" tabindex="0">' +
            '<div class="item-main">' +
              '<div class="item-title">' +
                escapeHtml(w.name) +
                (isPrWo ? '<span class="pr-tag">《PR》</span>' : '') +
                (w.type === 'strength' ? '<span class="badge badge-amber">' + escapeHtml(w.muscleGroup || '力量') + '</span>' : '<span class="badge badge-teal">有氧</span>') +
                (w.isUnilateral ? '<span class="badge badge-muted">单侧×2</span>' : '') +
                (hasDropSet ? '<span class="badge badge-indigo">递减组</span>' : '') +
                (isManual ? '<span class="badge badge-indigo">自定</span>' : '') +
              '</div>' +
              '<div class="item-meta num">' + detail + '</div>' +
            '</div>' +
            '<div class="item-right">' +
              '<div class="num" style="font-weight:700;color:var(--accent-teal);text-align:right">' + escapeHtml(kcal) + '<div style="font-size:10px;color:var(--text-muted);font-weight:400">kcal</div></div>' +
              '<span class="row-chevron">›</span>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

    var woIns = Insights.generateInsights('workout', ui.activeDate, appState, appStateIndex);
    var woScores = woIns.scores;

    return '' +
      '<section class="card">' +
        '<div class="hero-gauge-wrap">' +
          Charts.renderHeroGaugeSvg(woScores.workout.score, '训练', 'var(--accent-emerald)') +
          '<div class="status-tag-strip">' +
            woScores.workout.tags.map(function (tg) {
              return '<span class="status-tag">' + escapeHtml(tg.label) + '<b class="' + escapeHtml(tg.tone) + '">' + escapeHtml(tg.status) + '</b></span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div style="margin-top:10px">' + renderAiInsightCardHtml(woIns) + '</div>' +
      '</section>' +
      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">运动净消耗</div>' +
          '<div class="mini-big num" style="color:var(--accent-teal)">' + summary.netExerciseKcal + ' <span style="font-size:12px;color:var(--text-secondary)">kcal</span></div>' +
          '<div class="mini-sub">已扣除静息代谢</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">力量容量</div>' +
          '<div class="mini-big num">' + summary.strengthVolumeKg + ' <span style="font-size:12px;color:var(--text-secondary)">kg</span></div>' +
          '<div class="mini-sub">重量 × 次数累计</div>' +
        '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="row-between" style="margin-bottom:8px">' +
          '<span class="card-subtitle">快捷模板 · 点击带入</span>' +
          '<div class="row-gap">' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnOpenRestTimer">休息计时</button>' +
            (templates.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" id="btnManageWorkoutTpls">管理</button>' : '') +
          '</div>' +
        '</div>' +
        tplCardsHtml +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">当日训练</h2>' +
          '<div class="row-gap">' +
            (list.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" id="btnSaveWorkoutTpl">存模板</button>' : '') +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnCopyLastWeekWorkout">同上周</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnOpenWorkoutSheet">+ 记训练</button>' +
          '</div>' +
        '</div>' +
        rowsHtml +
      '</section>';
  }

  function openSaveWorkoutTemplateSheet() {
    var list = (appStateIndex && appStateIndex.workoutByDate[ui.activeDate]) || appState.workoutLogs.filter(function (x) { return x.date === ui.activeDate; });
    if (list.length === 0) return showToast('当日暂无训练可存为模板');

    var groups = [];
    list.forEach(function (w) {
      if (w.type === 'strength' && w.muscleGroup && groups.indexOf(w.muscleGroup) === -1) groups.push(w.muscleGroup);
    });
    var defaultName = groups.length > 0 ? (groups.slice(0, 2).join('+') + '分化训练') : '常用训练模板';

    var html = '' +
      '<div class="form-field"><label>模板名称</label><input class="input" id="wtTplNameInput" placeholder="如：背日 / 推日 / 腿日" value="' + escapeHtml(defaultName) + '" /></div>' +
      '<div class="card-subtitle">包含 ' + list.length + ' 项训练（下次套用将自动带入各动作最新重量组数）：</div>' +
      '<div class="item-list">' +
        list.map(function (w) {
          var meta = w.type === 'strength' ? ((w.sets || []).length + ' 组') : ((w.durationMin || 30) + ' 分钟');
          return '<div class="item-row"><span class="item-title">' + escapeHtml(w.name) + '</span><span class="num card-subtitle">' + escapeHtml(meta) + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirmSaveWtTpl">保存到分化模板</button>';

    openSheet('存为训练分化模板', html, function (root) {
      root.querySelector('#btnConfirmSaveWtTpl').addEventListener('click', function () {
        var name = root.querySelector('#wtTplNameInput').value.trim();
        if (!name) return showToast('请输入模板名称');
        var ts = nowIso();
        var tpl = {
          id: uuid(),
          name: name,
          items: list.map(function (w) {
            if (w.type === 'strength') {
              return {
                type: 'strength',
                name: w.name,
                muscleGroup: w.muscleGroup || '力量',
                isUnilateral: Boolean(w.isUnilateral),
                durationMin: w.durationMin || 0,
                sets: (w.sets || []).map(function (s) {
                  var copy = { weightKg: s.weightKg, reps: s.reps };
                  if (s.isDrop) copy.isDrop = true;
                  return copy;
                })
              };
            }
            return {
              type: 'cardio',
              name: w.name,
              activityId: w.activityId,
              intensity: w.intensity,
              met: w.met,
              speedKmh: w.speedKmh,
              inclinePct: w.inclinePct,
              acsmMode: w.acsmMode,
              durationMin: w.durationMin || 30
            };
          }),
          createdAt: ts,
          updatedAt: ts
        };
        DB.putRecord(dbConn, 'workoutTemplates', tpl)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast('已保存分化模板：' + name); });
      });
    });
  }

  function openManageWorkoutTemplatesSheet() {
    var list = appState.workoutTemplates || [];
    var html = list.length === 0
      ? '<div class="empty-state">暂无保存的训练分化模板</div>'
      : '<div class="item-list">' + list.map(function (tpl) {
          return '<div class="item-row">' +
            '<div class="item-main"><div class="item-title">' + escapeHtml(tpl.name) + '</div>' +
            '<div class="item-meta">共 ' + (tpl.items || []).length + ' 项动作</div></div>' +
            '<button type="button" class="icon-del" data-del-wt-tpl="' + escapeHtml(tpl.id) + '" title="删除">✕</button>' +
          '</div>';
        }).join('') + '</div>';

    openSheet('管理训练分化模板', html, function (root) {
      root.querySelectorAll('[data-del-wt-tpl]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          DB.deleteRecord(dbConn, 'workoutTemplates', btn.dataset.delWtTpl)
            .then(reloadFromDB)
            .then(function () { openManageWorkoutTemplatesSheet(); showToast('已删除训练模板'); });
        });
      });
    });
  }

  function applyWorkoutTemplate(tpl) {
    if (!tpl || !Array.isArray(tpl.items) || tpl.items.length === 0) return;
    var ts = nowIso();
    var recs = tpl.items.map(function (item) {
      if (item.type === 'strength') {
        var latest = Calc.getLastStrengthWorkout(item.name, appState.workoutLogs);
        var useSets = (latest && latest.sets && latest.sets.length > 0)
          ? latest.sets
          : (Array.isArray(item.sets) && item.sets.length > 0 ? item.sets : [{ weightKg: 40, reps: 10 }]);
        return {
          id: uuid(),
          date: ui.activeDate,
          type: 'strength',
          name: item.name,
          muscleGroup: item.muscleGroup || '力量',
          isUnilateral: latest ? latest.isUnilateral : Boolean(item.isUnilateral),
          durationMin: item.durationMin || 0,
          sets: useSets.map(function (s) {
            var copy = { weightKg: s.weightKg, reps: s.reps };
            if (s.isDrop) copy.isDrop = true;
            return copy;
          }),
          createdAt: ts,
          updatedAt: ts
        };
      }
      var cardioRec = {
        id: uuid(),
        date: ui.activeDate,
        type: 'cardio',
        name: item.name,
        durationMin: item.durationMin || 30,
        createdAt: ts,
        updatedAt: ts
      };
      if (item.activityId) cardioRec.activityId = item.activityId;
      if (item.intensity) cardioRec.intensity = item.intensity;
      if (typeof item.met === 'number') cardioRec.met = item.met;
      if (typeof item.speedKmh === 'number') cardioRec.speedKmh = item.speedKmh;
      if (typeof item.inclinePct === 'number') cardioRec.inclinePct = item.inclinePct;
      if (item.acsmMode) cardioRec.acsmMode = item.acsmMode;
      return cardioRec;
    });

    DB.putRecords(dbConn, 'workoutLogs', recs)
      .then(reloadFromDB)
      .then(function () { showToast('已一键套用「' + tpl.name + '」（' + recs.length + ' 项）'); });
  }

  function openAddWorkoutSheet(editingWorkout, defaultMuscleGroup) {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var weightKg = summary.effectiveWeightKg;
    var allStrength = getAllStrengthExercises();
    var isEditing = Boolean(editingWorkout);
    var initialMuscle = (!isEditing && defaultMuscleGroup && Cat.MUSCLE_GROUPS.indexOf(defaultMuscleGroup) !== -1)
      ? defaultMuscleGroup
      : '全部';
    var selectedEx = (isEditing && editingWorkout.type === 'strength')
      ? (allStrength.find(function (e) { return e.name === editingWorkout.name; }) || allStrength[0])
      : (initialMuscle !== '全部'
          ? (allStrength.find(function (e) { return e.muscleGroup === initialMuscle; }) || allStrength[0])
          : allStrength[0]);
    function defaultSetsForEx(ex) {
      var prev = Calc.getLastStrengthWorkout(ex && ex.name, appState.workoutLogs);
      if (prev) return { sets: prev.sets, isUnilateral: prev.isUnilateral, lastDate: prev.date };
      if (ex && ex.isBodyweight) {
        return { sets: [{ weightKg: 0, reps: 12 }, { weightKg: 0, reps: 12 }, { weightKg: 0, reps: 10 }], isUnilateral: false, lastDate: null };
      }
      if (ex && ex.isUnilateral) {
        return { sets: [{ weightKg: 10, reps: 12 }, { weightKg: 12.5, reps: 10 }, { weightKg: 12.5, reps: 10 }], isUnilateral: true, lastDate: null };
      }
      return { sets: [{ weightKg: 40, reps: 10 }, { weightKg: 45, reps: 8 }, { weightKg: 45, reps: 8 }], isUnilateral: false, lastDate: null };
    }

    var initPreset = defaultSetsForEx(selectedEx);
    var lastHistoryDate = (!isEditing && initPreset.lastDate) ? initPreset.lastDate : null;
    var activeMuscle = initialMuscle;
    var sets = (isEditing && editingWorkout.type === 'strength' && Array.isArray(editingWorkout.sets) && editingWorkout.sets.length > 0)
      ? editingWorkout.sets.map(function (s) { var o = { weightKg: s.weightKg, reps: s.reps }; if (s.isDrop) o.isDrop = true; return o; })
      : initPreset.sets;

    var html = '' +
      '<div class="segmented" id="wTypeTabs">' +
        '<button type="button" class="active" data-wtype="strength">力量训练</button>' +
        '<button type="button" data-wtype="cardio">有氧训练</button>' +
        '<button type="button" data-wtype="customEx">自定义动作</button>' +
      '</div>' +

      // Strength Pane
      '<div id="wStrengthPane" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="form-field">' +
          '<label>搜索动作（共 ' + allStrength.length + ' 项）</label>' +
          '<input class="input" id="wsSearch" placeholder="如：史密斯 / 哈克 / 悍马机 / 龙门架 / 弯举 / 臀推" />' +
        '</div>' +
        '<div class="chip-row" id="wsMuscleChips">' +
          Cat.MUSCLE_GROUPS.map(function (mg) {
            return '<button type="button" class="chip ' + (mg === activeMuscle ? 'active' : '') + '" data-mg="' + escapeHtml(mg) + '">' + escapeHtml(mg) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="food-pick-list" style="max-height:150px" id="wsExList"></div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>时长 (分钟)</label>' +
            '<input class="input num" id="wsDuration" type="number" min="0" placeholder="选填，默认按组数估" />' +
          '</div>' +
          '<div class="form-field">' +
            '<label>动作计重</label>' +
            '<input type="hidden" id="wsUni" value="no" />' +
            '<div class="pill-group" data-pill-target="wsUni">' +
              '<button type="button" class="active" data-pval="no">双侧</button>' +
              '<button type="button" data-pval="yes">单侧×2</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ws-sets-header">' +
          '<div class="ws-sets-title">组数明细 <span>点组号可切换递减组</span></div>' +
          '<div class="row-gap">' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnAddDropSet">+ 递减组</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnAddSet">+ 加一组</button>' +
          '</div>' +
        '</div>' +
        '<div class="set-col-labels" aria-hidden="true"><span>组</span><span>重量 (kg)</span><span>次数</span><span></span></div>' +
        '<div id="wsSetsContainer" style="display:flex;flex-direction:column;gap:6px"></div>' +
        '<div class="rest-inline-bar" id="wsRestBar">' +
          '<span class="rest-inline-label">组间休息</span>' +
          '<span class="rest-inline-time num" id="wsRestTime">' + (Timer ? Timer.getState().formatted : '01:30') + '</span>' +
          '<div class="row-gap">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-ws-rest="60">60s</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-ws-rest="90">90s</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-ws-rest="120">120s</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btnWsRestToggle">' + (Timer && Timer.getState().running ? '停' : '开') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field">' +
          '<label>自定义净消耗 (kcal)</label>' +
          '<input class="input num" id="wsManualKcal" type="number" min="0" placeholder="选填，不含基础代谢" />' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="wsPreview"></div>' +
        '<div class="row-gap">' +
          (isEditing ? '<button type="button" class="btn btn-danger" data-del-editing-workout="1">删除训练</button>' : '') +
          '<button type="button" class="btn btn-primary" style="flex:1" id="btnSaveStrength">保存力量训练</button>' +
        '</div>' +
      '</div>' +

      // Cardio Pane (ACSM Pace/Speed + Incline)
      '<div id="wCardioPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-field">' +
          '<label>有氧项目</label>' +
          '<select class="input" id="wcActivity">' +
            Cat.BUILTIN_CARDIO.map(function (c) {
              return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div id="wcAcsmFields" class="form-grid">' +
          '<div class="form-field"><label>速度 (km/h)</label><input class="input num" id="wcSpeed" type="number" step="0.1" min="1" max="30" value="9.0" /></div>' +
          '<div class="form-field"><label>坡度 (%)</label><input class="input num" id="wcIncline" type="number" step="0.5" min="0" max="35" value="1.0" /></div>' +
          '<div class="form-field"><label>配速 - 分 (min/km)</label><input class="input num" id="wcPaceMin" type="number" min="2" max="25" value="6" /></div>' +
          '<div class="form-field"><label>配速 - 秒 (sec)</label><input class="input num" id="wcPaceSec" type="number" min="0" max="59" value="40" /></div>' +
        '</div>' +
        '<div id="wcLevelFields" class="form-field" style="display:none">' +
          '<label>强度档位</label>' +
          '<input type="hidden" id="wcIntensity" value="medium" />' +
          '<div class="pill-group" data-pill-target="wcIntensity">' +
            '<button type="button" data-pval="low">低强度</button>' +
            '<button type="button" class="active" data-pval="medium">中强度</button>' +
            '<button type="button" data-pval="high">高强度</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>时长 (分钟)</label><input class="input num" id="wcDuration" type="number" min="1" value="30" /></div>' +
          '<div class="form-field"><label>自定义净消耗 (kcal)</label><input class="input num" id="wcManualKcal" type="number" min="0" placeholder="选填，不含基础代谢" /></div>' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="wcPreview"></div>' +
        '<div class="row-gap">' +
          (isEditing ? '<button type="button" class="btn btn-danger" data-del-editing-workout="1">删除训练</button>' : '') +
          '<button type="button" class="btn btn-primary" style="flex:1" id="btnSaveCardio">保存有氧训练</button>' +
        '</div>' +
      '</div>' +

      // Custom Exercise Pane
      '<div id="wCustomExPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label id="ceFormTitle">新建自定义动作</label><input class="input" id="ceName" placeholder="如：史密斯上斜推胸 / 哈克深蹲" /></div>' +
          '<div class="form-field"><label>所属肌群</label>' +
            '<select class="input" id="ceMuscle"><option value="胸">胸</option><option value="背">背</option><option value="腿">腿</option><option value="肩">肩</option><option value="手臂">手臂</option><option value="核心">核心</option></select>' +
          '</div>' +
          '<div class="form-field"><label>动作计重</label>' +
            '<input type="hidden" id="ceUni" value="no" />' +
            '<div class="pill-group" data-pill-target="ceUni">' +
              '<button type="button" class="active" data-pval="no">双侧</button>' +
              '<button type="button" data-pval="yes">单侧×2</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-primary" style="flex:1" id="btnCreateCustomEx">保存并选择该动作</button>' +
          '<button type="button" class="btn btn-secondary" style="display:none" id="btnCancelEditCe">取消编辑</button>' +
        '</div>' +
        '<div class="card-subtitle" style="margin-top:4px">已保存的自定义动作（修改/删除不影响历史记录）</div>' +
        '<div class="food-pick-list" style="max-height:150px" id="ceManageList"></div>' +
      '</div>';

    openSheet((isEditing ? '编辑训练（' : '记录训练（') + formatShortDate(ui.activeDate) + '）', html, function (root) {
      var exListEl = root.querySelector('#wsExList');
      var wsSearch = root.querySelector('#wsSearch');
      var uniSel = root.querySelector('#wsUni');
      var durInput = root.querySelector('#wsDuration');
      var manInput = root.querySelector('#wsManualKcal');
      var setsWrap = root.querySelector('#wsSetsContainer');
      var wsPreview = root.querySelector('#wsPreview');

      function updateStrengthPreview() {
        var isUni = uniSel.value === 'yes';
        var vol = Calc.calculateStrengthVolume(sets, isUni);
        var est = Calc.calculateStrengthNetKcal(weightKg, Number(durInput.value) || 0, sets.length);
        var man = manInput.value.trim() !== '' ? Number(manInput.value) : null;
        var finalKcal = man !== null && Number.isFinite(man) && man >= 0 ? Math.round(man) : est;
        var histHint = lastHistoryDate ? ' · <span style="opacity:0.85">已带入上次（' + escapeHtml(lastHistoryDate.slice(5)) + '）重量</span>' : '';
        wsPreview.innerHTML = '已选：<strong>' + escapeHtml(selectedEx.name) + '</strong> · 总容量 <strong>' + vol + ' kg</strong>' + (isUni ? '（双边×2）' : '') + histHint + '<br/>净运动消耗（MET 3.5-1）：<strong>' + finalKcal + ' kcal</strong>' + (man !== null ? '（已手动覆盖）' : '');
      }

      function renderExList(kw) {
        var tokens = (kw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
        var allEx = getAllStrengthExercises();
        function matchesExTokens(e) {
          if (tokens.length === 0) return true;
          var haystack = (e.name + ' ' + (e.muscleGroup || '') + ' ' + (e.aliases || '')).toLowerCase();
          return tokens.every(function (t) { return haystack.indexOf(t) !== -1; });
        }
        var baseEx = allEx.filter(function (e) {
          return activeMuscle === '全部' || e.muscleGroup === activeMuscle || (activeMuscle === '自定义' && e.isCustom);
        });
        var filtered = baseEx.filter(matchesExTokens);
        if (tokens.length > 0 && filtered.length === 0 && activeMuscle !== '全部') {
          filtered = allEx.filter(matchesExTokens);
        }
        exListEl.innerHTML = filtered.map(function (e) {
          var isSel = selectedEx && e.id === selectedEx.id;
          return '<button type="button" class="food-pick-item ' + (isSel ? 'selected' : '') + '" data-exid="' + escapeHtml(e.id) + '">' +
            '<span>' + escapeHtml(e.name) + '</span>' +
            '<span class="badge badge-muted">' + escapeHtml(e.muscleGroup) + '</span>' +
          '</button>';
        }).join('') || '<div class="empty-state">未找到动作，可切换到“自定义动作”新增</div>';

        exListEl.querySelectorAll('[data-exid]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            selectedEx = getAllStrengthExercises().find(function (x) { return x.id === btn.dataset.exid; });
            if (!isEditing) {
              var preset = defaultSetsForEx(selectedEx);
              sets = preset.sets;
              lastHistoryDate = preset.lastDate;
              setPillValue(root, 'wsUni', preset.isUnilateral ? 'yes' : 'no');
              renderSets();
            } else {
              setPillValue(root, 'wsUni', selectedEx.isUnilateral ? 'yes' : 'no');
            }
            renderExList(wsSearch.value);
            updateStrengthPreview();
          });
        });
      }

      function renderSets() {
        setsWrap.innerHTML = sets.map(function (s, idx) {
          var isDrop = Boolean(s.isDrop);
          return '<div class="set-row">' +
            '<button type="button" class="set-tag-btn num ' + (isDrop ? 'is-drop' : '') + '" data-toggle-drop="' + idx + '" title="点击切换正式组/递减组">' + (isDrop ? '↓递减' : '#' + (idx + 1)) + '</button>' +
            '<input class="input num" type="number" step="0.5" min="0" data-set-w="' + idx + '" value="' + s.weightKg + '" placeholder="重量 kg" />' +
            '<input class="input num" type="number" step="1" min="1" data-set-r="' + idx + '" value="' + s.reps + '" placeholder="次数" />' +
            '<button type="button" class="icon-del" data-del-set="' + idx + '">✕</button>' +
          '</div>';
        }).join('');

        setsWrap.querySelectorAll('[data-toggle-drop]').forEach(function (el) {
          el.addEventListener('click', function () {
            var i = Number(el.dataset.toggleDrop);
            sets[i].isDrop = !sets[i].isDrop;
            renderSets();
          });
        });
        setsWrap.querySelectorAll('[data-set-w]').forEach(function (el) {
          el.addEventListener('input', function () {
            sets[Number(el.dataset.setW)].weightKg = Math.max(0, Number(el.value) || 0);
            updateStrengthPreview();
          });
        });
        setsWrap.querySelectorAll('[data-set-r]').forEach(function (el) {
          el.addEventListener('input', function () {
            sets[Number(el.dataset.setR)].reps = Math.max(0, Number(el.value) || 0);
            updateStrengthPreview();
          });
        });
        setsWrap.querySelectorAll('[data-del-set]').forEach(function (el) {
          el.addEventListener('click', function () {
            if (sets.length <= 1) return;
            sets.splice(Number(el.dataset.delSet), 1);
            renderSets();
            updateStrengthPreview();
          });
        });
      }

      root.querySelectorAll('#wsMuscleChips button').forEach(function (mBtn) {
        mBtn.addEventListener('click', function () {
          root.querySelectorAll('#wsMuscleChips button').forEach(function (b) { b.classList.remove('active'); });
          mBtn.classList.add('active');
          activeMuscle = mBtn.dataset.mg;
          renderExList(wsSearch.value);
        });
      });

      wsSearch.addEventListener('input', function () { renderExList(wsSearch.value); });
      uniSel.addEventListener('change', updateStrengthPreview);
      durInput.addEventListener('input', updateStrengthPreview);
      manInput.addEventListener('input', updateStrengthPreview);

      root.querySelector('#btnAddSet').addEventListener('click', function () {
        var last = sets[sets.length - 1] || { weightKg: 20, reps: 10 };
        sets.push({ weightKg: last.weightKg, reps: last.reps });
        renderSets();
        updateStrengthPreview();
      });

      root.querySelector('#btnAddDropSet').addEventListener('click', function () {
        var last = sets[sets.length - 1] || { weightKg: 20, reps: 12 };
        var droppedW = Calc.computeDropSetWeight(last.weightKg);
        sets.push({ weightKg: droppedW, reps: last.reps, isDrop: true });
        renderSets();
        updateStrengthPreview();
      });

      root.querySelector('#btnSaveStrength').addEventListener('click', function () {
        var ts = nowIso();
        var man = manInput.value.trim() !== '' ? Number(manInput.value) : undefined;
        if (man !== undefined && (!Number.isFinite(man) || man < 0)) return showToast('手动消耗值不能为负数');
        var rec = {
          id: isEditing ? editingWorkout.id : uuid(),
          date: isEditing ? editingWorkout.date : ui.activeDate,
          type: 'strength',
          name: selectedEx.name,
          muscleGroup: selectedEx.muscleGroup,
          isUnilateral: uniSel.value === 'yes',
          durationMin: Math.max(0, Number(durInput.value) || 0),
          sets: sets.map(function (s) {
            var item = { weightKg: Math.max(0, Number(s.weightKg) || 0), reps: Math.max(1, Number(s.reps) || 1) };
            if (s.isDrop) item.isDrop = true;
            return item;
          }),
          manualNetKcal: typeof man === 'number' ? Math.round(man) : undefined,
          createdAt: isEditing ? editingWorkout.createdAt : ts,
          updatedAt: ts
        };
        var beforeProg = captureProgressionSnapshot();
        var prInfo = isEditing ? { isPR: false } : Insights.detectNewStrengthPR(rec, appState.workoutLogs || [], { isEditing: false });
        DB.putRecord(dbConn, 'workoutLogs', rec)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () {
            announcePositiveFeedback(beforeProg, (isEditing ? '已更新力量训练：' : '已记录力量训练：') + selectedEx.name, { prInfo: prInfo });
          });
      });

      // Custom strength exercise creation + edit/delete management
      var editingCustomExId = null;
      var ceManageList = root.querySelector('#ceManageList');
      var ceFormTitle = root.querySelector('#ceFormTitle');
      var ceSaveBtn = root.querySelector('#btnCreateCustomEx');
      var ceCancelBtn = root.querySelector('#btnCancelEditCe');

      function resetCeForm() {
        editingCustomExId = null;
        ceFormTitle.textContent = '新建自定义动作';
        ceSaveBtn.textContent = '保存并选择该动作';
        ceCancelBtn.style.display = 'none';
        root.querySelector('#ceName').value = '';
        root.querySelector('#ceMuscle').value = '胸';
        setPillValue(root, 'ceUni', 'no');
      }

      function renderCeManageList() {
        var list = appState.customExercises || [];
        if (list.length === 0) {
          ceManageList.innerHTML = '<div class="empty-state">暂无自定义动作</div>';
          return;
        }
        ceManageList.innerHTML = list.map(function (e) {
          return '<div class="item-row">' +
            '<div class="item-main"><div class="item-title">' + escapeHtml(e.name) + ' <span class="badge badge-muted">' + escapeHtml(e.muscleGroup) + '</span></div>' +
            '<div class="item-meta">' + (e.isUnilateral ? '单侧双边×2' : '双侧动作') + '</div></div>' +
            '<div class="item-right">' +
              '<button type="button" class="icon-del" data-edit-ce="' + escapeHtml(e.id) + '" title="编辑">✎</button>' +
              '<button type="button" class="icon-del" data-del-ce="' + escapeHtml(e.id) + '" title="删除">✕</button>' +
            '</div>' +
          '</div>';
        }).join('');

        ceManageList.querySelectorAll('[data-edit-ce]').forEach(function (b) {
          b.addEventListener('click', function () {
            var target = (appState.customExercises || []).find(function (x) { return x.id === b.dataset.editCe; });
            if (!target) return;
            editingCustomExId = target.id;
            ceFormTitle.textContent = '编辑自定义动作';
            ceSaveBtn.textContent = '保存动作修改';
            ceCancelBtn.style.display = 'inline-flex';
            root.querySelector('#ceName').value = target.name;
            root.querySelector('#ceMuscle').value = target.muscleGroup || '胸';
            setPillValue(root, 'ceUni', target.isUnilateral ? 'yes' : 'no');
          });
        });

        ceManageList.querySelectorAll('[data-del-ce]').forEach(function (b) {
          b.addEventListener('click', function () {
            var delId = b.dataset.delCe;
            DB.deleteRecord(dbConn, 'customExercises', delId).then(function () {
              appState.customExercises = appState.customExercises.filter(function (x) { return x.id !== delId; });
              if (editingCustomExId === delId) resetCeForm();
              if (selectedEx && selectedEx.id === delId) {
                selectedEx = getAllStrengthExercises()[0];
              }
              renderCeManageList();
              renderExList(wsSearch.value);
              updateStrengthPreview();
              showToast('已删除自定义动作（历史训练记录不受影响）');
            });
          });
        });
      }

      ceCancelBtn.addEventListener('click', resetCeForm);

      ceSaveBtn.addEventListener('click', function () {
        var name = root.querySelector('#ceName').value.trim();
        if (!name) return showToast('请输入动作名称');
        var ts = nowIso();
        var existing = editingCustomExId
          ? (appState.customExercises || []).find(function (x) { return x.id === editingCustomExId; })
          : null;
        var savedEx = {
          id: existing ? existing.id : uuid(),
          name: name,
          muscleGroup: root.querySelector('#ceMuscle').value,
          isUnilateral: root.querySelector('#ceUni').value === 'yes',
          isBodyweight: false,
          isCustom: true,
          createdAt: existing ? existing.createdAt : ts,
          updatedAt: ts
        };
        DB.putRecord(dbConn, 'customExercises', savedEx).then(function () {
          if (existing) {
            Object.assign(existing, savedEx);
          } else {
            appState.customExercises.push(savedEx);
          }
          selectedEx = savedEx;
          setPillValue(root, 'wsUni', savedEx.isUnilateral ? 'yes' : 'no');
          resetCeForm();
          renderCeManageList();
          root.querySelector('#wTypeTabs button[data-wtype="strength"]').click();
          renderExList('');
          updateStrengthPreview();
          showToast(existing ? '已更新自定义动作' : '已保存到自定义动作库');
        });
      });
      renderCeManageList();

      // Cardio logic (ACSM speed/pace + incline)
      var actSel = root.querySelector('#wcActivity');
      var acsmBox = root.querySelector('#wcAcsmFields');
      var levelBox = root.querySelector('#wcLevelFields');
      var speedEl = root.querySelector('#wcSpeed');
      var inclineEl = root.querySelector('#wcIncline');
      var paceMinEl = root.querySelector('#wcPaceMin');
      var paceSecEl = root.querySelector('#wcPaceSec');
      var intSel = root.querySelector('#wcIntensity');
      var cDur = root.querySelector('#wcDuration');
      var cMan = root.querySelector('#wcManualKcal');
      var cPrev = root.querySelector('#wcPreview');

      function syncPaceFromSpeed() {
        var sp = Number(speedEl.value);
        var pSec = Calc.speedKmhToPaceSec(sp);
        if (pSec) {
          paceMinEl.value = Math.floor(pSec / 60);
          paceSecEl.value = pSec % 60;
        }
      }

      function syncSpeedFromPace() {
        var m = Number(paceMinEl.value) || 0;
        var s = Number(paceSecEl.value) || 0;
        var totalSec = m * 60 + s;
        if (totalSec > 0) {
          var sp = Calc.paceSecToSpeedKmh(totalSec);
          if (sp) speedEl.value = sp;
        }
      }

      function updateCardioModeUI() {
        var act = Cat.BUILTIN_CARDIO.find(function (x) { return x.id === actSel.value; });
        var isAcsm = act.inputMode === 'acsm';
        acsmBox.style.display = isAcsm ? 'grid' : 'none';
        levelBox.style.display = isAcsm ? 'none' : 'flex';
        if (isAcsm) {
          speedEl.value = act.defaultSpeedKmh;
          inclineEl.value = act.defaultInclinePct;
          syncPaceFromSpeed();
        }
        updateCardioPreview();
      }

      function updateCardioPreview() {
        var act = Cat.BUILTIN_CARDIO.find(function (x) { return x.id === actSel.value; });
        var dur = Number(cDur.value) || 0;
        var man = cMan.value.trim() !== '' ? Number(cMan.value) : null;
        if (act.inputMode === 'acsm') {
          var sp = Number(speedEl.value) || 0;
          var inc = Math.max(0, Number(inclineEl.value) || 0);
          var met = Calc.calculateACSMMet(sp, inc, act.acsmMode);
          var est = Calc.calculateCardioNetKcal(met, weightKg, dur);
          var dist = Math.round(sp * (dur / 60) * 100) / 100;
          var paceStr = Calc.formatPace(Calc.speedKmhToPaceSec(sp));
          var finalKcal = man !== null && Number.isFinite(man) && man >= 0 ? Math.round(man) : est;
          cPrev.innerHTML = 'ACSM 公式：速度 ' + sp + ' km/h（配速 ' + paceStr + '）· 坡度 ' + inc + '% · 约 ' + dist + ' km<br/>MET = ' + met + '（净系数 ' + Math.max(0, met - 1).toFixed(1) + '）→ 净消耗 <strong>' + finalKcal + ' kcal</strong>' + (man !== null ? '（已手动覆盖）' : '');
        } else {
          var metLvl = act.mets[intSel.value];
          var estLvl = Calc.calculateCardioNetKcal(metLvl, weightKg, dur);
          var finalLvl = man !== null && Number.isFinite(man) && man >= 0 ? Math.round(man) : estLvl;
          cPrev.innerHTML = 'MET = ' + metLvl + '（净系数 ' + (metLvl - 1).toFixed(1) + '）<br/>净运动消耗：<strong>' + finalLvl + ' kcal</strong>' + (man !== null ? '（已手动覆盖）' : '');
        }
      }

      actSel.addEventListener('change', updateCardioModeUI);
      speedEl.addEventListener('input', function () { syncPaceFromSpeed(); updateCardioPreview(); });
      inclineEl.addEventListener('input', updateCardioPreview);
      paceMinEl.addEventListener('input', function () { syncSpeedFromPace(); updateCardioPreview(); });
      paceSecEl.addEventListener('input', function () { syncSpeedFromPace(); updateCardioPreview(); });
      intSel.addEventListener('change', updateCardioPreview);
      cDur.addEventListener('input', updateCardioPreview);
      cMan.addEventListener('input', updateCardioPreview);

      root.querySelector('#btnSaveCardio').addEventListener('click', function () {
        var act = Cat.BUILTIN_CARDIO.find(function (x) { return x.id === actSel.value; });
        var dur = Number(cDur.value) || 0;
        if (dur <= 0) return showToast('请输入大于 0 的时长');
        var man = cMan.value.trim() !== '' ? Number(cMan.value) : undefined;
        if (man !== undefined && (!Number.isFinite(man) || man < 0)) return showToast('手动消耗值不能为负数');
        var ts = nowIso();
        var rec = {
          id: isEditing ? editingWorkout.id : uuid(),
          date: isEditing ? editingWorkout.date : ui.activeDate,
          type: 'cardio',
          name: act.name,
          durationMin: dur,
          manualNetKcal: typeof man === 'number' ? Math.round(man) : undefined,
          createdAt: isEditing ? editingWorkout.createdAt : ts,
          updatedAt: ts
        };
        if (act.inputMode === 'acsm') {
          var sp = Number(speedEl.value);
          var inc = Number(inclineEl.value);
          if (!Number.isFinite(sp) || sp < 1 || sp > 30) return showToast('速度需在 1 ~ 30 km/h 之间');
          if (!Number.isFinite(inc) || inc < 0 || inc > 35) return showToast('坡度需在 0% ~ 35% 之间');
          rec.acsmMode = act.acsmMode;
          rec.speedKmh = sp;
          rec.inclinePct = inc;
          rec.met = Calc.calculateACSMMet(sp, inc, act.acsmMode);
        } else {
          rec.intensity = intSel.value;
          rec.met = act.mets[intSel.value];
        }
        var beforeProg = captureProgressionSnapshot();
        DB.putRecord(dbConn, 'workoutLogs', rec)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () {
            announcePositiveFeedback(beforeProg, (isEditing ? '已更新有氧训练：' : '已记录有氧训练：') + act.name);
          });
      });

      root.querySelectorAll('#wTypeTabs button').forEach(function (b) {
        b.addEventListener('click', function () {
          root.querySelectorAll('#wTypeTabs button').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          var t = b.dataset.wtype;
          root.querySelector('#wStrengthPane').style.display = t === 'strength' ? 'flex' : 'none';
          root.querySelector('#wCardioPane').style.display = t === 'cardio' ? 'flex' : 'none';
          root.querySelector('#wCustomExPane').style.display = t === 'customEx' ? 'flex' : 'none';
        });
      });

      root.querySelectorAll('[data-del-editing-workout]').forEach(function (delBtn) {
        delBtn.addEventListener('click', function () {
          if (!isEditing) return;
          deleteRecordWithUndo('workoutLogs', editingWorkout, '已删除训练记录', true);
        });
      });

      var unsubRest = null;
      if (Timer) {
        var wsRestTime = root.querySelector('#wsRestTime');
        var wsRestToggle = root.querySelector('#btnWsRestToggle');
        unsubRest = Timer.subscribe(function (st) {
          if (wsRestTime) wsRestTime.textContent = st.formatted;
          if (wsRestToggle) wsRestToggle.textContent = st.running ? '停' : '开';
        });
        root.querySelectorAll('[data-ws-rest]').forEach(function (btn) {
          btn.addEventListener('click', function () { Timer.start(Number(btn.dataset.wsRest)); });
        });
        if (wsRestToggle) {
          wsRestToggle.addEventListener('click', function () {
            if (Timer.getState().running) Timer.pause();
            else Timer.resume();
          });
        }
      }

      renderExList('');
      renderSets();
      if (isEditing && editingWorkout.type === 'strength') {
        setPillValue(root, 'wsUni', editingWorkout.isUnilateral ? 'yes' : 'no');
        if (editingWorkout.durationMin) durInput.value = editingWorkout.durationMin;
        if (typeof editingWorkout.manualNetKcal === 'number') manInput.value = editingWorkout.manualNetKcal;
        root.querySelector('#btnSaveStrength').textContent = '保存修改';
      } else {
        setPillValue(root, 'wsUni', initPreset.isUnilateral ? 'yes' : 'no');
      }
      updateStrengthPreview();
      updateCardioModeUI();
      if (isEditing && editingWorkout.type === 'cardio') {
        root.querySelector('#wTypeTabs button[data-wtype="cardio"]').click();
        var matchCardio = Cat.BUILTIN_CARDIO.find(function (c) { return c.name === editingWorkout.name; });
        if (matchCardio) {
          actSel.value = matchCardio.id;
          updateCardioModeUI();
        }
        if (typeof editingWorkout.speedKmh === 'number') {
          speedEl.value = editingWorkout.speedKmh;
          syncPaceFromSpeed();
        }
        if (typeof editingWorkout.inclinePct === 'number') inclineEl.value = editingWorkout.inclinePct;
        if (editingWorkout.intensity) setPillValue(root, 'wcIntensity', editingWorkout.intensity);
        if (editingWorkout.durationMin) cDur.value = editingWorkout.durationMin;
        if (typeof editingWorkout.manualNetKcal === 'number') cMan.value = editingWorkout.manualNetKcal;
        root.querySelector('#btnSaveCardio').textContent = '保存修改';
        updateCardioPreview();
      }
      return unsubRest;
    });
  }

  // =========================================================================
  // TAB 4: BODY & SLEEP RECORDS
  // =========================================================================
  function renderRecordsTab() {
    var existingBody = appState.bodyLogs.find(function (b) { return b.date === ui.activeDate; }) || {};
    var daySleeps = appState.sleepLogs.filter(function (s) { return s.date === ui.activeDate; });
    var recentBodies = appState.bodyLogs.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8);
    var curProfile = Calc.getEffectiveProfile(ui.activeDate, appState.profileSnapshots);
    var effW = Calc.getEffectiveWeight(ui.activeDate, appState.bodyLogs, curProfile.initialWeightKg);
    var circStatus = Calc.getWeeklyCircumferenceStatus(ui.activeDate, appState.bodyLogs);
    var circOpenAttr = (circStatus.hasToday || circStatus.isDue) ? ' open' : '';
    var circBadgeHtml = circStatus.hasToday
      ? '<span class="badge badge-teal">今日已测</span>'
      : circStatus.lastDate === null
        ? '<span class="badge badge-amber">建议每周 1 次</span>'
        : circStatus.isDue
          ? '<span class="badge badge-amber">距上次 ' + circStatus.daysSince + ' 天 · 建议测量</span>'
          : '<span class="badge badge-muted">距上次 ' + circStatus.daysSince + ' 天</span>';

    var defaultBedDate = Calc.addDays(ui.activeDate, -1);
    var recBmi = Insights.computeBmiStatus(curProfile.heightCm, effW);
    var sleepIns = Insights.generateInsights('sleep', ui.activeDate, appState, appStateIndex);
    var sleepScores = sleepIns.scores;

    var bodyPane = '' +
      (recBmi ? '<section class="card" id="btnRecBodyDetail" role="button" tabindex="0" style="cursor:pointer">' +
        '<div class="card-header"><h2 class="card-title">BMI 水平 · ' + escapeHtml(recBmi.levelLabel) + '</h2><span class="card-subtitle num">身高体重详情 ›</span></div>' +
        '<div class="row-between" style="margin-bottom:8px">' +
          '<strong class="num" style="font-size:22px">' + escapeHtml(effW) + ' <small style="font-size:12px;color:var(--text-muted);font-weight:500">kg · BMI ' + recBmi.bmi + '</small></strong>' +
          '<span class="card-subtitle num">标准 ' + recBmi.healthyMinKg + '~' + recBmi.healthyMaxKg + ' kg</span>' +
        '</div>' +
        '<div class="seg-bar-wrap">' +
          '<div class="seg-bar-grid cols-4">' +
            ['c-sky', 'c-teal', 'c-amber', 'c-rose'].map(function (c, i) { return '<span class="seg-cell ' + c + (i === recBmi.segIndex ? ' active' : '') + '"></span>'; }).join('') +
          '</div>' +
          '<div class="seg-pointer" style="left:' + recBmi.markerPct + '%"></div>' +
          '<div class="seg-labels cols-4">' +
            ['偏瘦', '标准', '偏胖', '肥胖'].map(function (lb, i) { return '<span class="' + (i === recBmi.segIndex ? 'active' : '') + '">' + lb + '</span>'; }).join('') +
          '</div>' +
        '</div>' +
      '</section>' : '') +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">体重与体脂</h2>' +
            '<div class="card-subtitle">日常记体重即可，体脂可参考下方估值</div>' +
          '</div>' +
          '<span class="badge badge-muted num">' + formatShortDate(ui.activeDate) + '</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>体重 (kg)</label><input class="input num" id="inWeight" type="number" step="0.1" min="25" max="250" value="' + (existingBody.weightKg != null ? escapeHtml(existingBody.weightKg) : '') + '" placeholder="上次 ' + escapeHtml(effW) + ' kg" /></div>' +
          '<div class="form-field"><label>体脂率 (%)</label><input class="input num" id="inBodyFat" type="number" step="0.1" min="3" max="60" value="' + (existingBody.bodyFatPct != null ? escapeHtml(existingBody.bodyFatPct) : '') + '" placeholder="选填 / 点下方填入" /></div>' +
        '</div>' +
        '<div class="bf-est-box" id="bfEstimateBox"></div>' +
        '<details class="weekly-circ-box"' + circOpenAttr + '>' +
          '<summary>' +
            '<span>身体围度</span>' +
            circBadgeHtml +
          '</summary>' +
          '<div class="weekly-circ-inner">' +
            '<div class="card-subtitle" style="margin-bottom:8px">' +
              (circStatus.lastDate ? '上次：' + escapeHtml(circStatus.lastDate) + ' · 下次建议：' + escapeHtml(circStatus.nextSuggestedDate) + '（填腰围可提升体脂估算精度）' : '围度变化较慢，每周固定一天空腹测量即可。') +
            '</div>' +
            '<div class="form-grid">' +
              '<div class="form-field"><label>腰围 (cm)</label><input class="input num" id="inWaist" type="number" step="0.1" min="1" max="250" value="' + (existingBody.waistCm != null ? escapeHtml(existingBody.waistCm) : '') + '" placeholder="' + (circStatus.lastWaistCm ? '上次 ' + escapeHtml(circStatus.lastWaistCm) : '选填') + '" /></div>' +
              '<div class="form-field"><label>胸围 (cm)</label><input class="input num" id="inChest" type="number" step="0.1" min="1" max="250" value="' + (existingBody.chestCm != null ? escapeHtml(existingBody.chestCm) : '') + '" placeholder="选填" /></div>' +
              '<div class="form-field"><label>臀围 (cm)</label><input class="input num" id="inHip" type="number" step="0.1" min="1" max="250" value="' + (existingBody.hipCm != null ? escapeHtml(existingBody.hipCm) : '') + '" placeholder="选填" /></div>' +
              '<div class="form-field"><label>左臂围 (cm)</label><input class="input num" id="inLeftArm" type="number" step="0.1" min="1" max="250" value="' + (existingBody.leftArmCm != null ? escapeHtml(existingBody.leftArmCm) : (existingBody.armCm != null ? escapeHtml(existingBody.armCm) : '')) + '" placeholder="选填" /></div>' +
              '<div class="form-field"><label>右臂围 (cm)</label><input class="input num" id="inRightArm" type="number" step="0.1" min="1" max="250" value="' + (existingBody.rightArmCm != null ? escapeHtml(existingBody.rightArmCm) : (existingBody.armCm != null ? escapeHtml(existingBody.armCm) : '')) + '" placeholder="选填" /></div>' +
              '<div class="form-field"><label>左大腿围 (cm)</label><input class="input num" id="inLeftThigh" type="number" step="0.1" min="1" max="250" value="' + (existingBody.leftThighCm != null ? escapeHtml(existingBody.leftThighCm) : (existingBody.thighCm != null ? escapeHtml(existingBody.thighCm) : '')) + '" placeholder="选填" /></div>' +
              '<div class="form-field full"><label>右大腿围 (cm)</label><input class="input num" id="inRightThigh" type="number" step="0.1" min="1" max="250" value="' + (existingBody.rightThighCm != null ? escapeHtml(existingBody.rightThighCm) : (existingBody.thighCm != null ? escapeHtml(existingBody.thighCm) : '')) + '" placeholder="选填" /></div>' +
            '</div>' +
          '</div>' +
        '</details>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:12px" id="btnSaveBody">保存身体数据</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">近期记录</h3><span class="card-subtitle">点击可跳转编辑该日</span></div>' +
        (recentBodies.length === 0
          ? '<div class="empty-state">暂无身体记录</div>'
          : '<div class="item-list">' + recentBodies.map(function (b) {
              var circ = formatBodyCircSummary(b);
              return '<div class="item-row item-row-tap" data-jump-body-date="' + escapeHtml(b.date) + '" role="button" tabindex="0">' +
                '<div class="item-main">' +
                  '<div class="item-title num">' + escapeHtml(b.date) + ' · <strong>' + (hasValidWeight(b) ? escapeHtml(b.weightKg) + ' kg' : (circ.length ? '围度记录' : '—')) + '</strong>' + (b.bodyFatPct != null ? ' <span class="badge badge-muted">体脂 ' + escapeHtml(b.bodyFatPct) + '%</span>' : '') + '</div>' +
                  (circ.length ? '<div class="item-meta num">' + escapeHtml(circ.join(' · ')) + ' cm</div>' : '') +
                '</div>' +
                '<button type="button" class="icon-del" data-del-body="' + escapeHtml(b.id) + '" title="删除">✕</button>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>';

    var sleepPane = '' +
      '<section class="card">' +
        '<div class="hero-gauge-wrap">' +
          Charts.renderHeroGaugeSvg(sleepScores.sleep.score, '睡眠', 'var(--accent-indigo)') +
          '<div class="status-tag-strip">' +
            sleepScores.sleep.tags.map(function (tg) {
              return '<span class="status-tag">' + escapeHtml(tg.label) + '<b class="' + escapeHtml(tg.tone) + '">' + escapeHtml(tg.status) + '</b></span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div style="margin-top:10px">' + renderAiInsightCardHtml(sleepIns) + '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">记录睡眠</h2>' +
            '<div class="card-subtitle">选定入睡与起床日期，自动计算跨日时长</div>' +
          '</div>' +
          '<span class="badge badge-indigo">归起床日</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>入睡日期</label><input class="input num" id="inBedDate" type="date" value="' + escapeHtml(defaultBedDate) + '" /></div>' +
          '<div class="form-field"><label>入睡时间</label><input class="input num" id="inBedTime" type="time" value="23:30" /></div>' +
          '<div class="form-field"><label>起床日期</label><input class="input num" id="inWakeDate" type="date" value="' + escapeHtml(ui.activeDate) + '" /></div>' +
          '<div class="form-field"><label>起床时间</label><input class="input num" id="inWakeTime" type="time" value="07:05" /></div>' +
          '<div class="form-field full"><label>睡眠类型</label>' +
            '<input type="hidden" id="inSleepMain" value="main" />' +
            '<div class="pill-group" data-pill-target="inSleepMain">' +
              '<button type="button" class="active" data-pval="main">主睡眠</button>' +
              '<button type="button" data-pval="nap">午休小睡</button>' +
            '</div>' +
          '</div>' +
          '<div class="form-field full"><label>睡眠质量</label>' +
            '<input type="hidden" id="inSleepQuality" value="4" />' +
            '<div class="pill-group" data-pill-target="inSleepQuality">' +
              '<button type="button" data-pval="5">5 极佳</button>' +
              '<button type="button" class="active" data-pval="4">4 良好</button>' +
              '<button type="button" data-pval="3">3 一般</button>' +
              '<button type="button" data-pval="2">2 较差</button>' +
              '<button type="button" data-pval="1">1 很差</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div id="sleepDurationPreview" style="margin-top:10px"></div>' +
        '<div class="form-field" style="margin-top:10px"><label>状态标签（可多选）</label>' +
          '<div class="chip-row" id="sleepTagChips">' +
            SLEEP_TAGS.map(function (tg) { return '<button type="button" class="chip" data-stag="' + tg + '">' + tg + '</button>'; }).join('') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:12px" id="btnSaveSleep">保存睡眠记录</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">' + formatShortDate(ui.activeDate) + ' 睡眠</h3></div>' +
        (daySleeps.length === 0
          ? '<div class="empty-state">当日暂无睡眠记录</div>'
          : '<div class="item-list">' + daySleeps.map(function (s) {
              var resolved = Calc.resolveSleepDates(s) || { bedDate: s.date, wakeDate: s.date };
              var dur = Calc.calculateSleepDurationMin(s.bedTime, s.wakeTime, resolved.bedDate, resolved.wakeDate);
              var dateSpanText = resolved.bedDate !== resolved.wakeDate
                ? resolved.bedDate.slice(5).replace('-', '/') + ' ' + s.bedTime + ' → ' + resolved.wakeDate.slice(5).replace('-', '/') + ' ' + s.wakeTime
                : resolved.wakeDate.slice(5).replace('-', '/') + ' ' + s.bedTime + ' → ' + s.wakeTime;
              return '<div class="item-row item-row-tap" data-edit-sleep="' + escapeHtml(s.id) + '" role="button" tabindex="0">' +
                '<div class="item-main">' +
                  '<div class="item-title num">' + escapeHtml(dateSpanText) + ' · ' + formatDuration(dur) +
                    ' <span class="badge ' + (s.isMain ? 'badge-indigo' : 'badge-muted') + '">' + (s.isMain ? '主睡' : '小睡') + '</span>' +
                  '</div>' +
                  '<div class="item-meta">质量 ' + escapeHtml(s.quality) + '/5' + (s.tags && s.tags.length ? ' · ' + escapeHtml(s.tags.join('、')) : '') + '</div>' +
                '</div>' +
                '<div class="item-right">' +
                  '<span class="row-chevron">›</span>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>';

    return '' +
      '<div class="segmented" id="recSubTabs">' +
        '<button type="button" class="' + (ui.recordsSubTab === 'body' ? 'active' : '') + '" data-rsub="body">身体数据</button>' +
        '<button type="button" class="' + (ui.recordsSubTab === 'sleep' ? 'active' : '') + '" data-rsub="sleep">睡眠记录</button>' +
      '</div>' +
      (ui.recordsSubTab === 'body' ? bodyPane : sleepPane);
  }

  // =========================================================================
  // TAB 5: 7-DAY CYCLE (Unlimited History) & SETTINGS
  // =========================================================================
  function renderDeltaText(cur, prev, unit, prefMode) {
    if (cur == null || prev == null) return '<span class="delta-neutral">上周期 —</span>';
    var diff = Math.round((cur - prev) * 10) / 10;
    if (diff === 0) return '<span class="delta-neutral">持平</span>';
    var sign = diff > 0 ? '+' : '';
    var cls = 'delta-neutral';
    if (prefMode === true || prefMode === 'lower') {
      cls = diff < 0 ? 'delta-down' : 'delta-up';
    } else if (prefMode === false || prefMode === 'higher') {
      cls = diff > 0 ? 'delta-down' : 'delta-up';
    } else if (prefMode === 'maintain') {
      cls = Math.abs(diff) <= 0.5 ? 'delta-down' : 'delta-neutral';
    }
    return '<span class="' + cls + ' num">较上周期 ' + sign + diff + (unit || '') + '</span>';
  }

  function renderCalorieSvg(dailySummaries, cutoffDate) {
    return Charts.renderCalorieSvg(dailySummaries, cutoffDate);
  }

  function renderCycleTab() {
    var baseAnchor = Calc.addDays(ui.todayDate, ui.cycleOffset * 7);
    var curRange = Calc.getCycleRange(baseAnchor, appState.cycleSettings.mode, appState.cycleSettings.customStartDate || ui.todayDate);
    var prevStart = Calc.addDays(curRange.startDate, -7);
    var prevEnd = Calc.addDays(curRange.endDate, -7);

    var cur = Calc.summarizeCycle(curRange.startDate, curRange.endDate, ui.todayDate, appState, appStateIndex);
    var prev = Calc.summarizeCycle(prevStart, prevEnd, ui.todayDate, appState, appStateIndex);
    var profileRefDate = cur.isInProgress ? ui.todayDate : cur.endDate;
    var curProfile = Calc.getEffectiveProfile(profileRefDate, appState.profileSnapshots);
    var goalInfo = Calc.GOAL_DEFAULTS[curProfile.goalMode] || Calc.GOAL_DEFAULTS.maintain;
    var weightDeltaMode = curProfile.goalMode === 'fat_loss'
      ? 'lower'
      : curProfile.goalMode === 'muscle_gain'
        ? 'higher'
        : 'maintain';

    var backupStatus = Calc.getBackupReminderStatus(appState, ui.todayDate, 7);
    var backupBannerHtml = backupStatus.shouldRemind
      ? '<section class="card backup-remind-card">' +
          '<div class="row-between">' +
            '<div>' +
              '<div class="item-title">本地数据备份提醒</div>' +
              '<div class="card-subtitle">' + (backupStatus.daysSince === null ? '尚未导出过本地备份，建议定期保存以防清理缓存丢失' : '距上次导出已过去 ' + backupStatus.daysSince + ' 天（上次 ' + escapeHtml(backupStatus.lastBackupDate) + '）') + '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnBackupRemindExport">立即备份</button>' +
          '</div>' +
        '</section>'
      : '';

    var weightEndDate = cur.isInProgress ? ui.todayDate : cur.endDate;
    var weightTrendData = Calc.getWeightTrendPoints(appState.bodyLogs, weightEndDate, ui.weightRangeDays);
    var weightTrendMeta = ui.weightRangeDays === 7
      ? '点击数据点可跳转该日'
      : (weightTrendData.deltaKg != null
          ? '近 ' + ui.weightRangeDays + ' 天 ' + (weightTrendData.deltaKg > 0 ? '+' : '') + weightTrendData.deltaKg + ' kg（' + weightTrendData.points.length + ' 次记录）'
          : '近 ' + ui.weightRangeDays + ' 天（' + weightTrendData.points.length + ' 次记录）');

    var loggedExList = Calc.getLoggedStrengthExerciseNames(appState.workoutLogs);
    if (loggedExList.length > 0 && (!ui.progressExercise || !loggedExList.some(function (x) { return x.name === ui.progressExercise; }))) {
      ui.progressExercise = loggedExList[0].name;
    }
    var exSeries = ui.progressExercise
      ? Calc.getExerciseProgressSeries(ui.progressExercise, appState.workoutLogs, 20)
      : { exerciseName: '', points: [], prWeightKg: null, prEst1RM: null, prVolumeKg: null };
    var prLabel = ui.progressMetric === 'est1RM'
      ? (exSeries.prEst1RM != null ? 'PR 1RM ' + exSeries.prEst1RM + ' kg' : '')
      : ui.progressMetric === 'volumeKg'
        ? (exSeries.prVolumeKg != null ? 'PR 容量 ' + exSeries.prVolumeKg + ' kg' : '')
        : (exSeries.prWeightKg != null ? 'PR 最大 ' + exSeries.prWeightKg + ' kg' : '');

    var circRows = [
      { key: 'waistCm', name: '腰围' },
      { key: 'chestCm', name: '胸围' },
      { key: 'hipCm', name: '臀围' },
      { key: 'leftArmCm', name: '左臂围' },
      { key: 'rightArmCm', name: '右臂围' },
      { key: 'leftThighCm', name: '左大腿围' },
      { key: 'rightThighCm', name: '右大腿围' }
    ].map(function (c) {
      var vCur = cur.latestCircumferences[c.key];
      var vPrev = prev.latestCircumferences[c.key];
      var diffText = vCur != null && vPrev != null
        ? ((vCur - vPrev > 0 ? '+' : '') + (Math.round((vCur - vPrev) * 10) / 10) + ' cm')
        : '—';
      return '<tr><td>' + c.name + '</td><td class="right num">' + (vCur != null ? escapeHtml(vCur) + ' cm' : '—') + '</td><td class="right num" style="color:var(--text-secondary)">' + (vPrev != null ? escapeHtml(vPrev) + ' cm' : '—') + '</td><td class="right num">' + diffText + '</td></tr>';
    }).join('');

    var persistBadge = persistenceStatus === 'granted'
      ? '<span class="badge badge-teal">本地持久化已开启</span>'
      : persistenceStatus === 'denied'
        ? '<span class="badge badge-amber">建议添加到主屏幕并定期备份</span>'
        : '<span class="badge badge-muted">IndexedDB 本地存储</span>';

    return '' +
      backupBannerHtml +
      '<section class="card">' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<div>' +
            '<h2 class="card-title">周期复盘</h2>' +
            '<div class="card-subtitle num">' + cur.startDate + ' ~ ' + cur.endDate + '</div>' +
          '</div>' +
          '<span class="badge ' + (cur.isInProgress ? 'badge-amber' : 'badge-teal') + '">' +
            (cur.isInProgress ? '第 ' + cur.elapsedDays + '/7 天' : (ui.cycleOffset > 0 ? '未来周期' : '已完成')) +
          '</span>' +
        '</div>' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnPrevCycle">‹ 上一周期</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnCurrentCycle"' + (ui.cycleOffset === 0 ? ' disabled style="opacity:0.45"' : '') + '>回当前</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnNextCycle">下一周期 ›</button>' +
        '</div>' +
        '<div class="row-between">' +
          '<span class="card-subtitle">周期模式：' + (appState.cycleSettings.mode === 'natural_week' ? '自然周（周一~周日）' : '自定义每7天') + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnToggleCycleMode">切换</button>' +
        '</div>' +
        (appState.cycleSettings.mode === 'custom_7d'
          ? '<div class="row-between" style="margin-top:8px">' +
              '<label class="card-subtitle" for="customCycleStartInput">起始日期</label>' +
              '<input class="input num" id="customCycleStartInput" type="date" style="width:auto;padding:5px 8px" value="' + escapeHtml(appState.cycleSettings.customStartDate || ui.todayDate) + '" />' +
            '</div>'
          : '') +
      '</section>' +

      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">体重均值 · ' + cur.weightLoggedDays + '/7 天</div>' +
          '<div class="mini-big num">' + (cur.avgWeightKg != null ? cur.avgWeightKg + ' kg' : '—') + '</div>' +
          '<div class="mini-sub">' + renderDeltaText(cur.avgWeightKg, prev.avgWeightKg, ' kg', weightDeltaMode) + '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">体脂均值 · ' + cur.bodyFatLoggedDays + '/7 天</div>' +
          '<div class="mini-big num">' + (cur.avgBodyFatPct != null ? cur.avgBodyFatPct + '%' : '—') + '</div>' +
          '<div class="mini-sub">' + renderDeltaText(cur.avgBodyFatPct, prev.avgBodyFatPct, '%', true) + '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">累计净热量 · ' + cur.dietCompleteCount + '/7 天</div>' +
          '<div class="mini-big num" style="color:' + (cur.cumulativeNetBalanceKcal != null && cur.cumulativeNetBalanceKcal <= 0 ? 'var(--accent-teal)' : 'var(--accent-amber)') + '">' +
            (cur.cumulativeNetBalanceKcal != null ? (cur.cumulativeNetBalanceKcal > 0 ? '+' : '') + cur.cumulativeNetBalanceKcal : '—') +
          '</div>' +
          '<div class="mini-sub">' +
            '<span class="mini-sub-line">' + (cur.isInProgress ? '截至第 ' + cur.elapsedDays + ' 天' : '蛋白达标 ' + cur.proteinMetDays + '/' + cur.dietCompleteCount + ' 天') + '</span>' +
            (cur.isInProgress ? '<span class="mini-sub-line">蛋白达标 ' + cur.proteinMetDays + '/' + cur.dietCompleteCount + ' 天</span>' : '') +
            (cur.dietIncompleteCount > 0 ? '<span class="mini-sub-line">' + cur.dietIncompleteCount + ' 天未打卡不计入</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">训练汇总</div>' +
          '<div class="mini-big num">' + cur.workoutDays + ' <span style="font-size:12px;color:var(--text-secondary)">天</span></div>' +
          '<div class="mini-sub num">净消耗 ' + cur.totalNetExerciseKcal + ' kcal<br/>容量 ' + cur.totalStrengthVolumeKg + ' kg</div>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">热量摄入</h3><span class="card-subtitle">点击柱条跳该日 · 虚线目标</span></div>' +
        renderCalorieSvg(cur.dailySummaries, cur.isInProgress ? ui.todayDate : null) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">体重趋势</h3><div class="card-subtitle num">' + escapeHtml(weightTrendMeta) + '</div></div>' +
          '<div class="range-pills" id="weightRangeTabs">' +
            '<button type="button" class="' + (ui.weightRangeDays === 7 ? 'active' : '') + '" data-wrange="7">7天</button>' +
            '<button type="button" class="' + (ui.weightRangeDays === 30 ? 'active' : '') + '" data-wrange="30">30天</button>' +
            '<button type="button" class="' + (ui.weightRangeDays === 90 ? 'active' : '') + '" data-wrange="90">90天</button>' +
          '</div>' +
        '</div>' +
        Charts.renderWeightTrendSvg(weightTrendData, cur.dailySummaries, cur.isInProgress ? ui.todayDate : null) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">动作进步曲线</h3><div class="card-subtitle">追踪渐进超负荷与个人 PR</div></div>' +
          (prLabel ? '<span class="badge badge-amber num">' + escapeHtml(prLabel) + '</span>' : '') +
        '</div>' +
        (loggedExList.length === 0
          ? '<div class="empty-state">记录力量训练后即可查看各动作的重量与容量进步曲线</div>'
          : '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:8px">' +
              '<select class="input" id="progressExSelect" aria-label="选择力量动作">' +
                loggedExList.map(function (ex) {
                  return '<option value="' + escapeHtml(ex.name) + '"' + (ex.name === ui.progressExercise ? ' selected' : '') + '>' + escapeHtml(ex.name) + '（' + ex.count + '次）</option>';
                }).join('') +
              '</select>' +
              '<div class="segmented" id="progressMetricTabs">' +
                '<button type="button" class="' + (ui.progressMetric === 'maxWeightKg' ? 'active' : '') + '" data-pmetric="maxWeightKg">最大重量</button>' +
                '<button type="button" class="' + (ui.progressMetric === 'est1RM' ? 'active' : '') + '" data-pmetric="est1RM">估测 1RM</button>' +
                '<button type="button" class="' + (ui.progressMetric === 'volumeKg' ? 'active' : '') + '" data-pmetric="volumeKg">单次容量</button>' +
              '</div>' +
            '</div>' +
            Charts.renderExerciseProgressSvg(exSeries, ui.progressMetric)) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">睡眠规律</h3><span class="badge badge-indigo">' + cur.sleepRegularity.label + (cur.sleepRegularity.madMin != null ? ' · 偏差 ' + cur.sleepRegularity.madMin + '分' : '') + '</span></div>' +
        '<div class="row-between">' +
          '<span class="card-subtitle">日均时长（' + cur.sleepLoggedNights + '/7 晚）</span>' +
          '<strong class="num">' + formatDuration(cur.avgSleepMin) + '</strong>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">围度对比</h3></div>' +
        '<table class="table-compact">' +
          '<thead><tr><th>部位</th><th class="right">本周期</th><th class="right">上周期</th><th class="right">变化</th></tr></thead>' +
          '<tbody>' + circRows + '</tbody>' +
        '</table>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">目标与数据</h3><div class="card-subtitle">' + escapeHtml(goalInfo.label) + ' · 活动系数 ' + escapeHtml(curProfile.activityFactor) + '</div></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnOpenProfileSheet">编辑目标</button>' +
        '</div>' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<span class="card-subtitle">本地存储</span>' + persistBadge +
        '</div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnOpenAiSettings">✦ AI 探查设置</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnExportJson">导出备份</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnImportJson">导入恢复</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnLoadSample">示例数据</button>' +
          '<button type="button" class="btn btn-danger btn-sm" id="btnClearAll">清空数据</button>' +
        '</div>' +
        '<div class="version-foot">' +
          '<span class="card-subtitle num">当前版本 ' + escapeHtml(APP_VERSION) + ' · ' + escapeHtml(APP_CACHE_NAME) + (backupStatus.lastBackupDate ? ' · 上次备份 ' + escapeHtml(backupStatus.lastBackupDate) : '') + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnCheckUpdate">检查更新</button>' +
        '</div>' +
      '</section>';
  }

  function openProfileSheet() {
    var cur = Calc.getEffectiveProfile(ui.todayDate, appState.profileSnapshots);
    var effW = Calc.getEffectiveWeight(ui.todayDate, appState.bodyLogs, cur.initialWeightKg);
    var curTargets = Calc.calculateDailyTargets(cur, effW, 0);

    var html = '' +
      '<div class="form-grid">' +
        '<div class="form-field full"><label>目标模式（今日生效，不改历史）</label>' +
          '<input type="hidden" id="pGoalMode" value="' + escapeHtml(cur.goalMode) + '" />' +
          '<div class="pill-group" data-pill-target="pGoalMode">' +
            '<button type="button" class="' + (cur.goalMode === 'fat_loss' ? 'active' : '') + '" data-pval="fat_loss">减脂 -400</button>' +
            '<button type="button" class="' + (cur.goalMode === 'maintain' ? 'active' : '') + '" data-pval="maintain">维持</button>' +
            '<button type="button" class="' + (cur.goalMode === 'muscle_gain' ? 'active' : '') + '" data-pval="muscle_gain">增肌 +250</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field full"><label>性别</label>' +
          '<input type="hidden" id="pGender" value="' + escapeHtml(cur.gender) + '" />' +
          '<div class="pill-group" data-pill-target="pGender">' +
            '<button type="button" class="' + (cur.gender === 'male' ? 'active' : '') + '" data-pval="male">男</button>' +
            '<button type="button" class="' + (cur.gender === 'female' ? 'active' : '') + '" data-pval="female">女</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field full"><label>日常活动量（不含运动）</label>' +
          '<select class="input" id="pActivity">' +
            Calc.ACTIVITY_LEVELS.map(function (a) {
              return '<option value="' + a.value + '"' + (cur.activityFactor === a.value ? ' selected' : '') + '>' + a.value + ' · ' + a.label + '（' + a.desc + '，不含训练）</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="form-field"><label>身高 (cm)</label><input class="input num" id="pHeight" type="number" min="100" max="240" value="' + escapeHtml(cur.heightCm) + '" /></div>' +
        '<div class="form-field"><label>年龄</label><input class="input num" id="pAge" type="number" min="12" max="100" value="' + escapeHtml(cur.age) + '" /></div>' +
        '<div class="form-field"><label>基准体重 (kg)</label><input class="input num" id="pInitWeight" type="number" step="0.1" min="25" max="250" value="' + escapeHtml(cur.initialWeightKg) + '" /></div>' +
        '<div class="form-field"><label>目标体重 (kg)</label><input class="input num" id="pTargetWeight" type="number" step="0.1" min="25" max="250" value="' + (cur.targetWeightKg != null ? escapeHtml(cur.targetWeightKg) : '') + '" placeholder="选填，用于折线目标线" /></div>' +
        '<div class="form-field full"><label>热量差值 (kcal)</label><input class="input num" id="pCustomDelta" type="number" value="' + (cur.customKcalDelta != null ? escapeHtml(cur.customKcalDelta) : '') + '" placeholder="选填，默认按模式" /></div>' +
        '<div class="form-field"><label>蛋白目标 (g)</label><input class="input num" id="pCustomPro" type="number" min="0" value="' + (cur.customProteinG != null ? escapeHtml(cur.customProteinG) : '') + '" placeholder="默认 ' + curTargets.proteinG + 'g" /></div>' +
        '<div class="form-field"><label>脂肪目标 (g)</label><input class="input num" id="pCustomFat" type="number" min="0" value="' + (cur.customFatG != null ? escapeHtml(cur.customFatG) : '') + '" placeholder="默认 ' + curTargets.fatG + 'g" /></div>' +
      '</div>' +
      '<div id="pValidationMsg"></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnSaveProfile">保存目标（今日生效）</button>';

    openSheet('编辑档案与目标', html, function (root) {
      var modeEl = root.querySelector('#pGoalMode');
      var genderEl = root.querySelector('#pGender');
      var actEl = root.querySelector('#pActivity');
      var hEl = root.querySelector('#pHeight');
      var ageEl = root.querySelector('#pAge');
      var initWEl = root.querySelector('#pInitWeight');
      var targetWEl = root.querySelector('#pTargetWeight');
      var deltaEl = root.querySelector('#pCustomDelta');
      var proEl = root.querySelector('#pCustomPro');
      var fatEl = root.querySelector('#pCustomFat');
      var msgEl = root.querySelector('#pValidationMsg');
      var saveBtn = root.querySelector('#btnSaveProfile');

      function buildDraft() {
        var initW = initWEl.value.trim() === '' ? NaN : Number(initWEl.value);
        return {
          gender: genderEl.value,
          age: ageEl.value.trim() === '' ? NaN : Math.round(Number(ageEl.value)),
          heightCm: hEl.value.trim() === '' ? NaN : Number(hEl.value),
          initialWeightKg: initW,
          targetWeightKg: targetWEl && targetWEl.value.trim() !== '' ? Number(targetWEl.value) : null,
          activityFactor: Number(actEl.value) || 1.3,
          goalMode: modeEl.value,
          customKcalDelta: deltaEl.value.trim() !== '' ? Number(deltaEl.value) : null,
          customProteinG: proEl.value.trim() !== '' ? Number(proEl.value) : null,
          customFatG: fatEl.value.trim() !== '' ? Number(fatEl.value) : null
        };
      }

      function validateDraft() {
        var draft = buildDraft();
        var bounds = Calc.validateProfileInputs(draft);
        if (!bounds.valid) {
          msgEl.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(bounds.message) + '</div>';
          saveBtn.disabled = true;
          saveBtn.style.opacity = '0.45';
          return null;
        }
        if (draft.targetWeightKg !== null && (!Number.isFinite(draft.targetWeightKg) || draft.targetWeightKg < 25 || draft.targetWeightKg > 250)) {
          msgEl.innerHTML = '<div class="alert-box alert-rose">目标体重需在 25 ~ 250 kg 之间</div>';
          saveBtn.disabled = true;
          saveBtn.style.opacity = '0.45';
          return null;
        }
        var curEffW = Calc.getEffectiveWeight(ui.todayDate, appState.bodyLogs, draft.initialWeightKg);
        var t = Calc.calculateDailyTargets(draft, curEffW, 0);
        var check = Calc.validateMacroTargets(t.targetKcal, t.proteinG, t.fatG);
        if (!check.valid) {
          msgEl.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(check.message) + '</div>';
          saveBtn.disabled = true;
          saveBtn.style.opacity = '0.45';
          return null;
        }
        var warnHtml = t.lowKcalWarning
          ? '<div class="alert-box alert-amber" style="margin-bottom:6px">提醒：每日热量目标低于基础代谢 85%（' + Math.round(t.bmr * 0.85) + ' kcal），长期执行风险较高。</div>'
          : '';
        msgEl.innerHTML = warnHtml + '<div class="alert-box alert-teal num">无运动日预览：目标 <strong>' + t.targetKcal + ' kcal</strong> · 蛋白 ' + t.proteinG + 'g · 脂肪 ' + t.fatG + 'g · 碳水 ' + check.carbsG + 'g</div>';
        saveBtn.disabled = false;
        saveBtn.style.opacity = '1';
        return draft;
      }

      [modeEl, genderEl, actEl, hEl, ageEl, initWEl, targetWEl, deltaEl, proEl, fatEl].forEach(function (el) {
        if (!el) return;
        el.addEventListener('input', validateDraft);
        el.addEventListener('change', validateDraft);
      });

      saveBtn.addEventListener('click', function () {
        var draft = validateDraft();
        if (!draft) return;
        var ts = nowIso();
        var sameDaySnap = (appState.profileSnapshots || []).find(function (p) {
          return p.effectiveDate === ui.todayDate;
        });
        var snap = Object.assign({
          id: sameDaySnap ? sameDaySnap.id : uuid(),
          effectiveDate: ui.todayDate,
          createdAt: sameDaySnap ? sameDaySnap.createdAt : ts,
          updatedAt: ts
        }, draft);
        DB.putRecord(dbConn, 'profileSnapshots', snap)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast('已保存目标配置（今日起生效）'); });
      });

      validateDraft();
    });
  }

  function openImportSheet() {
    var html = '' +
      '<div class="form-field">' +
        '<label>选择备份文件（.json）</label>' +
        '<input class="input" id="impFile" type="file" accept=".json,application/json" />' +
      '</div>' +
      '<div class="form-field">' +
        '<label>或直接粘贴 JSON 备份内容</label>' +
        '<textarea class="input num" id="impText" rows="4" placeholder=\'{"schemaVersion": 1, ...}\'></textarea>' +
      '</div>' +
      '<div id="impPreview"></div>' +
      '<div class="form-field"><label>导入模式</label>' +
        '<input type="hidden" id="impMode" value="overwrite" />' +
        '<div class="pill-group" data-pill-target="impMode">' +
          '<button type="button" class="active" data-pval="overwrite">覆盖恢复</button>' +
          '<button type="button" data-pval="merge">合并保留最新</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirmImport" disabled style="opacity:0.45">确认导入</button>';

    openSheet('导入数据备份', html, function (root) {
      var fileEl = root.querySelector('#impFile');
      var ta = root.querySelector('#impText');
      var prev = root.querySelector('#impPreview');
      var modeSel = root.querySelector('#impMode');
      var btn = root.querySelector('#btnConfirmImport');
      var validPayload = null;

      function parseAndValidate(raw) {
        validPayload = null;
        btn.disabled = true;
        btn.style.opacity = '0.45';
        var trimmed = (raw || '').trim();
        if (!trimmed) { prev.innerHTML = ''; return; }
        try {
          var parsed = JSON.parse(trimmed);
          var res = Calc.validateBackupPayload(parsed, 1);
          if (!res.valid) {
            prev.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(res.error) + '</div>';
          } else {
            validPayload = parsed;
            prev.innerHTML = '<div class="alert-box alert-teal num">校验通过（v' + escapeHtml(parsed.schemaVersion) + '）<br/>饮食 ' + res.counts.dietLogs + ' 条 · 训练 ' + res.counts.workoutLogs + ' 条 · 身体 ' + res.counts.bodyLogs + ' 条 · 睡眠 ' + res.counts.sleepLogs + ' 条</div>';
            btn.disabled = false;
            btn.style.opacity = '1';
          }
        } catch (_) {
          prev.innerHTML = '<div class="alert-box alert-rose">JSON 解析失败，已阻止写入，本地数据未受影响。</div>';
        }
      }

      fileEl.addEventListener('change', function () {
        var file = fileEl.files && fileEl.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          ta.value = String(reader.result || '');
          parseAndValidate(ta.value);
        };
        reader.readAsText(file);
      });

      ta.addEventListener('input', function () { parseAndValidate(ta.value); });

      btn.addEventListener('click', function () {
        if (!validPayload) return;
        DB.importPayloadAtomic(dbConn, validPayload, modeSel.value)
          .then(function () {
            closeSheet();
            return reloadFromDB();
          })
          .then(function () {
            showToast(modeSel.value === 'overwrite' ? '已完成覆盖恢复' : '已完成按 ID 合并导入');
          })
          .catch(function (err) {
            showToast('导入失败已回滚：' + (err.message || err));
          });
      });
    });
  }

  function openEditSleepSheet(sleepRec) {
    var curTags = Array.isArray(sleepRec.tags) ? sleepRec.tags.slice() : [];
    var resolved = Calc.resolveSleepDates(sleepRec) || { bedDate: sleepRec.date, wakeDate: sleepRec.date };
    var html = '' +
      '<div class="form-grid">' +
        '<div class="form-field"><label>入睡日期</label><input class="input num" id="esBedDate" type="date" value="' + escapeHtml(resolved.bedDate) + '" /></div>' +
        '<div class="form-field"><label>入睡时间</label><input class="input num" id="esBed" type="time" value="' + escapeHtml(sleepRec.bedTime) + '" /></div>' +
        '<div class="form-field"><label>起床日期</label><input class="input num" id="esWakeDate" type="date" value="' + escapeHtml(resolved.wakeDate) + '" /></div>' +
        '<div class="form-field"><label>起床时间</label><input class="input num" id="esWake" type="time" value="' + escapeHtml(sleepRec.wakeTime) + '" /></div>' +
        '<div class="form-field full"><label>睡眠类型</label>' +
          '<input type="hidden" id="esMain" value="' + (sleepRec.isMain ? 'main' : 'nap') + '" />' +
          '<div class="pill-group" data-pill-target="esMain">' +
            '<button type="button" class="' + (sleepRec.isMain ? 'active' : '') + '" data-pval="main">主睡眠</button>' +
            '<button type="button" class="' + (!sleepRec.isMain ? 'active' : '') + '" data-pval="nap">午休小睡</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-field full"><label>睡眠质量</label>' +
          '<input type="hidden" id="esQuality" value="' + escapeHtml(sleepRec.quality || 4) + '" />' +
          '<div class="pill-group" data-pill-target="esQuality">' +
            [5, 4, 3, 2, 1].map(function (q) {
              return '<button type="button" class="' + (sleepRec.quality === q ? 'active' : '') + '" data-pval="' + q + '">' + q + ' 分</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="esDurPreview"></div>' +
      '<div class="form-field"><label>状态标签</label>' +
        '<div class="chip-row" id="esTagChips">' +
          SLEEP_TAGS.map(function (tg) {
            return '<button type="button" class="chip ' + (curTags.indexOf(tg) !== -1 ? 'active' : '') + '" data-estag="' + tg + '">' + tg + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn btn-danger" id="btnDelSleepInSheet">删除记录</button>' +
        '<button type="button" class="btn btn-primary" style="flex:1" id="btnSaveSleepEdit">保存修改</button>' +
      '</div>';

    openSheet('编辑睡眠', html, function (root) {
      var esBedD = root.querySelector('#esBedDate');
      var esBedT = root.querySelector('#esBed');
      var esWakeD = root.querySelector('#esWakeDate');
      var esWakeT = root.querySelector('#esWake');
      var esPrev = root.querySelector('#esDurPreview');

      function updateEsPreview() {
        var d = Calc.calculateSleepDurationMin(esBedT.value, esWakeT.value, esBedD.value, esWakeD.value);
        if (!d) {
          esPrev.innerHTML = '<div class="alert-box alert-rose">时间段无效：起床日期时间须晚于入睡，且总时长小于 24 小时</div>';
        } else {
          esPrev.innerHTML = '<div class="alert-box alert-teal num">睡眠时长：<strong>' + formatDuration(d) + '</strong> · 归起床日 ' + escapeHtml(esWakeD.value) + '</div>';
        }
      }

      [esBedD, esBedT, esWakeD, esWakeT].forEach(function (el) {
        el.addEventListener('input', updateEsPreview);
        el.addEventListener('change', updateEsPreview);
      });
      updateEsPreview();

      root.querySelectorAll('#esTagChips button').forEach(function (chip) {
        chip.addEventListener('click', function () {
          chip.classList.toggle('active');
          var tg = chip.dataset.estag;
          var idx = curTags.indexOf(tg);
          if (idx === -1) curTags.push(tg);
          else curTags.splice(idx, 1);
        });
      });

      root.querySelector('#btnDelSleepInSheet').addEventListener('click', function () {
        deleteRecordWithUndo('sleepLogs', sleepRec, '已删除睡眠记录', true);
      });

      root.querySelector('#btnSaveSleepEdit').addEventListener('click', function () {
        var bedDate = esBedD.value;
        var wakeDate = esWakeD.value;
        var bed = esBedT.value;
        var wake = esWakeT.value;
        var dur = Calc.calculateSleepDurationMin(bed, wake, bedDate, wakeDate);
        if (!dur) return showToast('无效睡眠时间：起床须晚于入睡且总时长小于 24 小时');
        var isMain = root.querySelector('#esMain').value === 'main';
        var targetDaySleeps = appState.sleepLogs.filter(function (s) { return s.date === wakeDate; });
        if (isMain && targetDaySleeps.some(function (s) { return s.isMain && s.id !== sleepRec.id; })) {
          return showToast(wakeDate + ' 已有另一条主睡眠记录，请选择“午休 / 小睡”');
        }
        if (Calc.hasSleepOverlap(bed, wake, appState.sleepLogs, sleepRec.id, bedDate, wakeDate)) {
          return showToast('该时间段与已有睡眠记录重叠，请调整日期或时间');
        }
        var updated = Object.assign({}, sleepRec, {
          date: wakeDate,
          bedDate: bedDate,
          wakeDate: wakeDate,
          bedTime: bed,
          wakeTime: wake,
          isMain: isMain,
          quality: Number(root.querySelector('#esQuality').value) || 4,
          tags: curTags.slice(),
          updatedAt: nowIso()
        });
        DB.putRecord(dbConn, 'sleepLogs', updated)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast('已更新睡眠记录（' + formatDuration(dur) + '）'); });
      });
    });
  }

  // =========================================================================
  // MAIN RENDER & EVENT BINDING
  // =========================================================================
  function bindTabEvents() {
    bindPillGroups(mainView);

    var toggleBtn = document.getElementById('btnToggleComplete');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () { toggleDietComplete(ui.activeDate); });
    }

    mainView.querySelectorAll('#todaySubTabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.todaySubTab = btn.dataset.tsub || 'overview';
        render();
        if (mainView) mainView.scrollTop = 0;
      });
    });

    var progStripBtn = document.getElementById('btnTodayProgStrip');
    if (progStripBtn) bindButtonActivation(progStripBtn, openLevelTasksSheet);

    mainView.querySelectorAll('[data-ring-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dest = btn.dataset.ringNav;
        if (dest === 'diet') switchTab('diet');
        else if (dest === 'workout') switchTab('workout');
        else if (dest === 'sleep') { ui.recordsSubTab = 'sleep'; switchTab('records'); }
      });
    });

    mainView.querySelectorAll('[data-open-ai-probe]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openAiProbeSheet(btn.dataset.openAiProbe || 'overview');
      });
    });

    mainView.querySelectorAll('[data-water-delta]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        adjustWaterMl(Number(btn.dataset.waterDelta) || 0);
      });
    });

    ['btnOpenBodyDetail', 'btnCapBodyDetail', 'btnRecBodyDetail'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) bindButtonActivation(el, openBodyWeightDetailSheet);
    });

    mainView.querySelectorAll('#muscleRangeTabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.muscleDays = Number(btn.dataset.mdays) || 7;
        render();
      });
    });

    mainView.querySelectorAll('[data-inspect-muscle]').forEach(function (el) {
      bindButtonActivation(el, function () {
        if (el.dataset.inspectMuscle) openMuscleDetailSheet(el.dataset.inspectMuscle);
      });
    });

    mainView.querySelectorAll('#allDataFilterTabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.allDataFilter = btn.dataset.adfilter || 'all';
        render();
      });
    });

    mainView.querySelectorAll('[data-ad-jump-date]').forEach(function (row) {
      bindButtonActivation(row, function () {
        ui.activeDate = row.dataset.adJumpDate;
        var destTab = row.dataset.adJumpTab;
        if (destTab === 'body') { ui.recordsSubTab = 'body'; switchTab('records'); }
        else if (destTab === 'sleep') { ui.recordsSubTab = 'sleep'; switchTab('records'); }
        else switchTab('workout');
      });
    });

    var aiSettingsBtn = document.getElementById('btnOpenAiSettings');
    if (aiSettingsBtn) aiSettingsBtn.addEventListener('click', function () { openAiProbeSheet('overview'); });

    mainView.querySelectorAll('[data-bento-nav]').forEach(function (el) {
      el.addEventListener('click', function () {
        var dest = el.dataset.bentoNav;
        if (dest === 'workout') {
          switchTab('workout');
        } else if (dest === 'sleep') {
          ui.recordsSubTab = 'sleep';
          switchTab('records');
        }
      });
    });

    // Diet events
    mainView.querySelectorAll('[data-add-food]').forEach(function (btn) {
      btn.addEventListener('click', function () { openAddFoodSheet(btn.dataset.addFood); });
    });

    mainView.querySelectorAll('[data-edit-diet]').forEach(function (btn) {
      bindButtonActivation(btn, function () {
        var item = appState.dietLogs.find(function (x) { return x.id === btn.dataset.editDiet; });
        if (item) openEditDietSheet(item);
      });
    });

    mainView.querySelectorAll('[data-save-combo]').forEach(function (btn) {
      btn.addEventListener('click', function () { openSaveComboSheet(btn.dataset.saveCombo); });
    });

    var manageComboBtn = document.getElementById('btnManageCombos');
    if (manageComboBtn) manageComboBtn.addEventListener('click', openManageCombosSheet);

    mainView.querySelectorAll('[data-copy-yesterday]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mt = btn.dataset.copyYesterday;
        var yest = Calc.addDays(ui.activeDate, -1);
        var src = appState.dietLogs.filter(function (x) { return x.date === yest && x.mealType === mt; });
        if (src.length === 0) return showToast('昨日' + MEAL_LABELS[mt] + '无记录可复制');
        var ts = nowIso();
        var copies = src.map(function (item) {
          return Object.assign({}, item, {
            id: uuid(),
            date: ui.activeDate,
            createdAt: ts,
            updatedAt: ts
          });
        });
        DB.putRecords(dbConn, 'dietLogs', copies)
          .then(reloadFromDB)
          .then(function () { showToast('已复制昨日' + MEAL_LABELS[mt] + '（' + copies.length + ' 项）'); });
      });
    });

    mainView.querySelectorAll('[data-apply-combo]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var combo = getAllCombos().find(function (c) { return c.id === btn.dataset.applyCombo; });
        if (!combo) return;
        var ts = nowIso();
        var recs = [];
        (combo.items || []).forEach(function (ci) {
          var f = getAllFoods().find(function (x) { return x.id === ci.foodId; });
          if (f) {
            var ratio = ci.grams / 100;
            recs.push({
              id: uuid(),
              date: ui.activeDate,
              mealType: combo.mealType,
              foodId: f.id,
              foodName: f.name,
              grams: ci.grams,
              kcal: Math.round(f.kcalPer100g * ratio),
              proteinG: Math.round(f.proteinPer100g * ratio * 10) / 10,
              carbsG: Math.round(f.carbsPer100g * ratio * 10) / 10,
              fatG: Math.round(f.fatPer100g * ratio * 10) / 10,
              createdAt: ts,
              updatedAt: ts
            });
          } else if (typeof ci.kcal === 'number') {
            recs.push({
              id: uuid(),
              date: ui.activeDate,
              mealType: combo.mealType,
              foodId: ci.foodId || 'custom-snap',
              foodName: ci.foodName || '套餐食物',
              grams: ci.grams || 100,
              kcal: ci.kcal,
              proteinG: ci.proteinG || 0,
              carbsG: ci.carbsG || 0,
              fatG: ci.fatG || 0,
              createdAt: ts,
              updatedAt: ts
            });
          }
        });
        DB.putRecords(dbConn, 'dietLogs', recs)
          .then(reloadFromDB)
          .then(function () { showToast('已一键添加套餐：' + combo.name); });
      });
    });

    // Workout events
    var openWoBtn = document.getElementById('btnOpenWorkoutSheet');
    if (openWoBtn) openWoBtn.addEventListener('click', function () { openAddWorkoutSheet(null); });

    var openRestBtn = document.getElementById('btnOpenRestTimer');
    if (openRestBtn) openRestBtn.addEventListener('click', openRestTimerSheet);

    var saveWtTplBtn = document.getElementById('btnSaveWorkoutTpl');
    if (saveWtTplBtn) saveWtTplBtn.addEventListener('click', openSaveWorkoutTemplateSheet);

    var manageWtTplBtn = document.getElementById('btnManageWorkoutTpls');
    if (manageWtTplBtn) manageWtTplBtn.addEventListener('click', openManageWorkoutTemplatesSheet);

    var copyLastWkBtn = document.getElementById('btnCopyLastWeekWorkout');
    if (copyLastWkBtn) {
      copyLastWkBtn.addEventListener('click', function () {
        var lastWk = Calc.addDays(ui.activeDate, -7);
        var src = (appStateIndex && appStateIndex.workoutByDate[lastWk]) || appState.workoutLogs.filter(function (x) { return x.date === lastWk; });
        if (src.length === 0) return showToast('上周同日（' + lastWk.slice(5) + '）无训练记录可复制');
        var ts = nowIso();
        var copies = src.map(function (w) {
          var copy = JSON.parse(JSON.stringify(w));
          copy.id = uuid();
          copy.date = ui.activeDate;
          copy.createdAt = ts;
          copy.updatedAt = ts;
          return copy;
        });
        DB.putRecords(dbConn, 'workoutLogs', copies)
          .then(reloadFromDB)
          .then(function () { showToast('已复制上周同日训练（' + copies.length + ' 项）'); });
      });
    }

    mainView.querySelectorAll('[data-apply-workout-tpl]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tpl = (appState.workoutTemplates || []).find(function (t) { return t.id === btn.dataset.applyWorkoutTpl; });
        if (tpl) applyWorkoutTemplate(tpl);
      });
    });

    mainView.querySelectorAll('[data-edit-workout]').forEach(function (btn) {
      bindButtonActivation(btn, function () {
        var wo = appState.workoutLogs.find(function (x) { return x.id === btn.dataset.editWorkout; });
        if (wo) openAddWorkoutSheet(wo);
      });
    });

    // Records sub-tabs & forms
    mainView.querySelectorAll('#recSubTabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        ui.recordsSubTab = b.dataset.rsub;
        render();
      });
    });

    var bfBox = document.getElementById('bfEstimateBox');
    if (bfBox) {
      var wInput = document.getElementById('inWeight');
      var bfInput = document.getElementById('inBodyFat');
      var waistInput = document.getElementById('inWaist');
      var profForEst = Calc.getEffectiveProfile(ui.activeDate, appState.profileSnapshots);
      var effWForEst = Calc.getEffectiveWeight(ui.activeDate, appState.bodyLogs, profForEst.initialWeightKg);
      var circStatForEst = Calc.getWeeklyCircumferenceStatus(ui.activeDate, appState.bodyLogs);

      function refreshBfEstimate() {
        var curW = (wInput && wInput.value.trim() !== '') ? Number(wInput.value) : effWForEst;
        var curWaist = (waistInput && waistInput.value.trim() !== '')
          ? Number(waistInput.value)
          : circStatForEst.lastWaistCm;
        var est = Calc.estimateBodyFatRange({
          gender: profForEst.gender,
          age: profForEst.age,
          heightCm: profForEst.heightCm,
          weightKg: curW,
          waistCm: curWaist
        });
        if (!est) {
          bfBox.innerHTML = '<span class="card-subtitle">输入合法体重后可自动估算体脂率参考区间</span>';
          return;
        }
        bfBox.innerHTML = '' +
          '<div style="flex:1;min-width:0">' +
            '<div style="font-size:12.5px;font-weight:600;color:var(--text-primary)" class="num">参考体脂：<strong>' + est.lowPct + '% ~ ' + est.highPct + '%</strong> <span class="badge badge-teal">' + escapeHtml(est.levelLabel) + '</span></div>' +
            '<div class="card-subtitle" style="font-size:11px;margin-top:2px">' + escapeHtml(est.methodLabel) + ' · BMI ' + est.bmi + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm num" style="flex-shrink:0;white-space:nowrap" id="btnApplyBfEst">填入 ' + est.midPct + '%</button>';

        var applyBtn = document.getElementById('btnApplyBfEst');
        if (applyBtn && bfInput) {
          applyBtn.addEventListener('click', function () {
            bfInput.value = String(est.midPct);
            showToast('已填入参考体脂中位值：' + est.midPct + '%');
          });
        }
      }

      if (wInput) wInput.addEventListener('input', refreshBfEstimate);
      if (waistInput) waistInput.addEventListener('input', refreshBfEstimate);
      refreshBfEstimate();
    }

    var saveBodyBtn = document.getElementById('btnSaveBody');
    if (saveBodyBtn) {
      saveBodyBtn.addEventListener('click', function () {
        function numOrUndef(id) {
          var v = document.getElementById(id).value.trim();
          if (v === '') return undefined;
          var n = Number(v);
          return Number.isFinite(n) ? n : NaN;
        }
        var payload = {
          weightKg: numOrUndef('inWeight'),
          bodyFatPct: numOrUndef('inBodyFat'),
          waistCm: numOrUndef('inWaist'),
          chestCm: numOrUndef('inChest'),
          hipCm: numOrUndef('inHip'),
          leftArmCm: numOrUndef('inLeftArm'),
          rightArmCm: numOrUndef('inRightArm'),
          leftThighCm: numOrUndef('inLeftThigh'),
          rightThighCm: numOrUndef('inRightThigh')
        };
        var vals = Object.keys(payload).map(function (k) { return payload[k]; }).filter(function (v) { return v !== undefined; });
        if (vals.length === 0) return showToast('请至少填写一项身体指标');
        if (vals.some(function (v) { return !Number.isFinite(v); })) return showToast('请输入合法数字');
        if (payload.weightKg !== undefined && (payload.weightKg < 25 || payload.weightKg > 250)) {
          return showToast('体重需在 25 ~ 250 kg 之间');
        }
        if (payload.bodyFatPct !== undefined && (payload.bodyFatPct < 3 || payload.bodyFatPct > 60)) {
          return showToast('体脂率需在 3% ~ 60% 之间');
        }
        var circOnly = [payload.waistCm, payload.chestCm, payload.hipCm, payload.leftArmCm, payload.rightArmCm, payload.leftThighCm, payload.rightThighCm]
          .filter(function (v) { return v !== undefined; });
        if (circOnly.some(function (v) { return v <= 0 || v > 250; })) {
          return showToast('围度数值需在 0 ~ 250 cm 之间');
        }

        var ts = nowIso();
        var existing = appState.bodyLogs.find(function (b) { return b.date === ui.activeDate; });
        var cleanPayload = {};
        Object.keys(payload).forEach(function (k) {
          cleanPayload[k] = payload[k] === undefined ? null : payload[k];
        });
        var rec = existing
          ? Object.assign({}, existing, cleanPayload, { armCm: null, thighCm: null, updatedAt: ts })
          : Object.assign({ id: uuid(), date: ui.activeDate, createdAt: ts, updatedAt: ts }, cleanPayload);

        var beforeProg = captureProgressionSnapshot();
        DB.putRecord(dbConn, 'bodyLogs', rec)
          .then(reloadFromDB)
          .then(function () { announcePositiveFeedback(beforeProg, '已保存 ' + ui.activeDate + ' 身体数据'); });
      });
    }

    mainView.querySelectorAll('[data-jump-body-date]').forEach(function (row) {
      bindButtonActivation(row, function (e) {
        if (e.target && e.target.closest && e.target.closest('[data-del-body]')) return;
        ui.activeDate = row.dataset.jumpBodyDate;
        render();
        if (mainView) mainView.scrollTop = 0;
        showToast('已切换至 ' + ui.activeDate);
      });
    });

    mainView.querySelectorAll('[data-del-body]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var rec = appState.bodyLogs.find(function (b) { return b.id === btn.dataset.delBody; });
        if (rec) deleteRecordWithUndo('bodyLogs', rec, '已删除身体记录', false);
      });
    });

    var selectedSleepTags = [];
    mainView.querySelectorAll('#sleepTagChips button').forEach(function (chip) {
      chip.addEventListener('click', function () {
        chip.classList.toggle('active');
        var tg = chip.dataset.stag;
        var idx = selectedSleepTags.indexOf(tg);
        if (idx === -1) selectedSleepTags.push(tg);
        else selectedSleepTags.splice(idx, 1);
      });
    });

    var sleepPreviewEl = document.getElementById('sleepDurationPreview');
    if (sleepPreviewEl) {
      var bDateEl = document.getElementById('inBedDate');
      var bTimeEl = document.getElementById('inBedTime');
      var wDateEl = document.getElementById('inWakeDate');
      var wTimeEl = document.getElementById('inWakeTime');
      var sMainEl = document.getElementById('inSleepMain');

      function refreshSleepPreview() {
        var dur = Calc.calculateSleepDurationMin(bTimeEl.value, wTimeEl.value, bDateEl.value, wDateEl.value);
        if (!dur) {
          sleepPreviewEl.innerHTML = '<div class="alert-box alert-rose">时间段无效：起床日期时间须晚于入睡日期时间，且单段时长小于 24 小时</div>';
        } else {
          sleepPreviewEl.innerHTML = '<div class="alert-box alert-teal num">预计睡眠时长：<strong>' + formatDuration(dur) + '</strong> · 归属起床日 <strong>' + escapeHtml(wDateEl.value) + '</strong></div>';
        }
      }

      if (sMainEl) {
        sMainEl.addEventListener('change', function () {
          if (sMainEl.value === 'nap') {
            bDateEl.value = ui.activeDate;
            wDateEl.value = ui.activeDate;
            bTimeEl.value = '13:00';
            wTimeEl.value = '13:45';
          } else {
            bDateEl.value = Calc.addDays(ui.activeDate, -1);
            wDateEl.value = ui.activeDate;
            bTimeEl.value = '23:30';
            wTimeEl.value = '07:05';
          }
          refreshSleepPreview();
        });
      }

      [bDateEl, bTimeEl, wDateEl, wTimeEl].forEach(function (el) {
        if (!el) return;
        el.addEventListener('input', refreshSleepPreview);
        el.addEventListener('change', refreshSleepPreview);
      });
      refreshSleepPreview();
    }

    var saveSleepBtn = document.getElementById('btnSaveSleep');
    if (saveSleepBtn) {
      saveSleepBtn.addEventListener('click', function () {
        var bedDate = document.getElementById('inBedDate').value;
        var wakeDate = document.getElementById('inWakeDate').value;
        var bed = document.getElementById('inBedTime').value;
        var wake = document.getElementById('inWakeTime').value;
        var dur = Calc.calculateSleepDurationMin(bed, wake, bedDate, wakeDate);
        if (!dur) return showToast('无效睡眠时间：起床须晚于入睡且总时长小于 24 小时');
        var isMain = document.getElementById('inSleepMain').value === 'main';
        var targetSleeps = appState.sleepLogs.filter(function (s) { return s.date === wakeDate; });
        if (isMain && targetSleeps.some(function (s) { return s.isMain; })) {
          return showToast(wakeDate + ' 已有主睡眠记录，如需补充请选择“午休 / 小睡”或先编辑/删除原主睡眠');
        }
        if (Calc.hasSleepOverlap(bed, wake, appState.sleepLogs, null, bedDate, wakeDate)) {
          return showToast('该时间段与已有睡眠记录重叠，请核对入睡/起床日期与时间');
        }
        var ts = nowIso();
        var rec = {
          id: uuid(),
          date: wakeDate,
          bedDate: bedDate,
          wakeDate: wakeDate,
          bedTime: bed,
          wakeTime: wake,
          isMain: isMain,
          quality: Number(document.getElementById('inSleepQuality').value) || 4,
          tags: selectedSleepTags.slice(),
          createdAt: ts,
          updatedAt: ts
        };
        var beforeProg = captureProgressionSnapshot();
        DB.putRecord(dbConn, 'sleepLogs', rec)
          .then(function () {
            ui.activeDate = wakeDate;
            return reloadFromDB();
          })
          .then(function () { announcePositiveFeedback(beforeProg, '已记录睡眠（' + formatDuration(dur) + '，归属 ' + wakeDate.slice(5) + '）'); });
      });
    }

    mainView.querySelectorAll('[data-edit-sleep]').forEach(function (btn) {
      bindButtonActivation(btn, function () {
        var rec = appState.sleepLogs.find(function (x) { return x.id === btn.dataset.editSleep; });
        if (rec) openEditSleepSheet(rec);
      });
    });

    // Cycle & Settings events (Unlimited pagination, multi-range trends, interactive charts, backup & update)
    mainView.querySelectorAll('#weightRangeTabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.weightRangeDays = Number(btn.dataset.wrange) || 7;
        render();
      });
    });

    var progExSel = document.getElementById('progressExSelect');
    if (progExSel) {
      progExSel.addEventListener('change', function () {
        ui.progressExercise = progExSel.value;
        render();
      });
    }

    mainView.querySelectorAll('#progressMetricTabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.progressMetric = btn.dataset.pmetric || 'maxWeightKg';
        render();
      });
    });

    mainView.querySelectorAll('[data-chart-date]').forEach(function (hit) {
      bindButtonActivation(hit, function () {
        var d = hit.getAttribute('data-chart-date');
        if (!d) return;
        ui.activeDate = d;
        switchTab('today');
        showToast('已跳转至 ' + d + ' 记录');
      });
    });

    var prevCyc = document.getElementById('btnPrevCycle');
    if (prevCyc) prevCyc.addEventListener('click', function () { ui.cycleOffset -= 1; render(); });
    var curCyc = document.getElementById('btnCurrentCycle');
    if (curCyc) curCyc.addEventListener('click', function () { ui.cycleOffset = 0; render(); });
    var nextCyc = document.getElementById('btnNextCycle');
    if (nextCyc) nextCyc.addEventListener('click', function () { ui.cycleOffset += 1; render(); });

    var toggleCycleBtn = document.getElementById('btnToggleCycleMode');
    if (toggleCycleBtn) {
      toggleCycleBtn.addEventListener('click', function () {
        var nextMode = appState.cycleSettings.mode === 'natural_week' ? 'custom_7d' : 'natural_week';
        var nextSettings = {
          mode: nextMode,
          customStartDate: appState.cycleSettings.customStartDate || ui.todayDate
        };
        DB.putMeta(dbConn, 'cycleSettings', nextSettings)
          .then(reloadFromDB)
          .then(function () {
            showToast('已切换为：' + (nextMode === 'natural_week' ? '自然周（周一~周日）' : '自定义每 7 天'));
          });
      });
    }

    var customStartInput = document.getElementById('customCycleStartInput');
    if (customStartInput) {
      customStartInput.addEventListener('change', function () {
        if (!customStartInput.value) return;
        var nextSettings = {
          mode: 'custom_7d',
          customStartDate: customStartInput.value
        };
        DB.putMeta(dbConn, 'cycleSettings', nextSettings)
          .then(reloadFromDB)
          .then(function () { showToast('已更新自定义周期起始日：' + customStartInput.value); });
      });
    }

    var profBtn = document.getElementById('btnOpenProfileSheet');
    if (profBtn) profBtn.addEventListener('click', openProfileSheet);

    function triggerJsonExport() {
      var ts = nowIso();
      var exportData = Object.assign({ exportedAt: ts }, appState, { lastBackupAt: ts });
      var jsonText = JSON.stringify(exportData, null, 2);
      var fileName = 'fitpulse-backup-' + ui.todayDate + '.json';

      function markBackupDone(toastMsg) {
        DB.putMeta(dbConn, 'lastBackupAt', ts)
          .then(function () {
            appState.lastBackupAt = ts;
            if (ui.tab === 'cycle') render();
            showToast(toastMsg);
          })
          .catch(function () { showToast(toastMsg); });
      }

      function fallbackDownload() {
        var blob = new Blob([jsonText], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        markBackupDone('已导出 JSON 备份文件');
      }

      var isStandalone = Boolean(
        (window.navigator && window.navigator.standalone === true) ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
      );
      if (isStandalone && typeof File === 'function' && navigator.canShare && typeof navigator.share === 'function') {
        try {
          var shareFile = new File([jsonText], fileName, { type: 'application/json' });
          if (navigator.canShare({ files: [shareFile] })) {
            navigator.share({ files: [shareFile], title: 'FitPulse 数据备份' })
              .then(function () { markBackupDone('备份文件已分享/保存'); })
              .catch(function (err) {
                if (err && err.name === 'AbortError') return;
                fallbackDownload();
              });
            return;
          }
        } catch (_) {}
      }
      fallbackDownload();
    }

    var expBtn = document.getElementById('btnExportJson');
    if (expBtn) expBtn.addEventListener('click', triggerJsonExport);

    var remindExpBtn = document.getElementById('btnBackupRemindExport');
    if (remindExpBtn) remindExpBtn.addEventListener('click', triggerJsonExport);

    var impBtn = document.getElementById('btnImportJson');
    if (impBtn) impBtn.addEventListener('click', openImportSheet);

    var checkUpdBtn = document.getElementById('btnCheckUpdate');
    if (checkUpdBtn) checkUpdBtn.addEventListener('click', checkForAppUpdate);

    var sampleBtn = document.getElementById('btnLoadSample');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        openConfirmSheet({
          title: '载入 14 天示例数据',
          message: '载入示例数据将覆盖当前本地记录，建议先导出备份。确认继续吗？',
          confirmLabel: '确认覆盖载入',
          cancelLabel: '取消',
          danger: true,
          onConfirm: function () {
            var sample = Mock.createSampleState(ui.todayDate);
            DB.importPayloadAtomic(dbConn, sample, 'overwrite')
              .then(function () {
                ui.activeDate = ui.todayDate;
                ui.cycleOffset = 0;
                return reloadFromDB();
              })
              .then(function () { showToast('已载入 14 天示例数据'); });
          }
        });
      });
    }

    var clearBtn = document.getElementById('btnClearAll');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        openConfirmSheet({
          title: '清空全部本地数据',
          message: '高危操作：确定清空全部本地记录吗？建议先点击「导出备份」留存文件。',
          confirmLabel: '下一步确认',
          cancelLabel: '取消',
          danger: true,
          onConfirm: function () {
            openConfirmSheet({
              title: '最后确认清空',
              message: '清空后所有本地饮食、训练、体重、睡眠记录与已保存的 AI 配置均无法撤销，是否立即清空？',
              confirmLabel: '立即永久清空',
              cancelLabel: '我再想想',
              danger: true,
              onConfirm: function () {
                clearAiConfig();
                if (Timer) Timer.stop();
                ui.tab = 'today';
                ui.todaySubTab = 'overview';
                DB.clearAllData(dbConn)
                  .then(reloadFromDB)
                  .then(function () { showToast('已清空全部本地数据与 AI 配置'); });
              }
            });
          }
        });
      });
    }
  }

  function switchTab(tabName) {
    var changed = ui.tab !== tabName;
    ui.tab = tabName;
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    render();
    if (mainView) {
      mainView.scrollTop = 0;
      if (changed) {
        mainView.classList.remove('view-enter');
        void mainView.offsetWidth;
        mainView.classList.add('view-enter');
      }
    }
  }

  function render() {
    if (!appState) return;
    if (!appState.profileSnapshots || appState.profileSnapshots.length === 0) {
      renderOnboarding();
      return;
    }

    var topProg = null;
    var topLvBtn = document.getElementById('btnTopLevel');
    if (topLvBtn && Insights) {
      topProg = Insights.computeProgression(ui.todayDate, appState, appStateIndex);
      topLvBtn.style.display = 'inline-flex';
      var topLvText = document.getElementById('topLvText');
      var topLvFill = document.getElementById('topLvFill');
      if (topLvText) topLvText.textContent = 'Lv.' + topProg.level;
      if (topLvFill) topLvFill.style.width = topProg.levelPct + '%';
    }

    dateNavBar.style.display = ui.tab === 'cycle' ? 'none' : 'flex';
    if (tabDockWrap) tabDockWrap.style.display = 'block';
    if (fabQuickAdd) fabQuickAdd.style.display = 'grid';
    mainTabBar.style.display = 'grid';
    activeDateLabel.textContent = formatShortDate(ui.activeDate);
    var jumpInput = document.getElementById('dateJumpInput');
    if (jumpInput) jumpInput.value = ui.activeDate;
    var backTodayBtn = document.getElementById('btnBackToday');
    if (backTodayBtn) backTodayBtn.style.display = ui.activeDate === ui.todayDate ? 'none' : 'inline-flex';
    renderWeekStrip();

    if (ui.tab === 'today') {
      mainView.innerHTML = renderTodayTab(topProg);
    } else if (ui.tab === 'diet') {
      mainView.innerHTML = renderDietTab();
    } else if (ui.tab === 'workout') {
      mainView.innerHTML = renderWorkoutTab();
    } else if (ui.tab === 'records') {
      mainView.innerHTML = renderRecordsTab();
    } else if (ui.tab === 'cycle') {
      mainView.innerHTML = renderCycleTab();
    }
    bindTabEvents();
  }

  // Sync physical viewport height in iOS standalone PWA to eliminate the
  // black-translucent + viewport-fit=cover bottom chin gap on initial launch.
  function syncStandaloneViewportHeight() {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    var isIOS = /iPhone|iPad|iPod/i.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var isStandalone = Boolean(
      (typeof window !== 'undefined' && window.navigator && window.navigator.standalone === true) ||
      (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
    );
    var h = Calc.computeStandaloneAppHeight({
      isIOSStandalone: isIOS && isStandalone,
      screenWidth: window.screen ? window.screen.width : 0,
      screenHeight: window.screen ? window.screen.height : 0,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight
    });
    if (h) {
      document.documentElement.style.setProperty('--app-height', h + 'px');
    } else {
      document.documentElement.style.removeProperty('--app-height');
    }
  }

  // Auto-advance business todayDate across midnight when app stays open in background
  function syncTodayDate() {
    var latestToday = Calc.formatDateStr(new Date());
    if (latestToday !== ui.todayDate) {
      var wasViewingToday = ui.activeDate === ui.todayDate;
      ui.todayDate = latestToday;
      if (wasViewingToday) ui.activeDate = latestToday;
      render();
    }
  }

  syncStandaloneViewportHeight();
  window.addEventListener('resize', syncStandaloneViewportHeight);
  window.addEventListener('orientationchange', syncStandaloneViewportHeight);
  window.addEventListener('pageshow', function () { syncStandaloneViewportHeight(); syncTodayDate(); });
  window.addEventListener('focus', syncTodayDate);
  setInterval(syncTodayDate, 60000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      syncStandaloneViewportHeight();
      syncTodayDate();
    }
  });

  // Global navigation & sheet controls
  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });

  if (fabQuickAdd) {
    fabQuickAdd.addEventListener('click', openQuickAddSheet);
  }

  if (restTimerPill) {
    restTimerPill.addEventListener('click', openRestTimerSheet);
  }
  if (Timer) {
    Timer.subscribe(function (st) {
      if (!restTimerPill || !restTimerPillText) return;
      var hasProfile = Boolean(appState && appState.profileSnapshots && appState.profileSnapshots.length > 0);
      if (st.running && hasProfile) {
        restTimerPill.hidden = false;
        restTimerPillText.textContent = st.formatted;
      } else {
        restTimerPill.hidden = true;
      }
    });
    Timer.onFinish(function () {
      showToast('组间休息结束，准备下一组！', { duration: 4000 });
    });
  }

  // Week strip delegated click + horizontal swipe left/right to switch previous/next week
  if (weekStrip) {
    var wsSwipeX = null;
    var wsSwipeY = null;
    weekStrip.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest && e.target.closest('[data-week-date]');
      if (!btn) return;
      ui.activeDate = btn.dataset.weekDate;
      render();
    });
    weekStrip.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      wsSwipeX = e.touches[0].clientX;
      wsSwipeY = e.touches[0].clientY;
    }, { passive: true });
    weekStrip.addEventListener('touchend', function (e) {
      if (wsSwipeX === null || !e.changedTouches || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - wsSwipeX;
      var dy = e.changedTouches[0].clientY - wsSwipeY;
      wsSwipeX = null;
      wsSwipeY = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        ui.activeDate = Calc.addDays(ui.activeDate, dx < 0 ? 7 : -7);
        render();
        showToast(dx < 0 ? '已切换到下一周' : '已切换到上一周');
      }
    }, { passive: true });
  }

  document.getElementById('btnPrevDate').addEventListener('click', function () {
    ui.activeDate = Calc.addDays(ui.activeDate, -1);
    render();
  });

  var topLevelBtnEl = document.getElementById('btnTopLevel');
  if (topLevelBtnEl) {
    topLevelBtnEl.addEventListener('click', function () {
      if (appState && appState.profileSnapshots && appState.profileSnapshots.length > 0) {
        openLevelTasksSheet();
      }
    });
  }

  document.getElementById('btnNextDate').addEventListener('click', function () {
    ui.activeDate = Calc.addDays(ui.activeDate, 1);
    render();
  });

  var dateJumpEl = document.getElementById('dateJumpInput');
  if (dateJumpEl) {
    dateJumpEl.addEventListener('click', function () {
      if (typeof dateJumpEl.showPicker === 'function') {
        try { dateJumpEl.showPicker(); } catch (_) {}
      }
    });
    dateJumpEl.addEventListener('change', function () {
      if (dateJumpEl.value && /^\d{4}-\d{2}-\d{2}$/.test(dateJumpEl.value)) {
        ui.activeDate = dateJumpEl.value;
        render();
      }
    });
  }

  var backTodayEl = document.getElementById('btnBackToday');
  if (backTodayEl) {
    backTodayEl.addEventListener('click', function () {
      ui.activeDate = ui.todayDate;
      render();
    });
  }

  // Light / Dark theme toggle (persisted to localStorage + theme-color meta)
  var themeToggleBtn = document.getElementById('btnThemeToggle');
  function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  function applyTheme(theme, showFeedback) {
    var next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('fitpulse-theme', next); } catch (_) {}
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', next === 'light' ? '#f5f7f6' : '#0b0e14');
    if (themeToggleBtn) {
      themeToggleBtn.innerHTML = next === 'light' ? ICONS.moon : ICONS.sun;
      themeToggleBtn.title = next === 'light' ? '切换深色模式' : '切换浅色模式';
    }
    if (showFeedback) {
      showToast(next === 'light' ? '已切换浅色模式' : '已切换深色模式');
    }
  }
  applyTheme(getCurrentTheme(), false);
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', function () {
      applyTheme(getCurrentTheme() === 'light' ? 'dark' : 'light', true);
    });
  }

  document.getElementById('sheetCloseBtn').addEventListener('click', closeSheet);
  // Require both pointerdown and pointerup outside the sheet bounding box so dragging
  // text selection onto the backdrop never accidentally dismisses the dialog.
  var sheetPressedOutside = false;
  function isOutsideSheet(e) {
    var r = sheet.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  }
  sheet.addEventListener('pointerdown', function (e) {
    sheetPressedOutside = isOutsideSheet(e);
  });
  sheet.addEventListener('pointerup', function (e) {
    if (sheetPressedOutside && isOutsideSheet(e)) closeSheet();
    sheetPressedOutside = false;
  });

  // Block iOS Safari pinch-to-zoom, multi-touch zoom, and outer-chrome rubber-band drag
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (evtName) {
    document.addEventListener(evtName, function (e) {
      e.preventDefault();
    }, { passive: false });
  });
  var rootTouchStartX = 0;
  var rootTouchStartY = 0;
  document.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length === 1) {
      rootTouchStartX = e.touches[0].clientX;
      rootTouchStartY = e.touches[0].clientY;
    }
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    if (!e.touches || e.touches.length !== 1) return;
    var target = e.target;
    if (target && target.closest && target.closest('.main-content, .sheet-body, .food-pick-list, .combo-strip, textarea')) {
      return;
    }
    var dx = Math.abs(e.touches[0].clientX - rootTouchStartX);
    var dy = Math.abs(e.touches[0].clientY - rootTouchStartY);
    if (dx > 6 || dy > 6) {
      e.preventDefault();
    }
  }, { passive: false });

  // Swipe-down gesture on bottom sheet grabber / header to dismiss single-handedly
  var sheetDragEl = document.getElementById('sheetDragHandle');
  var sheetHeaderEl = sheet.querySelector('.sheet-header');
  var sheetCardEl = sheet.querySelector('.sheet-inner');
  if (sheetDragEl && sheetCardEl) {
    var dragStartY = null;
    var dragDeltaY = 0;
    function bindSheetDragTarget(targetEl) {
      if (!targetEl) return;
      targetEl.addEventListener('touchstart', function (e) {
        if (!e.touches || e.touches.length !== 1) return;
        if (e.target && e.target.closest && e.target.closest('#sheetCloseBtn')) return;
        dragStartY = e.touches[0].clientY;
        dragDeltaY = 0;
        sheetCardEl.style.transition = 'none';
      }, { passive: true });
      targetEl.addEventListener('touchmove', function (e) {
        if (dragStartY === null || !e.touches || e.touches.length !== 1) return;
        dragDeltaY = Math.max(0, e.touches[0].clientY - dragStartY);
        if (dragDeltaY > 0) {
          sheetCardEl.style.transform = 'translateY(' + dragDeltaY + 'px)';
        }
      }, { passive: true });
      targetEl.addEventListener('touchend', finishSheetDrag);
      targetEl.addEventListener('touchcancel', finishSheetDrag);
    }
    function finishSheetDrag() {
      if (dragStartY === null) return;
      sheetCardEl.style.transition = '';
      sheetCardEl.style.transform = '';
      var shouldClose = dragDeltaY > 65;
      dragStartY = null;
      dragDeltaY = 0;
      if (shouldClose) closeSheet();
    }
    bindSheetDragTarget(sheetDragEl);
    bindSheetDragTarget(sheetHeaderEl);
  }

  // Bootstrap IndexedDB + Persistence
  DB.openDB()
    .then(function (db) {
      dbConn = db;
      return Promise.all([DB.loadAllState(db), DB.requestPersistence()]);
    })
    .then(function (res) {
      appState = res[0];
      appStateIndex = Calc.buildStateIndex(appState);
      persistenceStatus = res[1];
      render();
    })
    .catch(function (err) {
      mainView.innerHTML = '<section class="card"><div class="alert-box alert-rose">初始化本地数据库失败：' + escapeHtml(err.message || err) + '</div></section>';
    });
})();
