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

  var MEAL_LABELS = {
    breakfast: '早餐',
    lunch: '午餐',
    dinner: '晚餐',
    snack: '加餐'
  };

  var SLEEP_TAGS = ['深睡', '易醒', '多梦', '熬夜', '午休'];

  var dbConn = null;
  var appState = null;
  var persistenceStatus = 'checking'; // 'granted' | 'denied' | 'unsupported'

  var ui = {
    tab: 'today',
    todayDate: Calc.formatDateStr(new Date()),
    activeDate: Calc.formatDateStr(new Date()),
    cycleOffset: 0, // 0 = current cycle, -1, -2, ... unlimited history
    recordsSubTab: 'body'
  };

  var mainView = document.getElementById('mainView');
  var activeDateLabel = document.getElementById('activeDateLabel');
  var dateNavBar = document.getElementById('dateNavBar');
  var mainTabBar = document.getElementById('mainTabBar');
  var sheet = document.getElementById('appSheet');
  var sheetTitle = document.getElementById('sheetTitle');
  var sheetBody = document.getElementById('sheetBody');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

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

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2400);
  }

  function openSheet(title, htmlContent, onBind) {
    sheetTitle.textContent = title;
    sheetBody.innerHTML = htmlContent;
    if (typeof sheet.showModal === 'function') {
      if (!sheet.open) sheet.showModal();
    } else {
      sheet.setAttribute('open', '');
    }
    if (typeof onBind === 'function') onBind(sheetBody);
  }

  var pendingSwReload = false;

  function closeSheet() {
    if (typeof sheet.close === 'function' && sheet.open) {
      sheet.close();
    } else {
      sheet.removeAttribute('open');
    }
    if (pendingSwReload) {
      pendingSwReload = false;
      setTimeout(function () { window.location.reload(); }, 120);
    }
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

  // =========================================================================
  // ONBOARDING (when IndexedDB has no profile yet)
  // =========================================================================
  function renderOnboarding() {
    dateNavBar.style.display = 'none';
    mainTabBar.style.display = 'none';

    mainView.innerHTML = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">欢迎使用 FitPulse 离线记录仪</h2>' +
            '<div class="card-subtitle">数据完全保存在本机 IndexedDB，支持离线与 JSON 备份恢复</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>性别</label><select class="input" id="obGender"><option value="male">男</option><option value="female">女</option></select></div>' +
          '<div class="form-field"><label>年龄</label><input class="input num" id="obAge" type="number" min="12" max="100" value="26" /></div>' +
          '<div class="form-field"><label>身高 (cm)</label><input class="input num" id="obHeight" type="number" min="100" max="240" value="175" /></div>' +
          '<div class="form-field"><label>初始体重 (kg，必填)</label><input class="input num" id="obWeight" type="number" step="0.1" min="25" max="250" value="75.0" /></div>' +
          '<div class="form-field full"><label>日常活动系数（仅非训练日常活动 NEAT）</label>' +
            '<select class="input" id="obActivity">' +
              Calc.ACTIVITY_LEVELS.map(function (a) {
                return '<option value="' + a.value + '"' + (a.value === 1.3 ? ' selected' : '') + '>' + a.value + ' · ' + a.label + '（' + a.desc + '）</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="form-field full"><label>当前阶段目标</label>' +
            '<select class="input" id="obGoal">' +
              '<option value="fat_loss">减脂（默认 TDEE - 400 kcal，高蛋白 2.0g/kg）</option>' +
              '<option value="muscle_gain">增肌（默认 TDEE + 250 kcal，蛋白 1.8g/kg）</option>' +
              '<option value="maintain">维持（收支平衡，蛋白 1.6g/kg）</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:14px" id="btnStartFresh">创建个人档案并开始记录</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">已有备份或想先体验？</h3></div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnObImport">从 JSON 备份恢复</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnObLoadSample">载入 14 天示例数据体验</button>' +
        '</div>' +
      '</section>';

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
  // TAB 1: TODAY
  // =========================================================================
  function renderTodayTab() {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var t = summary.targets;
    var goalInfo = Calc.GOAL_DEFAULTS[summary.profile.goalMode] || Calc.GOAL_DEFAULTS.maintain;

    var ratio = t.targetKcal > 0 ? Math.min(1, summary.intakeKcal / t.targetKcal) : 0;
    var radius = 52;
    var circum = 2 * Math.PI * radius;
    var dashOffset = circum * (1 - ratio);
    var ringColor = summary.intakeKcal > t.targetKcal * 1.08 ? 'var(--accent-rose)' : 'var(--accent-teal)';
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

    return '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">能量收支概览</h2>' +
            '<div class="card-subtitle">当前模式：' + escapeHtml(goalInfo.label) + ' · 有效体重 <span class="num">' + escapeHtml(summary.effectiveWeightKg) + ' kg</span></div>' +
          '</div>' +
          '<span class="badge ' + netBadgeClass + ' num">' +
            (summary.isDietComplete ? '净 ' + netSign + summary.netBalanceKcal + ' kcal' : '暂估 ' + netSign + summary.netBalanceKcal) +
          '</span>' +
        '</div>' +
        '<div class="hero-grid">' +
          '<div class="ring-wrap">' +
            '<svg viewBox="0 0 126 126" aria-hidden="true">' +
              '<circle cx="63" cy="63" r="' + radius + '" fill="none" stroke="var(--track-bg)" stroke-width="10" />' +
              '<circle cx="63" cy="63" r="' + radius + '" fill="none" stroke="' + ringColor + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circum.toFixed(1) + '" stroke-dashoffset="' + dashOffset.toFixed(1) + '" />' +
            '</svg>' +
            '<div class="ring-center">' +
              '<span class="ring-value num">' + summary.intakeKcal + '</span>' +
              '<span class="ring-label">已摄入 kcal</span>' +
            '</div>' +
          '</div>' +
          '<div class="hero-stats">' +
            '<div class="stat-row"><span class="label">每日热量目标</span><span class="val num">' + t.targetKcal + ' kcal</span></div>' +
            '<div class="stat-row"><span class="label">' + (remainKcal >= 0 ? '还可摄入' : '已超出目标') + '</span><span class="val num" style="color:' + (remainKcal >= 0 ? 'var(--accent-teal)' : 'var(--accent-rose)') + '">' + Math.abs(remainKcal) + ' kcal</span></div>' +
            '<div class="stat-row"><span class="label">当日 TDEE 总消耗</span><span class="val num">' + t.tdee + ' kcal</span></div>' +
            '<div class="stat-row"><span class="label" style="white-space:nowrap">基代+日常+运动</span><span class="val num" style="color:var(--text-secondary);font-size:12px;white-space:nowrap">' + t.bmr + ' + ' + t.neatKcal + ' + ' + summary.netExerciseKcal + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="complete-bar">' +
          '<span class="card-subtitle">' + (summary.isDietComplete ? '今日饮食已计入正式周报' : '饮食未标记完成，当前净热量为暂估') + '</span>' +
          '<button type="button" class="toggle-btn ' + (summary.isDietComplete ? 'active' : '') + '" id="btnToggleComplete">' +
            '<span class="toggle-dot">' + (summary.isDietComplete ? '✓' : '') + '</span>' +
            '<span>' + (summary.isDietComplete ? '饮食已记完' : '标记已记完') + '</span>' +
          '</button>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">三大营养素进度</h2>' +
          '<span class="badge ' + (summary.proteinMet ? 'badge-teal' : 'badge-muted') + '">' + (summary.proteinMet ? '蛋白已达标 (≥90%)' : '蛋白目标线 90%') + '</span>' +
        '</div>' +
        '<div class="macro-list">' +
          '<div class="macro-box">' +
            '<div class="macro-head"><span>蛋白质</span><span class="num">' + proteinPct + '%</span></div>' +
            '<div class="macro-val num">' + summary.proteinG + ' <span>/ ' + t.proteinG + 'g</span></div>' +
            '<div class="progress-track"><div class="progress-fill" style="width:' + proteinPct + '%;background:var(--accent-teal)"></div><div class="progress-tick" style="left:90%" title="90% 达标线"></div></div>' +
          '</div>' +
          '<div class="macro-box">' +
            '<div class="macro-head"><span>碳水</span><span class="num">' + carbsPct + '%</span></div>' +
            '<div class="macro-val num">' + summary.carbsG + ' <span>/ ' + t.carbsG + 'g</span></div>' +
            '<div class="progress-track"><div class="progress-fill" style="width:' + carbsPct + '%;background:var(--accent-amber)"></div></div>' +
          '</div>' +
          '<div class="macro-box">' +
            '<div class="macro-head"><span>脂肪</span><span class="num">' + fatPct + '%</span></div>' +
            '<div class="macro-val num">' + summary.fatG + ' <span>/ ' + t.fatG + 'g</span></div>' +
            '<div class="progress-track"><div class="progress-fill" style="width:' + fatPct + '%;background:var(--accent-rose)"></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="quick-grid" aria-label="快捷记录">' +
        '<button type="button" class="quick-btn" data-quick="diet">' +
          '<span class="quick-icon" style="background:var(--accent-teal-soft);color:var(--accent-teal)">＋</span><span>记饮食</span>' +
        '</button>' +
        '<button type="button" class="quick-btn" data-quick="workout">' +
          '<span class="quick-icon" style="background:var(--accent-amber-soft);color:var(--accent-amber)">⚡</span><span>记训练</span>' +
        '</button>' +
        '<button type="button" class="quick-btn" data-quick="body">' +
          '<span class="quick-icon" style="background:var(--accent-rose-soft);color:var(--accent-rose)">◎</span><span>记身体</span>' +
        '</button>' +
        '<button type="button" class="quick-btn" data-quick="sleep">' +
          '<span class="quick-icon" style="background:var(--accent-indigo-soft);color:var(--accent-indigo)">☾</span><span>记睡眠</span>' +
        '</button>' +
      '</section>' +

      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">今日训练（净消耗）</div>' +
          '<div class="mini-big num">' + summary.netExerciseKcal + ' <span style="font-size:12px;font-weight:500;color:var(--text-secondary)">kcal</span></div>' +
          '<div class="mini-sub num">力量总容量 ' + summary.strengthVolumeKg + ' kg · ' + summary.workoutCount + ' 项</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">昨晚睡眠（归属今日）</div>' +
          '<div class="mini-big num" style="color:var(--accent-indigo)">' + formatDuration(summary.totalSleepMin) + '</div>' +
          '<div class="mini-sub">' + (summary.mainSleep ? escapeHtml(summary.mainSleep.bedTime) + ' → ' + escapeHtml(summary.mainSleep.wakeTime) + ' · ' + escapeHtml(summary.mainSleep.quality) + '/5分' : '尚未记录睡眠') + '</div>' +
        '</div>' +
      '</section>';
  }

  // =========================================================================
  // TAB 2: DIET (Expanded Catalog + Category Filter + Search)
  // =========================================================================
  function renderDietTab() {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var dayMeals = appState.dietLogs.filter(function (x) { return x.date === ui.activeDate; });
    var mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];

    var sectionsHtml = mealTypes.map(function (mt) {
      var list = dayMeals.filter(function (x) { return x.mealType === mt; });
      var mealKcal = list.reduce(function (acc, item) { return acc + item.kcal; }, 0);
      var rowsHtml = list.length === 0
        ? '<div class="empty-state">暂无' + MEAL_LABELS[mt] + '记录</div>'
        : '<div class="item-list">' + list.map(function (item) {
            return '<div class="item-row">' +
              '<div class="item-main">' +
                '<div class="item-title">' + escapeHtml(item.foodName) + '</div>' +
                '<div class="item-meta num">' + escapeHtml(item.grams) + 'g · 蛋白 ' + escapeHtml(item.proteinG) + 'g · 碳水 ' + escapeHtml(item.carbsG) + 'g · 脂肪 ' + escapeHtml(item.fatG) + 'g</div>' +
              '</div>' +
              '<div class="item-right">' +
                '<span class="num" style="font-weight:600">' + escapeHtml(item.kcal) + '</span>' +
                '<button type="button" class="icon-del" data-edit-diet="' + escapeHtml(item.id) + '" title="编辑">✎</button>' +
                '<button type="button" class="icon-del" data-del-diet="' + escapeHtml(item.id) + '" title="删除">✕</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>';

      return '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">' + MEAL_LABELS[mt] + ' <span class="card-subtitle num">(' + mealKcal + ' kcal)</span></h3></div>' +
          '<div class="row-gap">' +
            (list.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" data-save-combo="' + mt + '">存为套餐</button>' : '') +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-yesterday="' + mt + '">复制昨日</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-add-food="' + mt + '">+ 添加</button>' +
          '</div>' +
        '</div>' +
        rowsHtml +
      '</section>';
    }).join('');

    var allCombos = getAllCombos();
    return '' +
      '<section class="card">' +
        '<div class="row-between">' +
          '<div>' +
            '<div class="card-subtitle">当日已摄入 / 目标</div>' +
            '<div style="font-size:18px;font-weight:700" class="num">' + summary.intakeKcal + ' <span style="font-size:12px;color:var(--text-secondary)">/ ' + summary.targets.targetKcal + ' kcal</span></div>' +
          '</div>' +
          '<button type="button" class="toggle-btn ' + (summary.isDietComplete ? 'active' : '') + '" id="btnToggleComplete">' +
            '<span class="toggle-dot">' + (summary.isDietComplete ? '✓' : '') + '</span>' +
            '<span>' + (summary.isDietComplete ? '今日已记完' : '标记已记完') + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="row-between" style="margin-top:10px;margin-bottom:6px">' +
          '<span class="card-subtitle">常用套餐（点击一键添加）</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnManageCombos">管理套餐</button>' +
        '</div>' +
        '<div class="row-gap">' +
          allCombos.map(function (c) {
            return '<button type="button" class="chip" data-apply-combo="' + escapeHtml(c.id) + '">+ ' + escapeHtml(c.name) + '</button>';
          }).join('') +
        '</div>' +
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
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>餐次</label>' +
            '<select class="input" id="fMealType">' +
              '<option value="breakfast"' + (defaultMealType === 'breakfast' ? ' selected' : '') + '>早餐</option>' +
              '<option value="lunch"' + (defaultMealType === 'lunch' ? ' selected' : '') + '>午餐</option>' +
              '<option value="dinner"' + (defaultMealType === 'dinner' ? ' selected' : '') + '>晚餐</option>' +
              '<option value="snack"' + (defaultMealType === 'snack' ? ' selected' : '') + '>加餐</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-field">' +
            '<label>搜索食物（支持多词空格筛选）</label>' +
            '<input class="input" id="fSearch" placeholder="如：番茄炒蛋 / 鸡腿 熟 / 拿铁" />' +
          '</div>' +
        '</div>' +
        '<div class="chip-row" id="fCatChips">' +
          catChipsList.map(function (c) {
            return '<button type="button" class="chip ' + (c === activeCat ? 'active' : '') + '" data-fcat="' + escapeHtml(c) + '">' + escapeHtml(c) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="food-pick-list" id="fPickList"></div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>计量方式</label>' +
            '<select class="input" id="fUnitMode">' +
              '<option value="grams">按克数（g）</option>' +
              '<option value="unit">按常用份数</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-field">' +
            '<label id="fQtyLabel">食用克数（g）</label>' +
            '<input class="input num" id="fQty" type="number" min="1" step="1" value="' + (selectedFood && selectedFood.unitGrams ? selectedFood.unitGrams : 150) + '" />' +
          '</div>' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="fPreview"></div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary" style="flex:1" id="btnSaveFoodContinue">保存并继续记</button>' +
          '<button type="button" class="btn btn-primary" style="flex:1.4" id="btnSaveFoodLog">确认添加到' + MEAL_LABELS[defaultMealType] + '</button>' +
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
        var filtered = baseList.filter(function (f) {
          if (tokens.length === 0) return true;
          var haystack = (f.name + ' ' + (f.category || '')).toLowerCase();
          return tokens.every(function (t) { return haystack.indexOf(t) !== -1; });
        });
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
        DB.putRecord(dbConn, 'dietLogs', rec)
          .then(function () {
            if (!keepOpen) closeSheet();
            return reloadFromDB();
          })
          .then(function () {
            showToast('已记录：' + selectedFood.name + '（' + g + 'g）');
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
        '<div class="form-field full"><label>食物名称（历史快照）</label><input class="input" value="' + escapeHtml(item.foodName) + '" disabled style="opacity:0.7" /></div>' +
        '<div class="form-field"><label>餐次</label>' +
          '<select class="input" id="edMealType">' +
            '<option value="breakfast"' + (item.mealType === 'breakfast' ? ' selected' : '') + '>早餐</option>' +
            '<option value="lunch"' + (item.mealType === 'lunch' ? ' selected' : '') + '>午餐</option>' +
            '<option value="dinner"' + (item.mealType === 'dinner' ? ' selected' : '') + '>晚餐</option>' +
            '<option value="snack"' + (item.mealType === 'snack' ? ' selected' : '') + '>加餐</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-field"><label>计量方式</label>' +
          '<select class="input" id="edUnitMode">' +
            '<option value="grams">按克数（g）</option>' +
            '<option value="unit">按常用份数（1' + escapeHtml(uName) + '≈' + escapeHtml(uGrams) + 'g）</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-field full"><label id="edQtyLabel">食用克数 (g)</label><input class="input num" id="edGrams" type="number" min="1" step="1" value="' + escapeHtml(item.grams) + '" /></div>' +
      '</div>' +
      '<div class="alert-box alert-teal num" id="edPreview"></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnSaveDietEdit">保存修改</button>';

    openSheet('编辑饮食记录', html, function (root) {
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
        prevEl.innerHTML = '更新后（' + s.grams + 'g）：热量 <strong>' + s.kcal + ' kcal</strong> · 蛋白 ' + s.proteinG + 'g · 碳水 ' + s.carbsG + 'g · 脂肪 ' + s.fatG + 'g';
      }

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
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var list = appState.workoutLogs.filter(function (x) { return x.date === ui.activeDate; });

    var rowsHtml = list.length === 0
      ? '<div class="empty-state">今日尚未记录训练，点击右上角按钮添加力量或有氧</div>'
      : '<div class="item-list">' + list.map(function (w) {
          var kcal = Calc.getWorkoutNetKcal(w, summary.effectiveWeightKg);
          var isManual = typeof w.manualNetKcal === 'number';
          var detail = '';
          if (w.type === 'strength') {
            var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
            var setStr = (w.sets || []).map(function (s) { return escapeHtml(s.weightKg) + 'kg×' + escapeHtml(s.reps); }).join(' / ');
            detail = (w.sets || []).length + ' 组 · 容量 ' + escapeHtml(vol) + ' kg' + (w.durationMin ? ' · ' + escapeHtml(w.durationMin) + '分钟' : '') + '<br/>' + setStr;
          } else if (typeof w.speedKmh === 'number' && w.speedKmh > 0) {
            var paceStr = Calc.formatPace(Calc.speedKmhToPaceSec(w.speedKmh));
            var distKm = Math.round(w.speedKmh * ((w.durationMin || 0) / 60) * 100) / 100;
            var metVal = Calc.calculateACSMMet(w.speedKmh, w.inclinePct || 0, w.acsmMode || 'auto');
            detail = escapeHtml(w.speedKmh) + ' km/h（配速 ' + escapeHtml(paceStr) + '）· 坡度 ' + escapeHtml(w.inclinePct || 0) + '%<br/>' +
              escapeHtml(w.durationMin) + ' 分钟 · 约 ' + escapeHtml(distKm) + ' km · MET ' + escapeHtml(metVal);
          } else {
            var intLabel = w.intensity === 'high' ? '高强度' : w.intensity === 'low' ? '低强度' : '中强度';
            detail = intLabel + '（MET ' + escapeHtml(w.met) + '） · ' + escapeHtml(w.durationMin) + ' 分钟';
          }
          return '<div class="item-row">' +
            '<div class="item-main">' +
              '<div class="item-title">' +
                escapeHtml(w.name) +
                (w.type === 'strength' ? '<span class="badge badge-amber">' + escapeHtml(w.muscleGroup || '力量') + '</span>' : '<span class="badge badge-teal">有氧</span>') +
                (w.isUnilateral ? '<span class="badge badge-muted">双边计入</span>' : '') +
                (isManual ? '<span class="badge badge-indigo">手动覆盖</span>' : '') +
              '</div>' +
              '<div class="item-meta num">' + detail + '</div>' +
            '</div>' +
            '<div class="item-right">' +
              '<div class="num" style="font-weight:700;color:var(--accent-teal)">' + escapeHtml(kcal) + '<div style="font-size:10px;color:var(--text-muted);font-weight:400">净 kcal</div></div>' +
              '<button type="button" class="icon-del" data-edit-workout="' + escapeHtml(w.id) + '" title="编辑">✎</button>' +
              '<button type="button" class="icon-del" data-del-workout="' + escapeHtml(w.id) + '" title="删除">✕</button>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

    return '' +
      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">当日净运动消耗</div>' +
          '<div class="mini-big num" style="color:var(--accent-teal)">' + summary.netExerciseKcal + ' <span style="font-size:12px;color:var(--text-secondary)">kcal</span></div>' +
          '<div class="mini-sub">已扣除 1 MET 静息代谢</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">力量训练总容量</div>' +
          '<div class="mini-big num">' + summary.strengthVolumeKg + ' <span style="font-size:12px;color:var(--text-secondary)">kg</span></div>' +
          '<div class="mini-sub">增肌进阶核心指标</div>' +
        '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">今日训练记录</h2>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btnOpenWorkoutSheet">+ 记训练</button>' +
        '</div>' +
        rowsHtml +
      '</section>';
  }

  function openAddWorkoutSheet(editingWorkout) {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var weightKg = summary.effectiveWeightKg;
    var allStrength = getAllStrengthExercises();
    var isEditing = Boolean(editingWorkout);
    var selectedEx = (isEditing && editingWorkout.type === 'strength')
      ? (allStrength.find(function (e) { return e.name === editingWorkout.name; }) || allStrength[0])
      : allStrength[0];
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
    var activeMuscle = '全部';
    var sets = (isEditing && editingWorkout.type === 'strength' && Array.isArray(editingWorkout.sets) && editingWorkout.sets.length > 0)
      ? editingWorkout.sets.map(function (s) { return { weightKg: s.weightKg, reps: s.reps }; })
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
          '<label>搜索动作（共 ' + allStrength.length + ' 个）</label>' +
          '<input class="input" id="wsSearch" placeholder="如：卧推 / 深蹲 / 划船 / 飞鸟" />' +
        '</div>' +
        '<div class="chip-row" id="wsMuscleChips">' +
          Cat.MUSCLE_GROUPS.map(function (mg) {
            return '<button type="button" class="chip ' + (mg === '全部' ? 'active' : '') + '" data-mg="' + escapeHtml(mg) + '">' + escapeHtml(mg) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="food-pick-list" style="max-height:150px" id="wsExList"></div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>训练时长（分钟，留空按组数×2.5分）</label>' +
            '<input class="input num" id="wsDuration" type="number" min="0" placeholder="如：30" />' +
          '</div>' +
          '<div class="form-field">' +
            '<label>单侧动作（双边完成 ×2）</label>' +
            '<select class="input" id="wsUni"><option value="no">否（双侧/总重）</option><option value="yes">是（单侧双边×2）</option></select>' +
          '</div>' +
        '</div>' +
        '<div class="row-between"><label style="font-size:12px;color:var(--text-secondary)">训练组数（重量 kg × 次数）</label><button type="button" class="btn btn-secondary btn-sm" id="btnAddSet">+ 加一组</button></div>' +
        '<div id="wsSetsContainer" style="display:flex;flex-direction:column;gap:6px"></div>' +
        '<div class="form-field">' +
          '<label>手动覆盖净运动消耗（可选，不含基础代谢）</label>' +
          '<input class="input num" id="wsManualKcal" type="number" min="0" placeholder="留空则使用系统保守估算" />' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="wsPreview"></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnSaveStrength">保存力量训练</button>' +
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
          '<select class="input" id="wcIntensity"><option value="low">低强度</option><option value="medium" selected>中强度</option><option value="high">高强度</option></select>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>时长（分钟）</label><input class="input num" id="wcDuration" type="number" min="1" value="30" /></div>' +
          '<div class="form-field"><label>手动覆盖净消耗（可选）</label><input class="input num" id="wcManualKcal" type="number" min="0" placeholder="不含基础代谢" /></div>' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="wcPreview"></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnSaveCardio">保存有氧训练</button>' +
      '</div>' +

      // Custom Exercise Pane
      '<div id="wCustomExPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label id="ceFormTitle">新建自定义动作</label><input class="input" id="ceName" placeholder="如：史密斯上斜推胸 / 哈克深蹲" /></div>' +
          '<div class="form-field"><label>所属肌群</label>' +
            '<select class="input" id="ceMuscle"><option value="胸">胸</option><option value="背">背</option><option value="腿">腿</option><option value="肩">肩</option><option value="手臂">手臂</option><option value="核心">核心</option></select>' +
          '</div>' +
          '<div class="form-field"><label>是否单侧动作</label>' +
            '<select class="input" id="ceUni"><option value="no">否（双侧）</option><option value="yes">是（单侧双边×2）</option></select>' +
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
        var q = (kw || '').trim().toLowerCase();
        var filtered = getAllStrengthExercises().filter(function (e) {
          var mgOk = activeMuscle === '全部' || e.muscleGroup === activeMuscle || (activeMuscle === '自定义' && e.isCustom);
          var kwOk = !q || e.name.toLowerCase().indexOf(q) !== -1 || (e.muscleGroup || '').toLowerCase().indexOf(q) !== -1;
          return mgOk && kwOk;
        });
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
              uniSel.value = preset.isUnilateral ? 'yes' : 'no';
              renderSets();
            } else {
              uniSel.value = selectedEx.isUnilateral ? 'yes' : 'no';
            }
            renderExList(wsSearch.value);
            updateStrengthPreview();
          });
        });
      }

      function renderSets() {
        setsWrap.innerHTML = sets.map(function (s, idx) {
          return '<div class="set-row">' +
            '<span class="card-subtitle num">#' + (idx + 1) + '</span>' +
            '<input class="input num" type="number" step="0.5" min="0" data-set-w="' + idx + '" value="' + s.weightKg + '" placeholder="重量 kg" />' +
            '<input class="input num" type="number" step="1" min="1" data-set-r="' + idx + '" value="' + s.reps + '" placeholder="次数" />' +
            '<button type="button" class="icon-del" data-del-set="' + idx + '">✕</button>' +
          '</div>';
        }).join('');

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
          sets: sets.map(function (s) { return { weightKg: Math.max(0, Number(s.weightKg) || 0), reps: Math.max(1, Number(s.reps) || 1) }; }),
          manualNetKcal: typeof man === 'number' ? Math.round(man) : undefined,
          createdAt: isEditing ? editingWorkout.createdAt : ts,
          updatedAt: ts
        };
        DB.putRecord(dbConn, 'workoutLogs', rec)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast((isEditing ? '已更新力量训练：' : '已记录力量训练：') + selectedEx.name); });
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
        root.querySelector('#ceUni').value = 'no';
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
            root.querySelector('#ceUni').value = target.isUnilateral ? 'yes' : 'no';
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
          uniSel.value = savedEx.isUnilateral ? 'yes' : 'no';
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
        DB.putRecord(dbConn, 'workoutLogs', rec)
          .then(function () { closeSheet(); return reloadFromDB(); })
          .then(function () { showToast((isEditing ? '已更新有氧训练：' : '已记录有氧训练：') + act.name); });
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

      renderExList('');
      renderSets();
      if (isEditing && editingWorkout.type === 'strength') {
        uniSel.value = editingWorkout.isUnilateral ? 'yes' : 'no';
        if (editingWorkout.durationMin) durInput.value = editingWorkout.durationMin;
        if (typeof editingWorkout.manualNetKcal === 'number') manInput.value = editingWorkout.manualNetKcal;
        root.querySelector('#btnSaveStrength').textContent = '保存力量修改';
      } else {
        uniSel.value = initPreset.isUnilateral ? 'yes' : 'no';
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
        if (editingWorkout.intensity) intSel.value = editingWorkout.intensity;
        if (editingWorkout.durationMin) cDur.value = editingWorkout.durationMin;
        if (typeof editingWorkout.manualNetKcal === 'number') cMan.value = editingWorkout.manualNetKcal;
        root.querySelector('#btnSaveCardio').textContent = '保存有氧修改';
        updateCardioPreview();
      }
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
      ? '<span class="badge badge-teal">今日已记录</span>'
      : circStatus.lastDate === null
        ? '<span class="badge badge-amber">建议每周 1 次 · 可首次测量</span>'
        : circStatus.isDue
          ? '<span class="badge badge-amber">距上次 ' + circStatus.daysSince + ' 天 · 建议本周测量</span>'
          : '<span class="badge badge-muted">每周 1 次即可 · 距上次 ' + circStatus.daysSince + ' 天</span>';

    var defaultBedDate = Calc.addDays(ui.activeDate, -1);

    var bodyPane = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">每日体重与体脂（' + formatShortDate(ui.activeDate) + '）</h2>' +
            '<div class="card-subtitle">日常只需记体重，体脂可参考下方无仪器区间估值</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>今日体重 (kg，25~250)</label><input class="input num" id="inWeight" type="number" step="0.1" min="25" max="250" value="' + (existingBody.weightKg != null ? escapeHtml(existingBody.weightKg) : '') + '" placeholder="上次 ' + escapeHtml(effW) + ' kg" /></div>' +
          '<div class="form-field"><label>体脂率 (% ，选填)</label><input class="input num" id="inBodyFat" type="number" step="0.1" min="3" max="60" value="' + (existingBody.bodyFatPct != null ? escapeHtml(existingBody.bodyFatPct) : '') + '" placeholder="手填或点下方估算" /></div>' +
        '</div>' +
        '<div class="bf-est-box" id="bfEstimateBox"></div>' +
        '<details class="weekly-circ-box"' + circOpenAttr + '>' +
          '<summary>' +
            '<span>身体围度（腰/胸/臀/臂/腿）</span>' +
            circBadgeHtml +
          '</summary>' +
          '<div class="weekly-circ-inner">' +
            '<div class="card-subtitle" style="margin-bottom:8px">' +
              (circStatus.lastDate ? '上次测量：' + escapeHtml(circStatus.lastDate) + ' · 下次建议：' + escapeHtml(circStatus.nextSuggestedDate) + '（填写腰围还能显著提升体脂估值准确度）' : '围度变化较慢，建议每周固定一天早晨空腹测量一次即可。') +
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
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:12px" id="btnSaveBody">保存当日身体数据</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">近期身体记录</h3></div>' +
        (recentBodies.length === 0
          ? '<div class="empty-state">暂无身体记录</div>'
          : '<div class="item-list">' + recentBodies.map(function (b) {
              var circ = [];
              if (b.waistCm) circ.push('腰 ' + b.waistCm);
              if (b.chestCm) circ.push('胸 ' + b.chestCm);
              if (b.hipCm) circ.push('臀 ' + b.hipCm);
              if (b.leftArmCm || b.rightArmCm) circ.push('臂 ' + (b.leftArmCm || '-') + '/' + (b.rightArmCm || '-'));
              else if (b.armCm) circ.push('臂 ' + b.armCm);
              if (b.leftThighCm || b.rightThighCm) circ.push('腿 ' + (b.leftThighCm || '-') + '/' + (b.rightThighCm || '-'));
              else if (b.thighCm) circ.push('腿 ' + b.thighCm);
              return '<div class="item-row">' +
                '<div class="item-main">' +
                  '<div class="item-title num">' + escapeHtml(b.date) + ' · <strong>' + (b.weightKg != null ? escapeHtml(b.weightKg) + ' kg' : '—') + '</strong>' + (b.bodyFatPct != null ? ' <span class="badge badge-muted">体脂 ' + escapeHtml(b.bodyFatPct) + '%</span>' : '') + '</div>' +
                  (circ.length ? '<div class="item-meta num">' + escapeHtml(circ.join(' · ')) + ' cm</div>' : '') +
                '</div>' +
                '<button type="button" class="icon-del" data-del-body="' + escapeHtml(b.id) + '">✕</button>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>';

    var sleepPane = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h2 class="card-title">睡眠作息录入</h2>' +
            '<div class="card-subtitle">选择真实入睡与起床日期，系统自动精确计算跨日时长</div>' +
          '</div>' +
          '<span class="badge badge-indigo">归属起床日</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>入睡日期</label><input class="input num" id="inBedDate" type="date" value="' + escapeHtml(defaultBedDate) + '" /></div>' +
          '<div class="form-field"><label>入睡时间</label><input class="input num" id="inBedTime" type="time" value="23:30" /></div>' +
          '<div class="form-field"><label>起床日期（归属日）</label><input class="input num" id="inWakeDate" type="date" value="' + escapeHtml(ui.activeDate) + '" /></div>' +
          '<div class="form-field"><label>起床时间</label><input class="input num" id="inWakeTime" type="time" value="07:05" /></div>' +
          '<div class="form-field"><label>睡眠类型</label><select class="input" id="inSleepMain"><option value="main">主睡眠（计入规律度）</option><option value="nap">午休 / 小睡</option></select></div>' +
          '<div class="form-field"><label>睡眠质量（1~5分）</label><select class="input" id="inSleepQuality"><option value="5">5 分 · 极佳</option><option value="4" selected>4 分 · 良好</option><option value="3">3 分 · 一般</option><option value="2">2 分 · 较差</option><option value="1">1 分 · 很差</option></select></div>' +
        '</div>' +
        '<div id="sleepDurationPreview" style="margin-top:10px"></div>' +
        '<div class="form-field" style="margin-top:10px"><label>状态标签（可多选）</label>' +
          '<div class="chip-row" id="sleepTagChips">' +
            SLEEP_TAGS.map(function (tg) { return '<button type="button" class="chip" data-stag="' + tg + '">' + tg + '</button>'; }).join('') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:12px" id="btnSaveSleep">添加睡眠记录</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">' + formatShortDate(ui.activeDate) + ' 睡眠记录</h3></div>' +
        (daySleeps.length === 0
          ? '<div class="empty-state">当日暂无睡眠记录</div>'
          : '<div class="item-list">' + daySleeps.map(function (s) {
              var resolved = Calc.resolveSleepDates(s) || { bedDate: s.date, wakeDate: s.date };
              var dur = Calc.calculateSleepDurationMin(s.bedTime, s.wakeTime, resolved.bedDate, resolved.wakeDate);
              var dateSpanText = resolved.bedDate !== resolved.wakeDate
                ? resolved.bedDate.slice(5) + ' ' + s.bedTime + ' → ' + resolved.wakeDate.slice(5) + ' ' + s.wakeTime
                : resolved.wakeDate.slice(5) + ' ' + s.bedTime + ' → ' + s.wakeTime;
              return '<div class="item-row">' +
                '<div class="item-main">' +
                  '<div class="item-title num">' + escapeHtml(dateSpanText) + ' · ' + formatDuration(dur) +
                    ' <span class="badge ' + (s.isMain ? 'badge-indigo' : 'badge-muted') + '">' + (s.isMain ? '主睡眠' : '小睡') + '</span>' +
                  '</div>' +
                  '<div class="item-meta">质量 ' + escapeHtml(s.quality) + '/5 分' + (s.tags && s.tags.length ? ' · ' + escapeHtml(s.tags.join('、')) : '') + '</div>' +
                '</div>' +
                '<div class="item-right">' +
                  '<button type="button" class="icon-del" data-edit-sleep="' + escapeHtml(s.id) + '" title="编辑">✎</button>' +
                  '<button type="button" class="icon-del" data-del-sleep="' + escapeHtml(s.id) + '" title="删除">✕</button>' +
                '</div>' +
              '</div>';
            }).join('') + '</div>') +
      '</section>';

    return '' +
      '<div class="segmented" id="recSubTabs">' +
        '<button type="button" class="' + (ui.recordsSubTab === 'body' ? 'active' : '') + '" data-rsub="body">身体维度与体重</button>' +
        '<button type="button" class="' + (ui.recordsSubTab === 'sleep' ? 'active' : '') + '" data-rsub="sleep">睡眠与作息</button>' +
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
    var hasAny = dailySummaries.some(function (d) { return (!cutoffDate || d.date <= cutoffDate) && d.intakeKcal > 0; });
    if (!hasAny) return '<div class="empty-state">本周期暂无饮食热量记录</div>';

    var w = 360;
    var h = 122;
    var padX = 24;
    var topY = 20;
    var botY = h - 18;
    var chartH = botY - topY;

    var maxVal = 2200;
    dailySummaries.forEach(function (d) {
      if (cutoffDate && d.date > cutoffDate) return;
      if (d.intakeKcal > maxVal) maxVal = d.intakeKcal;
      if (d.targets && d.targets.targetKcal > maxVal) maxVal = d.targets.targetKcal;
    });
    maxVal = Math.ceil(maxVal * 1.12 / 100) * 100;

    var avgTarget = Math.round(dailySummaries.reduce(function (a, d) {
      return a + (d.targets ? d.targets.targetKcal : 0);
    }, 0) / dailySummaries.length);
    var targetY = (botY - (avgTarget / maxVal) * chartH).toFixed(1);

    var slotW = (w - padX * 2) / 7;
    var barW = 22;

    var bars = dailySummaries.map(function (d, idx) {
      var cx = padX + slotW * idx + slotW / 2;
      var dayLbl = '<text x="' + cx.toFixed(1) + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + d.date.slice(8) + '日</text>';
      if ((cutoffDate && d.date > cutoffDate) || d.intakeKcal <= 0) {
        return '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + (botY - 3) + '" width="' + barW + '" height="3" rx="1.5" fill="rgba(148,163,184,0.16)" />' + dayLbl;
      }
      var bh = Math.max(4, (d.intakeKcal / maxVal) * chartH);
      var by = botY - bh;
      var overTarget = d.targets && d.intakeKcal > d.targets.targetKcal * 1.08;
      var fill = !d.isDietComplete
        ? 'var(--accent-amber)'
        : overTarget
          ? 'var(--accent-rose)'
          : 'var(--accent-teal)';
      var opacity = d.isDietComplete ? '0.92' : '0.55';
      return '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + fill + '" fill-opacity="' + opacity + '" />' +
        '<text x="' + cx.toFixed(1) + '" y="' + Math.max(11, by - 4).toFixed(1) + '" fill="var(--text-secondary)" font-size="8.5" text-anchor="middle">' + d.intakeKcal + '</text>' +
        dayLbl;
    }).join('');

    return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="7天热量摄入柱状图">' +
      '<line x1="' + padX + '" y1="' + targetY + '" x2="' + (w - padX) + '" y2="' + targetY + '" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="4 3" opacity="0.65" />' +
      '<text x="' + (w - padX) + '" y="' + Math.max(10, Number(targetY) - 4) + '" fill="var(--text-muted)" font-size="8.5" text-anchor="end">目标 ≈ ' + avgTarget + '</text>' +
      bars +
    '</svg>';
  }

  function renderWeightSvg(dailySummaries, cutoffDate) {
    var pts = [];
    dailySummaries.forEach(function (d, i) {
      if (cutoffDate && d.date > cutoffDate) return;
      if (d.bodyLog && typeof d.bodyLog.weightKg === 'number' && d.bodyLog.weightKg >= 25 && d.bodyLog.weightKg <= 250) {
        pts.push({ idx: i, val: d.bodyLog.weightKg });
      }
    });
    if (pts.length === 0) return '<div class="empty-state">本周期暂无体重数据</div>';
    var minW = Math.min.apply(null, pts.map(function (p) { return p.val; })) - 0.4;
    var maxW = Math.max.apply(null, pts.map(function (p) { return p.val; })) + 0.4;
    var span = Math.max(0.8, maxW - minW);

    var w = 360;
    var h = 112;
    var padX = 24;
    var padY = 18;

    function xPos(idx) { return padX + (idx / 6) * (w - padX * 2); }
    function yPos(val) { return h - padY - ((val - minW) / span) * (h - padY * 2); }

    var poly = pts.map(function (p) { return xPos(p.idx).toFixed(1) + ',' + yPos(p.val).toFixed(1); }).join(' ');
    var circles = pts.map(function (p) {
      var cx = xPos(p.idx).toFixed(1);
      var cy = yPos(p.val).toFixed(1);
      return '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="var(--accent-teal)" stroke="var(--bg-card)" stroke-width="2" />' +
        '<text x="' + cx + '" y="' + (Number(cy) - 8) + '" fill="var(--text-primary)" font-size="10" font-weight="600" text-anchor="middle">' + p.val + '</text>';
    }).join('');

    var labels = dailySummaries.map(function (d, idx) {
      return '<text x="' + xPos(idx).toFixed(1) + '" y="' + (h - 2) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + d.date.slice(8) + '日</text>';
    }).join('');

    return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="7天体重趋势图">' +
      '<polyline fill="none" stroke="var(--accent-teal)" stroke-width="2.2" points="' + poly + '" />' +
      circles + labels +
    '</svg>';
  }

  function renderCycleTab() {
    var baseAnchor = Calc.addDays(ui.todayDate, ui.cycleOffset * 7);
    var curRange = Calc.getCycleRange(baseAnchor, appState.cycleSettings.mode, appState.cycleSettings.customStartDate || ui.todayDate);
    var prevStart = Calc.addDays(curRange.startDate, -7);
    var prevEnd = Calc.addDays(curRange.endDate, -7);

    var cur = Calc.summarizeCycle(curRange.startDate, curRange.endDate, ui.todayDate, appState);
    var prev = Calc.summarizeCycle(prevStart, prevEnd, ui.todayDate, appState);
    var profileRefDate = cur.isInProgress ? ui.todayDate : cur.endDate;
    var curProfile = Calc.getEffectiveProfile(profileRefDate, appState.profileSnapshots);
    var goalInfo = Calc.GOAL_DEFAULTS[curProfile.goalMode] || Calc.GOAL_DEFAULTS.maintain;
    var weightDeltaMode = curProfile.goalMode === 'fat_loss'
      ? 'lower'
      : curProfile.goalMode === 'muscle_gain'
        ? 'higher'
        : 'maintain';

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
      '<section class="card">' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<div>' +
            '<h2 class="card-title">7 天周期复盘</h2>' +
            '<div class="card-subtitle num">' + cur.startDate + ' ~ ' + cur.endDate + '</div>' +
          '</div>' +
          '<span class="badge ' + (cur.isInProgress ? 'badge-amber' : 'badge-teal') + '">' +
            (cur.isInProgress ? '进行中 第 ' + cur.elapsedDays + '/7 天' : (ui.cycleOffset > 0 ? '未来周期' : '已完成周期')) +
          '</span>' +
        '</div>' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnPrevCycle">‹ 前一周期</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnCurrentCycle"' + (ui.cycleOffset === 0 ? ' disabled style="opacity:0.45"' : '') + '>回到当前</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnNextCycle">后一周期 ›</button>' +
        '</div>' +
        '<div class="row-between">' +
          '<span class="card-subtitle">划分方式：' + (appState.cycleSettings.mode === 'natural_week' ? '自然周（周一~周日）' : '自定义每7天') + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnToggleCycleMode">切换划分方式</button>' +
        '</div>' +
        (appState.cycleSettings.mode === 'custom_7d'
          ? '<div class="row-between" style="margin-top:8px">' +
              '<label class="card-subtitle" for="customCycleStartInput">自定义周期起始日</label>' +
              '<input class="input num" id="customCycleStartInput" type="date" style="width:auto;padding:5px 8px" value="' + escapeHtml(appState.cycleSettings.customStartDate || ui.todayDate) + '" />' +
            '</div>'
          : '') +
        (!cur.isInProgress && ui.cycleOffset < 0 ? '<div class="alert-box alert-teal" style="margin-top:10px">该 7 天周期已结束，建议定期点击下方“导出 JSON 备份”保存数据。</div>' : '') +
      '</section>' +

      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">7天体重均值（已记 ' + cur.weightLoggedDays + '/7 天）</div>' +
          '<div class="mini-big num">' + (cur.avgWeightKg != null ? cur.avgWeightKg + ' kg' : '—') + '</div>' +
          '<div class="mini-sub">' + renderDeltaText(cur.avgWeightKg, prev.avgWeightKg, ' kg', weightDeltaMode) + '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">体脂均值（已记 ' + cur.bodyFatLoggedDays + '/7 天）</div>' +
          '<div class="mini-big num">' + (cur.avgBodyFatPct != null ? cur.avgBodyFatPct + '%' : '—') + '</div>' +
          '<div class="mini-sub">' + renderDeltaText(cur.avgBodyFatPct, prev.avgBodyFatPct, '%', true) + '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">累计净热量（完整 ' + cur.dietCompleteCount + '/7 天）</div>' +
          '<div class="mini-big num" style="color:' + (cur.cumulativeNetBalanceKcal != null && cur.cumulativeNetBalanceKcal <= 0 ? 'var(--accent-teal)' : 'var(--accent-amber)') + '">' +
            (cur.cumulativeNetBalanceKcal != null ? (cur.cumulativeNetBalanceKcal > 0 ? '+' : '') + cur.cumulativeNetBalanceKcal : '—') +
          '</div>' +
          '<div class="mini-sub">' +
            (cur.isInProgress ? '截至第 ' + cur.elapsedDays + ' 天 · ' : '') +
            '蛋白达标 ' + cur.proteinMetDays + '/' + cur.dietCompleteCount + ' 天' +
            (cur.dietIncompleteCount > 0 ? '<br/>另有 ' + cur.dietIncompleteCount + ' 天未完成暂估未计入' : '') +
          '</div>' +
        '</div>' +
        '<div class="mini-card">' +
          '<div class="mini-label">训练与总容量</div>' +
          '<div class="mini-big num">' + cur.workoutDays + ' <span style="font-size:12px;color:var(--text-secondary)">天</span></div>' +
          '<div class="mini-sub num">净消耗 ' + cur.totalNetExerciseKcal + ' kcal<br/>总容量 ' + cur.totalStrengthVolumeKg + ' kg</div>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">本周期每日热量摄入</h3><span class="card-subtitle">虚线为目标 · 半透明为未完暂估</span></div>' +
        renderCalorieSvg(cur.dailySummaries, cur.isInProgress ? ui.todayDate : null) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">本周期体重趋势</h3><span class="card-subtitle">缺测日自动跳过不补 0</span></div>' +
        renderWeightSvg(cur.dailySummaries, cur.isInProgress ? ui.todayDate : null) +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">睡眠与作息规律度</h3><span class="badge badge-indigo">' + cur.sleepRegularity.label + (cur.sleepRegularity.madMin != null ? ' · MAD ' + cur.sleepRegularity.madMin + '分' : '') + '</span></div>' +
        '<div class="row-between">' +
          '<span class="card-subtitle">日均睡眠时长（已记 ' + cur.sleepLoggedNights + '/7 晚）</span>' +
          '<strong class="num">' + formatDuration(cur.avgSleepMin) + '</strong>' +
        '</div>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">围度最新值对比</h3></div>' +
        '<table class="table-compact">' +
          '<thead><tr><th>部位</th><th class="right">本周期</th><th class="right">上周期</th><th class="right">变化</th></tr></thead>' +
          '<tbody>' + circRows + '</tbody>' +
        '</table>' +
      '</section>' +

      '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">个人档案与目标设置</h3><div class="card-subtitle">当前：' + escapeHtml(goalInfo.label) + ' · 活动系数 ' + escapeHtml(curProfile.activityFactor) + '（NEAT）</div></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnOpenProfileSheet">编辑目标</button>' +
        '</div>' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<span class="card-subtitle">存储状态</span>' + persistBadge +
        '</div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnExportJson">导出 JSON 备份</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnImportJson">导入 JSON 恢复</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnLoadSample">载入示例数据</button>' +
          '<button type="button" class="btn btn-danger btn-sm" id="btnClearAll">清空全部数据</button>' +
        '</div>' +
      '</section>';
  }

  function openProfileSheet() {
    var cur = Calc.getEffectiveProfile(ui.todayDate, appState.profileSnapshots);
    var effW = Calc.getEffectiveWeight(ui.todayDate, appState.bodyLogs, cur.initialWeightKg);
    var curTargets = Calc.calculateDailyTargets(cur, effW, 0);

    var html = '' +
      '<div class="form-grid">' +
        '<div class="form-field"><label>目标模式（今日生效，不改历史）</label>' +
          '<select class="input" id="pGoalMode">' +
            '<option value="fat_loss"' + (cur.goalMode === 'fat_loss' ? ' selected' : '') + '>减脂（默认 -400 kcal）</option>' +
            '<option value="muscle_gain"' + (cur.goalMode === 'muscle_gain' ? ' selected' : '') + '>增肌（默认 +250 kcal）</option>' +
            '<option value="maintain"' + (cur.goalMode === 'maintain' ? ' selected' : '') + '>维持（收支平衡）</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-field"><label>性别</label>' +
          '<select class="input" id="pGender">' +
            '<option value="male"' + (cur.gender === 'male' ? ' selected' : '') + '>男</option>' +
            '<option value="female"' + (cur.gender === 'female' ? ' selected' : '') + '>女</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-field full"><label>日常活动系数（仅 NEAT）</label>' +
          '<select class="input" id="pActivity">' +
            Calc.ACTIVITY_LEVELS.map(function (a) {
              return '<option value="' + a.value + '"' + (cur.activityFactor === a.value ? ' selected' : '') + '>' + a.value + ' · ' + a.label + '（' + a.desc + '）</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="form-field"><label>身高 (cm)</label><input class="input num" id="pHeight" type="number" min="100" max="240" value="' + escapeHtml(cur.heightCm) + '" /></div>' +
        '<div class="form-field"><label>年龄</label><input class="input num" id="pAge" type="number" min="12" max="100" value="' + escapeHtml(cur.age) + '" /></div>' +
        '<div class="form-field"><label>初始/基准体重 (kg)</label><input class="input num" id="pInitWeight" type="number" step="0.1" min="25" max="250" value="' + escapeHtml(cur.initialWeightKg) + '" /></div>' +
        '<div class="form-field"><label>自定义热量差值 (kcal，可选)</label><input class="input num" id="pCustomDelta" type="number" value="' + (cur.customKcalDelta != null ? escapeHtml(cur.customKcalDelta) : '') + '" placeholder="留空用默认值" /></div>' +
        '<div class="form-field"><label>自定义蛋白质目标 (g，可选)</label><input class="input num" id="pCustomPro" type="number" min="0" value="' + (cur.customProteinG != null ? escapeHtml(cur.customProteinG) : '') + '" placeholder="默认 ' + curTargets.proteinG + 'g" /></div>' +
        '<div class="form-field"><label>自定义脂肪目标 (g，可选)</label><input class="input num" id="pCustomFat" type="number" min="0" value="' + (cur.customFatG != null ? escapeHtml(cur.customFatG) : '') + '" placeholder="默认 ' + curTargets.fatG + 'g" /></div>' +
      '</div>' +
      '<div id="pValidationMsg"></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnSaveProfile">保存目标配置（今日起生效）</button>';

    openSheet('个人档案与目标设置', html, function (root) {
      var modeEl = root.querySelector('#pGoalMode');
      var genderEl = root.querySelector('#pGender');
      var actEl = root.querySelector('#pActivity');
      var hEl = root.querySelector('#pHeight');
      var ageEl = root.querySelector('#pAge');
      var initWEl = root.querySelector('#pInitWeight');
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

      [modeEl, genderEl, actEl, hEl, ageEl, initWEl, deltaEl, proEl, fatEl].forEach(function (el) {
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
      '<div class="form-field"><label>导入模式（单事务原子写入，失败自动回滚）</label>' +
        '<select class="input" id="impMode"><option value="overwrite">覆盖恢复（推荐，清空现有数据后写入）</option><option value="merge">按 ID 合并（保留 updatedAt 较新记录）</option></select>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirmImport" disabled style="opacity:0.45">确认导入</button>';

    openSheet('JSON 备份导入预览与校验', html, function (root) {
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
        '<div class="form-field"><label>起床日期（归属日）</label><input class="input num" id="esWakeDate" type="date" value="' + escapeHtml(resolved.wakeDate) + '" /></div>' +
        '<div class="form-field"><label>起床时间</label><input class="input num" id="esWake" type="time" value="' + escapeHtml(sleepRec.wakeTime) + '" /></div>' +
        '<div class="form-field"><label>睡眠类型</label><select class="input" id="esMain"><option value="main"' + (sleepRec.isMain ? ' selected' : '') + '>主睡眠</option><option value="nap"' + (!sleepRec.isMain ? ' selected' : '') + '>午休 / 小睡</option></select></div>' +
        '<div class="form-field"><label>睡眠质量（1~5分）</label><select class="input" id="esQuality">' +
          [5, 4, 3, 2, 1].map(function (q) {
            return '<option value="' + q + '"' + (sleepRec.quality === q ? ' selected' : '') + '>' + q + ' 分</option>';
          }).join('') +
        '</select></div>' +
      '</div>' +
      '<div id="esDurPreview"></div>' +
      '<div class="form-field"><label>状态标签</label>' +
        '<div class="chip-row" id="esTagChips">' +
          SLEEP_TAGS.map(function (tg) {
            return '<button type="button" class="chip ' + (curTags.indexOf(tg) !== -1 ? 'active' : '') + '" data-estag="' + tg + '">' + tg + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnSaveSleepEdit">保存睡眠修改</button>';

    openSheet('编辑睡眠记录', html, function (root) {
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
          esPrev.innerHTML = '<div class="alert-box alert-teal num">睡眠时长：<strong>' + formatDuration(d) + '</strong> · 归属起床日 ' + escapeHtml(esWakeD.value) + '</div>';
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
    var toggleBtn = document.getElementById('btnToggleComplete');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () { toggleDietComplete(ui.activeDate); });
    }

    mainView.querySelectorAll('[data-quick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.dataset.quick;
        if (target === 'diet') {
          openAddFoodSheet(Calc.suggestMealTypeByHour(new Date().getHours()));
        } else if (target === 'workout') {
          openAddWorkoutSheet();
        } else if (target === 'body') {
          ui.recordsSubTab = 'body';
          switchTab('records');
        } else if (target === 'sleep') {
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
      btn.addEventListener('click', function () {
        var item = appState.dietLogs.find(function (x) { return x.id === btn.dataset.editDiet; });
        if (item) openEditDietSheet(item);
      });
    });

    mainView.querySelectorAll('[data-save-combo]').forEach(function (btn) {
      btn.addEventListener('click', function () { openSaveComboSheet(btn.dataset.saveCombo); });
    });

    var manageComboBtn = document.getElementById('btnManageCombos');
    if (manageComboBtn) manageComboBtn.addEventListener('click', openManageCombosSheet);

    mainView.querySelectorAll('[data-del-diet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        DB.deleteRecord(dbConn, 'dietLogs', btn.dataset.delDiet)
          .then(reloadFromDB)
          .then(function () { showToast('已删除饮食记录'); });
      });
    });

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

    mainView.querySelectorAll('[data-edit-workout]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wo = appState.workoutLogs.find(function (x) { return x.id === btn.dataset.editWorkout; });
        if (wo) openAddWorkoutSheet(wo);
      });
    });

    mainView.querySelectorAll('[data-del-workout]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        DB.deleteRecord(dbConn, 'workoutLogs', btn.dataset.delWorkout)
          .then(reloadFromDB)
          .then(function () { showToast('已删除训练记录'); });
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
            '<div style="font-size:12.5px;font-weight:600;color:var(--text-primary)" class="num">参考体脂区间：<strong>' + est.lowPct + '% ~ ' + est.highPct + '%</strong> <span class="badge badge-teal">' + escapeHtml(est.levelLabel) + '</span></div>' +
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

        DB.putRecord(dbConn, 'bodyLogs', rec)
          .then(reloadFromDB)
          .then(function () { showToast('已保存 ' + ui.activeDate + ' 身体数据'); });
      });
    }

    mainView.querySelectorAll('[data-del-body]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        DB.deleteRecord(dbConn, 'bodyLogs', btn.dataset.delBody)
          .then(reloadFromDB)
          .then(function () { showToast('已删除身体记录'); });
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
        DB.putRecord(dbConn, 'sleepLogs', rec)
          .then(function () {
            ui.activeDate = wakeDate;
            return reloadFromDB();
          })
          .then(function () { showToast('已记录睡眠（' + formatDuration(dur) + '，归属 ' + wakeDate.slice(5) + '）'); });
      });
    }

    mainView.querySelectorAll('[data-edit-sleep]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rec = appState.sleepLogs.find(function (x) { return x.id === btn.dataset.editSleep; });
        if (rec) openEditSleepSheet(rec);
      });
    });

    mainView.querySelectorAll('[data-del-sleep]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        DB.deleteRecord(dbConn, 'sleepLogs', btn.dataset.delSleep)
          .then(reloadFromDB)
          .then(function () { showToast('已删除睡眠记录'); });
      });
    });

    // Cycle & Settings events (Unlimited pagination)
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

    var expBtn = document.getElementById('btnExportJson');
    if (expBtn) {
      expBtn.addEventListener('click', function () {
        var exportData = Object.assign({ exportedAt: nowIso() }, appState);
        var jsonText = JSON.stringify(exportData, null, 2);
        var fileName = 'fitpulse-backup-' + ui.todayDate + '.json';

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
          showToast('已导出 JSON 备份文件');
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
                .then(function () { showToast('备份文件已分享/保存'); })
                .catch(function (err) {
                  if (err && err.name === 'AbortError') return;
                  fallbackDownload();
                });
              return;
            }
          } catch (_) {}
        }
        fallbackDownload();
      });
    }

    var impBtn = document.getElementById('btnImportJson');
    if (impBtn) impBtn.addEventListener('click', openImportSheet);

    var sampleBtn = document.getElementById('btnLoadSample');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        if (!window.confirm('载入 14 天示例数据将覆盖当前本地记录，确认继续吗？')) return;
        var sample = Mock.createSampleState(ui.todayDate);
        DB.importPayloadAtomic(dbConn, sample, 'overwrite')
          .then(function () {
            ui.activeDate = ui.todayDate;
            ui.cycleOffset = 0;
            return reloadFromDB();
          })
          .then(function () { showToast('已载入 14 天示例数据'); });
      });
    }

    var clearBtn = document.getElementById('btnClearAll');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!window.confirm('高危操作：确定清空全部本地数据吗？建议先点击“导出 JSON 备份”。')) return;
        if (!window.confirm('请再次确认：清空后无法撤销，是否立即清空？')) return;
        DB.clearAllData(dbConn)
          .then(reloadFromDB)
          .then(function () { showToast('已清空全部本地数据'); });
      });
    }
  }

  function switchTab(tabName) {
    ui.tab = tabName;
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    render();
    if (mainView) mainView.scrollTop = 0;
  }

  function render() {
    if (!appState) return;
    if (!appState.profileSnapshots || appState.profileSnapshots.length === 0) {
      renderOnboarding();
      return;
    }

    dateNavBar.style.display = 'flex';
    mainTabBar.style.display = 'grid';
    activeDateLabel.textContent = formatShortDate(ui.activeDate);
    var jumpInput = document.getElementById('dateJumpInput');
    if (jumpInput) jumpInput.value = ui.activeDate;
    var backTodayBtn = document.getElementById('btnBackToday');
    if (backTodayBtn) backTodayBtn.style.display = ui.activeDate === ui.todayDate ? 'none' : 'inline-flex';

    if (ui.tab === 'today') {
      mainView.innerHTML = renderTodayTab();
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

  document.getElementById('btnPrevDate').addEventListener('click', function () {
    ui.activeDate = Calc.addDays(ui.activeDate, -1);
    render();
  });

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
    if (metaTheme) metaTheme.setAttribute('content', next === 'light' ? '#f6faf8' : '#0b0e14');
    if (themeToggleBtn) {
      themeToggleBtn.textContent = next === 'light' ? '☾' : '☀';
      themeToggleBtn.title = next === 'light' ? '切换为深色护眼模式' : '切换为清新浅色模式';
    }
    if (showFeedback) {
      showToast(next === 'light' ? '已切换为清新浅色模式' : '已切换为深色模式');
    }
  }
  applyTheme(getCurrentTheme(), false);
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', function () {
      applyTheme(getCurrentTheme() === 'light' ? 'dark' : 'light', true);
    });
  }

  document.getElementById('sheetCloseBtn').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) {
    if (e.target === sheet) closeSheet();
  });

  // Bootstrap IndexedDB + Persistence
  DB.openDB()
    .then(function (db) {
      dbConn = db;
      return Promise.all([DB.loadAllState(db), DB.requestPersistence()]);
    })
    .then(function (res) {
      appState = res[0];
      persistenceStatus = res[1];
      render();
    })
    .catch(function (err) {
      mainView.innerHTML = '<section class="card"><div class="alert-box alert-rose">初始化本地数据库失败：' + escapeHtml(err.message || err) + '</div></section>';
    });
})();
