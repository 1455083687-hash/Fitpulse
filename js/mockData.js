/**
 * Built-in food/exercise libraries and 14-day realistic mock dataset for Demo preview.
 */
(function (root) {
  'use strict';

  var DEMO_TODAY = '2026-12-04'; // Friday (Day 5/7 of current natural week)

  function makeId(prefix, n) {
    return prefix + '-' + String(n).padStart(4, '0');
  }

  var BUILTIN_FOODS = [
    { id: 'food-rice-cooked', name: '白米饭（熟）', category: '主食', kcalPer100g: 116, proteinPer100g: 2.6, carbsPer100g: 25.9, fatPer100g: 0.3, unitName: '小碗', unitGrams: 150 },
    { id: 'food-oats-raw', name: '即食燕麦片（干）', category: '主食', kcalPer100g: 377, proteinPer100g: 13.5, carbsPer100g: 66.2, fatPer100g: 6.7, unitName: '勺', unitGrams: 40 },
    { id: 'food-sweet-potato', name: '蒸红薯（熟）', category: '主食', kcalPer100g: 90, proteinPer100g: 1.6, carbsPer100g: 20.7, fatPer100g: 0.2, unitName: '中等个', unitGrams: 180 },
    { id: 'food-wholewheat-bread', name: '全麦吐司（熟）', category: '主食', kcalPer100g: 246, proteinPer100g: 9.5, carbsPer100g: 44.0, fatPer100g: 3.4, unitName: '片', unitGrams: 40 },
    { id: 'food-corn', name: '水煮甜玉米（熟）', category: '主食', kcalPer100g: 106, proteinPer100g: 3.3, carbsPer100g: 21.0, fatPer100g: 1.2, unitName: '根', unitGrams: 200 },
    { id: 'food-chicken-raw', name: '鸡胸肉（生）', category: '肉蛋奶', kcalPer100g: 118, proteinPer100g: 24.6, carbsPer100g: 0.6, fatPer100g: 1.9, unitName: '块', unitGrams: 150 },
    { id: 'food-chicken-cooked', name: '水煮/煎鸡胸肉（熟）', category: '肉蛋奶', kcalPer100g: 165, proteinPer100g: 31.0, carbsPer100g: 0.0, fatPer100g: 3.6, unitName: '块', unitGrams: 150 },
    { id: 'food-beef-lean-cooked', name: '瘦牛腱/牛排（熟）', category: '肉蛋奶', kcalPer100g: 188, proteinPer100g: 29.0, carbsPer100g: 0.0, fatPer100g: 7.5, unitName: '份', unitGrams: 150 },
    { id: 'food-egg-boiled', name: '水煮鸡蛋（熟）', category: '肉蛋奶', kcalPer100g: 144, proteinPer100g: 12.6, carbsPer100g: 1.1, fatPer100g: 9.5, unitName: '个', unitGrams: 50 },
    { id: 'food-shrimp-cooked', name: '白灼虾仁（熟）', category: '肉蛋奶', kcalPer100g: 99, proteinPer100g: 21.0, carbsPer100g: 0.2, fatPer100g: 1.1, unitName: '份', unitGrams: 120 },
    { id: 'food-salmon-raw', name: '三文鱼（生）', category: '肉蛋奶', kcalPer100g: 208, proteinPer100g: 20.4, carbsPer100g: 0.0, fatPer100g: 13.4, unitName: '块', unitGrams: 120 },
    { id: 'food-milk-skim', name: '脱脂纯牛奶', category: '肉蛋奶', kcalPer100g: 35, proteinPer100g: 3.4, carbsPer100g: 5.0, fatPer100g: 0.2, unitName: '盒', unitGrams: 250 },
    { id: 'food-milk-whole', name: '全脂纯牛奶', category: '肉蛋奶', kcalPer100g: 62, proteinPer100g: 3.2, carbsPer100g: 4.8, fatPer100g: 3.5, unitName: '盒', unitGrams: 250 },
    { id: 'food-whey', name: '乳清蛋白粉（干）', category: '补剂', kcalPer100g: 390, proteinPer100g: 78.0, carbsPer100g: 8.0, fatPer100g: 5.0, unitName: '勺', unitGrams: 30 },
    { id: 'food-broccoli', name: '水煮西兰花（熟）', category: '蔬果', kcalPer100g: 35, proteinPer100g: 2.4, carbsPer100g: 7.2, fatPer100g: 0.4, unitName: '份', unitGrams: 150 },
    { id: 'food-lettuce', name: '清炒生菜/青菜（熟）', category: '蔬果', kcalPer100g: 42, proteinPer100g: 1.5, carbsPer100g: 3.2, fatPer100g: 2.6, unitName: '份', unitGrams: 150 },
    { id: 'food-banana', name: '香蕉（去皮生）', category: '蔬果', kcalPer100g: 89, proteinPer100g: 1.1, carbsPer100g: 22.8, fatPer100g: 0.3, unitName: '根', unitGrams: 110 },
    { id: 'food-apple', name: '苹果（生）', category: '蔬果', kcalPer100g: 52, proteinPer100g: 0.3, carbsPer100g: 13.8, fatPer100g: 0.2, unitName: '个', unitGrams: 180 },
    { id: 'food-almonds', name: '原味巴旦木/杏仁', category: '坚果油脂', kcalPer100g: 579, proteinPer100g: 21.2, carbsPer100g: 21.6, fatPer100g: 49.9, unitName: '小把', unitGrams: 20 },
    { id: 'food-olive-oil', name: '橄榄油/烹调用油', category: '坚果油脂', kcalPer100g: 884, proteinPer100g: 0.0, carbsPer100g: 0.0, fatPer100g: 100.0, unitName: '汤匙', unitGrams: 10 },
    { id: 'food-tofu', name: '北豆腐（生）', category: '豆制品', kcalPer100g: 98, proteinPer100g: 12.2, carbsPer100g: 2.0, fatPer100g: 4.8, unitName: '块', unitGrams: 150 }
  ];

  var PRESET_COMBOS = [
    {
      id: 'combo-breakfast-oats',
      name: '经典高蛋白燕麦早餐',
      mealType: 'breakfast',
      items: [
        { foodId: 'food-oats-raw', grams: 50 },
        { foodId: 'food-milk-skim', grams: 250 },
        { foodId: 'food-egg-boiled', grams: 100 }
      ]
    },
    {
      id: 'combo-lunch-chicken',
      name: '减脂鸡胸标准午餐',
      mealType: 'lunch',
      items: [
        { foodId: 'food-rice-cooked', grams: 180 },
        { foodId: 'food-chicken-cooked', grams: 160 },
        { foodId: 'food-broccoli', grams: 180 }
      ]
    },
    {
      id: 'combo-post-workout',
      name: '练后蛋白粉 + 香蕉',
      mealType: 'snack',
      items: [
        { foodId: 'food-whey', grams: 30 },
        { foodId: 'food-banana', grams: 110 }
      ]
    }
  ];

  var BUILTIN_STRENGTH = [
    { id: 'ex-bench', name: '杠铃平板卧推', muscleGroup: '胸', isUnilateral: false, isBodyweight: false },
    { id: 'ex-incline-db', name: '上斜哑铃卧推', muscleGroup: '胸', isUnilateral: true, isBodyweight: false },
    { id: 'ex-squat', name: '杠铃深蹲', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-rdl', name: '罗马尼亚硬拉', muscleGroup: '腿', isUnilateral: false, isBodyweight: false },
    { id: 'ex-lat-pulldown', name: '高位下拉', muscleGroup: '背', isUnilateral: false, isBodyweight: false },
    { id: 'ex-db-row', name: '单臂哑铃划船', muscleGroup: '背', isUnilateral: true, isBodyweight: false },
    { id: 'ex-pullup', name: '引体向上（徒手）', muscleGroup: '背', isUnilateral: false, isBodyweight: true },
    { id: 'ex-ohp', name: '哑铃坐姿推举', muscleGroup: '肩', isUnilateral: true, isBodyweight: false },
    { id: 'ex-lat-raise', name: '哑铃侧平举', muscleGroup: '肩', isUnilateral: true, isBodyweight: false },
    { id: 'ex-bicep-curl', name: '杠铃二头弯举', muscleGroup: '手臂', isUnilateral: false, isBodyweight: false },
    { id: 'ex-pushup', name: '俯卧撑（徒手）', muscleGroup: '胸', isUnilateral: false, isBodyweight: true }
  ];

  var BUILTIN_CARDIO = [
    { id: 'cardio-run', name: '慢跑 / 跑步机', mets: { low: 6.0, medium: 8.3, high: 10.5 } },
    { id: 'cardio-walk', name: '爬坡快走', mets: { low: 3.8, medium: 5.0, high: 6.5 } },
    { id: 'cardio-bike', name: '动感单车 / 骑行', mets: { low: 4.5, medium: 6.8, high: 9.0 } },
    { id: 'cardio-jump', name: '跳绳', mets: { low: 8.0, medium: 10.0, high: 12.0 } },
    { id: 'cardio-swim', name: '游泳', mets: { low: 5.8, medium: 7.5, high: 9.8 } },
    { id: 'cardio-elliptical', name: '椭圆机', mets: { low: 4.5, medium: 5.8, high: 7.5 } }
  ];

  function foodSnapshot(foodId, grams) {
    var f = BUILTIN_FOODS.find(function (x) { return x.id === foodId; });
    var ratio = grams / 100;
    return {
      foodId: f.id,
      foodName: f.name,
      grams: grams,
      kcal: Math.round(f.kcalPer100g * ratio),
      proteinG: Math.round(f.proteinPer100g * ratio * 10) / 10,
      carbsG: Math.round(f.carbsPer100g * ratio * 10) / 10,
      fatG: Math.round(f.fatPer100g * ratio * 10) / 10
    };
  }

  function createInitialDemoState() {
    var nowIso = '2026-12-04T08:30:00.000Z';
    var dietLogs = [];
    var dietCompletions = [];
    var workoutLogs = [];
    var bodyLogs = [];
    var sleepLogs = [];
    var seq = 1;

    function addMeal(date, mealType, foodId, grams) {
      var snap = foodSnapshot(foodId, grams);
      dietLogs.push({
        id: makeId('diet', seq++),
        date: date,
        mealType: mealType,
        foodId: snap.foodId,
        foodName: snap.foodName,
        grams: snap.grams,
        kcal: snap.kcal,
        proteinG: snap.proteinG,
        carbsG: snap.carbsG,
        fatG: snap.fatG,
        createdAt: date + 'T08:00:00.000Z',
        updatedAt: date + 'T08:00:00.000Z'
      });
    }

    // 12 days of history: Last Week (2026-11-23 ~ 2026-11-29) + Current Week (2026-11-30 ~ 2026-12-04)
    var pastDates = [
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29',
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'
    ];

    // Weight trend (gradual fat loss from 76.4 -> 75.3, with 2 skipped days to showcase missing-value logic)
    var weightSeries = {
      '2026-11-23': { weightKg: 76.4, bodyFatPct: 19.6, waistCm: 84.5, chestCm: 98.0, armCm: 34.2, thighCm: 56.5 },
      '2026-11-24': { weightKg: 76.2, bodyFatPct: 19.5 },
      '2026-11-25': { weightKg: 76.3 },
      '2026-11-27': { weightKg: 76.0, bodyFatPct: 19.4 },
      '2026-11-28': { weightKg: 75.9 },
      '2026-11-29': { weightKg: 75.8, bodyFatPct: 19.2, waistCm: 83.8, chestCm: 98.2, armCm: 34.3, thighCm: 56.4 },
      '2026-11-30': { weightKg: 75.7, bodyFatPct: 19.1 },
      '2026-12-01': { weightKg: 75.6 },
      '2026-12-03': { weightKg: 75.4, bodyFatPct: 18.9, waistCm: 83.1, chestCm: 98.4, armCm: 34.5, thighCm: 56.5 },
      '2026-12-04': { weightKg: 75.3, bodyFatPct: 18.8 }
    };

    var sleepSeries = {
      '2026-11-23': { bed: '23:25', wake: '06:55', quality: 4, tags: ['深睡'] },
      '2026-11-24': { bed: '23:50', wake: '07:05', quality: 3, tags: ['易醒'] },
      '2026-11-25': { bed: '00:15', wake: '07:10', quality: 3, tags: ['熬夜'] },
      '2026-11-26': { bed: '23:30', wake: '07:00', quality: 4, tags: ['深睡'] },
      '2026-11-27': { bed: '23:40', wake: '06:50', quality: 4, tags: [] },
      '2026-11-28': { bed: '00:30', wake: '08:20', quality: 5, tags: ['深睡'] },
      '2026-11-29': { bed: '23:55', wake: '07:45', quality: 4, tags: [] },
      '2026-11-30': { bed: '23:20', wake: '06:55', quality: 4, tags: ['深睡'] },
      '2026-12-01': { bed: '23:35', wake: '07:05', quality: 4, tags: [] },
      '2026-12-02': { bed: '23:15', wake: '06:50', quality: 5, tags: ['深睡'] },
      '2026-12-03': { bed: '23:40', wake: '07:00', quality: 4, tags: ['多梦'] },
      '2026-12-04': { bed: '23:25', wake: '07:05', quality: 4, tags: ['深睡'] }
    };

    pastDates.forEach(function (d, idx) {
      // Diet logs
      if (d === '2026-11-28') {
        // Intentionally only breakfast logged & NOT marked complete (demonstrates uncompleted tentative day!)
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: false, createdAt: d + 'T21:00:00.000Z', updatedAt: d + 'T21:00:00.000Z' });
      } else if (d === DEMO_TODAY) {
        // Today: breakfast + lunch logged, not yet marked complete (user can toggle it!)
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-milk-skim', 250);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        addMeal(d, 'lunch', 'food-rice-cooked', 180);
        addMeal(d, 'lunch', 'food-chicken-cooked', 180);
        addMeal(d, 'lunch', 'food-broccoli', 180);
        addMeal(d, 'snack', 'food-whey', 30);
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: false, createdAt: nowIso, updatedAt: nowIso });
      } else {
        // Complete realistic day (~1850-2050 kcal, ~145-160g protein)
        addMeal(d, 'breakfast', 'food-oats-raw', 50);
        addMeal(d, 'breakfast', 'food-milk-skim', 250);
        addMeal(d, 'breakfast', 'food-egg-boiled', 100);
        addMeal(d, 'lunch', 'food-rice-cooked', idx % 2 === 0 ? 180 : 200);
        addMeal(d, 'lunch', idx % 2 === 0 ? 'food-chicken-cooked' : 'food-beef-lean-cooked', 170);
        addMeal(d, 'lunch', 'food-broccoli', 160);
        addMeal(d, 'dinner', 'food-sweet-potato', 180);
        addMeal(d, 'dinner', idx % 3 === 0 ? 'food-shrimp-cooked' : 'food-chicken-cooked', 160);
        addMeal(d, 'dinner', 'food-lettuce', 150);
        if (idx % 2 === 0) {
          addMeal(d, 'snack', 'food-whey', 30);
          addMeal(d, 'snack', 'food-banana', 110);
        } else {
          addMeal(d, 'snack', 'food-almonds', 15);
          addMeal(d, 'snack', 'food-whey', 30);
        }
        dietCompletions.push({ id: makeId('dcomp', idx + 1), date: d, isComplete: true, createdAt: d + 'T21:30:00.000Z', updatedAt: d + 'T21:30:00.000Z' });
      }

      // Body logs
      if (weightSeries[d]) {
        var b = weightSeries[d];
        bodyLogs.push({
          id: makeId('body', idx + 1),
          date: d,
          weightKg: b.weightKg,
          bodyFatPct: b.bodyFatPct,
          waistCm: b.waistCm,
          chestCm: b.chestCm,
          armCm: b.armCm,
          thighCm: b.thighCm,
          createdAt: d + 'T07:30:00.000Z',
          updatedAt: d + 'T07:30:00.000Z'
        });
      }

      // Sleep logs
      if (sleepSeries[d]) {
        var s = sleepSeries[d];
        sleepLogs.push({
          id: makeId('sleep', idx + 1),
          date: d,
          bedTime: s.bed,
          wakeTime: s.wake,
          isMain: true,
          quality: s.quality,
          tags: s.tags,
          createdAt: d + 'T07:30:00.000Z',
          updatedAt: d + 'T07:30:00.000Z'
        });
      }
    });

    // Workouts across last week (4 days) and this week (3 days so far, including today)
    workoutLogs.push(
      // Last week
      {
        id: 'wo-0001', date: '2026-11-23', type: 'strength', name: '杠铃平板卧推', muscleGroup: '胸',
        isUnilateral: false, durationMin: 35,
        sets: [{ weightKg: 60, reps: 10 }, { weightKg: 65, reps: 8 }, { weightKg: 65, reps: 8 }, { weightKg: 60, reps: 10 }],
        createdAt: '2026-11-23T18:30:00.000Z', updatedAt: '2026-11-23T18:30:00.000Z'
      },
      {
        id: 'wo-0002', date: '2026-11-24', type: 'cardio', name: '爬坡快走', intensity: 'medium', met: 5.0, durationMin: 35,
        createdAt: '2026-11-24T19:00:00.000Z', updatedAt: '2026-11-24T19:00:00.000Z'
      },
      {
        id: 'wo-0003', date: '2026-11-26', type: 'strength', name: '杠铃深蹲', muscleGroup: '腿',
        isUnilateral: false, durationMin: 40,
        sets: [{ weightKg: 80, reps: 8 }, { weightKg: 85, reps: 8 }, { weightKg: 85, reps: 8 }, { weightKg: 80, reps: 8 }],
        createdAt: '2026-11-26T18:40:00.000Z', updatedAt: '2026-11-26T18:40:00.000Z'
      },
      {
        id: 'wo-0004', date: '2026-11-28', type: 'strength', name: '单臂哑铃划船', muscleGroup: '背',
        isUnilateral: true, durationMin: 30,
        sets: [{ weightKg: 22.5, reps: 10 }, { weightKg: 25, reps: 10 }, { weightKg: 25, reps: 10 }],
        createdAt: '2026-11-28T16:30:00.000Z', updatedAt: '2026-11-28T16:30:00.000Z'
      },
      // This week
      {
        id: 'wo-0005', date: '2026-11-30', type: 'strength', name: '杠铃平板卧推', muscleGroup: '胸',
        isUnilateral: false, durationMin: 38,
        sets: [{ weightKg: 62.5, reps: 10 }, { weightKg: 67.5, reps: 8 }, { weightKg: 67.5, reps: 8 }, { weightKg: 62.5, reps: 10 }],
        createdAt: '2026-11-30T18:30:00.000Z', updatedAt: '2026-11-30T18:30:00.000Z'
      },
      {
        id: 'wo-0006', date: '2026-12-02', type: 'strength', name: '杠铃深蹲', muscleGroup: '腿',
        isUnilateral: false, durationMin: 42,
        sets: [{ weightKg: 82.5, reps: 8 }, { weightKg: 87.5, reps: 8 }, { weightKg: 87.5, reps: 8 }, { weightKg: 82.5, reps: 8 }],
        createdAt: '2026-12-02T18:45:00.000Z', updatedAt: '2026-12-02T18:45:00.000Z'
      },
      {
        id: 'wo-0007', date: DEMO_TODAY, type: 'strength', name: '单臂哑铃划船', muscleGroup: '背',
        isUnilateral: true, durationMin: 30,
        sets: [{ weightKg: 25, reps: 10 }, { weightKg: 27.5, reps: 10 }, { weightKg: 27.5, reps: 10 }],
        createdAt: nowIso, updatedAt: nowIso
      },
      {
        id: 'wo-0008', date: DEMO_TODAY, type: 'cardio', name: '慢跑 / 跑步机', intensity: 'medium', met: 8.3, durationMin: 25,
        createdAt: nowIso, updatedAt: nowIso
      }
    );

    return {
      schemaVersion: 1,
      todayDate: DEMO_TODAY,
      cycleSettings: {
        mode: 'natural_week',
        customStartDate: '2026-11-23'
      },
      profileSnapshots: [
        {
          id: 'prof-0001',
          effectiveDate: '2026-11-23',
          gender: 'male',
          age: 26,
          heightCm: 176,
          initialWeightKg: 76.4,
          activityFactor: 1.3,
          goalMode: 'fat_loss',
          customKcalDelta: null,
          customProteinG: null,
          customFatG: null,
          createdAt: '2026-11-23T08:00:00.000Z',
          updatedAt: '2026-11-23T08:00:00.000Z'
        }
      ],
      customFoods: [],
      dietLogs: dietLogs,
      dietCompletions: dietCompletions,
      workoutLogs: workoutLogs,
      bodyLogs: bodyLogs,
      sleepLogs: sleepLogs
    };
  }

  root.FitMockData = {
    DEMO_TODAY: DEMO_TODAY,
    BUILTIN_FOODS: BUILTIN_FOODS,
    PRESET_COMBOS: PRESET_COMBOS,
    BUILTIN_STRENGTH: BUILTIN_STRENGTH,
    BUILTIN_CARDIO: BUILTIN_CARDIO,
    createInitialDemoState: createInitialDemoState
  };
})(typeof self !== 'undefined' ? self : this);
