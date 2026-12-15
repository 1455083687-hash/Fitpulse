/**
 * Sample 14-day dataset generator (reuses FitCatalog) for optional onboarding preview or demo reset.
 */
(function (root) {
  'use strict';

  function makeId(prefix, n) {
    return prefix + '-' + String(n).padStart(4, '0');
  }

  function createSampleState(todayStr) {
    var Calc = root.FitCalc;
    var Cat = root.FitCatalog;
    var anchor = todayStr || Calc.formatDateStr(new Date());
    var nowIso = new Date().toISOString();

    var dietLogs = [];
    var dietCompletions = [];
    var workoutLogs = [];
    var bodyLogs = [];
    var sleepLogs = [];
    var waterLogs = [];
    var seq = 1;

    function addMeal(date, mealType, foodId, grams) {
      var f = Cat.BUILTIN_FOODS.find(function (x) { return x.id === foodId; });
      if (!f) return;
      var ratio = grams / 100;
      dietLogs.push({
        id: makeId('diet', seq++),
        date: date,
        mealType: mealType,
        foodId: f.id,
        foodName: f.name,
        grams: grams,
        kcal: Math.round(f.kcalPer100g * ratio),
        proteinG: Math.round(f.proteinPer100g * ratio * 10) / 10,
        carbsG: Math.round(f.carbsPer100g * ratio * 10) / 10,
        fatG: Math.round(f.fatPer100g * ratio * 10) / 10,
        createdAt: date + 'T08:00:00.000Z',
        updatedAt: date + 'T08:00:00.000Z'
      });
    }

    // Generate 12 days ending at anchor (covers previous week + current week)
    var dates = [];
    for (var offset = -11; offset <= 0; offset++) {
      dates.push(Calc.addDays(anchor, offset));
    }

    var weightDeltas = [1.1, 0.9, 1.0, null, 0.7, 0.6, 0.5, 0.4, 0.3, null, 0.1, 0.0];
    var bfSeries = [19.6, 19.5, null, null, 19.4, null, 19.2, 19.1, null, null, 18.9, 18.8];
    var sleepPattern = [
      { bed: '23:25', wake: '06:55', q: 4, tags: ['深睡'] },
      { bed: '23:50', wake: '07:05', q: 3, tags: ['易醒'] },
      { bed: '00:15', wake: '07:10', q: 3, tags: ['熬夜'] },
      { bed: '23:30', wake: '07:00', q: 4, tags: ['深睡'] },
      { bed: '23:40', wake: '06:50', q: 4, tags: [] },
      { bed: '00:30', wake: '08:20', q: 5, tags: ['深睡'] },
      { bed: '23:55', wake: '07:45', q: 4, tags: [] },
      { bed: '23:20', wake: '06:55', q: 4, tags: ['深睡'] },
      { bed: '23:35', wake: '07:05', q: 4, tags: [] },
      { bed: '23:15', wake: '06:50', q: 5, tags: ['深睡'] },
      { bed: '23:40', wake: '07:00', q: 4, tags: ['多梦'] },
      { bed: '23:25', wake: '07:05', q: 4, tags: ['深睡'] }
    ];

    dates.forEach(function (d, idx) {
      if (idx === 5) {
        // One past day intentionally left incomplete to demonstrate missing-day exclusion
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: false, createdAt: d + 'T21:00:00.000Z', updatedAt: d + 'T21:00:00.000Z' });
      } else if (idx === dates.length - 1) {
        // Today: breakfast + lunch logged, not yet marked complete
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-milk-skim', 250);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        addMeal(d, 'lunch', 'food-rice-cooked', 180);
        addMeal(d, 'lunch', 'food-chicken-cooked', 180);
        addMeal(d, 'lunch', 'food-broccoli', 180);
        addMeal(d, 'snack', 'food-whey', 30);
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: false, createdAt: nowIso, updatedAt: nowIso });
      } else {
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-milk-skim', 250);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        addMeal(d, 'lunch', 'food-rice-cooked', idx % 2 === 0 ? 180 : 200);
        addMeal(d, 'lunch', idx % 2 === 0 ? 'food-chicken-cooked' : 'food-beef-lean-cooked', 170);
        addMeal(d, 'lunch', 'food-broccoli', 160);
        addMeal(d, 'dinner', 'food-sweet-potato', 180);
        addMeal(d, 'dinner', idx % 3 === 0 ? 'food-shrimp-cooked' : 'food-chicken-cooked', 160);
        addMeal(d, 'dinner', 'food-lettuce', 150);
        addMeal(d, 'snack', 'food-whey', 30);
        if (idx % 2 === 0) addMeal(d, 'snack', 'food-banana', 110);
        else addMeal(d, 'snack', 'food-almonds', 15);
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: true, createdAt: d + 'T21:30:00.000Z', updatedAt: d + 'T21:30:00.000Z' });
      }

      if (weightDeltas[idx] !== null) {
        var bRec = {
          id: makeId('body', idx + 1),
          date: d,
          weightKg: Math.round((75.3 + weightDeltas[idx]) * 10) / 10,
          createdAt: d + 'T07:30:00.000Z',
          updatedAt: d + 'T07:30:00.000Z'
        };
        if (bfSeries[idx] !== null) bRec.bodyFatPct = bfSeries[idx];
        if (idx === 0) { bRec.waistCm = 84.5; bRec.chestCm = 98.0; bRec.leftArmCm = 34.0; bRec.rightArmCm = 34.3; bRec.leftThighCm = 56.3; bRec.rightThighCm = 56.6; }
        if (idx === 6) { bRec.waistCm = 83.8; bRec.chestCm = 98.2; bRec.leftArmCm = 34.1; bRec.rightArmCm = 34.4; bRec.leftThighCm = 56.2; bRec.rightThighCm = 56.5; }
        if (idx === 10) { bRec.waistCm = 83.1; bRec.chestCm = 98.4; bRec.leftArmCm = 34.3; bRec.rightArmCm = 34.6; bRec.leftThighCm = 56.4; bRec.rightThighCm = 56.6; }
        bodyLogs.push(bRec);
      }

      var sp = sleepPattern[idx];
      sleepLogs.push({
        id: makeId('sleep', idx + 1),
        date: d,
        bedTime: sp.bed,
        wakeTime: sp.wake,
        isMain: true,
        quality: sp.q,
        tags: sp.tags,
        createdAt: d + 'T07:30:00.000Z',
        updatedAt: d + 'T07:30:00.000Z'
      });

      waterLogs.push({
        id: 'water-' + d,
        date: d,
        ml: idx === dates.length - 1 ? 1500 : (idx % 3 === 0 ? 2000 : 2500),
        createdAt: d + 'T18:00:00.000Z',
        updatedAt: d + 'T18:00:00.000Z'
      });
    });

    // Workouts with ACSM speed & incline for cardio
    workoutLogs.push(
      {
        id: 'wo-0001', date: dates[0], type: 'strength', name: '杠铃平板卧推', muscleGroup: '胸',
        isUnilateral: false, durationMin: 35,
        sets: [{ weightKg: 60, reps: 10 }, { weightKg: 65, reps: 8 }, { weightKg: 65, reps: 8 }, { weightKg: 60, reps: 10 }],
        createdAt: dates[0] + 'T18:30:00.000Z', updatedAt: dates[0] + 'T18:30:00.000Z'
      },
      {
        id: 'wo-0002', date: dates[1], type: 'cardio', name: '爬坡快走 / 健走',
        acsmMode: 'walk', speedKmh: 4.8, inclinePct: 10, durationMin: 35,
        met: Calc.calculateACSMMet(4.8, 10, 'walk'),
        createdAt: dates[1] + 'T19:00:00.000Z', updatedAt: dates[1] + 'T19:00:00.000Z'
      },
      {
        id: 'wo-0003', date: dates[3], type: 'strength', name: '杠铃深蹲', muscleGroup: '腿',
        isUnilateral: false, durationMin: 40,
        sets: [{ weightKg: 80, reps: 8 }, { weightKg: 85, reps: 8 }, { weightKg: 85, reps: 8 }, { weightKg: 80, reps: 8 }],
        createdAt: dates[3] + 'T18:40:00.000Z', updatedAt: dates[3] + 'T18:40:00.000Z'
      },
      {
        id: 'wo-0004', date: dates[5], type: 'strength', name: '单臂哑铃划船', muscleGroup: '背',
        isUnilateral: true, durationMin: 30,
        sets: [{ weightKg: 22.5, reps: 10 }, { weightKg: 25, reps: 10 }, { weightKg: 25, reps: 10 }],
        createdAt: dates[5] + 'T16:30:00.000Z', updatedAt: dates[5] + 'T16:30:00.000Z'
      },
      {
        id: 'wo-0005', date: dates[7], type: 'strength', name: '杠铃平板卧推', muscleGroup: '胸',
        isUnilateral: false, durationMin: 38,
        sets: [{ weightKg: 62.5, reps: 10 }, { weightKg: 67.5, reps: 8 }, { weightKg: 67.5, reps: 8 }, { weightKg: 62.5, reps: 10 }],
        createdAt: dates[7] + 'T18:30:00.000Z', updatedAt: dates[7] + 'T18:30:00.000Z'
      },
      {
        id: 'wo-0006', date: dates[9], type: 'strength', name: '杠铃深蹲', muscleGroup: '腿',
        isUnilateral: false, durationMin: 42,
        sets: [{ weightKg: 82.5, reps: 8 }, { weightKg: 87.5, reps: 8 }, { weightKg: 87.5, reps: 8 }, { weightKg: 82.5, reps: 8 }],
        createdAt: dates[9] + 'T18:45:00.000Z', updatedAt: dates[9] + 'T18:45:00.000Z'
      },
      {
        id: 'wo-0007', date: dates[11], type: 'strength', name: '单臂哑铃划船', muscleGroup: '背',
        isUnilateral: true, durationMin: 30,
        sets: [{ weightKg: 25, reps: 10 }, { weightKg: 27.5, reps: 10 }, { weightKg: 27.5, reps: 10 }],
        createdAt: nowIso, updatedAt: nowIso
      },
      {
        id: 'wo-0008', date: dates[11], type: 'cardio', name: '跑步 / 跑步机',
        acsmMode: 'run', speedKmh: 9.0, inclinePct: 1, durationMin: 25,
        met: Calc.calculateACSMMet(9.0, 1, 'run'),
        createdAt: nowIso, updatedAt: nowIso
      }
    );

    return {
      schemaVersion: 1,
      cycleSettings: {
        mode: 'natural_week',
        customStartDate: dates[0]
      },
      profileSnapshots: [
        {
          id: 'prof-0001',
          effectiveDate: dates[0],
          gender: 'male',
          age: 26,
          heightCm: 176,
          initialWeightKg: 76.4,
          targetWeightKg: 70.0,
          activityFactor: 1.3,
          goalMode: 'fat_loss',
          customKcalDelta: null,
          customProteinG: null,
          customFatG: null,
          createdAt: dates[0] + 'T08:00:00.000Z',
          updatedAt: dates[0] + 'T08:00:00.000Z'
        }
      ],
      customFoods: [],
      presetCombos: [],
      customExercises: [],
      dietLogs: dietLogs,
      dietCompletions: dietCompletions,
      workoutLogs: workoutLogs,
      bodyLogs: bodyLogs,
      sleepLogs: sleepLogs,
      waterLogs: waterLogs
    };
  }

  root.FitMockData = {
    createSampleState: createSampleState,
    // Keep backward-compatible helper for tests
    createInitialDemoState: function () {
      return createSampleState('2026-12-04');
    }
  };
})(typeof self !== 'undefined' ? self : this);
