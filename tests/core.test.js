/**
 * Unit tests for FitPulse V1 core calculation engine (js/calc.js)
 * Can run in any browser via tests/core.test.html (and also in Node if available).
 */
(function (root) {
  'use strict';

  var Calc = root.FitCalc || (typeof require === 'function' ? require('../js/calc.js') : null);
  var Charts = root.FitCharts || (typeof require === 'function' ? require('../js/charts.js') : null);
  var Timer = root.FitTimer || (typeof require === 'function' ? require('../js/timer.js') : null);
  var Insights = root.FitInsights || (typeof require === 'function' ? require('../js/insights.js') : null);
  var Mock = root.FitMockData || null;

  var results = [];

  function assertEqual(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || 'Assertion failed') + ' | expected: ' + JSON.stringify(expected) + ', got: ' + JSON.stringify(actual));
    }
  }

  function test(name, fn) {
    try {
      fn();
      results.push({ name: name, pass: true });
    } catch (err) {
      results.push({ name: name, pass: false, error: err.message || String(err) });
    }
  }

  // 1. BMR (Mifflin-St Jeor)
  test('calculateBMR computes male and female formulas accurately', function () {
    assertEqual(Calc.calculateBMR({ gender: 'male', age: 26, heightCm: 176 }, 75), 1725, 'male BMR');
    assertEqual(Calc.calculateBMR({ gender: 'female', age: 28, heightCm: 165 }, 58), 1310, 'female BMR');
  });

  // 2. TDEE & Daily Targets
  test('calculateDailyTargets applies fat_loss, muscle_gain, and maintain defaults', function () {
    var base = { gender: 'male', age: 26, heightCm: 176, activityFactor: 1.3, goalMode: 'fat_loss' };
    var fatLoss = Calc.calculateDailyTargets(base, 75, 200);
    // BMR=1725, TDEE=round(1725*1.3 + 200)=2443, target=2043, protein=150, fat=60, carbs=round((2043-600-540)/4)=226
    assertEqual(fatLoss.bmr, 1725);
    assertEqual(fatLoss.tdee, 2443);
    assertEqual(fatLoss.targetKcal, 2043);
    assertEqual(fatLoss.proteinG, 150);
    assertEqual(fatLoss.fatG, 60);
    assertEqual(fatLoss.carbsG, 226);

    var gain = Calc.calculateDailyTargets(Object.assign({}, base, { goalMode: 'muscle_gain' }), 75, 0);
    assertEqual(gain.tdee, 2243);
    assertEqual(gain.targetKcal, 2493);
    assertEqual(gain.proteinG, 135);
    assertEqual(gain.fatG, 68);
  });

  // 3. Macro Target Consistency Validation
  test('validateMacroTargets blocks impossible protein + fat > targetKcal', function () {
    var bad = Calc.validateMacroTargets(1500, 200, 100); // 800 + 900 = 1700 > 1500
    assertEqual(bad.valid, false);
    assertEqual(bad.excessKcal, 200);

    var good = Calc.validateMacroTargets(2000, 150, 60); // 600 + 540 = 1140 <= 2000
    assertEqual(good.valid, true);
    assertEqual(good.carbsG, 215);
  });

  // 4. Net Exercise MET & Manual Override
  test('net exercise calories subtract 1 MET resting baseline and respect manual override', function () {
    // Cardio: MET 7 -> net 6 * 75 * (30/60) = 225
    assertEqual(Calc.calculateCardioNetKcal(7.0, 75, 30), 225);
    // Strength with duration: 2.5 * 75 * (40/60) = 125
    assertEqual(Calc.calculateStrengthNetKcal(75, 40, 10), 125);
    // Strength without duration: 12 sets * 2.5 min = 30 min -> 2.5 * 75 * 0.5 = 94
    assertEqual(Calc.calculateStrengthNetKcal(75, 0, 12), 94);
    // Manual override wins
    assertEqual(Calc.getWorkoutNetKcal({ type: 'cardio', met: 8, durationMin: 30, manualNetKcal: 180 }, 75), 180);
  });

  // 5. Strength Volume (Bilateral, Unilateral, Bodyweight)
  test('calculateStrengthVolume handles bilateral, unilateral x2, and bodyweight', function () {
    var sets = [{ weightKg: 25, reps: 10 }, { weightKg: 25, reps: 10 }];
    assertEqual(Calc.calculateStrengthVolume(sets, false), 500);
    assertEqual(Calc.calculateStrengthVolume(sets, true), 1000);
    assertEqual(Calc.calculateStrengthVolume([{ weightKg: 0, reps: 12 }], false), 0);
  });

  // 6. Sleep Cross-Midnight & Regularity MAD
  test('sleep duration handles cross-midnight and regularity MAD classifies correctly', function () {
    assertEqual(Calc.calculateSleepDurationMin('23:30', '07:00'), 450);
    assertEqual(Calc.calculateSleepDurationMin('00:30', '07:30'), 420);
    assertEqual(Calc.calculateSleepDurationMin('23:30', '23:30'), null, 'identical bed/wake must be rejected');
    assertEqual(Calc.calculateSleepDurationMin('invalid', '07:00'), null);

    var reg = Calc.calculateSleepRegularity(['23:20', '23:40', '23:30', '23:50']);
    assertEqual(reg.status, 'regular');
    var irreg = Calc.calculateSleepRegularity(['22:00', '02:00', '23:00', '03:00']);
    assertEqual(irreg.status, 'irregular');
    var insuff = Calc.calculateSleepRegularity(['23:30']);
    assertEqual(insuff.status, 'insufficient');
  });

  // 7. 7-Day Cycle Range
  test('getCycleRange computes natural week (Mon-Sun) and custom 7-day cycle', function () {
    var nat = Calc.getCycleRange('2026-12-04', 'natural_week'); // Friday
    assertEqual(nat.startDate, '2026-11-30');
    assertEqual(nat.endDate, '2026-12-06');

    var cust = Calc.getCycleRange('2026-12-04', 'custom_7d', '2026-11-25');
    assertEqual(cust.startDate, '2026-12-02');
    assertEqual(cust.endDate, '2026-12-08');
  });

  // 8. 7-Day Cycle Summary Missing Values & Diet Completion
  test('summarizeCycle excludes uncompleted diet days and uses actual logged denominators', function () {
    if (!Mock) return;
    var state = Mock.createInitialDemoState();
    // Last week: 2026-11-23 ~ 2026-11-29 (2026-11-28 has breakfast but isComplete=false; 2026-11-26 has no weight)
    var prev = Calc.summarizeCycle('2026-11-23', '2026-11-29', '2026-12-04', state);
    assertEqual(prev.isInProgress, false);
    assertEqual(prev.dietCompleteCount, 6, '6 completed diet days');
    assertEqual(prev.dietIncompleteCount, 1, '1 incomplete diet day excluded');
    assertEqual(prev.weightLoggedDays, 6, '6 logged weight days');
    assertEqual(prev.latestCircumferences.waistCm, 83.8, 'latest waist');

    // Current week: 2026-11-30 ~ 2026-12-06 (today is Fri 12-04 => day 5/7, today diet not marked complete)
    var cur = Calc.summarizeCycle('2026-11-30', '2026-12-06', '2026-12-04', state);
    assertEqual(cur.isInProgress, true);
    assertEqual(cur.elapsedDays, 5);
    assertEqual(cur.dietCompleteCount, 4);
    assertEqual(cur.dietIncompleteCount, 1);
  });

  // 9. Backup Validation & Merge By ID
  test('validateBackupPayload and mergeTableById enforce schemaVersion and updatedAt precedence', function () {
    assertEqual(Calc.validateBackupPayload({ schemaVersion: 2 }, 1).valid, false);
    assertEqual(Calc.validateBackupPayload({
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1' }], // missing updatedAt
      dietLogs: [], dietCompletions: [], workoutLogs: [], bodyLogs: [], sleepLogs: []
    }, 1).valid, false);

    var merged = Calc.mergeTableById(
      [{ id: 'a', val: 1, updatedAt: '2026-12-01T10:00:00Z' }],
      [
        { id: 'a', val: 2, updatedAt: '2026-12-02T10:00:00Z' },
        { id: 'b', val: 3, updatedAt: '2026-12-01T10:00:00Z' }
      ]
    );
    assertEqual(merged.length, 2);
    var recA = merged.find(function (x) { return x.id === 'a'; });
    assertEqual(recA.val, 2, 'newer updatedAt wins');
  });

  // 10. Blank diet day marked complete must NOT enter formal cycle stats
  test('summarizeDay ignores isComplete when day has zero diet logs', function () {
    if (!Mock) return;
    var state = Mock.createInitialDemoState();
    state.dietCompletions.push({
      id: 'dcomp-blank',
      date: '2026-12-05',
      isComplete: true,
      createdAt: '2026-12-05T20:00:00Z',
      updatedAt: '2026-12-05T20:00:00Z'
    });
    var day = Calc.summarizeDay('2026-12-05', state);
    assertEqual(day.hasDietLogs, false);
    assertEqual(day.isDietComplete, false, 'blank day cannot be complete');
  });

  // 11. Strict backup validation rejects XSS IDs, negative macros, and bad sleep
  test('validateBackupPayload rejects unsafe IDs, negative nutrition, and 0-min sleep', function () {
    var base = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [],
      dietCompletions: [],
      workoutLogs: [],
      bodyLogs: [],
      sleepLogs: []
    };
    assertEqual(Calc.validateBackupPayload(base, 1).valid, true, 'clean payload valid');

    var badId = JSON.parse(JSON.stringify(base));
    badId.dietLogs.push({ id: '"><img src=x>', date: '2026-12-01', mealType: 'lunch', foodName: 'x', grams: 100, kcal: 100, proteinG: 10, carbsG: 10, fatG: 2, updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(badId, 1).valid, false, 'unsafe HTML id rejected');

    var negMacro = JSON.parse(JSON.stringify(base));
    negMacro.dietLogs.push({ id: 'd1', date: '2026-12-01', mealType: 'lunch', foodName: 'x', grams: 100, kcal: -50, proteinG: 10, carbsG: 10, fatG: 2, updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(negMacro, 1).valid, false, 'negative kcal rejected');

    var badSleep = JSON.parse(JSON.stringify(base));
    badSleep.sleepLogs.push({ id: 's1', date: '2026-12-01', bedTime: '23:00', wakeTime: '23:00', isMain: true, quality: 4, updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(badSleep, 1).valid, false, 'zero-duration sleep rejected');
  });

  // 12. ACSM speed/pace + incline cardio calculation
  test('ACSM speed/incline and pace conversion compute accurate MET and net kcal', function () {
    assertEqual(Calc.speedKmhToPaceSec(10), 360, '10 km/h = 6:00/km');
    assertEqual(Calc.formatPace(360), "6'00\"/km");
    assertEqual(Calc.paceSecToSpeedKmh(360), 10);

    // Incline walking: 4.8 km/h (80 m/min), 10% grade -> VO2 = 0.1*80 + 1.8*80*0.1 + 3.5 = 25.9 -> MET = 7.4
    var walkMet = Calc.calculateACSMMet(4.8, 10, 'walk');
    assertEqual(walkMet, 7.4, 'incline walk 4.8km/h 10% MET');

    // Running: 9.0 km/h (150 m/min), 1% grade -> VO2 = 0.2*150 + 0.9*150*0.01 + 3.5 = 34.85 -> MET = 10.0
    var runMet = Calc.calculateACSMMet(9.0, 1, 'run');
    assertEqual(runMet, 10.0, 'run 9.0km/h 1% MET');

    // Net kcal for 30 min at 75 kg: (10.0 - 1) * 75 * 0.5 = 338
    var netKcal = Calc.getWorkoutNetKcal({ type: 'cardio', speedKmh: 9.0, inclinePct: 1, acsmMode: 'run', durationMin: 30 }, 75);
    assertEqual(netKcal, 338, 'ACSM run net kcal');
  });

  // 13. Sleep interval overlap detection
  test('hasSleepOverlap blocks overlapping naps and allows non-overlapping naps', function () {
    var existing = [{ id: 's1', bedTime: '23:30', wakeTime: '07:05', isMain: true }];
    assertEqual(Calc.hasSleepOverlap('06:30', '07:30', existing, null), true, 'overlaps morning tail');
    assertEqual(Calc.hasSleepOverlap('00:30', '02:00', existing, null), true, 'inside cross-midnight main');
    assertEqual(Calc.hasSleepOverlap('13:00', '13:45', existing, null), false, 'afternoon nap ok');
    assertEqual(Calc.hasSleepOverlap('23:30', '07:05', existing, 's1'), false, 'editing self excluded');
  });

  // 14. Profile numeric bounds validation (including mode-specific customKcalDelta)
  test('validateProfileInputs enforces age, height, weight, and mode-specific kcal delta bounds', function () {
    assertEqual(Calc.validateProfileInputs({ goalMode: 'fat_loss', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, customKcalDelta: -400 }).valid, true);
    assertEqual(Calc.validateProfileInputs({ goalMode: 'fat_loss', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, customKcalDelta: 200 }).valid, false, 'fat_loss rejects surplus');
    assertEqual(Calc.validateProfileInputs({ goalMode: 'muscle_gain', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, customKcalDelta: -200 }).valid, false, 'muscle_gain rejects deficit');
    assertEqual(Calc.validateProfileInputs({ goalMode: 'muscle_gain', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, customKcalDelta: 250 }).valid, true);
    assertEqual(Calc.validateProfileInputs({ goalMode: 'fat_loss', age: 5, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3 }).valid, false, 'age too low');
    assertEqual(Calc.validateProfileInputs({ goalMode: 'fat_loss', age: 26, heightCm: 300, initialWeightKg: 75, activityFactor: 1.3 }).valid, false, 'height too high');
  });

  // 15. Nested backup field validation (sleep tags, strength sets, presetCombos)
  test('validateBackupPayload rejects malformed nested tags, sets, and presetCombos', function () {
    var base = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [],
      dietCompletions: [],
      workoutLogs: [],
      bodyLogs: [],
      sleepLogs: []
    };

    var badTags = JSON.parse(JSON.stringify(base));
    badTags.sleepLogs.push({ id: 's1', date: '2026-12-01', bedTime: '23:00', wakeTime: '07:00', isMain: true, quality: 4, tags: 'not-an-array', updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(badTags, 1).valid, false, 'non-array sleep tags rejected');

    var badSets = JSON.parse(JSON.stringify(base));
    badSets.workoutLogs.push({ id: 'w1', date: '2026-12-01', type: 'strength', name: '卧推', sets: [{ weightKg: 60, reps: -5 }], updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(badSets, 1).valid, false, 'negative reps rejected');

    var badCombo = JSON.parse(JSON.stringify(base));
    badCombo.presetCombos = [{ id: 'c1', name: 'bad', mealType: 'lunch', items: [{ foodId: 'f1', grams: 0 }], updatedAt: '2026-12-01T00:00:00Z' }];
    assertEqual(Calc.validateBackupPayload(badCombo, 1).valid, false, 'zero-gram combo item rejected');
  });

  // 16. Real calendar date validation & cycleSettings validation
  test('validateBackupPayload rejects nonexistent calendar dates and invalid cycleSettings', function () {
    var base = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [], dietCompletions: [], workoutLogs: [], bodyLogs: [], sleepLogs: []
    };

    var badDate = JSON.parse(JSON.stringify(base));
    badDate.bodyLogs.push({ id: 'b1', date: '2026-02-31', weightKg: 75, updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(badDate, 1).valid, false, '2026-02-31 rejected');

    var badCycle = JSON.parse(JSON.stringify(base));
    badCycle.cycleSettings = { mode: 'custom_7d', customStartDate: '2026-02-30' };
    assertEqual(Calc.validateBackupPayload(badCycle, 1).valid, false, 'invalid cycleSettings date rejected');

    var zeroWeight = JSON.parse(JSON.stringify(base));
    zeroWeight.bodyLogs.push({ id: 'b2', date: '2026-12-01', weightKg: 0, updatedAt: '2026-12-01T00:00:00Z' });
    assertEqual(Calc.validateBackupPayload(zeroWeight, 1).valid, false, '0 kg weight rejected');
  });

  // 17. In-progress cycle excludes future-dated entries
  test('summarizeCycle excludes future-dated entries during an in-progress cycle', function () {
    if (!Mock) return;
    var state = Mock.createInitialDemoState();
    // Add a future entry on 2026-12-06 (inside current week 11-30..12-06, but > today 2026-12-04)
    state.bodyLogs.push({ id: 'b-future', date: '2026-12-06', weightKg: 70.0, leftArmCm: 39.0, rightArmCm: 39.5, updatedAt: '2026-12-04T00:00:00Z' });
    state.dietLogs.push({ id: 'd-future', date: '2026-12-06', mealType: 'lunch', foodName: 'x', grams: 100, kcal: 500, proteinG: 40, carbsG: 50, fatG: 10, updatedAt: '2026-12-04T00:00:00Z' });
    state.dietCompletions.push({ id: 'dc-future', date: '2026-12-06', isComplete: true, updatedAt: '2026-12-04T00:00:00Z' });

    var cur = Calc.summarizeCycle('2026-11-30', '2026-12-06', '2026-12-04', state);
    assertEqual(cur.dietCompleteCount, 4, 'future completed diet day excluded');
    assertEqual(cur.latestCircumferences.leftArmCm, 34.3, 'future circumference excluded');
  });

  // 18. getEffectiveWeight ignores invalid 0 kg and left/right circumferences tracked separately
  test('getEffectiveWeight ignores 0 kg and cycle tracks left/right arm & thigh separately', function () {
    var eff = Calc.getEffectiveWeight('2026-12-04', [{ date: '2026-12-04', weightKg: 0, updatedAt: '2026-12-04T00:00:00Z' }], 75.5);
    assertEqual(eff, 75.5, '0 kg ignored, falls back to initialWeightKg');

    if (!Mock) return;
    var state = Mock.createInitialDemoState();
    var cur = Calc.summarizeCycle('2026-11-30', '2026-12-06', '2026-12-04', state);
    assertEqual(cur.latestCircumferences.leftArmCm, 34.3);
    assertEqual(cur.latestCircumferences.rightArmCm, 34.6);
    assertEqual(cur.latestCircumferences.leftThighCm, 56.4);
    assertEqual(cur.latestCircumferences.rightThighCm, 56.6);
  });

  // 19. Cardio catalog includes hula hoop with valid net MET calculation
  test('cardio catalog includes hula hoop (呼啦圈) and computes net kcal accurately', function () {
    var Cat = root.FitCatalog;
    if (!Cat) return;
    var hula = Cat.BUILTIN_CARDIO.find(function (c) { return c.id === 'cardio-hula'; });
    assertEqual(Boolean(hula), true, 'cardio-hula exists');
    assertEqual(hula.name, '呼啦圈');
    // Medium MET 5.0 -> net 4.0 * 70kg * 0.5h = 140 kcal
    assertEqual(Calc.calculateCardioNetKcal(hula.mets.medium, 70, 30), 140);
  });

  // 20. iOS standalone PWA full physical height helper
  test('computeStandaloneAppHeight compensates black-translucent bottom gap and ignores non-standalone / keyboard states', function () {
    // iPhone 15 Pro portrait with 59px black-translucent bottom gap
    assertEqual(Calc.computeStandaloneAppHeight({
      isIOSStandalone: true,
      screenWidth: 393,
      screenHeight: 852,
      innerWidth: 393,
      innerHeight: 793
    }), 852, 'portrait with 59px chin gap returns full screen height');

    // iPhone 15 Pro portrait where innerHeight already equals screenHeight (still beats buggy 100dvh)
    assertEqual(Calc.computeStandaloneAppHeight({
      isIOSStandalone: true,
      screenWidth: 393,
      screenHeight: 852,
      innerWidth: 393,
      innerHeight: 852
    }), 852, 'portrait with 0px gap returns full screen height');

    // Landscape orientation
    assertEqual(Calc.computeStandaloneAppHeight({
      isIOSStandalone: true,
      screenWidth: 393,
      screenHeight: 852,
      innerWidth: 852,
      innerHeight: 393
    }), 393, 'landscape returns short screen edge');

    // Software keyboard open or iPad Split View (gap > 100px) -> null
    assertEqual(Calc.computeStandaloneAppHeight({
      isIOSStandalone: true,
      screenWidth: 393,
      screenHeight: 852,
      innerWidth: 393,
      innerHeight: 450
    }), null, 'large shrink (keyboard/split view) returns null');

    // Non-standalone Safari / desktop -> null
    assertEqual(Calc.computeStandaloneAppHeight({
      isIOSStandalone: false,
      screenWidth: 393,
      screenHeight: 852,
      innerWidth: 393,
      innerHeight: 793
    }), null, 'non-standalone returns null');
  });

  // 21. Expanded built-in food catalog integrity, Atwater consistency & realistic edible portions
  test('expanded food catalog has 350+ unique foods, valid Atwater macros, and realistic chicken leg portions', function () {
    var Cat = root.FitCatalog;
    if (!Cat) return;
    assertEqual(Cat.BUILTIN_FOODS.length >= 350, true, 'catalog expanded to 350+ foods (got ' + Cat.BUILTIN_FOODS.length + ')');
    assertEqual(Cat.FOOD_CATEGORIES.indexOf('家常菜') !== -1, true, 'includes 家常菜 category');
    assertEqual(Cat.FOOD_CATEGORIES.indexOf('零食甜点') !== -1, true, 'includes 零食甜点 category');

    var seen = {};
    var seenNames = {};
    for (var i = 0; i < Cat.BUILTIN_FOODS.length; i++) {
      var f = Cat.BUILTIN_FOODS[i];
      if (seen[f.id]) throw new Error('Duplicate food id: ' + f.id);
      seen[f.id] = true;
      var normName = String(f.name || '').trim();
      if (!normName) throw new Error('Empty food name for ' + f.id);
      if (seenNames[normName]) throw new Error('Duplicate food name: ' + normName);
      seenNames[normName] = true;
      if (Cat.FOOD_CATEGORIES.indexOf(f.category) === -1) {
        throw new Error('Unknown food category for ' + f.id + ': ' + f.category);
      }
      var macroSum = f.proteinPer100g + f.carbsPer100g + f.fatPer100g + (f.alcoholPer100g || 0);
      if (macroSum > 100.5) {
        throw new Error('Macros exceed 100g/100g for ' + f.id + ': ' + macroSum);
      }
      var atwater = f.proteinPer100g * 4 + f.carbsPer100g * 4 + f.fatPer100g * 9 + (f.alcoholPer100g || 0) * 7;
      var tol = Math.max(25, f.kcalPer100g * 0.25);
      if (Math.abs(f.kcalPer100g - atwater) > tol) {
        throw new Error('Atwater mismatch for ' + f.id + ': kcal=' + f.kcalPer100g + ', atwater=' + atwater.toFixed(1));
      }
      if (!(f.unitGrams > 0 && f.unitGrams <= 800)) {
        throw new Error('Unrealistic unitGrams for ' + f.id + ': ' + f.unitGrams);
      }
    }

    // Verify preset combos only reference existing built-in food IDs
    for (var c = 0; c < Cat.PRESET_COMBOS.length; c++) {
      var combo = Cat.PRESET_COMBOS[c];
      for (var k = 0; k < combo.items.length; k++) {
        if (!seen[combo.items[k].foodId]) {
          throw new Error('Combo ' + combo.id + ' references missing foodId: ' + combo.items[k].foodId);
        }
      }
    }

    // Verify corrected chicken thigh & drumstick single-unit edible weights and protein
    var thigh = Cat.BUILTIN_FOODS.find(function (x) { return x.id === 'food-chicken-thigh'; });
    var drum = Cat.BUILTIN_FOODS.find(function (x) { return x.id === 'food-chicken-drumstick-cooked'; });
    assertEqual(thigh.unitGrams, 80, 'skinless cooked chicken thigh 1 unit edible weight = 80g');
    assertEqual(drum.unitGrams, 70, 'cooked drumstick 1 unit edible weight = 70g');
    // 2 drumsticks = 140g edible -> ~32.3g protein (not 70g)
    var twoDrumsProtein = Math.round(drum.proteinPer100g * (drum.unitGrams * 2 / 100) * 10) / 10;
    assertEqual(twoDrumsProtein < 40 && twoDrumsProtein > 25, true, '2 drumsticks realistic protein: ' + twoDrumsProtein);

    // Verify Keep-calibrated drink & dish entries exist and match expected ranges
    var boya = Cat.BUILTIN_FOODS.find(function (x) { return x.id === 'food-chagee-boya'; });
    var coconut = Cat.BUILTIN_FOODS.find(function (x) { return x.id === 'food-coconut-latte'; });
    assertEqual(Boolean(boya), true, 'chagee boya exists');
    assertEqual(Math.round(boya.kcalPer100g * boya.unitGrams / 100), 131, 'boya 450ml ~131 kcal');
    assertEqual(Math.round(coconut.kcalPer100g * coconut.unitGrams / 100), 176, 'luckin coconut latte 450ml ~176 kcal');
  });

  // 22. NEAT breakdown, date-unique merge deduplication, lossless diet scaling & smart helpers
  test('NEAT breakdown sums to TDEE, merge deduplicates same-date records, and diet scaling is drift-free', function () {
    var prof = { gender: 'male', age: 26, heightCm: 175, activityFactor: 1.3, goalMode: 'fat_loss' };
    var t = Calc.calculateDailyTargets(prof, 72, 150);
    assertEqual(t.bmr + t.neatKcal + 150, t.tdee, 'bmr + neat + exercise === tdee');

    // Same-date bodyLogs with different UUIDs deduplicate to newer updatedAt
    var mergedBodies = Calc.mergeTableById(
      [{ id: 'b-old', date: '2026-12-04', weightKg: 73.0, updatedAt: '2026-12-04T07:00:00Z' }],
      [{ id: 'b-new', date: '2026-12-04', weightKg: 72.4, updatedAt: '2026-12-04T09:00:00Z' }],
      'bodyLogs'
    );
    assertEqual(mergedBodies.length, 1, 'same-date bodyLogs deduplicated');
    assertEqual(mergedBodies[0].weightKg, 72.4, 'kept newer bodyLog');

    // Lossless scaling from small 10g portion (where rounded kcal was 0) up to 400g
    var smallCoffee = { foodId: 'food-americano', foodName: '冰美式咖啡（无糖）', grams: 10, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    var catCoffee = { id: 'food-americano', name: '冰美式咖啡（无糖）', kcalPer100g: 2, proteinPer100g: 0.1, carbsPer100g: 0, fatPer100g: 0 };
    var scaled = Calc.scaleDietRecord(smallCoffee, 400, catCoffee);
    assertEqual(scaled.kcal, 8, '400g americano recovers exact 8 kcal without 0-multiplication drift');

    // Smart meal suggestion by hour
    assertEqual(Calc.suggestMealTypeByHour(8), 'breakfast');
    assertEqual(Calc.suggestMealTypeByHour(12), 'lunch');
    assertEqual(Calc.suggestMealTypeByHour(19), 'dinner');
    assertEqual(Calc.suggestMealTypeByHour(15), 'snack');

    // Recent food IDs & last strength workout lookup
    var recIds = Calc.getRecentFoodIds([
      { foodId: 'f1', date: '2026-12-01', updatedAt: '2026-12-01T08:00:00Z' },
      { foodId: 'f2', date: '2026-12-03', updatedAt: '2026-12-03T08:00:00Z' },
      { foodId: 'f1', date: '2026-12-02', updatedAt: '2026-12-02T08:00:00Z' }
    ], 5);
    assertEqual(recIds[0], 'f2');
    assertEqual(recIds[1], 'f1');
    assertEqual(recIds.length, 2);

    var lastWo = Calc.getLastStrengthWorkout('杠铃深蹲', [
      { type: 'strength', name: '杠铃深蹲', date: '2026-12-01', sets: [{ weightKg: 80, reps: 8 }], updatedAt: '2026-12-01T18:00:00Z' },
      { type: 'strength', name: '杠铃深蹲', date: '2026-12-03', sets: [{ weightKg: 85, reps: 8 }], updatedAt: '2026-12-03T18:00:00Z' }
    ]);
    assertEqual(lastWo.sets[0].weightKg, 85);
  });

  // 23. Explicit sleep dates duration & overlap + body fat estimator & weekly circumferences
  test('explicit sleep dates compute duration/overlap accurately, and body-fat estimator & weekly circumference cadence work', function () {
    // Cross-midnight explicit dates: 2026-12-03 23:30 -> 2026-12-04 07:05 = 455 min
    assertEqual(Calc.calculateSleepDurationMin('23:30', '07:05', '2026-12-03', '2026-12-04'), 455);
    // Same-day late sleep: 2026-12-04 01:15 -> 2026-12-04 08:45 = 450 min
    assertEqual(Calc.calculateSleepDurationMin('01:15', '08:45', '2026-12-04', '2026-12-04'), 450);
    // Reversed dates (wake before bed) rejected
    assertEqual(Calc.calculateSleepDurationMin('07:05', '23:30', '2026-12-04', '2026-12-03'), null);
    // >= 24h rejected
    assertEqual(Calc.calculateSleepDurationMin('22:00', '23:00', '2026-12-02', '2026-12-03'), null);

    // Cross-date overlap detection
    var existingSleeps = [
      { id: 's1', date: '2026-12-04', bedDate: '2026-12-03', wakeDate: '2026-12-04', bedTime: '23:30', wakeTime: '07:00' }
    ];
    assertEqual(Calc.hasSleepOverlap('06:30', '08:00', existingSleeps, null, '2026-12-04', '2026-12-04'), true, 'overlapping morning sleep detected');
    assertEqual(Calc.hasSleepOverlap('13:00', '13:45', existingSleeps, null, '2026-12-04', '2026-12-04'), false, 'afternoon nap does not overlap');

    // Body fat estimation (with waist vs BMI-only)
    var bfWithWaist = Calc.estimateBodyFatRange({ gender: 'male', age: 26, heightCm: 176, weightKg: 74, waistCm: 80 });
    assertEqual(Boolean(bfWithWaist && bfWithWaist.usedWaist), true, 'used waist RFM hybrid');
    assertEqual(bfWithWaist.lowPct < bfWithWaist.midPct && bfWithWaist.midPct < bfWithWaist.highPct, true, 'valid BF interval');
    assertEqual(bfWithWaist.midPct > 12 && bfWithWaist.midPct < 22, true, 'realistic male BF%: ' + bfWithWaist.midPct);

    var bfNoWaist = Calc.estimateBodyFatRange({ gender: 'female', age: 27, heightCm: 164, weightKg: 54 });
    assertEqual(Boolean(bfNoWaist && !bfNoWaist.usedWaist), true, 'fallback to BMI-age-sex when no waist');
    assertEqual(bfNoWaist.midPct > 18 && bfNoWaist.midPct < 29, true, 'realistic female BF%: ' + bfNoWaist.midPct);

    // Weekly circumference cadence
    var circRecent = Calc.getWeeklyCircumferenceStatus('2026-12-04', [
      { date: '2026-12-01', weightKg: 74.5, waistCm: 81.5, updatedAt: '2026-12-01T08:00:00Z' },
      { date: '2026-12-03', weightKg: 74.2, updatedAt: '2026-12-03T08:00:00Z' }
    ]);
    assertEqual(circRecent.daysSince, 3);
    assertEqual(circRecent.isDue, false);
    assertEqual(circRecent.lastWaistCm, 81.5);

    var circDue = Calc.getWeeklyCircumferenceStatus('2026-12-10', [
      { date: '2026-12-01', weightKg: 74.5, waistCm: 81.5, updatedAt: '2026-12-01T08:00:00Z' }
    ]);
    assertEqual(circDue.daysSince, 9);
    assertEqual(circDue.isDue, true);
  });

  // UI refinement regression: concise labels, pill groups replace short selects,
  // row-tap editing with in-sheet delete, SVG theme icon, swipe-to-close sheet.
  function fetchTextSync(path) {
    if (typeof XMLHttpRequest !== 'undefined') {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', path + '?t=' + Date.now(), false);
        xhr.send(null);
        return xhr.status === 200 ? xhr.responseText : null;
      } catch (_) { return null; }
    }
    if (typeof require === 'function' && typeof __dirname !== 'undefined') {
      try {
        var fs = require('fs');
        var nodePath = require('path');
        return fs.readFileSync(nodePath.resolve(__dirname, path), 'utf8');
      } catch (_) { return null; }
    }
    return null;
  }

  test('UI refinement: pill groups, concise labels, row-tap edit + in-sheet delete', function () {
    var appSrc = fetchTextSync('../js/app.js');
    var htmlSrc = fetchTextSync('../index.html');
    var swSrc = fetchTextSync('../sw.js');
    if (appSrc === null || htmlSrc === null) return; // non-browser environment: skip static checks

    // Short 2–5 option selects replaced with pill groups backed by hidden inputs
    ['fMealType', 'fUnitMode', 'edMealType', 'edUnitMode', 'wsUni', 'wcIntensity', 'ceUni',
      'inSleepMain', 'inSleepQuality', 'esMain', 'esQuality', 'pGoalMode', 'pGender', 'obGender', 'obGoal', 'impMode'
    ].forEach(function (id) {
      assertEqual(appSrc.indexOf('<select class="input" id="' + id + '"') === -1, true, 'select removed: ' + id);
      assertEqual(appSrc.indexOf('data-pill-target="' + id + '"') !== -1, true, 'pill group present: ' + id);
      assertEqual(appSrc.indexOf('type="hidden" id="' + id + '"') !== -1, true, 'hidden input present: ' + id);
    });

    // Concise record sub-tab names requested by user
    assertEqual(appSrc.indexOf('>身体数据</button>') !== -1, true, 'sub-tab 身体数据');
    assertEqual(appSrc.indexOf('>睡眠记录</button>') !== -1, true, 'sub-tab 睡眠记录');
    assertEqual(appSrc.indexOf('身体维度与体重') === -1, true, 'old long label removed');
    assertEqual(appSrc.indexOf('睡眠与作息</button>') === -1, true, 'old sleep label removed');

    // Whole-row tap editing for diet/workout/sleep and delete moved into sheets
    assertEqual(appSrc.indexOf('item-row item-row-tap" data-edit-workout=') !== -1, true, 'workout row tap');
    assertEqual(appSrc.indexOf('item-row item-row-tap" data-edit-sleep=') !== -1, true, 'sleep row tap');
    assertEqual(appSrc.indexOf('id="btnDelDietInSheet"') !== -1, true, 'diet delete in sheet');
    assertEqual(appSrc.indexOf('id="btnDelSleepInSheet"') !== -1, true, 'sleep delete in sheet');
    assertEqual(appSrc.indexOf('data-del-editing-workout') !== -1, true, 'workout delete in sheet');
    assertEqual(appSrc.indexOf('id="btnEdQtyMinus"') !== -1 && appSrc.indexOf('id="btnFQtyPlus"') !== -1, true, 'qty steppers');

    // SVG theme icon + swipe-down to close
    assertEqual(appSrc.indexOf("themeToggleBtn.textContent = next === 'light' ? '☾' : '☀'") === -1, true, 'no text theme glyph');
    assertEqual(appSrc.indexOf('ICONS.moon : ICONS.sun') !== -1, true, 'SVG theme icon');
    assertEqual(appSrc.indexOf('dragDeltaY > 65') !== -1, true, 'swipe-to-close threshold');
    assertEqual(htmlSrc.indexOf('id="sheetDragHandle"') !== -1, true, 'sheet grabber in html');
    assertEqual(htmlSrc.indexOf('离线 PWA') === -1, true, 'PWA badge removed');
    if (swSrc !== null) {
      assertEqual(swSrc.indexOf("'fitpulse-v1-shell-26'") !== -1, true, 'sw cache bumped to shell-26');
      assertEqual(swSrc.indexOf("'./js/charts.js'") !== -1 && swSrc.indexOf("'./js/timer.js'") !== -1 && swSrc.indexOf("'./js/insights.js'") !== -1, true, 'sw caches charts.js, timer.js, and insights.js');
    }

    // Style A minimalist Bento layout checks
    assertEqual(htmlSrc.indexOf('id="weekStrip"') !== -1, true, '7-day week strip in html');
    assertEqual(htmlSrc.indexOf('id="btnFabQuickAdd"') !== -1, true, 'floating + FAB in html');
    assertEqual(htmlSrc.indexOf('data-theme="light"') !== -1, true, 'default light theme in html');
    assertEqual(appSrc.indexOf('hero-card-a') !== -1, true, 'Style A hero calorie card');
    assertEqual(appSrc.indexOf('bento-grid-2') !== -1, true, 'Style A 2-col Bento cards');
    assertEqual(appSrc.indexOf('renderWorkoutMiniBarsSvg') !== -1, true, 'workout mini bar chart');
    assertEqual(appSrc.indexOf('renderWeightSparklineSvg') !== -1, true, 'weight area sparkline');
  });

  test('Release version checklist: current sw.js CACHE_NAME is documented in CHANGELOG.md and AGENTS.md', function () {
    var swSrc = fetchTextSync('../sw.js');
    var changelogSrc = fetchTextSync('../CHANGELOG.md');
    var agentsSrc = fetchTextSync('../AGENTS.md');
    if (swSrc === null || changelogSrc === null || agentsSrc === null) return;

    var match = swSrc.match(/CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    assertEqual(Boolean(match && match[1]), true, 'sw.js defines CACHE_NAME');
    var cacheName = match[1];
    assertEqual(changelogSrc.indexOf(cacheName) !== -1, true, 'CHANGELOG.md records current version: ' + cacheName);
    assertEqual(agentsSrc.indexOf('CHANGELOG.md') !== -1, true, 'AGENTS.md requires updating CHANGELOG.md before version bump');
  });

  test('Native app feel: viewport lock, anti-zoom guards, non-selectable chrome, and hidden web scrollbars', function () {
    var htmlSrc = fetchTextSync('../index.html');
    var cssSrc = fetchTextSync('../styles.css');
    var appSrc = fetchTextSync('../js/app.js');
    if (htmlSrc === null || cssSrc === null || appSrc === null) return;

    // Viewport prevents pinch/double-tap zoom
    assertEqual(htmlSrc.indexOf('maximum-scale=1.0') !== -1 && htmlSrc.indexOf('user-scalable=no') !== -1, true, 'viewport locks scale');

    // Global native lock + text selection disabled on UI chrome while preserved on inputs
    assertEqual(cssSrc.indexOf('-webkit-user-select: none;') !== -1 && cssSrc.indexOf('-webkit-touch-callout: none;') !== -1, true, 'disables iOS loupe/callout');
    assertEqual(cssSrc.indexOf('-webkit-user-select: text;') !== -1, true, 'keeps inputs selectable');

    // Regression guard: html, body must NOT use position: fixed / inset: 0 / overflow: hidden,
    // which clips the bottom dock at innerHeight on iOS standalone black-translucent PWAs!
    var htmlBodyMatch = cssSrc.match(/html,\s*body\s*\{([^}]*)\}/);
    assertEqual(Boolean(htmlBodyMatch && htmlBodyMatch[1]), true, 'html, body rule exists');
    var htmlBodyBlock = htmlBodyMatch[1];
    assertEqual(htmlBodyBlock.indexOf('min-height: var(--app-height, 100dvh);') !== -1, true, 'html, body expands to physical --app-height');
    assertEqual(htmlBodyBlock.indexOf('position: fixed') === -1, true, 'html, body must not be position: fixed');
    assertEqual(htmlBodyBlock.indexOf('inset: 0') === -1, true, 'html, body must not set inset: 0');
    assertEqual(htmlBodyBlock.indexOf('overflow: hidden') === -1, true, 'html, body must not clip overflow');
    assertEqual(htmlBodyBlock.indexOf('overscroll-behavior: none;') !== -1, true, 'prevents overscroll chain');

    assertEqual(cssSrc.indexOf('padding: 0 0 calc(150px + env(safe-area-inset-bottom, 0px));') !== -1, true, 'main-content flush editorial layout clears dock + FAB + home indicator');
    assertEqual(cssSrc.indexOf('scroll-padding-bottom: calc(150px + env(safe-area-inset-bottom, 0px));') !== -1, true, 'scroll-padding clears floating dock + FAB');
    assertEqual(cssSrc.indexOf('.main-content::-webkit-scrollbar') !== -1, true, 'hides main web scrollbar');
    assertEqual(cssSrc.indexOf('.sheet-body::-webkit-scrollbar') !== -1, true, 'hides sheet web scrollbar');

    // iOS Safari gesture, multi-touch zoom & non-scroll chrome drag interception + header sheet swipe
    assertEqual(appSrc.indexOf("'gesturestart', 'gesturechange', 'gestureend'") !== -1, true, 'blocks iOS gesture zoom');
    assertEqual(appSrc.indexOf('e.touches.length > 1') !== -1, true, 'blocks multi-touch pinch zoom');
    assertEqual(appSrc.indexOf("target.closest('.main-content, .sheet-body, .food-pick-list, .combo-strip, textarea')") !== -1, true, 'blocks outer-chrome rubber-band drag without breaking scroll areas');
    assertEqual(appSrc.indexOf('bindSheetDragTarget(sheetHeaderEl)') !== -1, true, 'supports swipe-down on sheet header');
  });

  // 27. Date index cache, 30/90d weight trends, exercise progress 1RM, backup reminder & workoutTemplates validation
  test('buildStateIndex, multi-range weight trends, exercise progress 1RM, backup reminder, and workoutTemplates validation', function () {
    var state = {
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-10-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 76, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-10-01T00:00:00Z' }],
      dietLogs: [{ id: 'd1', date: '2026-12-08', mealType: 'lunch', foodName: '鸡胸肉', grams: 200, kcal: 260, proteinG: 48, carbsG: 0, fatG: 6, updatedAt: '2026-12-08T12:00:00Z' }],
      dietCompletions: [{ id: 'dc1', date: '2026-12-08', isComplete: true, updatedAt: '2026-12-08T21:00:00Z' }],
      workoutLogs: [
        { id: 'w1', date: '2026-12-01', type: 'strength', name: '高位下拉', muscleGroup: '背', isUnilateral: false, sets: [{ weightKg: 40, reps: 12 }, { weightKg: 40, reps: 10 }], updatedAt: '2026-12-01T18:00:00Z' },
        { id: 'w2', date: '2026-12-08', type: 'strength', name: '高位下拉', muscleGroup: '背', isUnilateral: false, sets: [{ weightKg: 45, reps: 10 }, { weightKg: 45, reps: 10 }], updatedAt: '2026-12-08T18:00:00Z' }
      ],
      bodyLogs: [
        { id: 'b1', date: '2026-11-15', weightKg: 75.8, updatedAt: '2026-11-15T08:00:00Z' },
        { id: 'b2', date: '2026-12-01', weightKg: 74.9, updatedAt: '2026-12-01T08:00:00Z' },
        { id: 'b3', date: '2026-12-08', weightKg: 74.1, updatedAt: '2026-12-08T08:00:00Z' }
      ],
      sleepLogs: [],
      lastBackupAt: null
    };

    var idx = Calc.buildStateIndex(state);
    assertEqual(idx.loggedDates['2026-12-08'], true, 'loggedDates marks active log dates');
    var sumDirect = Calc.summarizeDay('2026-12-08', state);
    var sumIndexed = Calc.summarizeDay('2026-12-08', state, idx);
    assertEqual(sumIndexed.intakeKcal, sumDirect.intakeKcal, 'indexed summarizeDay matches direct intakeKcal');
    assertEqual(sumIndexed.strengthVolumeKg, sumDirect.strengthVolumeKg, 'indexed summarizeDay matches direct strengthVolumeKg');
    assertEqual(sumIndexed.isDietComplete, true, 'indexed diet complete preserved');

    var wt30 = Calc.getWeightTrendPoints(state.bodyLogs, '2026-12-08', 30);
    assertEqual(wt30.points.length, 3, '30-day trend captures all 3 points');
    assertEqual(wt30.deltaKg, -1.7, '30-day delta = 74.1 - 75.8 = -1.7');
    var wt7 = Calc.getWeightTrendPoints(state.bodyLogs, '2026-12-08', 7);
    assertEqual(wt7.points.length, 1, '7-day trend captures only 12-08');

    var exNames = Calc.getLoggedStrengthExerciseNames(state.workoutLogs);
    assertEqual(exNames.length, 1);
    assertEqual(exNames[0].name, '高位下拉');
    var prog = Calc.getExerciseProgressSeries('高位下拉', state.workoutLogs, 10);
    assertEqual(prog.points.length, 2);
    assertEqual(prog.prWeightKg, 45, 'PR max weight = 45 kg');
    // 45 * (1 + 10/30) = 60.0
    assertEqual(prog.prEst1RM, 60, 'PR est 1RM = 60 kg');
    assertEqual(prog.prVolumeKg, 900, 'PR volume = 900 kg');

    assertEqual(Calc.getBackupReminderStatus(state, '2026-12-09', 7).shouldRemind, true, 'never backed up with data reminds');
    assertEqual(Calc.getBackupReminderStatus(Object.assign({}, state, { lastBackupAt: '2026-12-06T10:00:00Z' }), '2026-12-09', 7).shouldRemind, false, '3 days ago does not remind');
    assertEqual(Calc.getBackupReminderStatus(Object.assign({}, state, { lastBackupAt: '2026-12-01T10:00:00Z' }), '2026-12-09', 7).shouldRemind, true, '8 days ago reminds');
    assertEqual(Calc.getBackupReminderStatus({ dietLogs: [], workoutLogs: [], bodyLogs: [], sleepLogs: [] }, '2026-12-09', 7).shouldRemind, false, 'empty DB does not remind');

    // workoutTemplates validation in backup payload
    var validPayload = {
      schemaVersion: 1,
      profileSnapshots: state.profileSnapshots,
      dietLogs: [], dietCompletions: [], workoutLogs: [], bodyLogs: [], sleepLogs: [],
      workoutTemplates: [{ id: 'wt1', name: '背日', items: [{ type: 'strength', name: '高位下拉' }], updatedAt: '2026-12-09T00:00:00Z' }],
      lastBackupAt: '2026-12-09T00:00:00Z'
    };
    assertEqual(Calc.validateBackupPayload(validPayload, 1).valid, true, 'valid workoutTemplates accepted');

    var badTpl = JSON.parse(JSON.stringify(validPayload));
    badTpl.workoutTemplates[0].items = [];
    assertEqual(Calc.validateBackupPayload(badTpl, 1).valid, false, 'empty workoutTemplate items rejected');
  });

  // 28. Charts module & Rest Timer module functional checks
  test('FitCharts renders interactive trend SVGs and FitTimer formats & controls countdowns', function () {
    if (Charts) {
      var wtSvg = Charts.renderWeightTrendSvg({
        startDate: '2026-11-10',
        endDate: '2026-12-09',
        rangeDays: 30,
        points: [
          { date: '2026-11-15', weightKg: 75.5 },
          { date: '2026-12-09', weightKg: 74.2 }
        ],
        minKg: 74.2,
        maxKg: 75.5,
        deltaKg: -1.3
      });
      assertEqual(wtSvg.indexOf('data-chart-date="2026-12-09"') !== -1, true, '30-day weight SVG includes interactive hit date');

      var exSvg = Charts.renderExerciseProgressSvg({
        exerciseName: '高位下拉',
        points: [
          { date: '2026-12-01', maxWeightKg: 40, est1RM: 56, volumeKg: 880 },
          { date: '2026-12-08', maxWeightKg: 45, est1RM: 60, volumeKg: 900 }
        ]
      }, 'est1RM');
      assertEqual(exSvg.indexOf('data-chart-date="2026-12-08"') !== -1, true, 'exercise progress SVG includes interactive hit date');
    }

    if (Timer) {
      assertEqual(Timer.formatCountdown(90), '01:30');
      assertEqual(Timer.formatCountdown(5), '00:05');
      Timer.start(60);
      assertEqual(Timer.getState().running, true, 'timer starts running');
      Timer.pause();
      assertEqual(Timer.getState().running, false, 'timer pauses cleanly');
      Timer.adjust(15);
      assertEqual(Timer.getState().remainingSec >= 70 && Timer.getState().remainingSec <= 75, true, 'timer adjust +15s works');
      Timer.stop();
      assertEqual(Timer.getState().running, false, 'timer stops cleanly');
    }
  });

  // 29. v20 UX, Top-Layer Toast, PWA manifest, .assetsignore, version sync, and legacy CSS cleanup
  test('v20 upgrades: Top-Layer popover toast, light manifest, .assetsignore, no window.confirm, version sync, and CSS cleanup', function () {
    var htmlSrc = fetchTextSync('../index.html');
    var cssSrc = fetchTextSync('../styles.css');
    var appSrc = fetchTextSync('../js/app.js');
    var swSrc = fetchTextSync('../sw.js');
    var manifestSrc = fetchTextSync('../manifest.webmanifest');
    var assetsIgnoreSrc = fetchTextSync('../.assetsignore');
    if (htmlSrc === null || cssSrc === null || appSrc === null || swSrc === null) return;

    // Top-Layer popover toast + Undo action + modal scroll containment + a11y fixes
    assertEqual(htmlSrc.indexOf('id="toast" popover="manual"') !== -1, true, 'toast uses popover="manual"');
    assertEqual(htmlSrc.indexOf('id="toastActionBtn"') !== -1, true, 'toast has action button for Undo');
    assertEqual(htmlSrc.indexOf('id="mainView" aria-live="polite"') === -1, true, 'removed overly broad aria-live on mainView');
    assertEqual(htmlSrc.indexOf('id="appSheet" aria-labelledby="sheetTitle"') !== -1, true, 'dialog named with aria-labelledby');
    assertEqual(cssSrc.indexOf('transition-behavior: allow-discrete;') !== -1, true, 'toast animates top-layer with allow-discrete');
    assertEqual(cssSrc.indexOf('dialog.sheet:modal') !== -1 && /overflow:\s*hidden;\r?\n\s*overscroll-behavior:\s*contain;/.test(cssSrc), true, 'dialog modal and backdrop contain scroll');

    // No browser window.confirm() remaining; native bottom-sheet confirm & undo delete wired
    assertEqual(appSrc.indexOf('window.confirm(') === -1, true, 'no browser window.confirm() remaining');
    assertEqual(appSrc.indexOf('function openConfirmSheet(') !== -1, true, 'native confirm sheet implemented');
    assertEqual(appSrc.indexOf('function deleteRecordWithUndo(') !== -1, true, 'undo delete helper implemented');
    assertEqual(appSrc.indexOf('id="btnCheckUpdate"') !== -1, true, 'manual update check button present');

    // Version sync between app.js and sw.js
    var swMatch = swSrc.match(/CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    assertEqual(Boolean(swMatch && swMatch[1]), true, 'sw.js CACHE_NAME exists');
    assertEqual(appSrc.indexOf("APP_CACHE_NAME = '" + swMatch[1] + "'") !== -1, true, 'app.js APP_CACHE_NAME matches sw.js');

    // Manifest light theme sync & Cloudflare .assetsignore
    if (manifestSrc !== null) {
      assertEqual(manifestSrc.indexOf('"background_color": "#f5f7f6"') !== -1, true, 'manifest background_color matches light theme');
      assertEqual(manifestSrc.indexOf('"theme_color": "#f5f7f6"') !== -1, true, 'manifest theme_color matches light theme');
    }
    if (assetsIgnoreSrc !== null) {
      assertEqual(assetsIgnoreSrc.indexOf('docs') !== -1 && assetsIgnoreSrc.indexOf('tests') !== -1 && assetsIgnoreSrc.indexOf('AGENTS.md') !== -1, true, '.assetsignore excludes non-runtime files');
    }

    // Legacy unused CSS cleaned up
    assertEqual(cssSrc.indexOf('.hero-grid {') === -1, true, 'legacy .hero-grid removed');
    assertEqual(cssSrc.indexOf('.quick-grid {') === -1, true, 'legacy .quick-grid removed');
    assertEqual(cssSrc.indexOf('.macro-list {') === -1, true, 'legacy .macro-list removed');
  });

  // 30. Expanded workout catalog (110+ strength, 24 cardio) & expanded food catalog (500+ items incl. fried, burgers, chicken/pork cuts)
  test('Expanded workout (110+ strength, 24 cardio) and food (500+ incl. fried, burgers, chicken cuts, pork shank) catalog integrity', function () {
    var Cat = root.FitCatalog;
    if (!Cat) return;

    // Strength exercises: count, uniqueness, valid muscle groups, legacy name compatibility
    assertEqual(Cat.BUILTIN_STRENGTH.length >= 110, true, 'strength catalog expanded to 110+ (got ' + Cat.BUILTIN_STRENGTH.length + ')');
    var seenExId = {};
    var seenExName = {};
    for (var i = 0; i < Cat.BUILTIN_STRENGTH.length; i++) {
      var ex = Cat.BUILTIN_STRENGTH[i];
      if (seenExId[ex.id]) throw new Error('Duplicate strength id: ' + ex.id);
      seenExId[ex.id] = true;
      var en = String(ex.name || '').trim();
      if (!en) throw new Error('Empty strength name: ' + ex.id);
      if (seenExName[en]) throw new Error('Duplicate strength name: ' + en);
      seenExName[en] = true;
      if (Cat.MUSCLE_GROUPS.indexOf(ex.muscleGroup) === -1) {
        throw new Error('Invalid muscleGroup for ' + ex.id + ': ' + ex.muscleGroup);
      }
    }
    // Preserve exact legacy names for history matching
    ['高位下拉', '直臂下压', '杠铃深蹲', '坐姿绳索划船', '杠铃平板卧推'].forEach(function (nm) {
      assertEqual(Boolean(seenExName[nm]), true, 'preserves legacy exercise name: ' + nm);
    });
    // Spot-check newly added gym staples
    ['ex-hack-squat', 'ex-smith-flat-bench', 'ex-tbar-row', 'ex-machine-row', 'ex-preacher-curl', 'ex-skull-crusher', 'ex-cable-lat-raise', 'ex-plank'].forEach(function (id) {
      assertEqual(Boolean(seenExId[id]), true, 'new strength exercise exists: ' + id);
    });

    // Cardio activities: count, uniqueness, valid METs
    assertEqual(Cat.BUILTIN_CARDIO.length >= 22, true, 'cardio catalog expanded to 22+ (got ' + Cat.BUILTIN_CARDIO.length + ')');
    var seenCardio = {};
    for (var j = 0; j < Cat.BUILTIN_CARDIO.length; j++) {
      var cd = Cat.BUILTIN_CARDIO[j];
      if (seenCardio[cd.id]) throw new Error('Duplicate cardio id: ' + cd.id);
      seenCardio[cd.id] = true;
      if (cd.inputMode === 'level') {
        if (!cd.mets || !(cd.mets.low > 1 && cd.mets.medium >= cd.mets.low && cd.mets.high >= cd.mets.medium)) {
          throw new Error('Invalid MET progression for cardio: ' + cd.id);
        }
      }
    }
    assertEqual(Boolean(seenCardio['cardio-stairmaster']), true, 'stairmaster cardio exists');
    assertEqual(Boolean(seenCardio['cardio-badminton']), true, 'badminton cardio exists');

    // Drop Set support: computeDropSetWeight, history preservation, backup validation, fly drop-set aliases
    assertEqual(Calc.computeDropSetWeight(40), 32, '40kg drops to 32kg');
    assertEqual(Calc.computeDropSetWeight(12.5), 10, '12.5kg drops to 10kg');
    assertEqual(Calc.computeDropSetWeight(0.5), 0, '0.5kg drops to 0kg');
    assertEqual(Calc.computeDropSetWeight(0), 0, '0kg stays 0kg');

    var dropLast = Calc.getLastStrengthWorkout('哑铃侧平举', [
      {
        id: 'wd1', date: '2026-12-09', type: 'strength', name: '哑铃侧平举', isUnilateral: true,
        sets: [{ weightKg: 10, reps: 12 }, { weightKg: 8, reps: 12, isDrop: true }, { weightKg: 6.5, reps: 15, isDrop: true }],
        updatedAt: '2026-12-09T17:00:00Z'
      }
    ]);
    assertEqual(Boolean(dropLast && dropLast.sets[1].isDrop && dropLast.sets[2].isDrop), true, 'getLastStrengthWorkout preserves isDrop flag');

    var basePayload = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [], dietCompletions: [], bodyLogs: [], sleepLogs: [],
      workoutLogs: [{ id: 'w1', date: '2026-12-09', type: 'strength', name: '蝴蝶机夹胸', sets: [{ weightKg: 40, reps: 12 }, { weightKg: 32, reps: 12, isDrop: true }], updatedAt: '2026-12-09T17:00:00Z' }]
    };
    assertEqual(Calc.validateBackupPayload(basePayload, 1).valid, true, 'backup accepts boolean isDrop');
    basePayload.workoutLogs[0].sets[1].isDrop = 'yes';
    assertEqual(Calc.validateBackupPayload(basePayload, 1).valid, false, 'backup rejects non-boolean isDrop');

    assertEqual(Boolean(seenExId['ex-seated-lat-raise'] && seenExId['ex-incline-lat-raise']), true, 'added seated & incline lateral raise');
    var flyDropHits = Cat.BUILTIN_STRENGTH.filter(function (e) {
      return (e.name + ' ' + (e.aliases || '')).indexOf('飞鸟递减组') !== -1;
    });
    assertEqual(flyDropHits.length >= 10, true, 'fly drop-set alias matches chest/shoulder/rear-delt flys');

    var appSrcCheck = fetchTextSync('../js/app.js');
    if (appSrcCheck !== null) {
      assertEqual(appSrcCheck.indexOf('id="btnAddDropSet"') !== -1 && appSrcCheck.indexOf('data-toggle-drop=') !== -1, true, 'UI exposes +递减组 button and set drop toggle');
    }

    // Expanded foods: 500+ items, new 油炸烧烤 category, user-requested foods present
    assertEqual(Cat.BUILTIN_FOODS.length >= 500, true, 'food catalog expanded to 500+ (got ' + Cat.BUILTIN_FOODS.length + ')');
    assertEqual(Cat.FOOD_CATEGORIES.indexOf('油炸烧烤') !== -1, true, 'includes 油炸烧烤 category');
    ['food-pork-shank-raw', 'food-pork-shank-cooked', 'food-fried-chicken-cutlet', 'food-korean-fried-chicken-spicy', 'food-mcd-bigmac', 'food-tastien-spicy-chicken', 'food-chicken-feet-braised', 'food-chicken-drumette-cooked', 'food-chicken-tender-cooked', 'food-fried-crispy-pork'].forEach(function (fid) {
      var found = Cat.BUILTIN_FOODS.find(function (f) { return f.id === fid; });
      assertEqual(Boolean(found), true, 'requested food exists: ' + fid);
    });
  });

  // 31. v23 layout, typography, touch-target & functional bug-fix regressions
  test('v23 upgrades: ACTIVITY_LEVELS copy, cardio edit reachability, main-sleep tile, cycle dateNav hide, and layout CSS rules', function () {
    // Pure logic: ACTIVITY_LEVELS descriptions must not embed parenthetical （不含训练）
    assertEqual(Array.isArray(Calc.ACTIVITY_LEVELS) && Calc.ACTIVITY_LEVELS.length === 4, true, '4 activity levels defined');
    Calc.ACTIVITY_LEVELS.forEach(function (a) {
      assertEqual(String(a.desc).indexOf('不含训练') === -1, true, 'activity desc avoids duplicate 不含训练: ' + a.value);
      assertEqual(String(a.desc).indexOf('（') === -1 && String(a.desc).indexOf('）') === -1, true, 'activity desc has no nested parens: ' + a.value);
    });

    // Main-sleep-only vs totalSleepMin distinction (Today tile uses mainSleep only)
    var dayWithNap = Calc.summarizeDay('2026-12-10', {
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [], dietCompletions: [], workoutLogs: [], bodyLogs: [],
      sleepLogs: [
        { id: 's-main', date: '2026-12-10', bedDate: '2026-12-09', wakeDate: '2026-12-10', bedTime: '23:25', wakeTime: '07:05', isMain: true, quality: 4, updatedAt: '2026-12-10T07:10:00Z' },
        { id: 's-nap', date: '2026-12-10', bedDate: '2026-12-10', wakeDate: '2026-12-10', bedTime: '13:00', wakeTime: '13:45', isMain: false, quality: 4, updatedAt: '2026-12-10T14:00:00Z' }
      ]
    });
    assertEqual(dayWithNap.totalSleepMin, 505, 'totalSleepMin still sums main (460) + nap (45)');
    var mainOnlyMin = Calc.calculateSleepDurationMin(dayWithNap.mainSleep.bedTime, dayWithNap.mainSleep.wakeTime, dayWithNap.mainSleep.bedDate, dayWithNap.mainSleep.wakeDate);
    assertEqual(mainOnlyMin, 460, 'mainSleep duration excludes 45m nap');

    var appSrc = fetchTextSync('../js/app.js');
    var cssSrc = fetchTextSync('../styles.css');
    var htmlSrc = fetchTextSync('../index.html');
    if (appSrc === null || cssSrc === null || htmlSrc === null) return;

    // Demo files must never be loaded by formal index.html
    assertEqual(htmlSrc.indexOf('demo-driver.js') === -1 && htmlSrc.indexOf('improved.css') === -1 && htmlSrc.indexOf('demo.css') === -1, true, 'index.html loads no demo files');

    // Cardio edit & new cardio preview reachability (no early return unsubRest before updateCardioModeUI)
    var idxUpdateStrength = appSrc.indexOf('updateStrengthPreview();');
    var idxUpdateCardio = appSrc.indexOf('updateCardioModeUI();', idxUpdateStrength);
    var idxCardioEdit = appSrc.indexOf("if (isEditing && editingWorkout.type === 'cardio')", idxUpdateCardio);
    var idxReturnUnsub = appSrc.indexOf('return unsubRest;', idxUpdateStrength);
    assertEqual(idxUpdateStrength !== -1 && idxUpdateCardio !== -1 && idxCardioEdit !== -1 && idxReturnUnsub !== -1, true, 'workout sheet init markers present');
    assertEqual(idxReturnUnsub > idxCardioEdit, true, 'return unsubRest comes after cardio edit init');

    // Cycle tab hides top dateNavBar, Today uses mainSleepMin + spaced arrow, and copy updates
    assertEqual(appSrc.indexOf("dateNavBar.style.display = ui.tab === 'cycle' ? 'none' : 'flex';") !== -1, true, 'cycle tab hides dateNavBar');
    assertEqual(appSrc.indexOf('formatDuration(mainSleepMin)') !== -1, true, 'Today sleep tile displays mainSleepMin');
    assertEqual(appSrc.indexOf("escapeHtml(summary.mainSleep.bedTime) + ' → ' + escapeHtml(summary.mainSleep.wakeTime)") !== -1, true, 'Today sleep arrow has spaces');
    assertEqual(appSrc.indexOf("a.desc + '，不含训练）</option>'") !== -1, true, 'activity option appends ，不含训练');
    assertEqual(appSrc.indexOf('快捷模板 · 点击带入') !== -1, true, 'concise template title');
    assertEqual(appSrc.indexOf('参考体脂：<strong>') !== -1, true, 'concise body-fat heading');
    assertEqual(appSrc.indexOf('class="ws-sets-header"') !== -1 && appSrc.indexOf('class="set-col-labels"') !== -1, true, 'workout set header and column labels present');
    assertEqual(appSrc.indexOf('class="mini-sub-line"') !== -1, true, 'cycle cumulative net kcal uses mini-sub-line');

    // CSS typography, contrast, touch-target, chart readability, file input & scrollbar rules
    assertEqual(cssSrc.indexOf('--text-muted: #7c8ba1;') !== -1, true, 'dark --text-muted improved');
    assertEqual(cssSrc.indexOf('--text-muted: #667085;') !== -1, true, 'light --text-muted improved');
    assertEqual(cssSrc.indexOf('font-family: inherit;') !== -1, true, 'form controls inherit font-family');
    assertEqual(cssSrc.indexOf('@media (max-width: 380px)') !== -1, true, '380px macro stacking breakpoint present');
    assertEqual(cssSrc.indexOf('.chart-svg text[font-size="8.5"]') !== -1, true, 'SVG chart label readability rules present');
    assertEqual(cssSrc.indexOf('::file-selector-button') !== -1, true, 'native file input button styled');
    assertEqual(cssSrc.indexOf('.set-col-labels') !== -1 && cssSrc.indexOf('.ws-sets-header') !== -1, true, 'workout set header CSS merged');
    assertEqual(cssSrc.indexOf('.food-pick-list::-webkit-scrollbar') !== -1, true, 'food-pick-list scrollbar hidden');
  });

  // 32. v24 Editorial Redesign, Insights Engine, Water Logs, Leveling, PR Detection & Body Capability
  test('v24 upgrades: waterLogs, targetWeightKg, FitInsights scoring/leveling/PR/heatmap, charts & anti-mistap UX', function () {
    // waterLogs indexing, summarizeDay & backup validation (backward-compatible)
    var basePayload = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, targetWeightKg: 70, activityFactor: 1.3, goalMode: 'fat_loss', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [], dietCompletions: [], workoutLogs: [], bodyLogs: [], sleepLogs: [],
      waterLogs: [{ id: 'water-2026-12-10', date: '2026-12-10', ml: 1750, updatedAt: '2026-12-10T18:00:00Z' }]
    };
    assertEqual(Calc.validateBackupPayload(basePayload, 1).valid, true, 'backup accepts valid waterLogs and targetWeightKg');
    var badWater = JSON.parse(JSON.stringify(basePayload));
    badWater.waterLogs[0].ml = -100;
    assertEqual(Calc.validateBackupPayload(badWater, 1).valid, false, 'backup rejects negative water ml');
    var badTargetW = JSON.parse(JSON.stringify(basePayload));
    badTargetW.profileSnapshots[0].targetWeightKg = 10;
    assertEqual(Calc.validateBackupPayload(badTargetW, 1).valid, false, 'backup rejects out-of-range targetWeightKg');

    var mergedWater = Calc.mergeTableById(
      [{ id: 'w-old', date: '2026-12-10', ml: 1000, updatedAt: '2026-12-10T10:00:00Z' }],
      [{ id: 'w-new', date: '2026-12-10', ml: 2250, updatedAt: '2026-12-10T18:00:00Z' }],
      'waterLogs'
    );
    assertEqual(mergedWater.length, 1, 'waterLogs deduplicates same-date records');
    assertEqual(mergedWater[0].ml, 2250, 'waterLogs keeps newer ml');

    var idxW = Calc.buildStateIndex(basePayload);
    assertEqual(idxW.waterByDate['2026-12-10'], 1750, 'buildStateIndex indexes waterByDate');
    assertEqual(Calc.summarizeDay('2026-12-10', basePayload, idxW).waterMl, 1750, 'summarizeDay returns waterMl');

    if (Insights && Mock) {
      var demo = Mock.createInitialDemoState();
      var demoIdx = Calc.buildStateIndex(demo);
      var scores = Insights.computeDailyScores('2026-12-04', demo, demoIdx);
      assertEqual(typeof scores.diet.score === 'number' && scores.diet.score > 0, true, 'diet daily score computed');
      assertEqual(typeof scores.workout.score === 'number' && scores.workout.score > 0, true, 'workout daily score computed');
      assertEqual(typeof scores.sleep.score === 'number' && scores.sleep.score > 0, true, 'sleep daily score computed');
      assertEqual(scores.water.ml, 1500, 'sample waterMl loaded for anchor date');
      assertEqual(scores.water.targetMl >= 1500 && scores.water.targetMl <= 3500, true, 'water target in realistic range');

      var prog = Insights.computeProgression('2026-12-04', demo, demoIdx);
      assertEqual(prog.level >= 2, true, '12-day demo state achieves Lv.2+ (got Lv.' + prog.level + ')');
      assertEqual(prog.dailyTasks.length, 6, '6 daily motivation tasks defined');
      assertEqual(prog.badges.length, 6, '6 achievement badges defined');
      assertEqual(prog.prList.length >= 3, true, 'PR list collects distinct strength exercises');

      var prHit = Insights.detectNewStrengthPR(
        { id: 'wo-new-pr', date: '2026-12-04', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 75, reps: 8 }] },
        demo.workoutLogs
      );
      assertEqual(prHit.isPR, true, 'detectNewStrengthPR catches new bench weight PR');
      var prMiss = Insights.detectNewStrengthPR(
        { id: 'wo-no-pr', date: '2026-12-04', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 50, reps: 8 }] },
        demo.workoutLogs
      );
      assertEqual(prMiss.isPR, false, 'detectNewStrengthPR ignores lower weight');

      var cap = Insights.computeBodyCapability('2026-12-04', demo, demoIdx, 30);
      assertEqual(Boolean(cap.bmi && cap.bmi.bmi > 18 && cap.bmi.bmi < 30), true, 'BMI status computed');
      assertEqual(cap.muscle.list.length, 6, 'muscle heatmap covers all 6 muscle groups');
      assertEqual(cap.muscle.totalSets > 0, true, 'muscle heatmap counts working sets');

      ['overview', 'diet', 'workout', 'sleep'].forEach(function (sc) {
        var ins = Insights.generateInsights(sc, '2026-12-04', demo, demoIdx);
        assertEqual(Boolean(ins.headline && ins.detail && ins.bullets.length >= 3), true, 'insight generated for scope: ' + sc);
        assertEqual(ins.pendingItems === undefined && ins.action === undefined, true, 'insight omits redundant logging navigation for scope: ' + sc);
      });
      assertEqual(Insights.buildAiPromptContext('overview', '2026-12-04', demo, demoIdx).indexOf('FitPulse') !== -1, true, 'AI prompt context built cleanly');
    }

    if (Charts) {
      assertEqual(Charts.renderMiniGaugeSvg(88, 'var(--accent-teal)', '').indexOf('88') !== -1, true, 'mini gauge SVG renders score');
      assertEqual(Charts.renderHeroGaugeSvg(92, '饮食', 'var(--accent-teal)').indexOf('92') !== -1, true, 'hero gauge SVG renders score');
      assertEqual(Charts.renderWaterBottleSvg(65).indexOf('water-bottle-svg') !== -1, true, 'water bottle SVG renders');
      assertEqual(Charts.renderMuscleHeatmapSvg({ '胸': { level: 3 } }).indexOf('data-inspect-muscle="胸"') !== -1, true, 'muscle heatmap uses safe data-inspect-muscle');
      assertEqual(Charts.renderMacroDonutSvg(140, 200, 55).indexOf('donut-svg') !== -1, true, 'macro donut SVG renders');
    }

    var appSrc = fetchTextSync('../js/app.js');
    var htmlSrc = fetchTextSync('../index.html');
    var cssSrc = fetchTextSync('../styles.css');
    if (appSrc && htmlSrc && cssSrc) {
      assertEqual(htmlSrc.indexOf('./js/insights.js') !== -1 && htmlSrc.indexOf('id="btnTopLevel"') !== -1, true, 'index.html loads insights.js and top level chip');
      assertEqual(appSrc.indexOf('function openMuscleDetailSheet(') !== -1 && appSrc.indexOf('data-inspect-muscle') !== -1, true, 'anti-mistap muscle detail inspection wired');
      assertEqual(appSrc.indexOf('function adjustWaterMl(') !== -1 && appSrc.indexOf("actionLabel: '撤销'") !== -1, true, 'water quick-add includes Undo action');
      assertEqual(appSrc.indexOf('function openAiProbeSheet(') !== -1 && appSrc.indexOf('function openLevelTasksSheet(') !== -1, true, 'AI probe and Level/Tasks sheets wired');
      assertEqual(appSrc.indexOf('pending-list') === -1 && appSrc.indexOf('data-pending-nav') === -1, true, 'AI insight card removes pending record-navigation block');
      var overviewStart = appSrc.indexOf('function renderTodayTab(');
      var heroPos = appSrc.indexOf('class="card hero-card-a"', overviewStart);
      var triRingsPos = appSrc.indexOf('class="tri-rings"', overviewStart);
      assertEqual(overviewStart !== -1 && heroPos > overviewStart && triRingsPos > heroPos, true, 'Today overview places hero calorie card before tri-rings and AI insight card');
      assertEqual(cssSrc.indexOf('.today-sub-tabs') !== -1 && cssSrc.indexOf('.seg-bar-grid') !== -1, true, 'editorial sub-tabs and segmented evaluation bars styled');
    }
  });

  // 15. v26 QA acceptance fixes (P0-P3 items 1-14)
  test('v26 acceptance fixes: PR edit guard, circumference-only bodyLog, streak badges, XP consistency, URL validation, Epley 1RM, layout & a11y', function () {
    // Item 14: Shared Epley 1RM helper
    assertEqual(Calc.calculateEstimated1RM(100, 1), 100, '1RM for 1 rep equals weight');
    assertEqual(Calc.calculateEstimated1RM(100, 6), 120, '1RM Epley 100kg x 6 = 120kg');
    assertEqual(Calc.calculateEstimated1RM(0, 8), 0, '1RM zero weight returns 0');
    assertEqual(Calc.calculateEstimated1RM(80, 0), 0, '1RM zero reps returns 0');

    if (Insights) {
      // Item 2: Editing an existing PR workout must not re-announce PR
      var histWorkouts = [
        { id: 'wo-old', date: '2026-12-01', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 60, reps: 8 }] },
        { id: 'wo-top', date: '2026-12-04', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 75, reps: 8 }] }
      ];
      assertEqual(Insights.detectNewStrengthPR(histWorkouts[1], histWorkouts).isPR, false, 'editing existing highest PR record by id does not re-trigger PR');
      assertEqual(Insights.detectNewStrengthPR({ id: 'wo-brand-new', date: '2026-12-05', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 80, reps: 8 }] }, histWorkouts, { isEditing: true }).isPR, false, 'isEditing flag suppresses PR alert');
      assertEqual(Insights.detectNewStrengthPR({ id: 'wo-brand-new', date: '2026-12-05', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 80, reps: 8 }] }, histWorkouts).isPR, true, 'brand-new record exceeding maxWeight still triggers PR');
      assertEqual(Insights.detectNewStrengthPR({ id: 'wo-brand-new-1rm', date: '2026-12-05', type: 'strength', name: '杠铃平板卧推', sets: [{ weightKg: 75, reps: 10 }] }, histWorkouts).isPR, true, 'brand-new record exceeding est1RM by >0.5kg triggers PR');

      var baseProfile = [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 176, initialWeightKg: 75, activityFactor: 1.3, goalMode: 'fat_loss', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }];
      function mkState(extra) {
        return Object.assign({
          schemaVersion: 1,
          profileSnapshots: baseProfile,
          dietLogs: [],
          dietCompletions: [],
          workoutLogs: [],
          bodyLogs: [],
          sleepLogs: [],
          waterLogs: [],
          customFoods: [],
          customExercises: [],
          mealCombos: [],
          workoutTemplates: [],
          cycleSettings: { mode: 'natural_week', customStartDate: '2026-12-01' }
        }, extra || {});
      }

      // Item 3: Circumference-only bodyLog (null or undefined weightKg) must not show null kg or award weight task XP
      ['nullWeight', 'undefWeight'].forEach(function (mode) {
        var bRec = mode === 'nullWeight'
          ? { id: 'b1', date: '2026-12-05', weightKg: null, waistCm: 81.5, updatedAt: '2026-12-05T08:00:00Z' }
          : { id: 'b1', date: '2026-12-05', waistCm: 81.5, updatedAt: '2026-12-05T08:00:00Z' };
        var stCirc = mkState({ bodyLogs: [bRec] });
        var pCirc = Insights.computeProgression('2026-12-05', stCirc);
        var bodyTask = pCirc.dailyTasks.find(function (t) { return t.id === 'task-body'; });
        assertEqual(bodyTask.done, false, mode + ': circumference-only record does not complete weight task');
        assertEqual(bodyTask.progressText.indexOf('null') === -1 && bodyTask.progressText.indexOf('undefined') === -1, true, mode + ': progressText has no null/undefined');
        assertEqual(bodyTask.progressText, '待记录', mode + ': progressText shows 待记录');
        assertEqual(pCirc.todayEarnedXp, 0, mode + ': todayEarnedXp is 0');
        assertEqual(pCirc.totalXp, 0, mode + ': totalXp is 0');
      });

      // Item 4: Streak badges must require consecutive streakDays, not non-consecutive activeDates
      var nonConsecState = mkState({
        waterLogs: [
          { id: 'w1', date: '2026-12-01', ml: 500 },
          { id: 'w2', date: '2026-12-03', ml: 500 },
          { id: 'w3', date: '2026-12-05', ml: 500 }
        ]
      });
      var pNonConsec = Insights.computeProgression('2026-12-05', nonConsecState);
      assertEqual(pNonConsec.streakDays, 1, 'non-consecutive 3 active days has streakDays=1');
      assertEqual(pNonConsec.badges.find(function (b) { return b.id === 'b-streak-3'; }).unlocked, false, '3天连击 stays locked on non-consecutive days');

      var consecState = mkState({
        waterLogs: [
          { id: 'w1', date: '2026-12-03', ml: 500 },
          { id: 'w2', date: '2026-12-04', ml: 500 },
          { id: 'w3', date: '2026-12-05', ml: 500 }
        ]
      });
      var pConsec = Insights.computeProgression('2026-12-05', consecState);
      assertEqual(pConsec.streakDays, 3, 'consecutive 3 days has streakDays=3');
      assertEqual(pConsec.badges.find(function (b) { return b.id === 'b-streak-3'; }).unlocked, true, '3天连击 unlocks on 3 consecutive days');
      assertEqual(pConsec.badges.find(function (b) { return b.id === 'b-streak-7'; }).unlocked, false, '一周自律 stays locked at 3 days');

      // Item 6: XP consistency — (a) unchecked high-protein day, (b) <7h sleep, (c) 2 workouts in one day
      var stUncheckedPro = mkState({
        dietLogs: [{ id: 'd1', date: '2026-12-05', mealType: 'lunch', foodId: 'f1', foodName: '鸡胸肉', grams: 500, kcal: 800, proteinG: 155, carbsG: 10, fatG: 12 }]
      });
      var pUnchecked = Insights.computeProgression('2026-12-05', stUncheckedPro);
      var proTaskUnchecked = pUnchecked.dailyTasks.find(function (t) { return t.id === 'task-protein'; });
      assertEqual(proTaskUnchecked.done, false, 'unchecked high-protein day does not complete protein task');
      assertEqual(proTaskUnchecked.earnedXp, 0, 'unchecked high-protein day awards 0 protein XP');
      assertEqual(pUnchecked.todayEarnedXp, 10, 'unchecked high-protein day todayEarnedXp=10 (diet log only)');
      assertEqual(pUnchecked.totalXp, pUnchecked.todayEarnedXp, 'unchecked high-protein day totalXp equals todayEarnedXp');

      var stCheckedPro = mkState({
        dietLogs: stUncheckedPro.dietLogs,
        dietCompletions: [{ id: 'c1', date: '2026-12-05', isComplete: true, updatedAt: '2026-12-05T20:00:00Z' }]
      });
      var pChecked = Insights.computeProgression('2026-12-05', stCheckedPro);
      assertEqual(pChecked.dailyTasks.find(function (t) { return t.id === 'task-protein'; }).done, true, 'checked high-protein day completes protein task');
      assertEqual(pChecked.todayEarnedXp, 55, 'checked high-protein day awards 30 (diet) + 25 (protein) = 55 XP');
      assertEqual(pChecked.totalXp, 55, 'checked high-protein day totalXp equals todayEarnedXp');

      var stShortSleep = mkState({
        sleepLogs: [{ id: 's1', date: '2026-12-05', bedDate: '2026-12-05', wakeDate: '2026-12-05', bedTime: '01:00', wakeTime: '07:00', isMain: true, quality: 3 }]
      });
      var pShortSleep = Insights.computeProgression('2026-12-05', stShortSleep);
      var sleepTaskShort = pShortSleep.dailyTasks.find(function (t) { return t.id === 'task-sleep'; });
      assertEqual(sleepTaskShort.done, false, '<7h sleep does not mark full sleep task done');
      assertEqual(sleepTaskShort.earnedXp, 10, '<7h sleep awards partial 10 XP');
      assertEqual(pShortSleep.todayEarnedXp, 10, '<7h sleep todayEarnedXp=10');
      assertEqual(pShortSleep.totalXp, 10, '<7h sleep totalXp matches todayEarnedXp');

      var stTwoWorkouts = mkState({
        workoutLogs: [
          { id: 'wo1', date: '2026-12-05', type: 'cardio', name: '快走', durationMin: 20, met: 4.3 },
          { id: 'wo2', date: '2026-12-05', type: 'cardio', name: '骑行', durationMin: 25, met: 6.0 }
        ]
      });
      var pTwoWo = Insights.computeProgression('2026-12-05', stTwoWorkouts);
      var woTask = pTwoWo.dailyTasks.find(function (t) { return t.id === 'task-workout'; });
      assertEqual(woTask.done, true, '2 workouts completes workout task');
      assertEqual(woTask.earnedXp, 35, '2 workouts task awards 35 XP');
      assertEqual(pTwoWo.todayEarnedXp, 35, '2 workouts todayEarnedXp=35');
      assertEqual(pTwoWo.totalXp, 35, '2 workouts totalXp matches todayEarnedXp');

      // Item 9: AI Base URL http(s) validation
      assertEqual(Insights.validateAiBaseUrl('https://api.deepseek.com/v1/').valid, true, 'valid https URL accepted');
      assertEqual(Insights.validateAiBaseUrl('http://localhost:11434/v1').valid, true, 'valid http URL accepted');
      assertEqual(Insights.validateAiBaseUrl('javascript:alert(1)').valid, false, 'javascript: URL rejected');
      assertEqual(Insights.validateAiBaseUrl('file:///etc/passwd').valid, false, 'file: URL rejected');
      assertEqual(Insights.validateAiBaseUrl('not-a-url').valid, false, 'malformed URL rejected');
      assertEqual(Insights.validateAiBaseUrl('').valid, false, 'empty URL rejected');

      // Item 13: Unused insight return fields cleaned up
      var bmiCheck = Insights.computeBmiStatus(176, 75);
      assertEqual(bmiCheck.thresholds === undefined, true, 'unused bmi.thresholds removed');
      var loadCheck = Insights.computeTrainingLoad('2026-12-05', stTwoWorkouts);
      assertEqual(loadCheck.recentStrengthSets === undefined, true, 'unused load.recentStrengthSets removed');
      assertEqual(pTwoWo.allData.totalCardioKcal === undefined && pTwoWo.allData.totalWorkoutDays === undefined, true, 'unused allData fields removed');
    }

    // Legacy backup compatibility (no waterLogs / no targetWeightKg)
    var legacyBackup = {
      schemaVersion: 1,
      profileSnapshots: [{ id: 'p1', effectiveDate: '2026-12-01', gender: 'male', age: 26, heightCm: 175, initialWeightKg: 72, activityFactor: 1.3, goalMode: 'maintain', updatedAt: '2026-12-01T00:00:00Z' }],
      dietLogs: [],
      dietCompletions: [],
      workoutLogs: [],
      bodyLogs: [],
      sleepLogs: []
    };
    assertEqual(Calc.validateBackupPayload(legacyBackup).valid, true, 'legacy backup without waterLogs/targetWeightKg stays valid');

    // Static source checks for Items 1, 5, 7, 8, 9, 10, 11, 12, 13, 14
    var appSrc = fetchTextSync('../js/app.js');
    var insSrc = fetchTextSync('../js/insights.js');
    var chartSrc = fetchTextSync('../js/charts.js');
    var cssSrc = fetchTextSync('../styles.css');
    if (appSrc && insSrc && chartSrc && cssSrc) {
      assertEqual(appSrc.indexOf('var waterOpQueue = Promise.resolve();') !== -1, true, 'Item 1: waterOpQueue serializes rapid clicks');
      assertEqual(appSrc.indexOf("if (topLvBtn) topLvBtn.style.display = 'none';") !== -1 && appSrc.indexOf('if (Timer) Timer.stop();') !== -1, true, 'Item 5: onboarding hides level chip & stops timer');
      assertEqual(appSrc.indexOf('jumpToBodyDate(d') !== -1, true, 'Item 7: body detail modal chart points bound');
      assertEqual(appSrc.indexOf('eff.netKcal != null && eff.netKcal <= 0') !== -1, true, 'Item 8: null netKcal does not highlight deficit segment');
      assertEqual(appSrc.indexOf('btnClearAiCfg') !== -1 && appSrc.indexOf('clearAiConfig()') !== -1 && appSrc.indexOf('escapeHtml(localSummary)') !== -1, true, 'Item 9: AI clear key, clearAll cleanup, and XSS escaping present');
      assertEqual(cssSrc.indexOf('@media (max-width: 400px)') !== -1 && cssSrc.indexOf('@media (max-width: 350px)') !== -1, true, 'Item 10: narrow viewport top-bar breakpoints defined');
      assertEqual(appSrc.indexOf('function bindButtonActivation(') !== -1 && cssSrc.indexOf(':focus-visible') !== -1, true, 'Item 11: keyboard Enter/Space helper and focus-visible ring added');
      assertEqual(chartSrc.indexOf('class="m-zone" data-inspect-muscle="胸" role="button" tabindex="0"') !== -1, true, 'Item 11: muscle map zones have role=button and tabindex=0');
      assertEqual(appSrc.indexOf('[data-quick]') === -1 && appSrc.indexOf('[data-del-diet]') === -1 && appSrc.indexOf('[data-del-workout]') === -1 && appSrc.indexOf('[data-del-sleep]') === -1 && appSrc.indexOf("(!cfg.apiKey ? '' : '')") === -1, true, 'Item 12: dead DOM event bindings and no-op ternary removed');
      assertEqual(cssSrc.indexOf('.brand-dot') === -1 && cssSrc.indexOf('.demo-pill') === -1, true, 'Item 12: unused .brand-dot and .demo-pill CSS removed');
      assertEqual(insSrc.indexOf('1 + reps / 30') === -1 && insSrc.indexOf('1 + pr / 30') === -1 && insSrc.indexOf('Calc.calculateEstimated1RM(') !== -1, true, 'Item 14: insights.js uses shared Calc.calculateEstimated1RM helper');
    }
  });

  function renderResults() {
    var passed = results.filter(function (r) { return r.pass; }).length;
    var failed = results.length - passed;
    var summary = { total: results.length, passed: passed, failed: failed, results: results };
    root.__TEST_RESULTS__ = summary;

    if (typeof document !== 'undefined') {
      var out = document.getElementById('testOutput');
      if (out) {
        out.innerHTML = '<h2>' + (failed === 0 ? 'ALL PASSED' : 'FAILED') + ' (' + passed + '/' + results.length + ')</h2>' +
          '<ul>' + results.map(function (r) {
            return '<li style="color:' + (r.pass ? '#2dd4bf' : '#fb7185') + '">' +
              (r.pass ? 'PASS: ' : 'FAIL: ') + r.name + (r.error ? ' — ' + r.error : '') + '</li>';
          }).join('') + '</ul>';
      }
    }
  }

  // 13. Async IndexedDB persistence + atomic import/merge/rollback tests (browser only)
  var DB = root.FitDB;
  if (DB && typeof indexedDB !== 'undefined') {
    var testDbName = 'FitPulseDB_UnitTest_' + Date.now();
    DB.openDB(testDbName)
      .then(function (db) {
        var sample = Mock.createInitialDemoState();
        return DB.importPayloadAtomic(db, sample, 'overwrite')
          .then(function () { return DB.loadAllState(db); })
          .then(function (loaded) {
            assertEqual(loaded.profileSnapshots.length, 1, 'IDB profile count');
            assertEqual(loaded.workoutLogs.length, sample.workoutLogs.length, 'IDB workout count');
            results.push({ name: 'IndexedDB overwrite import and loadAllState round-trip', pass: true });

            // Merge test: newer updatedAt updates existing record
            var patch = JSON.parse(JSON.stringify(sample));
            patch.bodyLogs = [{
              id: 'body-0001',
              date: sample.bodyLogs[0].date,
              weightKg: 74.9,
              createdAt: '2026-12-01T00:00:00Z',
              updatedAt: '2099-01-01T00:00:00Z'
            }];
            return DB.importPayloadAtomic(db, patch, 'merge')
              .then(function () { return DB.loadAllState(db); })
              .then(function (afterMerge) {
                var rec = afterMerge.bodyLogs.find(function (b) { return b.id === 'body-0001'; });
                assertEqual(rec.weightKg, 74.9, 'merged newer weight');
                results.push({ name: 'IndexedDB merge import keeps newer updatedAt', pass: true });

                // Invalid payload rejected without corrupting DB
                return DB.importPayloadAtomic(db, { schemaVersion: 99 }, 'overwrite')
                  .then(function () {
                    throw new Error('Should have rejected schemaVersion 99');
                  }, function () {
                    return DB.loadAllState(db).then(function (stillIntact) {
                      assertEqual(stillIntact.profileSnapshots.length, 1, 'DB intact after rejected import');
                      results.push({ name: 'IndexedDB rejects invalid backup without corrupting existing data', pass: true });
                    });
                  });
              });
          })
          .then(function () {
            db.close();
            indexedDB.deleteDatabase(testDbName);
            renderResults();
          });
      })
      .catch(function (err) {
        results.push({ name: 'IndexedDB persistence & atomic import tests', pass: false, error: err.message || String(err) });
        renderResults();
      });
  } else {
    renderResults();
  }
})(typeof self !== 'undefined' ? self : this);
