/**
 * Core pure calculation engine for Fitness & Routine Monitor (V1 PRD).
 * Works in both browser (window.FitCalc) and CommonJS environments.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FitCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GOAL_DEFAULTS = {
    fat_loss: {
      label: '减脂',
      kcalDelta: -400,
      minDelta: -600,
      maxDelta: -200,
      proteinPerKg: 2.0,
      fatPerKg: 0.8
    },
    muscle_gain: {
      label: '增肌',
      kcalDelta: 250,
      minDelta: 150,
      maxDelta: 400,
      proteinPerKg: 1.8,
      fatPerKg: 0.9
    },
    maintain: {
      label: '维持',
      kcalDelta: 0,
      minDelta: -100,
      maxDelta: 100,
      proteinPerKg: 1.6,
      fatPerKg: 0.9
    }
  };

  var ACTIVITY_LEVELS = [
    { value: 1.2, label: '久坐办公', desc: '日常走动较少' },
    { value: 1.3, label: '轻度日常', desc: '日均 5,000~7,500 步' },
    { value: 1.4, label: '中度体力', desc: '日均 7,500~10,000 步/较多站立' },
    { value: 1.5, label: '高体力日常', desc: '全天站立或体力工作' }
  ];

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round0(n) {
    return Math.round(n);
  }

  /**
   * Parse YYYY-MM-DD as local Date at noon to avoid DST / timezone shift issues.
   */
  function parseDateStr(dateStr) {
    var parts = String(dateStr).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }

  function formatDateStr(dateObj) {
    var y = dateObj.getFullYear();
    var m = String(dateObj.getMonth() + 1).padStart(2, '0');
    var d = String(dateObj.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function addDays(dateStr, delta) {
    var d = parseDateStr(dateStr);
    d.setDate(d.getDate() + delta);
    return formatDateStr(d);
  }

  function diffDays(startStr, endStr) {
    var a = parseDateStr(startStr);
    var b = parseDateStr(endStr);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  /**
   * Effective profile snapshot for a given business date (YYYY-MM-DD).
   */
  function getEffectiveProfile(dateStr, profileSnapshots) {
    if (!profileSnapshots || profileSnapshots.length === 0) return null;
    var sorted = profileSnapshots.slice().sort(function (a, b) {
      if (a.effectiveDate !== b.effectiveDate) {
        return a.effectiveDate < b.effectiveDate ? -1 : 1;
      }
      return (a.updatedAt || '') < (b.updatedAt || '') ? -1 : 1;
    });
    var chosen = sorted[0];
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].effectiveDate <= dateStr) {
        chosen = sorted[i];
      }
    }
    return chosen;
  }

  /**
   * Effective weight (kg): latest valid recorded weight (25..250 kg) on or before dateStr,
   * fallback to initialWeightKg.
   */
  function getEffectiveWeight(dateStr, bodyLogs, initialWeightKg) {
    if (!bodyLogs || bodyLogs.length === 0) return initialWeightKg;
    var candidates = bodyLogs.filter(function (log) {
      return log.date <= dateStr && typeof log.weightKg === 'number' && Number.isFinite(log.weightKg) && log.weightKg >= 25 && log.weightKg <= 250;
    });
    if (candidates.length === 0) return initialWeightKg;
    candidates.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1;
    });
    return candidates[0].weightKg;
  }

  /**
   * Mifflin-St Jeor BMR
   */
  function calculateBMR(profile, effectiveWeightKg) {
    var base = 10 * effectiveWeightKg + 6.25 * profile.heightCm - 5 * profile.age;
    return round0(profile.gender === 'female' ? base - 161 : base + 5);
  }

  /**
   * TDEE = BMR * NEAT activityFactor + netExerciseKcal
   */
  function calculateTDEE(bmr, activityFactor, netExerciseKcal) {
    return round0(bmr * activityFactor + (netExerciseKcal || 0));
  }

  /**
   * Validate that protein*4 + fat*9 <= targetKcal
   */
  function validateMacroTargets(targetKcal, proteinG, fatG) {
    var pfKcal = round0(proteinG * 4 + fatG * 9);
    if (pfKcal > targetKcal) {
      var excess = pfKcal - targetKcal;
      return {
        valid: false,
        excessKcal: excess,
        pfKcal: pfKcal,
        message: '蛋白质与脂肪热量合计（' + pfKcal + ' kcal）超出每日热量目标 ' + excess + ' kcal，请调高热量目标或下调蛋白质/脂肪目标。'
      };
    }
    return {
      valid: true,
      excessKcal: 0,
      pfKcal: pfKcal,
      carbsG: round0((targetKcal - pfKcal) / 4)
    };
  }

  /**
   * Compute daily targets for a given profile snapshot, effective weight, and net exercise kcal.
   */
  function calculateDailyTargets(profile, effectiveWeightKg, netExerciseKcal) {
    var defaults = GOAL_DEFAULTS[profile.goalMode] || GOAL_DEFAULTS.maintain;
    var bmr = calculateBMR(profile, effectiveWeightKg);
    var roundedNetEx = round0(netExerciseKcal || 0);
    var tdee = calculateTDEE(bmr, profile.activityFactor, roundedNetEx);
    var neatKcal = tdee - bmr - roundedNetEx;
    var delta = typeof profile.customKcalDelta === 'number' ? profile.customKcalDelta : defaults.kcalDelta;
    var targetKcal = round0(tdee + delta);
    var lowKcalWarning = targetKcal < round0(bmr * 0.85);

    var proteinG = typeof profile.customProteinG === 'number'
      ? round0(profile.customProteinG)
      : round0(effectiveWeightKg * defaults.proteinPerKg);
    var fatG = typeof profile.customFatG === 'number'
      ? round0(profile.customFatG)
      : round0(effectiveWeightKg * defaults.fatPerKg);

    var carbsG = Math.max(0, round0((targetKcal - proteinG * 4 - fatG * 9) / 4));

    return {
      bmr: bmr,
      neatKcal: neatKcal,
      tdee: tdee,
      targetKcal: targetKcal,
      proteinG: proteinG,
      fatG: fatG,
      carbsG: carbsG,
      lowKcalWarning: lowKcalWarning
    };
  }

  /**
   * Convert speed (km/h) <-> pace (seconds per km)
   */
  function speedKmhToPaceSec(speedKmh) {
    if (!speedKmh || speedKmh <= 0) return null;
    return Math.round(3600 / speedKmh);
  }

  function paceSecToSpeedKmh(paceSec) {
    if (!paceSec || paceSec <= 0) return null;
    return round1(3600 / paceSec);
  }

  function formatPace(paceSec) {
    if (!paceSec || paceSec <= 0) return '—';
    var m = Math.floor(paceSec / 60);
    var s = paceSec % 60;
    return m + "'" + String(s).padStart(2, '0') + '"/km';
  }

  /**
   * ACSM metabolic equation for walking & running MET from speed (km/h) and incline (%).
   * mode: 'walk' | 'run' | 'auto' (walk if speed < 7.5 km/h else run).
   */
  function calculateACSMMet(speedKmh, inclinePct, mode) {
    if (!speedKmh || speedKmh <= 0) return 1.0;
    var v = speedKmh * (1000 / 60); // m/min
    var g = Math.max(0, Math.min(40, Number(inclinePct) || 0)) / 100;
    var resolvedMode = (mode === 'walk' || mode === 'run') ? mode : (speedKmh < 7.5 ? 'walk' : 'run');
    var vo2 = resolvedMode === 'walk'
      ? (0.1 * v + 1.8 * v * g + 3.5)
      : (0.2 * v + 0.9 * v * g + 3.5);
    return round1(Math.max(1.0, vo2 / 3.5));
  }

  /**
   * Net cardio exercise calories: max(0, MET - 1) * weightKg * (minutes / 60)
   */
  function calculateCardioNetKcal(met, weightKg, durationMin) {
    if (!durationMin || durationMin <= 0 || !weightKg || weightKg <= 0) return 0;
    var netMet = Math.max(0, met - 1);
    return round0(netMet * weightKg * (durationMin / 60));
  }

  /**
   * Net strength exercise calories (conservative MET = 3.5 -> net 2.5).
   * If durationMin is omitted/0, estimate effective duration as totalSets * 2.5 min.
   */
  function calculateStrengthNetKcal(weightKg, durationMin, totalSets) {
    if (!weightKg || weightKg <= 0) return 0;
    var effMin = durationMin && durationMin > 0 ? durationMin : (totalSets || 0) * 2.5;
    if (effMin <= 0) return 0;
    return round0(2.5 * weightKg * (effMin / 60));
  }

  /**
   * Compute suggested drop-set weight (~20% reduction, rounded to nearest 0.5 kg).
   */
  function computeDropSetWeight(prevWeightKg) {
    var w = Number(prevWeightKg);
    if (!Number.isFinite(w) || w <= 0) return 0;
    var next = Math.round(w * 0.8 * 2) / 2;
    if (next >= w) next = Math.max(0, Math.round((w - 0.5) * 2) / 2);
    return next;
  }

  /**
   * Strength total volume: sum(weightKg * reps) * (isUnilateral ? 2 : 1)
   */
  function calculateStrengthVolume(sets, isUnilateral) {
    if (!sets || sets.length === 0) return 0;
    var sum = 0;
    for (var i = 0; i < sets.length; i++) {
      var w = Number(sets[i].weightKg) || 0;
      var r = Number(sets[i].reps) || 0;
      if (w > 0 && r > 0) {
        sum += w * r;
      }
    }
    return round1(isUnilateral ? sum * 2 : sum);
  }

  /**
   * Workout effective net kcal (respects manual override and ACSM speed/incline when present).
   */
  function getWorkoutNetKcal(workout, effectiveWeightKg) {
    if (typeof workout.manualNetKcal === 'number' && !isNaN(workout.manualNetKcal) && workout.manualNetKcal >= 0) {
      return round0(workout.manualNetKcal);
    }
    if (workout.type === 'cardio') {
      var met = workout.met || 6;
      if (typeof workout.speedKmh === 'number' && workout.speedKmh > 0) {
        met = calculateACSMMet(workout.speedKmh, workout.inclinePct || 0, workout.acsmMode || 'auto');
      }
      return calculateCardioNetKcal(met, effectiveWeightKg, workout.durationMin || 0);
    }
    var setsCount = (workout.sets || []).length;
    return calculateStrengthNetKcal(effectiveWeightKg, workout.durationMin || 0, setsCount);
  }

  /**
   * Parse HH:MM to minutes from 00:00 (0..1439).
   */
  function parseTimeToMin(hhmm) {
    if (!hhmm || typeof hhmm !== 'string') return null;
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    var h = Number(m[1]);
    var min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }

  /**
   * Convert a valid sleep (bedTime, wakeTime, optional bedDate, wakeDate) to a minute interval
   * [start, end]. When bedDate & wakeDate are given, minutes are anchored to 2000-01-01 00:00
   * so intervals across arbitrary dates can be compared directly. When dates are omitted,
   * minutes are relative to 00:00 of the wake-up date (legacy mode).
   */
  function getSleepIntervalRange(bedTime, wakeTime, bedDate, wakeDate) {
    var b = parseTimeToMin(bedTime);
    var w = parseTimeToMin(wakeTime);
    if (b === null || w === null) return null;

    if (bedDate && wakeDate && isValidDateStr(bedDate) && isValidDateStr(wakeDate)) {
      var anchorStart = diffDays('2000-01-01', bedDate) * 1440 + b;
      var anchorEnd = diffDays('2000-01-01', wakeDate) * 1440 + w;
      var span = anchorEnd - anchorStart;
      if (span <= 0 || span >= 1440) return null;
      return { start: anchorStart, end: anchorEnd, anchored: true };
    }

    if (b === w) return null;
    if (b < w) {
      return { start: b, end: w, anchored: false };
    }
    return { start: b - 1440, end: w, anchored: false };
  }

  /**
   * Infer explicit { bedDate, wakeDate } for a sleep record (handling legacy records without bedDate).
   */
  function resolveSleepDates(rec) {
    var wakeD = (rec && isValidDateStr(rec.wakeDate)) ? rec.wakeDate : (rec && isValidDateStr(rec.date) ? rec.date : null);
    if (!wakeD) return null;
    if (rec && isValidDateStr(rec.bedDate)) {
      return { bedDate: rec.bedDate, wakeDate: wakeD };
    }
    var b = parseTimeToMin(rec.bedTime);
    var w = parseTimeToMin(rec.wakeTime);
    var bedD = (b !== null && w !== null && b > w) ? addDays(wakeD, -1) : wakeD;
    return { bedDate: bedD, wakeDate: wakeD };
  }

  /**
   * Check whether a candidate sleep interval overlaps any existing sleep.
   * Supports both 4-arg Legacy (bedTime, wakeTime, existingSleeps, excludeId)
   * and 6-arg Explicit Date (bedTime, wakeTime, existingSleeps, excludeId, bedDate, wakeDate).
   */
  function hasSleepOverlap(bedTime, wakeTime, existingSleeps, excludeId, bedDate, wakeDate) {
    var useExplicit = Boolean(bedDate && wakeDate && isValidDateStr(bedDate) && isValidDateStr(wakeDate));
    var cand = useExplicit
      ? getSleepIntervalRange(bedTime, wakeTime, bedDate, wakeDate)
      : getSleepIntervalRange(bedTime, wakeTime);
    if (!cand) return false;
    var list = existingSleeps || [];
    for (var i = 0; i < list.length; i++) {
      var rec = list[i];
      if (excludeId && rec.id === excludeId) continue;
      var range;
      if (useExplicit) {
        var resolved = resolveSleepDates(rec);
        if (!resolved) continue;
        range = getSleepIntervalRange(rec.bedTime, rec.wakeTime, resolved.bedDate, resolved.wakeDate);
      } else {
        range = getSleepIntervalRange(rec.bedTime, rec.wakeTime);
      }
      if (!range) continue;
      if (cand.start < range.end && range.start < cand.end) {
        return true;
      }
    }
    return false;
  }

  /**
   * Validate personal profile numeric bounds.
   */
  function validateProfileInputs(draft) {
    if (!draft || typeof draft !== 'object') {
      return { valid: false, message: '个人档案数据无效。' };
    }
    if (!Number.isFinite(draft.age) || draft.age < 12 || draft.age > 100) {
      return { valid: false, message: '年龄需在 12 ~ 100 岁之间。' };
    }
    if (!Number.isFinite(draft.heightCm) || draft.heightCm < 100 || draft.heightCm > 240) {
      return { valid: false, message: '身高需在 100 ~ 240 cm 之间。' };
    }
    if (!Number.isFinite(draft.initialWeightKg) || draft.initialWeightKg < 25 || draft.initialWeightKg > 250) {
      return { valid: false, message: '体重需在 25 ~ 250 kg 之间。' };
    }
    if (!Number.isFinite(draft.activityFactor) || draft.activityFactor < 1.1 || draft.activityFactor > 2.0) {
      return { valid: false, message: '日常活动系数需在 1.1 ~ 2.0 之间。' };
    }
    if (draft.customKcalDelta !== null && draft.customKcalDelta !== undefined) {
      var modeSpec = GOAL_DEFAULTS[draft.goalMode] || GOAL_DEFAULTS.maintain;
      if (!Number.isFinite(draft.customKcalDelta) || draft.customKcalDelta < modeSpec.minDelta || draft.customKcalDelta > modeSpec.maxDelta) {
        return {
          valid: false,
          message: modeSpec.label + '模式的自定义热量差值需在 ' + modeSpec.minDelta + ' ~ ' + (modeSpec.maxDelta > 0 ? '+' : '') + modeSpec.maxDelta + ' kcal 之间。'
        };
      }
    }
    if (draft.customProteinG !== null && draft.customProteinG !== undefined) {
      if (!Number.isFinite(draft.customProteinG) || draft.customProteinG < 0 || draft.customProteinG > 500) {
        return { valid: false, message: '自定义蛋白质目标需在 0 ~ 500 g 之间。' };
      }
    }
    if (draft.customFatG !== null && draft.customFatG !== undefined) {
      if (!Number.isFinite(draft.customFatG) || draft.customFatG < 0 || draft.customFatG > 300) {
        return { valid: false, message: '自定义脂肪目标需在 0 ~ 300 g 之间。' };
      }
    }
    return { valid: true };
  }

  /**
   * Sleep duration in minutes (supports explicit bedDate/wakeDate or legacy cross-midnight).
   * Returns null if invalid (missing, wake <= bed, or >= 24h).
   */
  function calculateSleepDurationMin(bedTime, wakeTime, bedDate, wakeDate) {
    var range = getSleepIntervalRange(bedTime, wakeTime, bedDate, wakeDate);
    if (!range) return null;
    var diff = range.end - range.start;
    if (diff <= 0 || diff >= 1440) return null;
    return diff;
  }

  /**
   * Sleep regularity using Mean Absolute Deviation (MAD) of main sleep bedtimes relative to 00:00.
   * Times >= 12:00 are mapped to negative offset (e.g., 23:30 => -30), times < 12:00 to positive (00:30 => +30).
   */
  function calculateSleepRegularity(mainBedTimes) {
    var offsets = [];
    for (var i = 0; i < (mainBedTimes || []).length; i++) {
      var m = parseTimeToMin(mainBedTimes[i]);
      if (m !== null) {
        offsets.push(m >= 720 ? m - 1440 : m);
      }
    }
    if (offsets.length < 2) {
      return { status: 'insufficient', label: '样本不足', madMin: null, count: offsets.length };
    }
    var mean = offsets.reduce(function (a, b) { return a + b; }, 0) / offsets.length;
    var mad = offsets.reduce(function (a, b) { return a + Math.abs(b - mean); }, 0) / offsets.length;
    var madMin = round0(mad);
    var status = madMin <= 30 ? 'regular' : madMin <= 60 ? 'moderate' : 'irregular';
    var label = status === 'regular' ? '规律' : status === 'moderate' ? '一般' : '波动较大';
    return { status: status, label: label, madMin: madMin, count: offsets.length };
  }

  /**
   * Get 7-day cycle range [startDate, endDate] containing anchorDateStr.
   * mode: 'natural_week' (Mon..Sun) or 'custom_7d' (from customStartDate).
   */
  function getCycleRange(anchorDateStr, mode, customStartDate) {
    if (mode === 'custom_7d' && customStartDate) {
      var offset = diffDays(customStartDate, anchorDateStr);
      var cycleIndex = Math.floor(offset / 7);
      var start = addDays(customStartDate, cycleIndex * 7);
      return { startDate: start, endDate: addDays(start, 6), mode: 'custom_7d' };
    }
    var d = parseDateStr(anchorDateStr);
    var jsDay = d.getDay(); // 0=Sun, 1=Mon..6=Sat
    var daysSinceMon = jsDay === 0 ? 6 : jsDay - 1;
    var monday = addDays(anchorDateStr, -daysSinceMon);
    return { startDate: monday, endDate: addDays(monday, 6), mode: 'natural_week' };
  }

  function pickLatestForDate(list, dateKey, dateVal) {
    var matches = (list || []).filter(function (x) { return x && x[dateKey] === dateVal; });
    if (matches.length === 0) return null;
    if (matches.length === 1) return matches[0];
    matches.sort(function (a, b) {
      return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1;
    });
    return matches[0];
  }

  /**
   * Build O(1) date lookup maps across all log stores to avoid repeated full-array scans.
   */
  function buildStateIndex(state) {
    var dietByDate = {};
    var workoutByDate = {};
    var sleepByDate = {};
    var bodyByDate = {};
    var completionByDate = {};
    var waterByDate = {};
    var loggedDates = {};

    if (!state) {
      return {
        dietByDate: dietByDate,
        workoutByDate: workoutByDate,
        sleepByDate: sleepByDate,
        bodyByDate: bodyByDate,
        completionByDate: completionByDate,
        waterByDate: waterByDate,
        loggedDates: loggedDates
      };
    }

    var dietLogs = state.dietLogs || [];
    for (var i = 0; i < dietLogs.length; i++) {
      var d = dietLogs[i];
      if (!d || !d.date) continue;
      if (!dietByDate[d.date]) dietByDate[d.date] = [];
      dietByDate[d.date].push(d);
      loggedDates[d.date] = true;
    }

    var workoutLogs = state.workoutLogs || [];
    for (var j = 0; j < workoutLogs.length; j++) {
      var w = workoutLogs[j];
      if (!w || !w.date) continue;
      if (!workoutByDate[w.date]) workoutByDate[w.date] = [];
      workoutByDate[w.date].push(w);
      loggedDates[w.date] = true;
    }

    var sleepLogs = state.sleepLogs || [];
    for (var k = 0; k < sleepLogs.length; k++) {
      var s = sleepLogs[k];
      if (!s || !s.date) continue;
      if (!sleepByDate[s.date]) sleepByDate[s.date] = [];
      sleepByDate[s.date].push(s);
      loggedDates[s.date] = true;
    }

    var bodyLogs = state.bodyLogs || [];
    for (var b = 0; b < bodyLogs.length; b++) {
      var bl = bodyLogs[b];
      if (!bl || !bl.date) continue;
      loggedDates[bl.date] = true;
      var prevB = bodyByDate[bl.date];
      if (!prevB || (bl.updatedAt || '') > (prevB.updatedAt || '')) {
        bodyByDate[bl.date] = bl;
      }
    }

    var completions = state.dietCompletions || [];
    for (var c = 0; c < completions.length; c++) {
      var dc = completions[c];
      if (!dc || !dc.date) continue;
      var prevC = completionByDate[dc.date];
      if (!prevC || (dc.updatedAt || '') > (prevC.updatedAt || '')) {
        completionByDate[dc.date] = dc;
      }
    }

    var waterLogs = state.waterLogs || [];
    var waterLatestByDate = {};
    for (var wi = 0; wi < waterLogs.length; wi++) {
      var wl = waterLogs[wi];
      if (!wl || !wl.date) continue;
      var prevW = waterLatestByDate[wl.date];
      if (!prevW || (wl.updatedAt || '') > (prevW.updatedAt || '')) {
        waterLatestByDate[wl.date] = wl;
      }
    }
    Object.keys(waterLatestByDate).forEach(function (dk) {
      var mlVal = Number(waterLatestByDate[dk].ml) || 0;
      if (mlVal > 0) {
        waterByDate[dk] = round0(mlVal);
        loggedDates[dk] = true;
      }
    });

    return {
      dietByDate: dietByDate,
      workoutByDate: workoutByDate,
      sleepByDate: sleepByDate,
      bodyByDate: bodyByDate,
      completionByDate: completionByDate,
      waterByDate: waterByDate,
      loggedDates: loggedDates
    };
  }

  /**
   * Summarize a single day's metrics. Accepts an optional prebuilt index from buildStateIndex.
   */
  function summarizeDay(dateStr, state, index) {
    var profile = getEffectiveProfile(dateStr, state.profileSnapshots);
    var effectiveWeightKg = getEffectiveWeight(dateStr, state.bodyLogs, profile.initialWeightKg);

    var dayMeals = index ? (index.dietByDate[dateStr] || []) : state.dietLogs.filter(function (x) { return x.date === dateStr; });
    var intakeKcal = 0;
    var proteinG = 0;
    var carbsG = 0;
    var fatG = 0;
    for (var i = 0; i < dayMeals.length; i++) {
      intakeKcal += dayMeals[i].kcal;
      proteinG += dayMeals[i].proteinG;
      carbsG += dayMeals[i].carbsG;
      fatG += dayMeals[i].fatG;
    }

    var dayWorkouts = index ? (index.workoutByDate[dateStr] || []) : state.workoutLogs.filter(function (x) { return x.date === dateStr; });
    var netExerciseKcal = 0;
    var strengthVolumeKg = 0;
    for (var j = 0; j < dayWorkouts.length; j++) {
      netExerciseKcal += getWorkoutNetKcal(dayWorkouts[j], effectiveWeightKg);
      if (dayWorkouts[j].type === 'strength') {
        strengthVolumeKg += calculateStrengthVolume(dayWorkouts[j].sets, dayWorkouts[j].isUnilateral);
      }
    }

    var targets = calculateDailyTargets(profile, effectiveWeightKg, netExerciseKcal);
    var completionRec = index ? (index.completionByDate[dateStr] || null) : pickLatestForDate(state.dietCompletions, 'date', dateStr);
    var hasDietLogs = dayMeals.length > 0;
    var isDietComplete = Boolean(completionRec && completionRec.isComplete && hasDietLogs);
    var netBalanceKcal = round0(intakeKcal - targets.tdee);
    var proteinMet = isDietComplete && targets.proteinG > 0 && proteinG >= targets.proteinG * 0.9;

    var daySleeps = index ? (index.sleepByDate[dateStr] || []) : state.sleepLogs.filter(function (x) { return x.date === dateStr; });
    var totalSleepMin = 0;
    var mainSleep = null;
    for (var k = 0; k < daySleeps.length; k++) {
      var sItem = daySleeps[k];
      var dur = calculateSleepDurationMin(sItem.bedTime, sItem.wakeTime, sItem.bedDate, sItem.wakeDate);
      if (dur) totalSleepMin += dur;
      if (sItem.isMain) mainSleep = sItem;
    }

    var dayBody = index ? (index.bodyByDate[dateStr] || null) : pickLatestForDate(state.bodyLogs, 'date', dateStr);
    var dayWaterRec = !index ? pickLatestForDate(state.waterLogs || [], 'date', dateStr) : null;
    var waterMl = index
      ? (index.waterByDate && index.waterByDate[dateStr] ? index.waterByDate[dateStr] : 0)
      : (dayWaterRec && Number(dayWaterRec.ml) > 0 ? round0(Number(dayWaterRec.ml)) : 0);

    return {
      date: dateStr,
      profile: profile,
      effectiveWeightKg: effectiveWeightKg,
      intakeKcal: round0(intakeKcal),
      proteinG: round1(proteinG),
      carbsG: round1(carbsG),
      fatG: round1(fatG),
      hasDietLogs: hasDietLogs,
      isDietComplete: isDietComplete,
      proteinMet: proteinMet,
      netExerciseKcal: round0(netExerciseKcal),
      strengthVolumeKg: round1(strengthVolumeKg),
      workoutCount: dayWorkouts.length,
      targets: targets,
      netBalanceKcal: netBalanceKcal,
      totalSleepMin: totalSleepMin,
      mainSleep: mainSleep,
      bodyLog: dayBody,
      waterMl: waterMl
    };
  }

  /**
   * Summarize a 7-day cycle with strict missing-value handling per PRD.
   */
  function summarizeCycle(startDate, endDate, todayStr, state, index) {
    var dates = [];
    for (var i = 0; i < 7; i++) {
      dates.push(addDays(startDate, i));
    }

    var isInProgress = todayStr >= startDate && todayStr <= endDate;
    var elapsedDays = isInProgress ? diffDays(startDate, todayStr) + 1 : (todayStr > endDate ? 7 : 0);

    var stateIndex = index || buildStateIndex(state);
    var dailySummaries = dates.map(function (d) { return summarizeDay(d, state, stateIndex); });
    // For an in-progress cycle, exclude future dates (> todayStr) from aggregate stats
    var effectiveDays = isInProgress
      ? dailySummaries.filter(function (d) { return d.date <= todayStr; })
      : dailySummaries;

    // Diet stats: ONLY completed days (up to today if in-progress) enter formal statistics
    var completedDietDays = effectiveDays.filter(function (d) { return d.isDietComplete; });
    var incompleteWithLogsDays = effectiveDays.filter(function (d) { return d.hasDietLogs && !d.isDietComplete; });

    var totalCompletedIntake = 0;
    var totalCompletedNetBalance = 0;
    var proteinMetDays = 0;
    for (var a = 0; a < completedDietDays.length; a++) {
      totalCompletedIntake += completedDietDays[a].intakeKcal;
      totalCompletedNetBalance += completedDietDays[a].netBalanceKcal;
      if (completedDietDays[a].proteinMet) proteinMetDays++;
    }

    var avgIntakeKcal = completedDietDays.length > 0 ? round0(totalCompletedIntake / completedDietDays.length) : null;
    var cumulativeNetBalanceKcal = completedDietDays.length > 0 ? round0(totalCompletedNetBalance) : null;

    // Weight & body fat averages (denominator = actual logged days up to today if in-progress)
    var weightVals = [];
    var bodyFatVals = [];
    var latestCircumferences = {};
    var circKeys = ['waistCm', 'chestCm', 'hipCm', 'leftArmCm', 'rightArmCm', 'leftThighCm', 'rightThighCm'];

    for (var b = 0; b < effectiveDays.length; b++) {
      var bl = effectiveDays[b].bodyLog;
      if (!bl) continue;
      if (typeof bl.weightKg === 'number' && Number.isFinite(bl.weightKg) && bl.weightKg >= 25 && bl.weightKg <= 250) {
        weightVals.push(bl.weightKg);
      }
      if (typeof bl.bodyFatPct === 'number' && Number.isFinite(bl.bodyFatPct)) bodyFatVals.push(bl.bodyFatPct);
      for (var c = 0; c < circKeys.length; c++) {
        var key = circKeys[c];
        if (typeof bl[key] === 'number' && Number.isFinite(bl[key]) && bl[key] > 0) {
          latestCircumferences[key] = bl[key];
        }
      }
      // Backward compatibility for legacy single armCm / thighCm
      if (typeof bl.armCm === 'number' && Number.isFinite(bl.armCm) && bl.armCm > 0) {
        if (latestCircumferences.leftArmCm == null) latestCircumferences.leftArmCm = bl.armCm;
        if (latestCircumferences.rightArmCm == null) latestCircumferences.rightArmCm = bl.armCm;
      }
      if (typeof bl.thighCm === 'number' && Number.isFinite(bl.thighCm) && bl.thighCm > 0) {
        if (latestCircumferences.leftThighCm == null) latestCircumferences.leftThighCm = bl.thighCm;
        if (latestCircumferences.rightThighCm == null) latestCircumferences.rightThighCm = bl.thighCm;
      }
    }

    var avgWeightKg = weightVals.length > 0
      ? round1(weightVals.reduce(function (x, y) { return x + y; }, 0) / weightVals.length)
      : null;
    var avgBodyFatPct = bodyFatVals.length > 0
      ? round1(bodyFatVals.reduce(function (x, y) { return x + y; }, 0) / bodyFatVals.length)
      : null;

    // Workout stats
    var workoutDays = 0;
    var totalNetExerciseKcal = 0;
    var totalStrengthVolumeKg = 0;
    for (var w = 0; w < effectiveDays.length; w++) {
      if (effectiveDays[w].workoutCount > 0) workoutDays++;
      totalNetExerciseKcal += effectiveDays[w].netExerciseKcal;
      totalStrengthVolumeKg += effectiveDays[w].strengthVolumeKg;
    }

    // Sleep stats
    var sleepDays = effectiveDays.filter(function (d) { return d.totalSleepMin > 0; });
    var avgSleepMin = sleepDays.length > 0
      ? round0(sleepDays.reduce(function (acc, d) { return acc + d.totalSleepMin; }, 0) / sleepDays.length)
      : null;
    var mainBedTimes = effectiveDays
      .filter(function (d) { return d.mainSleep && d.mainSleep.bedTime; })
      .map(function (d) { return d.mainSleep.bedTime; });
    var sleepRegularity = calculateSleepRegularity(mainBedTimes);

    return {
      startDate: startDate,
      endDate: endDate,
      isInProgress: isInProgress,
      elapsedDays: elapsedDays,
      dailySummaries: dailySummaries,
      dietCompleteCount: completedDietDays.length,
      dietIncompleteCount: incompleteWithLogsDays.length,
      avgIntakeKcal: avgIntakeKcal,
      cumulativeNetBalanceKcal: cumulativeNetBalanceKcal,
      proteinMetDays: proteinMetDays,
      weightLoggedDays: weightVals.length,
      avgWeightKg: avgWeightKg,
      bodyFatLoggedDays: bodyFatVals.length,
      avgBodyFatPct: avgBodyFatPct,
      latestCircumferences: latestCircumferences,
      workoutDays: workoutDays,
      totalNetExerciseKcal: round0(totalNetExerciseKcal),
      totalStrengthVolumeKg: round1(totalStrengthVolumeKg),
      sleepLoggedNights: sleepDays.length,
      avgSleepMin: avgSleepMin,
      sleepRegularity: sleepRegularity
    };
  }

  function isNonNegNumber(v) {
    return typeof v === 'number' && Number.isFinite(v) && v >= 0;
  }

  function isValidDateStr(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = parseDateStr(s);
    return !isNaN(d.getTime()) && formatDateStr(d) === s;
  }

  function isSafeId(s) {
    return typeof s === 'string' && s.length > 0 && s.length <= 128 && !/[<>"'`]/.test(s);
  }

  /**
   * Validate JSON backup payload structure and field types strictly.
   */
  function validateBackupPayload(payload, currentSchemaVersion) {
    var curVer = currentSchemaVersion || 1;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, error: '文件格式无效：不是合法的 JSON 对象。' };
    }
    if (typeof payload.schemaVersion !== 'number' || !Number.isInteger(payload.schemaVersion) || payload.schemaVersion < 1) {
      return { valid: false, error: '缺少或非法的 schemaVersion 字段。' };
    }
    if (payload.schemaVersion > curVer) {
      return { valid: false, error: '备份版本（v' + payload.schemaVersion + '）高于当前应用版本（v' + curVer + '），请先升级应用。' };
    }
    var requiredTables = ['profileSnapshots', 'dietLogs', 'dietCompletions', 'workoutLogs', 'bodyLogs', 'sleepLogs'];
    for (var i = 0; i < requiredTables.length; i++) {
      var tbl = requiredTables[i];
      if (!Array.isArray(payload[tbl])) {
        return { valid: false, error: '缺少必要数据表：' + tbl };
      }
      for (var j = 0; j < payload[tbl].length; j++) {
        var rec = payload[tbl][j];
        if (!rec || typeof rec !== 'object' || !isSafeId(rec.id) || typeof rec.updatedAt !== 'string' || !rec.updatedAt) {
          return { valid: false, error: '数据表 ' + tbl + ' 存在缺少或非法 id / updatedAt 的记录。' };
        }
      }
    }

    // Strict per-table field validation
    var validMeals = { breakfast: true, lunch: true, dinner: true, snack: true };
    var validGoals = { fat_loss: true, muscle_gain: true, maintain: true };

    for (var p = 0; p < payload.profileSnapshots.length; p++) {
      var pr = payload.profileSnapshots[p];
      if (!isValidDateStr(pr.effectiveDate) || !validGoals[pr.goalMode] || !validateProfileInputs(pr).valid) {
        return { valid: false, error: 'profileSnapshots 存在非法字段或超范围数值。' };
      }
      if (pr.targetWeightKg !== undefined && pr.targetWeightKg !== null &&
          (!isNonNegNumber(pr.targetWeightKg) || pr.targetWeightKg < 25 || pr.targetWeightKg > 250)) {
        return { valid: false, error: 'profileSnapshots.targetWeightKg 需在 25 ~ 250 kg 之间。' };
      }
    }

    for (var d = 0; d < payload.dietLogs.length; d++) {
      var dl = payload.dietLogs[d];
      if (!isValidDateStr(dl.date) || !validMeals[dl.mealType] || typeof dl.foodName !== 'string' ||
          !isNonNegNumber(dl.grams) || !isNonNegNumber(dl.kcal) ||
          !isNonNegNumber(dl.proteinG) || !isNonNegNumber(dl.carbsG) || !isNonNegNumber(dl.fatG)) {
        return { valid: false, error: 'dietLogs 存在非法日期、餐次或负数营养值。' };
      }
    }

    for (var c = 0; c < payload.dietCompletions.length; c++) {
      var dc = payload.dietCompletions[c];
      if (!isValidDateStr(dc.date) || typeof dc.isComplete !== 'boolean') {
        return { valid: false, error: 'dietCompletions 存在非法日期或状态值。' };
      }
    }

    for (var w = 0; w < payload.workoutLogs.length; w++) {
      var wl = payload.workoutLogs[w];
      if (!isValidDateStr(wl.date) || (wl.type !== 'strength' && wl.type !== 'cardio') || typeof wl.name !== 'string') {
        return { valid: false, error: 'workoutLogs 存在非法训练类型或日期。' };
      }
      if (wl.manualNetKcal !== undefined && !isNonNegNumber(wl.manualNetKcal)) {
        return { valid: false, error: 'workoutLogs 存在非法手动消耗值。' };
      }
      if (wl.durationMin !== undefined && !isNonNegNumber(wl.durationMin)) {
        return { valid: false, error: 'workoutLogs 存在非法训练时长。' };
      }
      if (wl.type === 'strength') {
        if (!Array.isArray(wl.sets) || wl.sets.length === 0) {
          return { valid: false, error: 'workoutLogs 力量记录缺少合法的 sets 数组。' };
        }
        for (var si = 0; si < wl.sets.length; si++) {
          var st = wl.sets[si];
          if (!st || typeof st !== 'object' || !isNonNegNumber(st.weightKg) || !isNonNegNumber(st.reps) || st.reps <= 0 ||
              (st.isDrop !== undefined && typeof st.isDrop !== 'boolean')) {
            return { valid: false, error: 'workoutLogs.sets 存在非法的重量或次数。' };
          }
        }
        if (wl.isUnilateral !== undefined && typeof wl.isUnilateral !== 'boolean') {
          return { valid: false, error: 'workoutLogs.isUnilateral 必须为布尔值。' };
        }
      } else if (wl.type === 'cardio') {
        if (wl.speedKmh !== undefined && (!isNonNegNumber(wl.speedKmh) || wl.speedKmh <= 0)) {
          return { valid: false, error: 'workoutLogs.speedKmh 必须为正数。' };
        }
        if (wl.inclinePct !== undefined && (!isNonNegNumber(wl.inclinePct) || wl.inclinePct > 40)) {
          return { valid: false, error: 'workoutLogs.inclinePct 需在 0 ~ 40 之间。' };
        }
        if (wl.met !== undefined && (!isNonNegNumber(wl.met) || wl.met <= 0)) {
          return { valid: false, error: 'workoutLogs.met 必须为正数。' };
        }
      }
    }

    if (payload.cycleSettings !== undefined) {
      var cs = payload.cycleSettings;
      if (!cs || typeof cs !== 'object' || Array.isArray(cs) ||
          (cs.mode !== 'natural_week' && cs.mode !== 'custom_7d')) {
        return { valid: false, error: 'cycleSettings 存在非法的周期模式。' };
      }
      if (cs.customStartDate !== null && cs.customStartDate !== undefined && !isValidDateStr(cs.customStartDate)) {
        return { valid: false, error: 'cycleSettings.customStartDate 不是有效的日历日期。' };
      }
    }

    for (var b = 0; b < payload.bodyLogs.length; b++) {
      var bl = payload.bodyLogs[b];
      if (!isValidDateStr(bl.date)) {
        return { valid: false, error: 'bodyLogs 存在非法日期。' };
      }
      if (bl.weightKg !== undefined && bl.weightKg !== null &&
          (!isNonNegNumber(bl.weightKg) || bl.weightKg < 25 || bl.weightKg > 250)) {
        return { valid: false, error: 'bodyLogs 体重需在 25 ~ 250 kg 之间。' };
      }
      if (bl.bodyFatPct !== undefined && bl.bodyFatPct !== null &&
          (!isNonNegNumber(bl.bodyFatPct) || bl.bodyFatPct < 3 || bl.bodyFatPct > 60)) {
        return { valid: false, error: 'bodyLogs 体脂率需在 3% ~ 60% 之间。' };
      }
      var bodyNumFields = ['waistCm', 'chestCm', 'hipCm', 'leftArmCm', 'rightArmCm', 'leftThighCm', 'rightThighCm', 'armCm', 'thighCm'];
      for (var bf = 0; bf < bodyNumFields.length; bf++) {
        var val = bl[bodyNumFields[bf]];
        if (val !== undefined && val !== null && (!isNonNegNumber(val) || val <= 0 || val > 250)) {
          return { valid: false, error: 'bodyLogs 存在非法身体围度数值。' };
        }
      }
    }

    for (var s = 0; s < payload.sleepLogs.length; s++) {
      var sl = payload.sleepLogs[s];
      if (sl.bedDate !== undefined && sl.bedDate !== null && !isValidDateStr(sl.bedDate)) {
        return { valid: false, error: 'sleepLogs 存在非法入睡日期。' };
      }
      if (sl.wakeDate !== undefined && sl.wakeDate !== null && !isValidDateStr(sl.wakeDate)) {
        return { valid: false, error: 'sleepLogs 存在非法起床日期。' };
      }
      if (!isValidDateStr(sl.date) || calculateSleepDurationMin(sl.bedTime, sl.wakeTime, sl.bedDate, sl.wakeDate) === null ||
          typeof sl.isMain !== 'boolean' || !isNonNegNumber(sl.quality) || sl.quality < 1 || sl.quality > 5) {
        return { valid: false, error: 'sleepLogs 存在非法睡眠时间或评分。' };
      }
      if (sl.tags !== undefined) {
        if (!Array.isArray(sl.tags) || sl.tags.some(function (t) { return typeof t !== 'string'; })) {
          return { valid: false, error: 'sleepLogs.tags 必须为字符串数组。' };
        }
      }
    }

    if (payload.presetCombos !== undefined) {
      if (!Array.isArray(payload.presetCombos)) {
        return { valid: false, error: 'presetCombos 必须为数组。' };
      }
      for (var pc = 0; pc < payload.presetCombos.length; pc++) {
        var cb = payload.presetCombos[pc];
        if (!cb || !isSafeId(cb.id) || typeof cb.name !== 'string' || !cb.name.trim() ||
            !validMeals[cb.mealType] || !Array.isArray(cb.items) || cb.items.length === 0) {
          return { valid: false, error: 'presetCombos 存在非法套餐结构。' };
        }
        for (var ci = 0; ci < cb.items.length; ci++) {
          var cItem = cb.items[ci];
          if (!cItem || typeof cItem.foodId !== 'string' || !isNonNegNumber(cItem.grams) || cItem.grams <= 0) {
            return { valid: false, error: 'presetCombos.items 存在非法食物项。' };
          }
        }
      }
    }

    if (payload.customFoods !== undefined) {
      if (!Array.isArray(payload.customFoods)) {
        return { valid: false, error: 'customFoods 必须为数组。' };
      }
      for (var cf = 0; cf < payload.customFoods.length; cf++) {
        var f = payload.customFoods[cf];
        if (!f || !isSafeId(f.id) || typeof f.name !== 'string' ||
            !isNonNegNumber(f.kcalPer100g) || !isNonNegNumber(f.proteinPer100g) ||
            !isNonNegNumber(f.carbsPer100g) || !isNonNegNumber(f.fatPer100g)) {
          return { valid: false, error: 'customFoods 存在非法字段或负数营养值。' };
        }
      }
    }

    if (payload.customExercises !== undefined) {
      if (!Array.isArray(payload.customExercises)) {
        return { valid: false, error: 'customExercises 必须为数组。' };
      }
      for (var ce = 0; ce < payload.customExercises.length; ce++) {
        var ex = payload.customExercises[ce];
        if (!ex || !isSafeId(ex.id) || typeof ex.name !== 'string' || !ex.name.trim()) {
          return { valid: false, error: 'customExercises 存在非法字段。' };
        }
      }
    }

    if (payload.workoutTemplates !== undefined) {
      if (!Array.isArray(payload.workoutTemplates)) {
        return { valid: false, error: 'workoutTemplates 必须为数组。' };
      }
      for (var wt = 0; wt < payload.workoutTemplates.length; wt++) {
        var tpl = payload.workoutTemplates[wt];
        if (!tpl || !isSafeId(tpl.id) || typeof tpl.name !== 'string' || !tpl.name.trim() ||
            !Array.isArray(tpl.items) || tpl.items.length === 0) {
          return { valid: false, error: 'workoutTemplates 存在非法模板结构。' };
        }
        for (var ti = 0; ti < tpl.items.length; ti++) {
          var tItem = tpl.items[ti];
          if (!tItem || (tItem.type !== 'strength' && tItem.type !== 'cardio') ||
              typeof tItem.name !== 'string' || !tItem.name.trim()) {
            return { valid: false, error: 'workoutTemplates.items 存在非法动作项。' };
          }
        }
      }
    }

    if (payload.waterLogs !== undefined) {
      if (!Array.isArray(payload.waterLogs)) {
        return { valid: false, error: 'waterLogs 必须为数组。' };
      }
      for (var wli = 0; wli < payload.waterLogs.length; wli++) {
        var wr = payload.waterLogs[wli];
        if (!wr || !isSafeId(wr.id) || typeof wr.updatedAt !== 'string' || !wr.updatedAt ||
            !isValidDateStr(wr.date) || !isNonNegNumber(wr.ml) || wr.ml > 10000) {
          return { valid: false, error: 'waterLogs 存在非法日期或饮水量。' };
        }
      }
    }

    if (payload.lastBackupAt !== undefined && payload.lastBackupAt !== null && typeof payload.lastBackupAt !== 'string') {
      return { valid: false, error: 'lastBackupAt 字段格式无效。' };
    }

    return {
      valid: true,
      counts: {
        dietLogs: payload.dietLogs.length,
        workoutLogs: payload.workoutLogs.length,
        bodyLogs: payload.bodyLogs.length,
        sleepLogs: payload.sleepLogs.length
      }
    };
  }

  /**
   * Merge records by globally unique id, keeping the one with newer updatedAt.
   * For date-unique stores (bodyLogs, dietCompletions, profileSnapshots), also
   * deduplicate same-date records with different UUIDs by keeping newer updatedAt.
   */
  function mergeTableById(existingList, incomingList, storeName) {
    var map = {};
    for (var i = 0; i < existingList.length; i++) {
      map[existingList[i].id] = existingList[i];
    }
    for (var j = 0; j < incomingList.length; j++) {
      var inc = incomingList[j];
      var cur = map[inc.id];
      if (!cur || (inc.updatedAt || '') > (cur.updatedAt || '')) {
        map[inc.id] = inc;
      }
    }
    var merged = Object.keys(map).map(function (k) { return map[k]; });

    var uniqueDateField = storeName === 'bodyLogs' || storeName === 'dietCompletions' || storeName === 'waterLogs'
      ? 'date'
      : storeName === 'profileSnapshots'
        ? 'effectiveDate'
        : null;

    if (!uniqueDateField) return merged;

    var byDate = {};
    for (var m = 0; m < merged.length; m++) {
      var item = merged[m];
      var dKey = item[uniqueDateField];
      if (!dKey) continue;
      var prev = byDate[dKey];
      if (!prev || (item.updatedAt || '') > (prev.updatedAt || '')) {
        byDate[dKey] = item;
      }
    }
    return Object.keys(byDate).map(function (dk) { return byDate[dk]; });
  }

  /**
   * Suggest mealType based on local hour (0..23).
   */
  function suggestMealTypeByHour(hour) {
    var h = Number(hour);
    if (!Number.isFinite(h)) return 'lunch';
    if (h >= 5 && h < 10) return 'breakfast';
    if (h >= 10 && h < 15) return 'lunch';
    if (h >= 17 && h < 21) return 'dinner';
    return 'snack';
  }

  /**
   * Scale a diet log record to newGrams without rounding drift by preferring
   * per-100g snapshot fields or matching catalogFood density before fallback.
   */
  function scaleDietRecord(item, newGrams, catalogFood) {
    var g = Math.max(0, round0(Number(newGrams) || 0));
    var ratio = g / 100;
    var kcal100, pro100, carb100, fat100;

    if (typeof item.kcalPer100g === 'number' && typeof item.proteinPer100g === 'number') {
      kcal100 = item.kcalPer100g;
      pro100 = item.proteinPer100g;
      carb100 = item.carbsPer100g || 0;
      fat100 = item.fatPer100g || 0;
    } else if (catalogFood && catalogFood.name === item.foodName && typeof catalogFood.kcalPer100g === 'number') {
      kcal100 = catalogFood.kcalPer100g;
      pro100 = catalogFood.proteinPer100g;
      carb100 = catalogFood.carbsPer100g;
      fat100 = catalogFood.fatPer100g;
    } else {
      var base = item.grams > 0 ? item.grams : 100;
      kcal100 = (item.kcal || 0) * (100 / base);
      pro100 = (item.proteinG || 0) * (100 / base);
      carb100 = (item.carbsG || 0) * (100 / base);
      fat100 = (item.fatG || 0) * (100 / base);
    }

    return {
      grams: g,
      kcal: round0(kcal100 * ratio),
      proteinG: round1(pro100 * ratio),
      carbsG: round1(carb100 * ratio),
      fatG: round1(fat100 * ratio),
      kcalPer100g: round1(kcal100),
      proteinPer100g: round1(pro100),
      carbsPer100g: round1(carb100),
      fatPer100g: round1(fat100)
    };
  }

  /**
   * Return up to `limit` unique foodIds ordered by most recent usage in dietLogs.
   */
  function getRecentFoodIds(dietLogs, limit) {
    var max = limit || 16;
    if (!Array.isArray(dietLogs) || dietLogs.length === 0) return [];
    var sorted = dietLogs.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1;
    });
    var seen = {};
    var out = [];
    for (var i = 0; i < sorted.length; i++) {
      var fid = sorted[i].foodId;
      if (fid && !seen[fid]) {
        seen[fid] = true;
        out.push(fid);
        if (out.length >= max) break;
      }
    }
    return out;
  }

  /**
   * Find the most recent strength workout matching exerciseName and return cloned sets/config.
   */
  function getLastStrengthWorkout(exerciseName, workoutLogs) {
    if (!exerciseName || !Array.isArray(workoutLogs)) return null;
    var matches = workoutLogs.filter(function (w) {
      return w && w.type === 'strength' && w.name === exerciseName && Array.isArray(w.sets) && w.sets.length > 0;
    });
    if (matches.length === 0) return null;
    matches.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1;
    });
    var latest = matches[0];
    return {
      date: latest.date,
      isUnilateral: Boolean(latest.isUnilateral),
      durationMin: latest.durationMin || 0,
      sets: latest.sets.map(function (s) {
        var cloned = { weightKg: s.weightKg, reps: s.reps };
        if (s.isDrop) cloned.isDrop = true;
        return cloned;
      })
    };
  }

  /**
   * Estimate body fat percentage reference range without precision instruments.
   * Combines Woolcott & Bergman (2018) Relative Fat Mass (RFM, height & waist) when waistCm
   * is available with Deurenberg (1991) BMI-Age-Sex formula.
   */
  function estimateBodyFatRange(params) {
    if (!params) return null;
    var hCm = Number(params.heightCm);
    var wKg = Number(params.weightKg);
    var age = Number(params.age);
    var isMale = params.gender !== 'female';
    var waistCm = params.waistCm != null ? Number(params.waistCm) : NaN;

    if (!Number.isFinite(hCm) || hCm < 100 || hCm > 240) return null;
    if (!Number.isFinite(wKg) || wKg < 25 || wKg > 250) return null;
    if (!Number.isFinite(age) || age < 12 || age > 100) return null;

    var hM = hCm / 100;
    var bmi = wKg / (hM * hM);
    var deurenberg = 1.2 * bmi + 0.23 * age - (isMale ? 10.8 : 0) - 5.4;

    var hasWaist = Number.isFinite(waistCm) && waistCm >= 45 && waistCm <= 180;
    var mid, spread, methodLabel;
    if (hasWaist) {
      var rfm = (isMale ? 64 : 76) - 20 * (hCm / waistCm);
      mid = 0.65 * rfm + 0.35 * deurenberg;
      spread = 1.5;
      methodLabel = '结合身高、体重、年龄与腰围（RFM+BMI）估算';
    } else {
      mid = deurenberg;
      spread = 2.0;
      methodLabel = '基于 BMI 与年龄性别估算（补充每周围度中的腰围可更贴合健身人群）';
    }

    var minBound = isMale ? 4.5 : 10.0;
    mid = Math.max(minBound + spread, Math.min(52.0, mid));
    var low = round1(mid - spread);
    var high = round1(mid + spread);
    var midRounded = round1(mid);

    var levelLabel;
    if (isMale) {
      levelLabel = midRounded < 10 ? '极低/备赛期'
        : midRounded <= 14.9 ? '精瘦紧致'
        : midRounded <= 20.9 ? '标准匀称'
        : midRounded <= 24.9 ? '轻度偏高'
        : '偏高（建议减脂）';
    } else {
      levelLabel = midRounded < 17 ? '极低'
        : midRounded <= 22.9 ? '紧致健美'
        : midRounded <= 28.9 ? '标准匀称'
        : midRounded <= 33.9 ? '轻度偏高'
        : '偏高（建议减脂）';
    }

    return {
      lowPct: low,
      highPct: high,
      midPct: midRounded,
      bmi: round1(bmi),
      usedWaist: hasWaist,
      levelLabel: levelLabel,
      methodLabel: methodLabel
    };
  }

  /**
   * Evaluate weekly circumference tracking status relative to activeDate.
   */
  function getWeeklyCircumferenceStatus(activeDate, bodyLogs) {
    var circKeys = ['waistCm', 'chestCm', 'hipCm', 'leftArmCm', 'rightArmCm', 'leftThighCm', 'rightThighCm', 'armCm', 'thighCm'];
    function hasAnyCirc(rec) {
      if (!rec) return false;
      for (var i = 0; i < circKeys.length; i++) {
        var v = rec[circKeys[i]];
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) return true;
      }
      return false;
    }

    var list = (bodyLogs || []).filter(function (b) {
      return b && b.date <= activeDate && hasAnyCirc(b);
    });
    if (list.length === 0) {
      return {
        hasToday: false,
        lastDate: null,
        daysSince: null,
        nextSuggestedDate: activeDate,
        lastWaistCm: null,
        isDue: true
      };
    }
    list.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (a.updatedAt || '') < (b.updatedAt || '') ? 1 : -1;
    });
    var latest = list[0];
    var daysSince = diffDays(latest.date, activeDate);
    var lastWaist = null;
    for (var j = 0; j < list.length; j++) {
      if (typeof list[j].waistCm === 'number' && list[j].waistCm > 0) {
        lastWaist = list[j].waistCm;
        break;
      }
    }
    return {
      hasToday: latest.date === activeDate,
      lastDate: latest.date,
      daysSince: daysSince,
      nextSuggestedDate: addDays(latest.date, 7),
      lastWaistCm: lastWaist,
      isDue: daysSince >= 7
    };
  }

  /**
   * Compute full physical viewport height (px) for iOS standalone PWA when
   * black-translucent + viewport-fit=cover shifts the layout viewport upward
   * and leaves a bottom gap (typically equal to safe-area-inset-top, ~20-100px)
   * or causes 100dvh to fall short of the physical screen edge.
   * Returns null outside iOS standalone mode or when a large shrink (keyboard /
   * iPad Split View) is active.
   */
  function computeStandaloneAppHeight(env) {
    if (!env || !env.isIOSStandalone) return null;
    var sw = Number(env.screenWidth);
    var sh = Number(env.screenHeight);
    var iw = Number(env.innerWidth);
    var ih = Number(env.innerHeight);
    if (!Number.isFinite(sw) || !Number.isFinite(sh) || !Number.isFinite(iw) || !Number.isFinite(ih)) return null;
    if (sw <= 0 || sh <= 0 || iw <= 0 || ih <= 0) return null;

    var isPortrait = iw <= ih;
    var expectedH = isPortrait ? Math.max(sw, sh) : Math.min(sw, sh);
    var gap = expectedH - ih;
    if (gap >= 0 && gap <= 100) {
      return expectedH;
    }
    return null;
  }

  /**
   * Collect deduplicated, chronologically sorted weight trend points within [endDate-(rangeDays-1), endDate].
   */
  function getWeightTrendPoints(bodyLogs, endDate, rangeDays) {
    var days = Math.max(1, Number(rangeDays) || 7);
    var startDate = addDays(endDate, -(days - 1));
    var byDate = {};
    var list = Array.isArray(bodyLogs) ? bodyLogs : [];

    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!b || !b.date || b.date < startDate || b.date > endDate) continue;
      if (typeof b.weightKg !== 'number' || !Number.isFinite(b.weightKg) || b.weightKg < 25 || b.weightKg > 250) continue;
      var prev = byDate[b.date];
      if (!prev || (b.updatedAt || '') > (prev.updatedAt || '')) {
        byDate[b.date] = b;
      }
    }

    var points = Object.keys(byDate).sort().map(function (dk) {
      return {
        date: dk,
        weightKg: byDate[dk].weightKg,
        bodyFatPct: typeof byDate[dk].bodyFatPct === 'number' ? byDate[dk].bodyFatPct : null
      };
    });

    var minKg = null;
    var maxKg = null;
    var deltaKg = null;
    if (points.length > 0) {
      minKg = points[0].weightKg;
      maxKg = points[0].weightKg;
      for (var j = 1; j < points.length; j++) {
        if (points[j].weightKg < minKg) minKg = points[j].weightKg;
        if (points[j].weightKg > maxKg) maxKg = points[j].weightKg;
      }
      if (points.length >= 2) {
        deltaKg = round1(points[points.length - 1].weightKg - points[0].weightKg);
      }
    }

    return {
      startDate: startDate,
      endDate: endDate,
      rangeDays: days,
      points: points,
      minKg: minKg,
      maxKg: maxKg,
      deltaKg: deltaKg
    };
  }

  /**
   * Epley estimated 1RM formula (returns 0 for non-positive weight/reps; weight itself for 1 rep).
   */
  function calculateEstimated1RM(weightKg, reps) {
    var w = Number(weightKg) || 0;
    var r = Number(reps) || 0;
    if (w <= 0 || r <= 0) return 0;
    return round1(r === 1 ? w : w * (1 + r / 30));
  }

  /**
   * Return distinct logged strength exercise names ordered by most recent usage then frequency.
   */
  function getLoggedStrengthExerciseNames(workoutLogs) {
    var map = {};
    var list = Array.isArray(workoutLogs) ? workoutLogs : [];
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (!w || w.type !== 'strength' || !w.name || !Array.isArray(w.sets) || w.sets.length === 0) continue;
      if (!map[w.name]) {
        map[w.name] = { name: w.name, count: 0, lastDate: w.date || '' };
      }
      map[w.name].count += 1;
      if ((w.date || '') > map[w.name].lastDate) {
        map[w.name].lastDate = w.date || '';
      }
    }
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      if (a.lastDate !== b.lastDate) return a.lastDate < b.lastDate ? 1 : -1;
      return b.count - a.count;
    });
  }

  /**
   * Build progressive overload time series for a specific strength exercise (grouped per day).
   * Estimated 1RM uses Epley formula: weight * (1 + reps / 30) for reps > 1.
   */
  function getExerciseProgressSeries(exerciseName, workoutLogs, limit) {
    var maxPts = limit || 24;
    if (!exerciseName || !Array.isArray(workoutLogs)) {
      return { exerciseName: exerciseName || '', points: [], prWeightKg: null, prEst1RM: null, prVolumeKg: null };
    }
    var byDate = {};
    for (var i = 0; i < workoutLogs.length; i++) {
      var w = workoutLogs[i];
      if (!w || w.type !== 'strength' || w.name !== exerciseName || !w.date || !Array.isArray(w.sets) || w.sets.length === 0) continue;
      if (!byDate[w.date]) {
        byDate[w.date] = { date: w.date, maxWeightKg: 0, est1RM: 0, volumeKg: 0, setsCount: 0 };
      }
      var bucket = byDate[w.date];
      bucket.volumeKg = round1(bucket.volumeKg + calculateStrengthVolume(w.sets, w.isUnilateral));
      bucket.setsCount += w.sets.length;
      for (var s = 0; s < w.sets.length; s++) {
        var wt = Number(w.sets[s].weightKg) || 0;
        var reps = Number(w.sets[s].reps) || 0;
        if (wt > bucket.maxWeightKg) bucket.maxWeightKg = round1(wt);
        var e1rm = calculateEstimated1RM(wt, reps);
        if (e1rm > bucket.est1RM) bucket.est1RM = e1rm;
      }
    }

    var dates = Object.keys(byDate).sort();
    var points = dates.slice(-maxPts).map(function (d) { return byDate[d]; });
    var prWeightKg = null;
    var prEst1RM = null;
    var prVolumeKg = null;
    for (var p = 0; p < points.length; p++) {
      if (prWeightKg === null || points[p].maxWeightKg > prWeightKg) prWeightKg = points[p].maxWeightKg;
      if (prEst1RM === null || points[p].est1RM > prEst1RM) prEst1RM = points[p].est1RM;
      if (prVolumeKg === null || points[p].volumeKg > prVolumeKg) prVolumeKg = points[p].volumeKg;
    }

    return {
      exerciseName: exerciseName,
      points: points,
      prWeightKg: prWeightKg,
      prEst1RM: prEst1RM,
      prVolumeKg: prVolumeKg
    };
  }

  /**
   * Evaluate whether the user should be reminded to export a local JSON backup.
   */
  function getBackupReminderStatus(state, todayStr, thresholdDays) {
    var threshold = thresholdDays || 7;
    var hasData = Boolean(
      state && (
        (state.dietLogs && state.dietLogs.length > 0) ||
        (state.workoutLogs && state.workoutLogs.length > 0) ||
        (state.bodyLogs && state.bodyLogs.length > 0) ||
        (state.sleepLogs && state.sleepLogs.length > 0)
      )
    );
    var lastDate = null;
    var raw = state && state.lastBackupAt;
    if (typeof raw === 'string' && raw) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        lastDate = raw;
      } else {
        var parsed = new Date(raw);
        if (!isNaN(parsed.getTime())) {
          lastDate = formatDateStr(parsed);
        }
      }
    }
    if (!hasData) {
      return { shouldRemind: false, daysSince: null, lastBackupDate: lastDate, hasData: false };
    }
    if (!lastDate) {
      return { shouldRemind: true, daysSince: null, lastBackupDate: null, hasData: true };
    }
    var daysSince = Math.max(0, diffDays(lastDate, todayStr));
    return {
      shouldRemind: daysSince >= threshold,
      daysSince: daysSince,
      lastBackupDate: lastDate,
      hasData: true
    };
  }

  return {
    GOAL_DEFAULTS: GOAL_DEFAULTS,
    ACTIVITY_LEVELS: ACTIVITY_LEVELS,
    parseDateStr: parseDateStr,
    formatDateStr: formatDateStr,
    addDays: addDays,
    diffDays: diffDays,
    getEffectiveProfile: getEffectiveProfile,
    getEffectiveWeight: getEffectiveWeight,
    calculateBMR: calculateBMR,
    calculateTDEE: calculateTDEE,
    validateMacroTargets: validateMacroTargets,
    calculateDailyTargets: calculateDailyTargets,
    speedKmhToPaceSec: speedKmhToPaceSec,
    paceSecToSpeedKmh: paceSecToSpeedKmh,
    formatPace: formatPace,
    calculateACSMMet: calculateACSMMet,
    calculateCardioNetKcal: calculateCardioNetKcal,
    calculateStrengthNetKcal: calculateStrengthNetKcal,
    computeDropSetWeight: computeDropSetWeight,
    calculateEstimated1RM: calculateEstimated1RM,
    calculateStrengthVolume: calculateStrengthVolume,
    getWorkoutNetKcal: getWorkoutNetKcal,
    getSleepIntervalRange: getSleepIntervalRange,
    hasSleepOverlap: hasSleepOverlap,
    validateProfileInputs: validateProfileInputs,
    calculateSleepDurationMin: calculateSleepDurationMin,
    calculateSleepRegularity: calculateSleepRegularity,
    getCycleRange: getCycleRange,
    buildStateIndex: buildStateIndex,
    summarizeDay: summarizeDay,
    summarizeCycle: summarizeCycle,
    validateBackupPayload: validateBackupPayload,
    mergeTableById: mergeTableById,
    computeStandaloneAppHeight: computeStandaloneAppHeight,
    suggestMealTypeByHour: suggestMealTypeByHour,
    scaleDietRecord: scaleDietRecord,
    getRecentFoodIds: getRecentFoodIds,
    getLastStrengthWorkout: getLastStrengthWorkout,
    resolveSleepDates: resolveSleepDates,
    estimateBodyFatRange: estimateBodyFatRange,
    getWeeklyCircumferenceStatus: getWeeklyCircumferenceStatus,
    getWeightTrendPoints: getWeightTrendPoints,
    getLoggedStrengthExerciseNames: getLoggedStrengthExerciseNames,
    getExerciseProgressSeries: getExerciseProgressSeries,
    getBackupReminderStatus: getBackupReminderStatus
  };
});
