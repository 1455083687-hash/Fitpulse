/**
 * FitPulse V1 Frontend Interactive Demo Controller
 * Pure client-side demo using mocked data (optional localStorage persistence + reset).
 */
(function () {
  'use strict';

  var Calc = window.FitCalc;
  var Mock = window.FitMockData;
  var STORAGE_KEY = 'fitpulse_demo_state_v1';

  var MEAL_LABELS = {
    breakfast: '早餐',
    lunch: '午餐',
    dinner: '晚餐',
    snack: '加餐'
  };

  var SLEEP_TAGS = ['深睡', '易醒', '多梦', '熬夜', '午休'];

  var appState = loadState();
  var ui = {
    tab: 'today',
    activeDate: appState.todayDate,
    cycleOffset: 0, // 0 = current cycle, -1 = previous cycle
    recordsSubTab: 'body'
  };

  var mainView = document.getElementById('mainView');
  var activeDateLabel = document.getElementById('activeDateLabel');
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

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.profileSnapshots)) {
          return parsed;
        }
      }
    } catch (_) {
      // ignore storage errors
    }
    return Mock.createInitialDemoState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    } catch (_) {
      // ignore quota errors in demo
    }
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2200);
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

  function closeSheet() {
    if (typeof sheet.close === 'function' && sheet.open) {
      sheet.close();
    } else {
      sheet.removeAttribute('open');
    }
  }

  function formatShortDate(dateStr) {
    var parts = dateStr.split('-');
    var suffix = dateStr === appState.todayDate ? ' 今日' : '';
    return parts[1] + '/' + parts[2] + suffix;
  }

  function formatDuration(min) {
    if (!min || min <= 0) return '—';
    var h = Math.floor(min / 60);
    var m = min % 60;
    return h + 'h ' + String(m).padStart(2, '0') + 'm';
  }

  function getAllFoods() {
    return Mock.BUILTIN_FOODS.concat(appState.customFoods || []);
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
    if (existing) {
      existing.isComplete = willComplete;
      existing.updatedAt = ts;
    } else {
      appState.dietCompletions.push({
        id: uuid(),
        date: dateStr,
        isComplete: true,
        createdAt: ts,
        updatedAt: ts
      });
    }
    saveState();
    render();
    showToast(willComplete ? '已标记当日饮食完成，将计入正式周报' : '已取消完成标记，恢复为暂估状态');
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
            '<div class="card-subtitle">当前模式：' + escapeHtml(goalInfo.label) + ' · 有效体重 <span class="num">' + summary.effectiveWeightKg + ' kg</span></div>' +
          '</div>' +
          '<span class="badge ' + netBadgeClass + ' num">' +
            (summary.isDietComplete ? '净 ' + netSign + summary.netBalanceKcal + ' kcal' : '暂估 ' + netSign + summary.netBalanceKcal) +
          '</span>' +
        '</div>' +
        '<div class="hero-grid">' +
          '<div class="ring-wrap">' +
            '<svg viewBox="0 0 126 126" aria-hidden="true">' +
              '<circle cx="63" cy="63" r="' + radius + '" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="10" />' +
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
            '<div class="stat-row"><span class="label">基代 + 净运动</span><span class="val num" style="color:var(--text-secondary)">' + t.bmr + ' + ' + summary.netExerciseKcal + '</span></div>' +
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
          '<div class="mini-sub">' + (summary.mainSleep ? summary.mainSleep.bedTime + ' → ' + summary.mainSleep.wakeTime + ' · ' + summary.mainSleep.quality + '/5分' : '尚未记录睡眠') + '</div>' +
        '</div>' +
      '</section>';
  }

  // =========================================================================
  // TAB 2: DIET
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
                '<button type="button" class="icon-del" data-del-diet="' + escapeHtml(item.id) + '" title="删除">✕</button>' +
              '</div>' +
            '</div>';
          }).join('') + '</div>';

      return '<section class="card">' +
        '<div class="card-header">' +
          '<div><h3 class="card-title">' + MEAL_LABELS[mt] + ' <span class="card-subtitle num">(' + mealKcal + ' kcal)</span></h3></div>' +
          '<div class="row-gap">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-yesterday="' + mt + '">复制昨日</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-add-food="' + mt + '">+ 添加</button>' +
          '</div>' +
        '</div>' +
        rowsHtml +
      '</section>';
    }).join('');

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
        '<div class="row-gap" style="margin-top:10px">' +
          Mock.PRESET_COMBOS.map(function (c) {
            return '<button type="button" class="chip" data-apply-combo="' + c.id + '">+ ' + escapeHtml(c.name) + '</button>';
          }).join('') +
        '</div>' +
      '</section>' +
      sectionsHtml;
  }

  function openAddFoodSheet(defaultMealType) {
    var foods = getAllFoods();
    var selectedFood = foods[0];
    var unitMode = 'grams'; // 'grams' | 'unit'

    var html = '' +
      '<div class="segmented" id="foodSheetMode">' +
        '<button type="button" class="active" data-fmode="pick">从食物库选择</button>' +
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
            '<label>搜索食物（含生/熟）</label>' +
            '<input class="input" id="fSearch" placeholder="如：鸡胸 / 米饭 / 鸡蛋" />' +
          '</div>' +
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
            '<input class="input num" id="fQty" type="number" min="1" step="1" value="150" />' +
          '</div>' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="fPreview"></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnSaveFoodLog">确认添加到' + MEAL_LABELS[defaultMealType] + '</button>' +
      '</div>' +
      '<div id="foodCustomPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label>食物名称（建议注明生/熟）</label><input class="input" id="cfName" placeholder="如：卤牛肉（熟）" /></div>' +
          '<div class="form-field"><label>热量 (kcal/100g)</label><input class="input num" id="cfKcal" type="number" min="0" value="180" /></div>' +
          '<div class="form-field"><label>蛋白质 (g/100g)</label><input class="input num" id="cfPro" type="number" min="0" step="0.1" value="28" /></div>' +
          '<div class="form-field"><label>碳水 (g/100g)</label><input class="input num" id="cfCarb" type="number" min="0" step="0.1" value="2" /></div>' +
          '<div class="form-field"><label>脂肪 (g/100g)</label><input class="input num" id="cfFat" type="number" min="0" step="0.1" value="6" /></div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnCreateCustomFood">保存并选择该食物</button>' +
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
        var kw = (keyword || '').trim().toLowerCase();
        var filtered = getAllFoods().filter(function (f) {
          return !kw || f.name.toLowerCase().indexOf(kw) !== -1 || (f.category || '').toLowerCase().indexOf(kw) !== -1;
        });
        listEl.innerHTML = filtered.map(function (f) {
          var isSel = selectedFood && f.id === selectedFood.id;
          return '<button type="button" class="food-pick-item ' + (isSel ? 'selected' : '') + '" data-fid="' + escapeHtml(f.id) + '">' +
            '<span>' + escapeHtml(f.name) + ' <small style="color:var(--text-muted)">(' + escapeHtml(f.category || '自定义') + ')</small></span>' +
            '<span class="num" style="font-size:12px;color:var(--text-secondary)">' + escapeHtml(f.kcalPer100g) + ' kcal/100g</span>' +
          '</button>';
        }).join('') || '<div class="empty-state">未找到匹配食物，可切换到“新建自定义食物”</div>';

        listEl.querySelectorAll('[data-fid]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            selectedFood = getAllFoods().find(function (x) { return x.id === btn.dataset.fid; });
            if (unitMode === 'unit') {
              qtyLabel.textContent = '份数（1' + (selectedFood.unitName || '份') + ' ≈ ' + (selectedFood.unitGrams || 100) + 'g）';
            }
            renderFoodList(searchEl.value);
            updatePreview();
          });
        });
      }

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

      root.querySelector('#btnCreateCustomFood').addEventListener('click', function () {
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
        var newFood = {
          id: uuid(),
          name: name,
          category: '自定义',
          kcalPer100g: kcal,
          proteinPer100g: pro,
          carbsPer100g: carb,
          fatPer100g: fat,
          unitName: '份',
          unitGrams: 100,
          createdAt: ts,
          updatedAt: ts
        };
        appState.customFoods.push(newFood);
        saveState();
        selectedFood = newFood;
        root.querySelector('#foodSheetMode button[data-fmode="pick"]').click();
        renderFoodList('');
        updatePreview();
        showToast('已保存到自定义食物库');
      });

      saveBtn.addEventListener('click', function () {
        var g = computeGrams();
        if (g <= 0) return showToast('请输入大于 0 的数量');
        var ratio = g / 100;
        var ts = nowIso();
        appState.dietLogs.push({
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
          createdAt: ts,
          updatedAt: ts
        });
        saveState();
        closeSheet();
        render();
        showToast('已记录：' + selectedFood.name);
      });

      renderFoodList('');
      updatePreview();
    });
  }

  // =========================================================================
  // TAB 3: WORKOUT
  // =========================================================================
  function renderWorkoutTab() {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var list = appState.workoutLogs.filter(function (x) { return x.date === ui.activeDate; });

    var rowsHtml = list.length === 0
      ? '<div class="empty-state">今日尚未记录训练，点击下方按钮添加力量或有氧</div>'
      : '<div class="item-list">' + list.map(function (w) {
          var kcal = Calc.getWorkoutNetKcal(w, summary.effectiveWeightKg);
          var isManual = typeof w.manualNetKcal === 'number';
          var detail = '';
          if (w.type === 'strength') {
            var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
            var setStr = (w.sets || []).map(function (s) { return s.weightKg + 'kg×' + s.reps; }).join(' / ');
            detail = (w.sets || []).length + ' 组 · 容量 ' + vol + ' kg' + (w.durationMin ? ' · ' + w.durationMin + '分钟' : '') + '<br/>' + setStr;
          } else {
            var intLabel = w.intensity === 'high' ? '高强度' : w.intensity === 'low' ? '低强度' : '中强度';
            detail = intLabel + '（MET ' + w.met + '） · ' + w.durationMin + ' 分钟';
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

  function openAddWorkoutSheet() {
    var summary = Calc.summarizeDay(ui.activeDate, appState);
    var weightKg = summary.effectiveWeightKg;
    var sets = [
      { weightKg: 60, reps: 10 },
      { weightKg: 65, reps: 8 },
      { weightKg: 65, reps: 8 }
    ];

    var html = '' +
      '<div class="segmented" id="wTypeTabs">' +
        '<button type="button" class="active" data-wtype="strength">力量训练</button>' +
        '<button type="button" data-wtype="cardio">有氧训练</button>' +
      '</div>' +
      '<div id="wStrengthPane" style="display:flex;flex-direction:column;gap:10px">' +
        '<div class="form-field">' +
          '<label>选择动作</label>' +
          '<select class="input" id="wsExercise">' +
            Mock.BUILTIN_STRENGTH.map(function (e) {
              return '<option value="' + e.id + '">' + escapeHtml(e.name) + '（' + e.muscleGroup + '）</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>训练时长（分钟，留空按组数×2.5分估算）</label>' +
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
      '<div id="wCardioPane" style="display:none;flex-direction:column;gap:10px">' +
        '<div class="form-field">' +
          '<label>有氧项目</label>' +
          '<select class="input" id="wcActivity">' +
            Mock.BUILTIN_CARDIO.map(function (c) {
              return '<option value="' + c.id + '">' + escapeHtml(c.name) + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field">' +
            '<label>强度档位</label>' +
            '<select class="input" id="wcIntensity"><option value="low">低强度</option><option value="medium" selected>中强度</option><option value="high">高强度</option></select>' +
          '</div>' +
          '<div class="form-field">' +
            '<label>时长（分钟）</label>' +
            '<input class="input num" id="wcDuration" type="number" min="1" value="30" />' +
          '</div>' +
        '</div>' +
        '<div class="form-field">' +
          '<label>手动覆盖净运动消耗（可选，不含基础代谢）</label>' +
          '<input class="input num" id="wcManualKcal" type="number" min="0" placeholder="留空则按 (MET-1) 公式估算" />' +
        '</div>' +
        '<div class="alert-box alert-teal num" id="wcPreview"></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnSaveCardio">保存有氧训练</button>' +
      '</div>';

    openSheet('记录训练（' + formatShortDate(ui.activeDate) + '）', html, function (root) {
      var exSel = root.querySelector('#wsExercise');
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
        var finalKcal = man !== null && !isNaN(man) ? Math.round(man) : est;
        wsPreview.innerHTML = '预估总容量：<strong>' + vol + ' kg</strong>' + (isUni ? '（双边×2）' : '') + '<br/>净运动消耗（MET 3.5-1）：<strong>' + finalKcal + ' kcal</strong>' + (man !== null ? '（已手动覆盖）' : '');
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
            sets[Number(el.dataset.setW)].weightKg = Number(el.value) || 0;
            updateStrengthPreview();
          });
        });
        setsWrap.querySelectorAll('[data-set-r]').forEach(function (el) {
          el.addEventListener('input', function () {
            sets[Number(el.dataset.setR)].reps = Number(el.value) || 0;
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

      exSel.addEventListener('change', function () {
        var ex = Mock.BUILTIN_STRENGTH.find(function (x) { return x.id === exSel.value; });
        uniSel.value = ex && ex.isUnilateral ? 'yes' : 'no';
        if (ex && ex.isBodyweight) {
          sets.forEach(function (s) { s.weightKg = 0; });
          renderSets();
        }
        updateStrengthPreview();
      });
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
        var ex = Mock.BUILTIN_STRENGTH.find(function (x) { return x.id === exSel.value; });
        var ts = nowIso();
        var man = manInput.value.trim() !== '' ? Number(manInput.value) : undefined;
        appState.workoutLogs.push({
          id: uuid(),
          date: ui.activeDate,
          type: 'strength',
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          isUnilateral: uniSel.value === 'yes',
          durationMin: Number(durInput.value) || 0,
          sets: sets.map(function (s) { return { weightKg: Number(s.weightKg) || 0, reps: Number(s.reps) || 0 }; }),
          manualNetKcal: typeof man === 'number' && !isNaN(man) ? Math.round(man) : undefined,
          createdAt: ts,
          updatedAt: ts
        });
        saveState();
        closeSheet();
        render();
        showToast('已记录力量训练：' + ex.name);
      });

      // Cardio logic
      var actSel = root.querySelector('#wcActivity');
      var intSel = root.querySelector('#wcIntensity');
      var cDur = root.querySelector('#wcDuration');
      var cMan = root.querySelector('#wcManualKcal');
      var cPrev = root.querySelector('#wcPreview');

      function updateCardioPreview() {
        var act = Mock.BUILTIN_CARDIO.find(function (x) { return x.id === actSel.value; });
        var met = act.mets[intSel.value];
        var est = Calc.calculateCardioNetKcal(met, weightKg, Number(cDur.value) || 0);
        var man = cMan.value.trim() !== '' ? Number(cMan.value) : null;
        var finalKcal = man !== null && !isNaN(man) ? Math.round(man) : est;
        cPrev.innerHTML = 'MET = ' + met + '（净系数 ' + (met - 1).toFixed(1) + '）<br/>净运动消耗：<strong>' + finalKcal + ' kcal</strong>' + (man !== null ? '（已手动覆盖）' : '');
      }

      actSel.addEventListener('change', updateCardioPreview);
      intSel.addEventListener('change', updateCardioPreview);
      cDur.addEventListener('input', updateCardioPreview);
      cMan.addEventListener('input', updateCardioPreview);

      root.querySelector('#btnSaveCardio').addEventListener('click', function () {
        var act = Mock.BUILTIN_CARDIO.find(function (x) { return x.id === actSel.value; });
        var dur = Number(cDur.value) || 0;
        if (dur <= 0) return showToast('请输入大于 0 的时长');
        var ts = nowIso();
        var man = cMan.value.trim() !== '' ? Number(cMan.value) : undefined;
        appState.workoutLogs.push({
          id: uuid(),
          date: ui.activeDate,
          type: 'cardio',
          name: act.name,
          intensity: intSel.value,
          met: act.mets[intSel.value],
          durationMin: dur,
          manualNetKcal: typeof man === 'number' && !isNaN(man) ? Math.round(man) : undefined,
          createdAt: ts,
          updatedAt: ts
        });
        saveState();
        closeSheet();
        render();
        showToast('已记录有氧训练：' + act.name);
      });

      root.querySelectorAll('#wTypeTabs button').forEach(function (b) {
        b.addEventListener('click', function () {
          root.querySelectorAll('#wTypeTabs button').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          var isCardio = b.dataset.wtype === 'cardio';
          root.querySelector('#wStrengthPane').style.display = isCardio ? 'none' : 'flex';
          root.querySelector('#wCardioPane').style.display = isCardio ? 'flex' : 'none';
        });
      });

      renderSets();
      updateStrengthPreview();
      updateCardioPreview();
    });
  }

  // =========================================================================
  // TAB 4: BODY & SLEEP RECORDS
  // =========================================================================
  function renderRecordsTab() {
    var existingBody = appState.bodyLogs.find(function (b) { return b.date === ui.activeDate; }) || {};
    var daySleeps = appState.sleepLogs.filter(function (s) { return s.date === ui.activeDate; });
    var recentBodies = appState.bodyLogs.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);

    var bodyPane = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">身体数据录入（' + formatShortDate(ui.activeDate) + '）</h2>' +
          '<span class="card-subtitle">围度按需选填</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>体重 (kg)</label><input class="input num" id="inWeight" type="number" step="0.1" value="' + (existingBody.weightKg != null ? existingBody.weightKg : '') + '" placeholder="如 75.2" /></div>' +
          '<div class="form-field"><label>体脂率 (%)</label><input class="input num" id="inBodyFat" type="number" step="0.1" value="' + (existingBody.bodyFatPct != null ? existingBody.bodyFatPct : '') + '" placeholder="如 18.8" /></div>' +
          '<div class="form-field"><label>腰围 (cm)</label><input class="input num" id="inWaist" type="number" step="0.1" value="' + (existingBody.waistCm != null ? existingBody.waistCm : '') + '" placeholder="选填" /></div>' +
          '<div class="form-field"><label>胸围 (cm)</label><input class="input num" id="inChest" type="number" step="0.1" value="' + (existingBody.chestCm != null ? existingBody.chestCm : '') + '" placeholder="选填" /></div>' +
          '<div class="form-field"><label>臂围 (cm)</label><input class="input num" id="inArm" type="number" step="0.1" value="' + (existingBody.armCm != null ? existingBody.armCm : '') + '" placeholder="选填" /></div>' +
          '<div class="form-field"><label>大腿围 (cm)</label><input class="input num" id="inThigh" type="number" step="0.1" value="' + (existingBody.thighCm != null ? existingBody.thighCm : '') + '" placeholder="选填" /></div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:12px" id="btnSaveBody">保存当日身体数据</button>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-header"><h3 class="card-title">近期身体记录</h3></div>' +
        '<div class="item-list">' +
          recentBodies.map(function (b) {
            var circ = [];
            if (b.waistCm) circ.push('腰 ' + b.waistCm);
            if (b.chestCm) circ.push('胸 ' + b.chestCm);
            if (b.armCm) circ.push('臂 ' + b.armCm);
            if (b.thighCm) circ.push('腿 ' + b.thighCm);
            return '<div class="item-row">' +
              '<div class="item-main">' +
                '<div class="item-title num">' + escapeHtml(b.date) + ' · <strong>' + (b.weightKg != null ? escapeHtml(b.weightKg) + ' kg' : '—') + '</strong>' + (b.bodyFatPct != null ? ' <span class="badge badge-muted">体脂 ' + escapeHtml(b.bodyFatPct) + '%</span>' : '') + '</div>' +
                (circ.length ? '<div class="item-meta num">' + escapeHtml(circ.join(' · ')) + ' cm</div>' : '') +
              '</div>' +
              '<button type="button" class="icon-del" data-del-body="' + escapeHtml(b.id) + '">✕</button>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>';

    var sleepPane = '' +
      '<section class="card">' +
        '<div class="card-header">' +
          '<h2 class="card-title">睡眠作息录入</h2>' +
          '<span class="badge badge-indigo">跨午夜归属起床日</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label>入睡时间</label><input class="input num" id="inBedTime" type="time" value="23:30" /></div>' +
          '<div class="form-field"><label>起床时间（归属 ' + formatShortDate(ui.activeDate) + '）</label><input class="input num" id="inWakeTime" type="time" value="07:05" /></div>' +
          '<div class="form-field"><label>睡眠类型</label><select class="input" id="inSleepMain"><option value="main">主睡眠（计入规律度）</option><option value="nap">午休 / 小睡</option></select></div>' +
          '<div class="form-field"><label>睡眠质量（1~5分）</label><select class="input" id="inSleepQuality"><option value="5">5 分 · 极佳</option><option value="4" selected>4 分 · 良好</option><option value="3">3 分 · 一般</option><option value="2">2 分 · 较差</option><option value="1">1 分 · 很差</option></select></div>' +
        '</div>' +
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
              var dur = Calc.calculateSleepDurationMin(s.bedTime, s.wakeTime);
              return '<div class="item-row">' +
                '<div class="item-main">' +
                  '<div class="item-title num">' + escapeHtml(s.bedTime) + ' → ' + escapeHtml(s.wakeTime) + ' · ' + formatDuration(dur) +
                    ' <span class="badge ' + (s.isMain ? 'badge-indigo' : 'badge-muted') + '">' + (s.isMain ? '主睡眠' : '小睡') + '</span>' +
                  '</div>' +
                  '<div class="item-meta">质量 ' + escapeHtml(s.quality) + '/5 分' + (s.tags && s.tags.length ? ' · ' + escapeHtml(s.tags.join('、')) : '') + '</div>' +
                '</div>' +
                '<button type="button" class="icon-del" data-del-sleep="' + escapeHtml(s.id) + '">✕</button>' +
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
  // TAB 5: 7-DAY CYCLE & SETTINGS
  // =========================================================================
  function renderDeltaText(cur, prev, unit, lowerIsBetter) {
    if (cur == null || prev == null) return '<span class="delta-neutral">上周期 —</span>';
    var diff = Math.round((cur - prev) * 10) / 10;
    if (diff === 0) return '<span class="delta-neutral">持平</span>';
    var sign = diff > 0 ? '+' : '';
    var cls = lowerIsBetter
      ? (diff < 0 ? 'delta-down' : 'delta-up')
      : (diff > 0 ? 'delta-down' : 'delta-up');
    return '<span class="' + cls + ' num">较上周期 ' + sign + diff + (unit || '') + '</span>';
  }

  function renderWeightSvg(dailySummaries) {
    var pts = [];
    dailySummaries.forEach(function (d, i) {
      if (d.bodyLog && typeof d.bodyLog.weightKg === 'number') {
        pts.push({ idx: i, val: d.bodyLog.weightKg, label: d.date.slice(5) });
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
      return '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="#2dd4bf" stroke="#0b0e14" stroke-width="2" />' +
        '<text x="' + cx + '" y="' + (Number(cy) - 8) + '" fill="#cbd5e1" font-size="10" text-anchor="middle">' + p.val + '</text>';
    }).join('');

    var labels = dailySummaries.map(function (d, idx) {
      return '<text x="' + xPos(idx).toFixed(1) + '" y="' + (h - 2) + '" fill="#64748b" font-size="9" text-anchor="middle">' + d.date.slice(8) + '日</text>';
    }).join('');

    return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="7天体重趋势图">' +
      '<polyline fill="none" stroke="#2dd4bf" stroke-width="2.2" points="' + poly + '" />' +
      circles + labels +
    '</svg>';
  }

  function renderCycleTab() {
    var baseAnchor = Calc.addDays(appState.todayDate, ui.cycleOffset * 7);
    var curRange = Calc.getCycleRange(baseAnchor, appState.cycleSettings.mode, appState.cycleSettings.customStartDate);
    var prevStart = Calc.addDays(curRange.startDate, -7);
    var prevEnd = Calc.addDays(curRange.endDate, -7);

    var cur = Calc.summarizeCycle(curRange.startDate, curRange.endDate, appState.todayDate, appState);
    var prev = Calc.summarizeCycle(prevStart, prevEnd, appState.todayDate, appState);
    var curProfile = Calc.getEffectiveProfile(appState.todayDate, appState.profileSnapshots);
    var goalInfo = Calc.GOAL_DEFAULTS[curProfile.goalMode] || Calc.GOAL_DEFAULTS.maintain;

    var circRows = [
      { key: 'waistCm', name: '腰围' },
      { key: 'chestCm', name: '胸围' },
      { key: 'armCm', name: '臂围' },
      { key: 'thighCm', name: '大腿围' }
    ].map(function (c) {
      var vCur = cur.latestCircumferences[c.key];
      var vPrev = prev.latestCircumferences[c.key];
      var diffText = vCur != null && vPrev != null
        ? ((vCur - vPrev > 0 ? '+' : '') + (Math.round((vCur - vPrev) * 10) / 10) + ' cm')
        : '—';
      return '<tr><td>' + c.name + '</td><td class="right num">' + (vCur != null ? vCur + ' cm' : '—') + '</td><td class="right num" style="color:var(--text-secondary)">' + (vPrev != null ? vPrev + ' cm' : '—') + '</td><td class="right num">' + diffText + '</td></tr>';
    }).join('');

    return '' +
      '<section class="card">' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<div>' +
            '<h2 class="card-title">7 天周期复盘</h2>' +
            '<div class="card-subtitle num">' + cur.startDate + ' ~ ' + cur.endDate + '</div>' +
          '</div>' +
          '<span class="badge ' + (cur.isInProgress ? 'badge-amber' : 'badge-teal') + '">' +
            (cur.isInProgress ? '进行中 第 ' + cur.elapsedDays + '/7 天' : '已完成周期') +
          '</span>' +
        '</div>' +
        '<div class="segmented" id="cycleSwitch" style="margin-bottom:8px">' +
          '<button type="button" class="' + (ui.cycleOffset === -1 ? 'active' : '') + '" data-coff="-1">上一周期</button>' +
          '<button type="button" class="' + (ui.cycleOffset === 0 ? 'active' : '') + '" data-coff="0">当前周期</button>' +
        '</div>' +
        '<div class="row-between">' +
          '<span class="card-subtitle">划分方式：' + (appState.cycleSettings.mode === 'natural_week' ? '自然周（周一~周日）' : '自定义每7天') + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnToggleCycleMode">切换划分方式</button>' +
        '</div>' +
        (appState.cycleSettings.mode === 'custom_7d'
          ? '<div class="row-between" style="margin-top:8px">' +
              '<label class="card-subtitle" for="customCycleStartInput">自定义周期起始日</label>' +
              '<input class="input num" id="customCycleStartInput" type="date" style="width:auto;padding:5px 8px;font-size:12px" value="' + escapeHtml(appState.cycleSettings.customStartDate || appState.todayDate) + '" />' +
            '</div>'
          : '') +
        (!cur.isInProgress ? '<div class="alert-box alert-teal" style="margin-top:10px">本 7 天周期已结束，建议顺手点击下方“导出 JSON 备份”保存数据。</div>' : '') +
      '</section>' +

      '<section class="mini-grid">' +
        '<div class="mini-card">' +
          '<div class="mini-label">7天体重均值（已记 ' + cur.weightLoggedDays + '/7 天）</div>' +
          '<div class="mini-big num">' + (cur.avgWeightKg != null ? cur.avgWeightKg + ' kg' : '—') + '</div>' +
          '<div class="mini-sub">' + renderDeltaText(cur.avgWeightKg, prev.avgWeightKg, ' kg', curProfile.goalMode === 'fat_loss') + '</div>' +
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
        '<div class="card-header"><h3 class="card-title">本周期体重趋势</h3><span class="card-subtitle">缺测日自动跳过不补 0</span></div>' +
        renderWeightSvg(cur.dailySummaries) +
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
          '<div><h3 class="card-title">个人档案与目标设置</h3><div class="card-subtitle">当前：' + escapeHtml(goalInfo.label) + ' · 活动系数 ' + curProfile.activityFactor + '（NEAT）</div></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnOpenProfileSheet">编辑目标</button>' +
        '</div>' +
        '<div class="row-gap" style="margin-top:8px">' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnExportJson">导出 JSON 备份</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btnImportJson">模拟导入预览</button>' +
          '<button type="button" class="btn btn-danger btn-sm" id="btnResetDemo">重置演示数据</button>' +
        '</div>' +
      '</section>';
  }

  function openProfileSheet() {
    var cur = Calc.getEffectiveProfile(appState.todayDate, appState.profileSnapshots);
    var effW = Calc.getEffectiveWeight(appState.todayDate, appState.bodyLogs, cur.initialWeightKg);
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
        '<div class="form-field"><label>日常活动系数（仅 NEAT）</label>' +
          '<select class="input" id="pActivity">' +
            Calc.ACTIVITY_LEVELS.map(function (a) {
              return '<option value="' + a.value + '"' + (cur.activityFactor === a.value ? ' selected' : '') + '>' + a.value + ' · ' + a.label + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +
        '<div class="form-field"><label>身高 (cm)</label><input class="input num" id="pHeight" type="number" value="' + cur.heightCm + '" /></div>' +
        '<div class="form-field"><label>年龄</label><input class="input num" id="pAge" type="number" value="' + cur.age + '" /></div>' +
        '<div class="form-field"><label>自定义热量差值 (kcal，可选)</label><input class="input num" id="pCustomDelta" type="number" value="' + (cur.customKcalDelta != null ? cur.customKcalDelta : '') + '" placeholder="留空用默认值" /></div>' +
        '<div class="form-field"><label>自定义蛋白质目标 (g，可选)</label><input class="input num" id="pCustomPro" type="number" value="' + (cur.customProteinG != null ? cur.customProteinG : '') + '" placeholder="默认 ' + curTargets.proteinG + 'g" /></div>' +
        '<div class="form-field full"><label>自定义脂肪目标 (g，可选)</label><input class="input num" id="pCustomFat" type="number" value="' + (cur.customFatG != null ? cur.customFatG : '') + '" placeholder="默认 ' + curTargets.fatG + 'g" /></div>' +
      '</div>' +
      '<div id="pValidationMsg"></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnSaveProfile">保存新目标快照（今日起生效）</button>';

    openSheet('个人档案与目标设置', html, function (root) {
      var modeEl = root.querySelector('#pGoalMode');
      var actEl = root.querySelector('#pActivity');
      var hEl = root.querySelector('#pHeight');
      var ageEl = root.querySelector('#pAge');
      var deltaEl = root.querySelector('#pCustomDelta');
      var proEl = root.querySelector('#pCustomPro');
      var fatEl = root.querySelector('#pCustomFat');
      var msgEl = root.querySelector('#pValidationMsg');
      var saveBtn = root.querySelector('#btnSaveProfile');

      function buildDraft() {
        return {
          gender: cur.gender,
          age: Number(ageEl.value) || cur.age,
          heightCm: Number(hEl.value) || cur.heightCm,
          initialWeightKg: cur.initialWeightKg,
          activityFactor: Number(actEl.value) || 1.3,
          goalMode: modeEl.value,
          customKcalDelta: deltaEl.value.trim() !== '' ? Number(deltaEl.value) : null,
          customProteinG: proEl.value.trim() !== '' ? Number(proEl.value) : null,
          customFatG: fatEl.value.trim() !== '' ? Number(fatEl.value) : null
        };
      }

      function validateDraft() {
        var draft = buildDraft();
        var t = Calc.calculateDailyTargets(draft, effW, 0);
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

      [modeEl, actEl, hEl, ageEl, deltaEl, proEl, fatEl].forEach(function (el) {
        el.addEventListener('input', validateDraft);
        el.addEventListener('change', validateDraft);
      });

      saveBtn.addEventListener('click', function () {
        var draft = validateDraft();
        if (!draft) return;
        var ts = nowIso();
        appState.profileSnapshots.push(Object.assign({
          id: uuid(),
          effectiveDate: appState.todayDate,
          createdAt: ts,
          updatedAt: ts
        }, draft));
        saveState();
        closeSheet();
        render();
        showToast('已保存新目标快照（今日起生效）');
      });

      validateDraft();
    });
  }

  function openImportSheet() {
    var html = '' +
      '<div class="form-field">' +
        '<label>粘贴之前导出的 JSON 备份内容（或点击下方加载示例）</label>' +
        '<textarea class="input num" id="impText" rows="5" placeholder=\'{"schemaVersion": 1, ...}\'></textarea>' +
      '</div>' +
      '<div id="impPreview"></div>' +
      '<div class="form-field"><label>导入模式</label>' +
        '<select class="input" id="impMode"><option value="overwrite">覆盖恢复（推荐，清空现有数据后写入）</option><option value="merge">按 ID 合并（保留 updatedAt 较新记录）</option></select>' +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirmImport" disabled style="opacity:0.45">确认导入</button>';

    openSheet('JSON 备份导入预览与校验', html, function (root) {
      var ta = root.querySelector('#impText');
      var prev = root.querySelector('#impPreview');
      var modeSel = root.querySelector('#impMode');
      var btn = root.querySelector('#btnConfirmImport');
      var validPayload = null;

      ta.addEventListener('input', function () {
        validPayload = null;
        btn.disabled = true;
        btn.style.opacity = '0.45';
        var raw = ta.value.trim();
        if (!raw) { prev.innerHTML = ''; return; }
        try {
          var parsed = JSON.parse(raw);
          var res = Calc.validateBackupPayload(parsed, 1);
          if (!res.valid) {
            prev.innerHTML = '<div class="alert-box alert-rose">' + escapeHtml(res.error) + '</div>';
          } else {
            validPayload = parsed;
            prev.innerHTML = '<div class="alert-box alert-teal num">校验通过（v' + parsed.schemaVersion + '）<br/>饮食 ' + res.counts.dietLogs + ' 条 · 训练 ' + res.counts.workoutLogs + ' 条 · 身体 ' + res.counts.bodyLogs + ' 条 · 睡眠 ' + res.counts.sleepLogs + ' 条</div>';
            btn.disabled = false;
            btn.style.opacity = '1';
          }
        } catch (err) {
          prev.innerHTML = '<div class="alert-box alert-rose">JSON 解析失败，已阻止写入，本地数据未受影响。</div>';
        }
      });

      btn.addEventListener('click', function () {
        if (!validPayload) return;
        if (modeSel.value === 'overwrite') {
          appState = Object.assign({}, appState, validPayload);
        } else {
          appState.profileSnapshots = Calc.mergeTableById(appState.profileSnapshots, validPayload.profileSnapshots);
          appState.dietLogs = Calc.mergeTableById(appState.dietLogs, validPayload.dietLogs);
          appState.dietCompletions = Calc.mergeTableById(appState.dietCompletions, validPayload.dietCompletions);
          appState.workoutLogs = Calc.mergeTableById(appState.workoutLogs, validPayload.workoutLogs);
          appState.bodyLogs = Calc.mergeTableById(appState.bodyLogs, validPayload.bodyLogs);
          appState.sleepLogs = Calc.mergeTableById(appState.sleepLogs, validPayload.sleepLogs);
        }
        saveState();
        closeSheet();
        render();
        showToast(modeSel.value === 'overwrite' ? '已完成覆盖恢复' : '已完成按 ID 合并导入');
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

    // Today quick actions
    mainView.querySelectorAll('[data-quick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.dataset.quick;
        if (target === 'diet') {
          openAddFoodSheet('dinner');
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

    mainView.querySelectorAll('[data-del-diet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.dietLogs = appState.dietLogs.filter(function (x) { return x.id !== btn.dataset.delDiet; });
        saveState();
        render();
        showToast('已删除饮食记录');
      });
    });

    mainView.querySelectorAll('[data-copy-yesterday]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mt = btn.dataset.copyYesterday;
        var yest = Calc.addDays(ui.activeDate, -1);
        var src = appState.dietLogs.filter(function (x) { return x.date === yest && x.mealType === mt; });
        if (src.length === 0) return showToast('昨日' + MEAL_LABELS[mt] + '无记录可复制');
        var ts = nowIso();
        src.forEach(function (item) {
          appState.dietLogs.push(Object.assign({}, item, {
            id: uuid(),
            date: ui.activeDate,
            createdAt: ts,
            updatedAt: ts
          }));
        });
        saveState();
        render();
        showToast('已复制昨日' + MEAL_LABELS[mt] + '（' + src.length + ' 项）');
      });
    });

    mainView.querySelectorAll('[data-apply-combo]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var combo = Mock.PRESET_COMBOS.find(function (c) { return c.id === btn.dataset.applyCombo; });
        if (!combo) return;
        var ts = nowIso();
        combo.items.forEach(function (ci) {
          var f = getAllFoods().find(function (x) { return x.id === ci.foodId; });
          if (!f) return;
          var ratio = ci.grams / 100;
          appState.dietLogs.push({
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
        });
        saveState();
        render();
        showToast('已一键添加套餐：' + combo.name);
      });
    });

    // Workout events
    var openWoBtn = document.getElementById('btnOpenWorkoutSheet');
    if (openWoBtn) openWoBtn.addEventListener('click', openAddWorkoutSheet);

    mainView.querySelectorAll('[data-del-workout]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.workoutLogs = appState.workoutLogs.filter(function (x) { return x.id !== btn.dataset.delWorkout; });
        saveState();
        render();
        showToast('已删除训练记录');
      });
    });

    // Records sub-tabs & forms
    mainView.querySelectorAll('#recSubTabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        ui.recordsSubTab = b.dataset.rsub;
        render();
      });
    });

    var saveBodyBtn = document.getElementById('btnSaveBody');
    if (saveBodyBtn) {
      saveBodyBtn.addEventListener('click', function () {
        function numOrUndef(id) {
          var v = document.getElementById(id).value.trim();
          return v === '' ? undefined : Number(v);
        }
        var payload = {
          weightKg: numOrUndef('inWeight'),
          bodyFatPct: numOrUndef('inBodyFat'),
          waistCm: numOrUndef('inWaist'),
          chestCm: numOrUndef('inChest'),
          armCm: numOrUndef('inArm'),
          thighCm: numOrUndef('inThigh')
        };
        if (payload.weightKg == null && payload.bodyFatPct == null && payload.waistCm == null && payload.chestCm == null && payload.armCm == null && payload.thighCm == null) {
          return showToast('请至少填写一项身体指标');
        }
        var ts = nowIso();
        var existing = appState.bodyLogs.find(function (b) { return b.date === ui.activeDate; });
        if (existing) {
          Object.assign(existing, payload, { updatedAt: ts });
        } else {
          appState.bodyLogs.push(Object.assign({
            id: uuid(),
            date: ui.activeDate,
            createdAt: ts,
            updatedAt: ts
          }, payload));
        }
        saveState();
        render();
        showToast('已保存 ' + ui.activeDate + ' 身体数据');
      });
    }

    mainView.querySelectorAll('[data-del-body]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.bodyLogs = appState.bodyLogs.filter(function (x) { return x.id !== btn.dataset.delBody; });
        saveState();
        render();
        showToast('已删除身体记录');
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

    var saveSleepBtn = document.getElementById('btnSaveSleep');
    if (saveSleepBtn) {
      saveSleepBtn.addEventListener('click', function () {
        var bed = document.getElementById('inBedTime').value;
        var wake = document.getElementById('inWakeTime').value;
        var dur = Calc.calculateSleepDurationMin(bed, wake);
        if (!dur) return showToast('无效睡眠时间：入睡与起床时间不能相同且需小于 24 小时');
        var isMain = document.getElementById('inSleepMain').value === 'main';
        if (isMain && appState.sleepLogs.some(function (s) { return s.date === ui.activeDate && s.isMain; })) {
          return showToast('当日已有主睡眠记录，如需补充请选择“午休 / 小睡”或先删除原主睡眠');
        }
        var ts = nowIso();
        appState.sleepLogs.push({
          id: uuid(),
          date: ui.activeDate,
          bedTime: bed,
          wakeTime: wake,
          isMain: isMain,
          quality: Number(document.getElementById('inSleepQuality').value) || 4,
          tags: selectedSleepTags.slice(),
          createdAt: ts,
          updatedAt: ts
        });
        saveState();
        render();
        showToast('已记录睡眠（' + formatDuration(dur) + '）');
      });
    }

    mainView.querySelectorAll('[data-del-sleep]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        appState.sleepLogs = appState.sleepLogs.filter(function (x) { return x.id !== btn.dataset.delSleep; });
        saveState();
        render();
        showToast('已删除睡眠记录');
      });
    });

    // Cycle & Settings events
    mainView.querySelectorAll('#cycleSwitch button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ui.cycleOffset = Number(btn.dataset.coff);
        render();
      });
    });

    var toggleCycleBtn = document.getElementById('btnToggleCycleMode');
    if (toggleCycleBtn) {
      toggleCycleBtn.addEventListener('click', function () {
        appState.cycleSettings.mode = appState.cycleSettings.mode === 'natural_week' ? 'custom_7d' : 'natural_week';
        saveState();
        render();
        showToast('已切换为：' + (appState.cycleSettings.mode === 'natural_week' ? '自然周（周一~周日）' : '自定义每 7 天'));
      });
    }

    var customStartInput = document.getElementById('customCycleStartInput');
    if (customStartInput) {
      customStartInput.addEventListener('change', function () {
        if (!customStartInput.value) return;
        appState.cycleSettings.customStartDate = customStartInput.value;
        saveState();
        render();
        showToast('已更新自定义周期起始日：' + customStartInput.value);
      });
    }

    var profBtn = document.getElementById('btnOpenProfileSheet');
    if (profBtn) profBtn.addEventListener('click', openProfileSheet);

    var expBtn = document.getElementById('btnExportJson');
    if (expBtn) {
      expBtn.addEventListener('click', function () {
        var exportData = Object.assign({ exportedAt: nowIso() }, appState);
        var blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'fitpulse-backup-' + appState.todayDate + '.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('已导出 JSON 备份文件');
      });
    }

    var impBtn = document.getElementById('btnImportJson');
    if (impBtn) impBtn.addEventListener('click', openImportSheet);

    var resetBtn = document.getElementById('btnResetDemo');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (!window.confirm('确认重置为初始 14 天模拟演示数据吗？')) return;
        appState = Mock.createInitialDemoState();
        ui.activeDate = appState.todayDate;
        ui.cycleOffset = 0;
        saveState();
        render();
        showToast('已恢复初始演示数据');
      });
    }
  }

  function switchTab(tabName) {
    ui.tab = tabName;
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    render();
  }

  function render() {
    activeDateLabel.textContent = formatShortDate(ui.activeDate);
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

  document.getElementById('sheetCloseBtn').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) {
    if (e.target === sheet) closeSheet();
  });

  // Initial render
  render();
})();
