/**
 * FitPulse Smart Insights, Scoring, Gamification (XP/Level/Tasks/Badges)
 * and Body Capability Analytics Engine.
 * Works offline in browser (window.FitInsights) and CommonJS (tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calc.js'));
  } else {
    root.FitInsights = factory(root.FitCalc);
  }
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';

  var MUSCLE_GROUPS_ORDER = ['胸', '背', '腿', '肩', '手臂', '核心'];

  var LEVEL_TITLES = [
    { minLv: 1, title: '启程新手' },
    { minLv: 3, title: '律动新星' },
    { minLv: 5, title: '习惯养成' },
    { minLv: 8, title: '铁馆常客' },
    { minLv: 12, title: '自律标杆' },
    { minLv: 16, title: '进阶行者' },
    { minLv: 20, title: '巅峰掌控' },
    { minLv: 25, title: '传奇体魄' }
  ];

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round0(n) {
    return Math.round(n);
  }

  function getWaterTargetMl(weightKg) {
    var w = Number(weightKg) || 70;
    var raw = Math.round((w * 33) / 50) * 50;
    return clamp(raw, 1500, 3500);
  }

  function getWaterMlForDate(dateStr, state, stateIndex) {
    if (stateIndex && stateIndex.waterByDate && typeof stateIndex.waterByDate[dateStr] === 'number') {
      return stateIndex.waterByDate[dateStr];
    }
    var logs = (state && state.waterLogs) || [];
    var total = 0;
    for (var i = 0; i < logs.length; i++) {
      if (logs[i] && logs[i].date === dateStr && Number(logs[i].ml) > 0) {
        total += Number(logs[i].ml);
      }
    }
    return round0(total);
  }

  function getLevelThreshold(level) {
    if (level <= 1) return 0;
    // Smooth quadratic progression: Lv2=120, Lv3=280, Lv4=480, Lv5=720...
    var n = level - 1;
    return n * 100 + n * n * 20;
  }

  function getLevelTitle(level) {
    var label = LEVEL_TITLES[0].title;
    for (var i = 0; i < LEVEL_TITLES.length; i++) {
      if (level >= LEVEL_TITLES[i].minLv) label = LEVEL_TITLES[i].title;
    }
    return label;
  }

  function computeBmiStatus(heightCm, weightKg) {
    var h = Number(heightCm) || 0;
    var w = Number(weightKg) || 0;
    if (h < 100 || h > 250 || w < 25 || w > 250) return null;
    var hm = h / 100;
    var bmi = round1(w / (hm * hm));
    var levelLabel = '标准';
    var tone = 'teal';
    var segIndex = 1;
    if (bmi < 18.5) {
      levelLabel = '偏瘦';
      tone = 'sky';
      segIndex = 0;
    } else if (bmi < 24.0) {
      levelLabel = '标准';
      tone = 'teal';
      segIndex = 1;
    } else if (bmi < 28.0) {
      levelLabel = '偏胖';
      tone = 'amber';
      segIndex = 2;
    } else {
      levelLabel = '肥胖';
      tone = 'rose';
      segIndex = 3;
    }
    // Map BMI onto 4 equal 25% segments: [14..18.5], [18.5..24], [24..28], [28..35]
    var pct = 50;
    if (bmi < 18.5) {
      pct = clamp(((bmi - 14) / 4.5) * 25, 3, 24);
    } else if (bmi < 24.0) {
      pct = 25 + ((bmi - 18.5) / 5.5) * 25;
    } else if (bmi < 28.0) {
      pct = 50 + ((bmi - 24.0) / 4.0) * 25;
    } else {
      pct = clamp(75 + ((bmi - 28.0) / 7.0) * 25, 76, 97);
    }
    return {
      bmi: bmi,
      levelLabel: levelLabel,
      tone: tone,
      segIndex: segIndex,
      markerPct: round1(pct),
      healthyMinKg: round1(18.5 * hm * hm),
      healthyMaxKg: round1(23.9 * hm * hm),
      thresholds: [
        round1(18.5 * hm * hm),
        round1(24.0 * hm * hm),
        round1(28.0 * hm * hm)
      ]
    };
  }

  /**
   * Compute 7d vs 28d acute-to-chronic workout load ratio and 4-segment training status.
   */
  function computeTrainingLoad(anchorDate, state, stateIndex) {
    var workouts = (state && state.workoutLogs) || [];
    var prof = Calc.getEffectiveProfile(anchorDate, (state && state.profileSnapshots) || []);
    var effW = Calc.getEffectiveWeight(anchorDate, (state && state.bodyLogs) || [], prof.initialWeightKg);

    var d7Start = Calc.addDays(anchorDate, -6);
    var d28Start = Calc.addDays(anchorDate, -27);
    var acuteLoad = 0;
    var chronicLoad = 0;
    var recentDaysMap = {};
    var recentStrengthSets = 0;
    var recentCardioMin = 0;

    for (var i = 0; i < workouts.length; i++) {
      var w = workouts[i];
      if (!w || !w.date || w.date > anchorDate || w.date < d28Start) continue;
      var kcal = Calc.getWorkoutNetKcal(w, effW);
      var setsBonus = w.type === 'strength' && Array.isArray(w.sets) ? w.sets.length * 12 : 0;
      var load = kcal + setsBonus;
      chronicLoad += load;
      if (w.date >= d7Start) {
        acuteLoad += load;
        recentDaysMap[w.date] = true;
        if (w.type === 'strength' && Array.isArray(w.sets)) recentStrengthSets += w.sets.length;
        if (w.type === 'cardio') recentCardioMin += Number(w.durationMin) || 0;
      }
    }

    var acuteDaily = round0(acuteLoad / 7);
    var chronicDaily = round0(chronicLoad / 28);
    var activeDays7 = Object.keys(recentDaysMap).length;
    var ratio = chronicDaily > 0 ? round1(acuteDaily / chronicDaily) : (acuteDaily > 0 ? 1.1 : 0);

    var statusLabel = '体能维持中';
    var tone = 'teal';
    var segIndex = 1;
    var desc = '近期训练节奏稳定，保持每周 3–5 次训练可稳步提升。';
    var markerPct = 38;

    if (acuteLoad === 0) {
      statusLabel = '体能下降中';
      tone = 'indigo';
      segIndex = 0;
      markerPct = 10;
      desc = '近 7 天暂无训练记录，体能有回落风险，建议先来一次 20 分钟激活训练。';
    } else if (ratio < 0.8) {
      statusLabel = '体能下降中';
      tone = 'indigo';
      segIndex = 0;
      markerPct = clamp((ratio / 0.8) * 25, 6, 24);
      desc = '近 7 天训练负荷低于近 4 周均值，适当增加训练频次或组数可重回上升轨道。';
    } else if (ratio <= 1.05) {
      statusLabel = '体能维持中';
      tone = 'teal';
      segIndex = 1;
      markerPct = 25 + ((ratio - 0.8) / 0.25) * 25;
      desc = '训练量与近期基线持平，属于稳健维持期，尝试微增 1–2kg 或多做 1 组可触发突破。';
    } else if (ratio <= 1.45) {
      statusLabel = '体能提升中';
      tone = 'emerald';
      segIndex = 2;
      markerPct = 50 + ((ratio - 1.05) / 0.4) * 25;
      desc = '处于黄金渐进超负荷区间（1.05–1.45），肌力与耐力正在高效增长，注意蛋白与睡眠恢复。';
    } else {
      statusLabel = '注意过度疲劳';
      tone = 'rose';
      segIndex = 3;
      markerPct = clamp(75 + ((ratio - 1.45) / 0.55) * 25, 76, 96);
      desc = '近 7 天负荷显著高于长期均值（>1.45），请安排 1 天主动恢复或减量日，避免过度训练。';
    }

    return {
      acuteLoad: round0(acuteLoad),
      chronicLoad: round0(chronicLoad),
      acuteDaily: acuteDaily,
      chronicDaily: chronicDaily,
      ratio: ratio,
      activeDays7: activeDays7,
      recentStrengthSets: recentStrengthSets,
      recentCardioMin: round0(recentCardioMin),
      statusLabel: statusLabel,
      tone: tone,
      segIndex: segIndex,
      markerPct: round1(markerPct),
      desc: desc
    };
  }

  /**
   * Compute Keep-style 3-ring daily scores (diet / workout / sleep) + status tags + water.
   */
  function computeDailyScores(dateStr, state, stateIndex) {
    var summary = Calc.summarizeDay(dateStr, state, stateIndex);
    var t = summary.targets;
    var waterMl = getWaterMlForDate(dateStr, state, stateIndex);
    var waterTargetMl = getWaterTargetMl(summary.effectiveWeightKg);
    var waterPct = waterTargetMl > 0 ? clamp(Math.round((waterMl / waterTargetMl) * 100), 0, 100) : 0;

    // 1. Diet score (0-100)
    var dietScore = null;
    var dietTags = [];
    if (summary.hasDietLogs) {
      var kcalRatio = t.targetKcal > 0 ? summary.intakeKcal / t.targetKcal : 0;
      var kcalPts = 0;
      var kcalStatus = '适中';
      var kcalTone = 'teal';
      if (kcalRatio < 0.7) {
        kcalPts = Math.round((kcalRatio / 0.7) * 32);
        kcalStatus = '偏低';
        kcalTone = 'amber';
      } else if (kcalRatio <= 1.08) {
        kcalPts = 40;
        kcalStatus = '达标';
        kcalTone = 'teal';
      } else if (kcalRatio <= 1.25) {
        kcalPts = Math.round(40 - ((kcalRatio - 1.08) / 0.17) * 16);
        kcalStatus = '偏高';
        kcalTone = 'amber';
      } else {
        kcalPts = 14;
        kcalStatus = '超标';
        kcalTone = 'rose';
      }

      var proRatio = t.proteinG > 0 ? summary.proteinG / t.proteinG : 0;
      var proPts = proRatio >= 0.9 ? 35 : Math.round((proRatio / 0.9) * 35);
      var proStatus = proRatio >= 0.9 ? '达标' : proRatio >= 0.6 ? '偏低' : '不足';
      var proTone = proRatio >= 0.9 ? 'teal' : proRatio >= 0.6 ? 'amber' : 'rose';

      var carbRatio = t.carbsG > 0 ? summary.carbsG / t.carbsG : 0;
      var carbPts = carbRatio >= 0.65 && carbRatio <= 1.15 ? 15 : carbRatio < 0.65 ? Math.round((carbRatio / 0.65) * 12) : 9;
      var carbStatus = carbRatio < 0.65 ? '偏低' : carbRatio <= 1.15 ? '适中' : '偏高';
      var carbTone = carbStatus === '适中' ? 'teal' : 'amber';

      var fatRatio = t.fatG > 0 ? summary.fatG / t.fatG : 0;
      var fatPts = fatRatio >= 0.55 && fatRatio <= 1.2 ? 10 : fatRatio < 0.55 ? Math.round((fatRatio / 0.55) * 8) : 5;
      var fatStatus = fatRatio < 0.55 ? '偏低' : fatRatio <= 1.2 ? '适中' : '偏高';
      var fatTone = fatStatus === '适中' ? 'teal' : 'amber';

      dietScore = clamp(kcalPts + proPts + carbPts + fatPts, 10, 100);
      dietTags = [
        { label: '饮食摄入', status: kcalStatus, tone: kcalTone },
        { label: '蛋白质', status: proStatus, tone: proTone },
        { label: '碳水', status: carbStatus, tone: carbTone },
        { label: '脂肪', status: fatStatus, tone: fatTone }
      ];
    } else {
      dietTags = [
        { label: '饮食摄入', status: '未记', tone: 'muted' },
        { label: '蛋白质', status: '不足', tone: 'muted' },
        { label: '碳水', status: '未记', tone: 'muted' },
        { label: '脂肪', status: '未记', tone: 'muted' }
      ];
    }

    // 2. Workout score (0-100)
    var load = computeTrainingLoad(dateStr, state, stateIndex);
    var workoutScore = null;
    if (summary.workoutCount > 0) {
      var kcalPart = clamp(Math.round((summary.netExerciseKcal / 250) * 55), 15, 55);
      var volumePart = summary.strengthVolumeKg > 0
        ? clamp(Math.round((summary.strengthVolumeKg / 2500) * 30), 10, 30)
        : 22; // cardio-only day still scores fairly
      var freqPart = clamp(load.activeDays7 * 4, 4, 15);
      workoutScore = clamp(kcalPart + volumePart + freqPart, 35, 100);
    } else if (load.activeDays7 > 0) {
      // Rest day with active 7-day cadence shows a gentle maintenance score
      workoutScore = clamp(load.activeDays7 * 12, 12, 48);
    }

    var workoutTags = [
      { label: '今日训练', status: summary.workoutCount > 0 ? summary.workoutCount + '项' : '休息日', tone: summary.workoutCount > 0 ? 'teal' : 'muted' },
      { label: '周频次', status: load.activeDays7 + '天/周', tone: load.activeDays7 >= 3 ? 'teal' : load.activeDays7 >= 1 ? 'amber' : 'muted' },
      { label: '负荷状态', status: load.statusLabel.replace('中', ''), tone: load.tone }
    ];

    // 3. Sleep score (0-100) based on main sleep
    var mainSleepMin = summary.mainSleep
      ? (Calc.calculateSleepDurationMin(summary.mainSleep.bedTime, summary.mainSleep.wakeTime, summary.mainSleep.bedDate, summary.mainSleep.wakeDate) || 0)
      : 0;
    var sleepScore = null;
    var sleepTags = [];
    if (summary.mainSleep && mainSleepMin > 0) {
      var durPts = 0;
      var durStatus = '充足';
      var durTone = 'teal';
      if (mainSleepMin >= 420 && mainSleepMin <= 540) {
        durPts = 55;
        durStatus = '充足';
      } else if (mainSleepMin >= 360 && mainSleepMin < 420) {
        durPts = 42;
        durStatus = '略短';
        durTone = 'amber';
      } else if (mainSleepMin > 540) {
        durPts = 48;
        durStatus = '偏长';
        durTone = 'sky';
      } else {
        durPts = clamp(Math.round((mainSleepMin / 360) * 34), 12, 34);
        durStatus = '不足';
        durTone = 'rose';
      }
      var qVal = Number(summary.mainSleep.quality) || 3;
      var qPts = Math.round((qVal / 5) * 30);
      var bedParts = String(summary.mainSleep.bedTime || '23:30').split(':').map(Number);
      var bedHour = bedParts[0] + (bedParts[1] || 0) / 60;
      var isEarly = (bedHour >= 21.0 && bedHour <= 23.75);
      var isLate = (bedHour >= 0 && bedHour < 6);
      var bedPts = isEarly ? 15 : isLate ? 6 : 11;
      var bedStatus = isEarly ? '规律' : isLate ? '熬夜' : '偏晚';
      var bedTone = isEarly ? 'teal' : isLate ? 'rose' : 'amber';

      sleepScore = clamp(durPts + qPts + bedPts, 20, 100);
      sleepTags = [
        { label: '睡眠时长', status: durStatus, tone: durTone },
        { label: '入睡时间', status: bedStatus, tone: bedTone },
        { label: '睡眠质量', status: qVal + '/5分', tone: qVal >= 4 ? 'teal' : qVal >= 3 ? 'amber' : 'rose' }
      ];
    } else {
      sleepTags = [
        { label: '睡眠时长', status: '未记', tone: 'muted' },
        { label: '入睡时间', status: '未知', tone: 'muted' },
        { label: '睡眠质量', status: '未知', tone: 'muted' }
      ];
    }

    var activeScores = [];
    if (dietScore != null) activeScores.push(dietScore);
    if (workoutScore != null) activeScores.push(workoutScore);
    if (sleepScore != null) activeScores.push(sleepScore);
    var overallScore = activeScores.length > 0
      ? Math.round(activeScores.reduce(function (a, b) { return a + b; }, 0) / activeScores.length)
      : null;

    return {
      summary: summary,
      overallScore: overallScore,
      diet: { score: dietScore, hasData: summary.hasDietLogs, tags: dietTags },
      workout: { score: workoutScore, hasData: summary.workoutCount > 0, tags: workoutTags, load: load },
      sleep: { score: sleepScore, hasData: Boolean(summary.mainSleep), mainSleepMin: mainSleepMin, tags: sleepTags },
      water: { ml: waterMl, targetMl: waterTargetMl, pct: waterPct }
    };
  }

  /**
   * Compute muscle group working sets & intensity (0..3) over recent days.
   */
  function computeMuscleHeatmap(anchorDate, state, days) {
    var spanDays = days || 7;
    var startDate = Calc.addDays(anchorDate, -(spanDays - 1));
    var workouts = (state && state.workoutLogs) || [];
    var groups = {};
    MUSCLE_GROUPS_ORDER.forEach(function (g) {
      groups[g] = { name: g, sets: 0, volumeKg: 0, sessions: 0, level: 0 };
    });

    var totalSets = 0;
    var totalDurationMin = 0;
    var totalVolumeKg = 0;

    for (var i = 0; i < workouts.length; i++) {
      var w = workouts[i];
      if (!w || !w.date || w.date < startDate || w.date > anchorDate) continue;
      if (w.type !== 'strength') continue;
      var gName = w.muscleGroup && groups[w.muscleGroup] ? w.muscleGroup : null;
      var sCount = Array.isArray(w.sets) ? w.sets.length : 0;
      var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
      var dur = Number(w.durationMin) || Math.round(sCount * 2.5);
      totalSets += sCount;
      totalDurationMin += dur;
      totalVolumeKg = round1(totalVolumeKg + vol);
      if (gName) {
        groups[gName].sets += sCount;
        groups[gName].volumeKg = round1(groups[gName].volumeKg + vol);
        groups[gName].sessions += 1;
      }
    }

    var highThreshold = spanDays <= 7 ? 10 : 28;
    var midThreshold = spanDays <= 7 ? 5 : 14;
    var list = MUSCLE_GROUPS_ORDER.map(function (g) {
      var item = groups[g];
      if (item.sets >= highThreshold) item.level = 3;
      else if (item.sets >= midThreshold) item.level = 2;
      else if (item.sets > 0) item.level = 1;
      else item.level = 0;
      return item;
    });

    var trainedCount = list.filter(function (x) { return x.sets > 0; }).length;
    var untrained = list.filter(function (x) { return x.sets === 0; }).map(function (x) { return x.name; });

    return {
      days: spanDays,
      groups: groups,
      list: list,
      totalSets: totalSets,
      totalDurationMin: round0(totalDurationMin),
      totalVolumeKg: round0(totalVolumeKg),
      trainedCount: trainedCount,
      untrained: untrained
    };
  }

  /**
   * Compute full Body Capability view model.
   */
  function computeBodyCapability(anchorDate, state, stateIndex, muscleDays) {
    var prof = Calc.getEffectiveProfile(anchorDate, (state && state.profileSnapshots) || []);
    var effW = Calc.getEffectiveWeight(anchorDate, (state && state.bodyLogs) || [], prof.initialWeightKg);
    var bmi = computeBmiStatus(prof.heightCm, effW);
    var load = computeTrainingLoad(anchorDate, state, stateIndex);
    var muscle = computeMuscleHeatmap(anchorDate, state, muscleDays || 7);

    var cycleRange = Calc.getCycleRange(
      anchorDate,
      (state && state.cycleSettings && state.cycleSettings.mode) || 'natural_week',
      (state && state.cycleSettings && state.cycleSettings.customStartDate) || anchorDate
    );
    var curCycle = Calc.summarizeCycle(cycleRange.startDate, cycleRange.endDate, anchorDate, state, stateIndex);

    // Fat-loss / muscle-gain efficiency bar: -3500 kcal (strong deficit, right 92%) to +2500 kcal (surplus, left 8%)
    var netKcal = curCycle.cumulativeNetBalanceKcal;
    var effMarkerPct = 50;
    var effLabel = '数据不足';
    var effDesc = '完成至少 1 天完整饮食打卡后，自动评估本周热量效率。';
    if (netKcal != null) {
      // Left side = 增重 (+), Right side = 减脂 (-)
      effMarkerPct = clamp(50 - (netKcal / 3500) * 44, 6, 94);
      if (netKcal <= -1500) {
        effLabel = '减脂效率高';
        effDesc = '本周已累计制造 ' + Math.abs(netKcal) + ' kcal 热量缺口，处于高效减脂区间，注意保持蛋白达标防掉肌。';
      } else if (netKcal < -200) {
        effLabel = '稳步减脂中';
        effDesc = '本周累计缺口 ' + Math.abs(netKcal) + ' kcal，节奏温和可持续，不易反弹。';
      } else if (netKcal <= 250) {
        effLabel = '热量基本平衡';
        effDesc = '本周净热量 ' + (netKcal > 0 ? '+' : '') + netKcal + ' kcal，适合体重维持或体成分微调。';
      } else {
        effLabel = '热量盈余（增肌/增重）';
        effDesc = '本周净热量 +' + netKcal + ' kcal，适合搭配渐进力量训练促进肌肉合成。';
      }
    }

    return {
      profile: prof,
      effectiveWeightKg: effW,
      bmi: bmi,
      load: load,
      muscle: muscle,
      cycle: curCycle,
      efficiency: {
        netKcal: netKcal,
        markerPct: round1(effMarkerPct),
        label: effLabel,
        desc: effDesc
      }
    };
  }

  /**
   * Collect all-time PRs across logged strength exercises.
   */
  function getAllStrengthPRs(workoutLogs) {
    var logs = Array.isArray(workoutLogs) ? workoutLogs : [];
    var byName = {};
    for (var i = 0; i < logs.length; i++) {
      var w = logs[i];
      if (!w || w.type !== 'strength' || !w.name || !Array.isArray(w.sets) || w.sets.length === 0) continue;
      var maxW = 0;
      var best1RM = 0;
      for (var s = 0; s < w.sets.length; s++) {
        var wt = Number(w.sets[s].weightKg) || 0;
        var reps = Number(w.sets[s].reps) || 0;
        if (wt > maxW) maxW = round1(wt);
        if (wt > 0 && reps > 0) {
          var e1rm = reps === 1 ? wt : wt * (1 + reps / 30);
          if (e1rm > best1RM) best1RM = round1(e1rm);
        }
      }
      var vol = Calc.calculateStrengthVolume(w.sets, w.isUnilateral);
      var prev = byName[w.name];
      if (!prev || maxW > prev.maxWeightKg || (maxW === prev.maxWeightKg && best1RM > prev.est1RM)) {
        byName[w.name] = {
          name: w.name,
          muscleGroup: w.muscleGroup || '力量',
          maxWeightKg: maxW,
          est1RM: best1RM,
          volumeKg: round0(vol),
          date: w.date,
          workoutId: w.id
        };
      }
    }
    return Object.keys(byName).map(function (k) { return byName[k]; }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.maxWeightKg - a.maxWeightKg;
    });
  }

  /**
   * Detect if a newly saved strength workout sets a new personal record compared to prior logs.
   */
  function detectNewStrengthPR(newWorkout, allWorkouts) {
    if (!newWorkout || newWorkout.type !== 'strength' || !newWorkout.name || !Array.isArray(newWorkout.sets) || newWorkout.sets.length === 0) {
      return { isPR: false };
    }
    var curMax = 0;
    var cur1RM = 0;
    for (var i = 0; i < newWorkout.sets.length; i++) {
      var wt = Number(newWorkout.sets[i].weightKg) || 0;
      var reps = Number(newWorkout.sets[i].reps) || 0;
      if (wt > curMax) curMax = round1(wt);
      if (wt > 0 && reps > 0) {
        var e1 = reps === 1 ? wt : wt * (1 + reps / 30);
        if (e1 > cur1RM) cur1RM = round1(e1);
      }
    }
    if (curMax <= 0) return { isPR: false };

    var prevMax = 0;
    var prev1RM = 0;
    var priorCount = 0;
    var list = Array.isArray(allWorkouts) ? allWorkouts : [];
    for (var j = 0; j < list.length; j++) {
      var w = list[j];
      if (!w || w.id === newWorkout.id || w.type !== 'strength' || w.name !== newWorkout.name) continue;
      if (!Array.isArray(w.sets) || w.sets.length === 0) continue;
      priorCount += 1;
      for (var k = 0; k < w.sets.length; k++) {
        var pw = Number(w.sets[k].weightKg) || 0;
        var pr = Number(w.sets[k].reps) || 0;
        if (pw > prevMax) prevMax = round1(pw);
        if (pw > 0 && pr > 0) {
          var pe1 = pr === 1 ? pw : pw * (1 + pr / 30);
          if (pe1 > prev1RM) prev1RM = round1(pe1);
        }
      }
    }
    if (priorCount === 0) return { isPR: false };
    if (curMax > prevMax) {
      return { isPR: true, kind: 'maxWeightKg', label: '最大重量新纪录', value: curMax, prevValue: prevMax, unit: 'kg' };
    }
    if (cur1RM > prev1RM + 0.5) {
      return { isPR: true, kind: 'est1RM', label: '估测 1RM 新纪录', value: cur1RM, prevValue: prev1RM, unit: 'kg' };
    }
    return { isPR: false };
  }

  /**
   * Compute deterministic XP, Level, Streaks, Daily/Weekly Tasks, Badges, and All-Data Summary.
   */
  function computeProgression(todayStr, state, stateIndex) {
    var idx = stateIndex || Calc.buildStateIndex(state || {});
    var dateSet = {};
    var dietDates = Object.keys(idx.dietByDate || {});
    var workoutDates = Object.keys(idx.workoutByDate || {});
    var bodyDates = Object.keys(idx.bodyByDate || {});
    var sleepDates = Object.keys(idx.sleepByDate || {});
    var waterDates = Object.keys(idx.waterByDate || {});

    dietDates.concat(workoutDates, bodyDates, sleepDates, waterDates).forEach(function (d) {
      if (d && d <= todayStr) dateSet[d] = true;
    });
    var activeDates = Object.keys(dateSet).sort();

    var totalXp = 0;
    var totalWorkoutSessions = 0;
    var totalWorkoutMin = 0;
    var totalStrengthVolumeKg = 0;
    var totalCardioKcal = 0;
    var totalProteinMetDays = 0;
    var totalWaterMetDays = 0;
    var totalGoodSleepDays = 0;

    var weekStart = Calc.addDays(todayStr, -6);
    var weekWorkoutDays = 0;
    var weekProteinMetDays = 0;
    var weekGoodSleepDays = 0;
    var weekDietCompleteDays = 0;
    var weekWaterMetDays = 0;

    for (var i = 0; i < activeDates.length; i++) {
      var d = activeDates[i];
      var daySum = Calc.summarizeDay(d, state, idx);
      var inWeek = d >= weekStart && d <= todayStr;

      if (daySum.hasDietLogs) totalXp += 10;
      if (daySum.isDietComplete) {
        totalXp += 20;
        if (inWeek) weekDietCompleteDays += 1;
      }
      if (daySum.hasDietLogs && daySum.targets.proteinG > 0 && daySum.proteinG >= daySum.targets.proteinG * 0.9) {
        totalXp += 25;
        totalProteinMetDays += 1;
        if (inWeek) weekProteinMetDays += 1;
      }

      if (daySum.workoutCount > 0) {
        totalXp += Math.min(2, daySum.workoutCount) * 35;
        totalWorkoutSessions += daySum.workoutCount;
        totalStrengthVolumeKg = round0(totalStrengthVolumeKg + daySum.strengthVolumeKg);
        if (inWeek) weekWorkoutDays += 1;
        var dayWos = (idx.workoutByDate && idx.workoutByDate[d]) || [];
        for (var wi = 0; wi < dayWos.length; wi++) {
          var wItem = dayWos[wi];
          var dur = Number(wItem.durationMin) || (wItem.type === 'strength' ? Math.round(((wItem.sets || []).length) * 2.5) : 30);
          totalWorkoutMin += dur;
          if (wItem.type === 'cardio') {
            totalCardioKcal += Calc.getWorkoutNetKcal(wItem, daySum.effectiveWeightKg);
          }
        }
      }

      if (daySum.bodyLog) totalXp += 10;

      if (daySum.mainSleep) {
        var mMin = Calc.calculateSleepDurationMin(daySum.mainSleep.bedTime, daySum.mainSleep.wakeTime, daySum.mainSleep.bedDate, daySum.mainSleep.wakeDate) || 0;
        if (mMin >= 420) {
          totalXp += 20;
          totalGoodSleepDays += 1;
          if (inWeek) weekGoodSleepDays += 1;
        } else if (mMin > 0) {
          totalXp += 10;
        }
      }

      var wMl = getWaterMlForDate(d, state, idx);
      var wTarget = getWaterTargetMl(daySum.effectiveWeightKg);
      if (wMl >= wTarget) {
        totalXp += 15;
        totalWaterMetDays += 1;
        if (inWeek) weekWaterMetDays += 1;
      }
    }

    var prList = getAllStrengthPRs((state && state.workoutLogs) || []);
    totalXp += prList.length * 40;

    // Level resolution (Lv.1 .. Lv.30)
    var level = 1;
    while (level < 30 && totalXp >= getLevelThreshold(level + 1)) {
      level += 1;
    }
    var curFloor = getLevelThreshold(level);
    var nextFloor = level < 30 ? getLevelThreshold(level + 1) : curFloor + 1000;
    var inLevelXp = totalXp - curFloor;
    var needXp = Math.max(1, nextFloor - curFloor);
    var levelPct = clamp(Math.round((inLevelXp / needXp) * 100), 0, 100);

    // Consecutive active streak ending today (or yesterday if today hasn't started yet)
    var streakDays = 0;
    var cursor = dateSet[todayStr] ? todayStr : Calc.addDays(todayStr, -1);
    while (dateSet[cursor]) {
      streakDays += 1;
      cursor = Calc.addDays(cursor, -1);
    }

    // Today's daily tasks
    var todayScores = computeDailyScores(todayStr, state, idx);
    var todaySum = todayScores.summary;
    var proteinMetToday = todaySum.hasDietLogs && todaySum.targets.proteinG > 0 && todaySum.proteinG >= todaySum.targets.proteinG * 0.9;

    var dailyTasks = [
      {
        id: 'task-diet',
        title: '记录今日饮食并打卡',
        xp: 30,
        done: todaySum.isDietComplete,
        progressText: todaySum.isDietComplete ? '已完成' : (todaySum.hasDietLogs ? '已记 ' + todaySum.intakeKcal + ' kcal' : '待记录'),
        nav: 'diet'
      },
      {
        id: 'task-protein',
        title: '蛋白质达到目标 90%',
        xp: 25,
        done: proteinMetToday,
        progressText: todaySum.proteinG + '/' + todaySum.targets.proteinG + 'g',
        nav: 'diet'
      },
      {
        id: 'task-workout',
        title: '完成 1 次力量或有氧训练',
        xp: 35,
        done: todaySum.workoutCount > 0,
        progressText: todaySum.workoutCount > 0 ? '已完成 ' + todaySum.workoutCount + ' 项' : '0/1 次',
        nav: 'workout'
      },
      {
        id: 'task-water',
        title: '今日饮水达标',
        xp: 15,
        done: todayScores.water.ml >= todayScores.water.targetMl,
        progressText: todayScores.water.ml + '/' + todayScores.water.targetMl + ' ml',
        nav: 'water'
      },
      {
        id: 'task-sleep',
        title: '记录昨晚睡眠（≥7h 满额）',
        xp: 20,
        done: Boolean(todaySum.mainSleep),
        progressText: todaySum.mainSleep ? Math.floor(todayScores.sleep.mainSleepMin / 60) + 'h ' + (todayScores.sleep.mainSleepMin % 60) + 'm' : '待记录',
        nav: 'sleep'
      },
      {
        id: 'task-body',
        title: '记录今日体重',
        xp: 10,
        done: Boolean(todaySum.bodyLog),
        progressText: todaySum.bodyLog ? todaySum.bodyLog.weightKg + ' kg' : '待记录',
        nav: 'body'
      }
    ];

    var weeklyTasks = [
      { id: 'wk-workout', title: '近 7 天训练满 3 天', current: weekWorkoutDays, target: 3, done: weekWorkoutDays >= 3, nav: 'workout' },
      { id: 'wk-protein', title: '近 7 天蛋白达标 4 天', current: weekProteinMetDays, target: 4, done: weekProteinMetDays >= 4, nav: 'diet' },
      { id: 'wk-sleep', title: '近 7 天睡满 7 小时 5 晚', current: weekGoodSleepDays, target: 5, done: weekGoodSleepDays >= 5, nav: 'sleep' },
      { id: 'wk-water', title: '近 7 天饮水达标 4 天', current: weekWaterMetDays, target: 4, done: weekWaterMetDays >= 4, nav: 'water' }
    ];

    var badges = [
      { id: 'b-streak-3', name: '3天连击', desc: '连续记录 3 天', unlocked: streakDays >= 3 || activeDates.length >= 3, tone: 'teal' },
      { id: 'b-streak-7', name: '一周自律', desc: '连续记录 7 天', unlocked: streakDays >= 7 || activeDates.length >= 7, tone: 'emerald' },
      { id: 'b-pr-1', name: '破纪录者', desc: '建立首个力量 PR', unlocked: prList.length >= 1, tone: 'amber' },
      { id: 'b-vol-10k', name: '十吨铁人', desc: '累计力量容量 ≥ 10,000 kg', unlocked: totalStrengthVolumeKg >= 10000, tone: 'indigo' },
      { id: 'b-pro-5', name: '蛋白达人', desc: '累计蛋白达标 5 天', unlocked: totalProteinMetDays >= 5, tone: 'teal' },
      { id: 'b-sleep-5', name: '优质睡眠', desc: '累计睡满 7h 达 5 晚', unlocked: totalGoodSleepDays >= 5, tone: 'sky' }
    ];

    var dailyDoneCount = dailyTasks.filter(function (x) { return x.done; }).length;
    var todayEarnedXp = dailyTasks.reduce(function (acc, t) { return acc + (t.done ? t.xp : 0); }, 0);

    return {
      level: level,
      title: getLevelTitle(level),
      totalXp: totalXp,
      inLevelXp: inLevelXp,
      needXp: needXp,
      xpToNext: Math.max(0, nextFloor - totalXp),
      levelPct: levelPct,
      streakDays: streakDays,
      totalActiveDays: activeDates.length,
      dailyTasks: dailyTasks,
      dailyDoneCount: dailyDoneCount,
      todayEarnedXp: todayEarnedXp,
      weeklyTasks: weeklyTasks,
      badges: badges,
      prList: prList,
      allData: {
        totalActiveDays: activeDates.length,
        totalWorkoutDays: workoutDates.length,
        totalWorkoutSessions: totalWorkoutSessions,
        totalWorkoutMin: round0(totalWorkoutMin),
        totalStrengthVolumeKg: round0(totalStrengthVolumeKg),
        totalCardioKcal: round0(totalCardioKcal),
        totalDietLogs: ((state && state.dietLogs) || []).length,
        totalBodyLogs: ((state && state.bodyLogs) || []).length,
        totalSleepLogs: ((state && state.sleepLogs) || []).length,
        totalWaterMetDays: totalWaterMetDays,
        prCount: prList.length
      }
    };
  }

  /**
   * Persistent local Smart AI Insight generator for each scope.
   * Zero-latency offline diagnosis with concrete numbers & actionable next step.
   */
  function generateInsights(scope, dateStr, state, stateIndex) {
    var scores = computeDailyScores(dateStr, state, stateIndex);
    var summary = scores.summary;
    var t = summary.targets;
    var goalMode = summary.profile.goalMode || 'maintain';
    var goalLabel = (Calc.GOAL_DEFAULTS[goalMode] || Calc.GOAL_DEFAULTS.maintain).label;
    var load = scores.workout.load;
    var muscle7 = computeMuscleHeatmap(dateStr, state, 7);
    var wt7 = Calc.getWeightTrendPoints((state && state.bodyLogs) || [], dateStr, 7);

    // Pending quick-log items for Today overview
    var pendingItems = [];
    if (!summary.mainSleep) {
      pendingItems.push({ id: 'sleep', icon: 'moon', title: '昨晚睡眠', sub: '补充昨晚的睡眠情况，解锁今日睡眠评分', actionLabel: '+ 记录', nav: 'sleep' });
    }
    if (!summary.hasDietLogs) {
      var sugMeal = Calc.suggestMealTypeByHour(new Date().getHours());
      var mealName = sugMeal === 'breakfast' ? '早餐' : sugMeal === 'lunch' ? '午餐' : sugMeal === 'dinner' ? '晚餐' : '加餐';
      pendingItems.push({ id: 'diet', icon: 'diet', title: mealName, sub: '记录今天的第一餐，开启营养与热量诊断', actionLabel: '+ 记录', nav: 'add_food_' + sugMeal });
    } else if (!summary.isDietComplete) {
      pendingItems.push({ id: 'diet-complete', icon: 'diet', title: '饮食打卡', sub: '今日已记 ' + summary.intakeKcal + ' kcal，记录完毕后记得点「记完打卡」', actionLabel: '去饮食', nav: 'diet' });
    }
    if (scores.water.ml < scores.water.targetMl) {
      pendingItems.push({ id: 'water', icon: 'water', title: '饮水补给', sub: '今日已喝 ' + scores.water.ml + ' / ' + scores.water.targetMl + ' ml，顺手补一杯水', actionLabel: '+250ml', nav: 'add_water_250' });
    }
    if (!summary.bodyLog) {
      pendingItems.push({ id: 'body', icon: 'body', title: '今日体重', sub: '晨起空腹称重最准确，持续追踪趋势更稳', actionLabel: '+ 记录', nav: 'body' });
    }

    var bullets = [];
    var headline = '';
    var detail = '';
    var action = null;

    if (scope === 'diet') {
      var proGap = Math.max(0, round1(t.proteinG - summary.proteinG));
      var remainKcal = t.targetKcal - summary.intakeKcal;
      if (!summary.hasDietLogs) {
        headline = '记录今日饮食，即刻获取热量与营养结构分析';
        detail = '你当前目标为「' + goalLabel + '」，今日预算 ' + t.targetKcal + ' kcal，蛋白质目标 ' + t.proteinG + 'g。';
        action = { label: '去记一餐', nav: 'add_food_auto' };
      } else if (remainKcal < -180 && goalMode === 'fat_loss') {
        headline = '今日已超出减脂预算 ' + Math.abs(remainKcal) + ' kcal，晚餐建议控油控碳';
        detail = '目前摄入 ' + summary.intakeKcal + ' kcal（预算 ' + t.targetKcal + ' kcal），可通过 25 分钟快走/爬坡消化约 160–220 kcal。';
        action = { label: '补记有氧', nav: 'workout' };
      } else if (proGap >= 25) {
        var chickenG = Math.round((proGap / 31) * 100 / 10) * 10;
        headline = '蛋白质还差 ' + proGap + 'g 达标，剩余热量空间 ' + Math.max(0, remainKcal) + ' kcal';
        detail = '优先补充高蛋白低脂食物（约 ' + chickenG + 'g 熟鸡胸/牛肉，或 ' + Math.max(1, Math.round(proGap / 24)) + ' 勺蛋白粉），避免热量用完但蛋白不够。';
        action = { label: '补充蛋白', nav: 'add_food_auto' };
      } else {
        headline = '营养结构很稳！蛋白质已达标，今日饮食评分 ' + scores.diet.score + ' 分';
        detail = '已摄入 ' + summary.intakeKcal + '/' + t.targetKcal + ' kcal，蛋白 ' + summary.proteinG + 'g、碳水 ' + summary.carbsG + 'g、脂肪 ' + summary.fatG + 'g。';
      }
      bullets = [
        '热量进度：' + summary.intakeKcal + ' / ' + t.targetKcal + ' kcal（' + (remainKcal >= 0 ? '还可摄入 ' + remainKcal : '超出 ' + Math.abs(remainKcal)) + ' kcal）',
        '蛋白质：' + summary.proteinG + ' / ' + t.proteinG + 'g（达标线 ≥ ' + Math.round(t.proteinG * 0.9) + 'g）',
        '今日饮水：' + scores.water.ml + ' / ' + scores.water.targetMl + ' ml（' + scores.water.pct + '%）'
      ];
    } else if (scope === 'workout') {
      if (summary.workoutCount > 0) {
        headline = '今日已完成 ' + summary.workoutCount + ' 项训练，净消耗 ' + summary.netExerciseKcal + ' kcal';
        detail = '近 7 天训练 ' + load.activeDays7 + ' 天，负荷比 ' + load.ratio + '（' + load.statusLabel + '）。' +
          (muscle7.untrained.length > 0 ? '近 7 天尚未覆盖：' + muscle7.untrained.slice(0, 3).join('、') + '，下次可优先安排。' : '近 7 天 6 大肌群已全面覆盖，分化很均衡！');
      } else if (load.activeDays7 === 0) {
        headline = '近 7 天暂无训练记录，体能处于下降区间';
        detail = '不需要一步到位，今天先做 3 组自重/器械训练或 20 分钟爬坡快走，即可立刻点亮训练评分与成长值。';
        action = { label: '+ 记训练', nav: 'add_workout' };
      } else {
        headline = '今天是恢复日，近 7 天已保持 ' + load.activeDays7 + ' 天训练节奏';
        detail = load.desc + (muscle7.untrained.length > 0 ? ' 下次训练建议重点安排：' + muscle7.untrained.slice(0, 2).join(' / ') + '。' : '');
        action = { label: '+ 记训练', nav: 'add_workout' };
      }
      bullets = [
        '近期负荷比：' + load.ratio + '（' + load.statusLabel + '）',
        '近 7 天力量有效组数：' + muscle7.totalSets + ' 组 · 总容量 ' + muscle7.totalVolumeKg + ' kg',
        '近 7 天有氧时长：' + load.recentCardioMin + ' 分钟'
      ];
    } else if (scope === 'sleep') {
      var sleep7 = [];
      for (var si = 6; si >= 0; si--) {
        var sd = Calc.addDays(dateStr, -si);
        var sList = (stateIndex && stateIndex.sleepByDate && stateIndex.sleepByDate[sd]) || [];
        var mainS = sList.find(function (x) { return x.isMain; }) || sList[0];
        if (mainS) sleep7.push(mainS.bedTime);
      }
      var reg = Calc.calculateSleepRegularity(sleep7);
      if (!summary.mainSleep) {
        headline = '补记昨晚睡眠，即可解锁今日恢复评分与作息规律分析';
        detail = '睡眠时长直接影响减脂期食欲激素与力量恢复，建议每天睡满 7–8 小时。';
      } else if (scores.sleep.mainSleepMin < 420) {
        headline = '昨晚仅睡 ' + Math.floor(scores.sleep.mainSleepMin / 60) + 'h ' + (scores.sleep.mainSleepMin % 60) + 'm，恢复略不足';
        detail = '低于 7 小时容易推高皮质醇与碳水渴望，建议今晚提前 30–45 分钟入睡，白天可安排 20 分钟小睡。';
      } else {
        headline = '昨晚睡眠达标（' + Math.floor(scores.sleep.mainSleepMin / 60) + 'h ' + (scores.sleep.mainSleepMin % 60) + 'm），睡眠评分 ' + scores.sleep.score + ' 分';
        detail = '近 7 天入睡节律「' + reg.label + '」' + (reg.madMin != null ? '（波动 ±' + reg.madMin + ' 分钟）' : '') + '，良好的恢复会显著提升训练表现。';
      }
      bullets = [
        '主睡眠时长：' + (summary.mainSleep ? Math.floor(scores.sleep.mainSleepMin / 60) + 'h ' + (scores.sleep.mainSleepMin % 60) + 'm' : '未记录'),
        '近 7 天作息规律：' + reg.label + (reg.madMin != null ? '（偏差 ' + reg.madMin + ' 分钟）' : ''),
        '睡眠质量：' + (summary.mainSleep ? summary.mainSleep.quality + '/5 分' : '未记录')
      ];
    } else {
      // Overview: pick highest-impact actionable signal across all dimensions
      var proLeft = Math.max(0, round0(t.proteinG - summary.proteinG));
      if (!summary.hasDietLogs && summary.workoutCount === 0 && !summary.mainSleep) {
        headline = '新的一天开始了，先记录昨晚睡眠或第一餐激活今日评分';
        detail = '你当前处于「' + goalLabel + '」模式，今日热量预算 ' + t.targetKcal + ' kcal、蛋白目标 ' + t.proteinG + 'g、饮水目标 ' + scores.water.targetMl + ' ml。';
      } else if (summary.hasDietLogs && proLeft >= 35) {
        headline = '今日蛋白质还差 ' + proLeft + 'g 达标，目前剩余热量 ' + Math.max(0, t.targetKcal - summary.intakeKcal) + ' kcal';
        detail = '饮食已记 ' + summary.intakeKcal + ' kcal，训练净消耗 ' + summary.netExerciseKcal + ' kcal；下一餐优先安排高蛋白食材，可拉高今日饮食分并完成每日任务。';
      } else if (load.activeDays7 === 0) {
        headline = '近 7 天尚未记录运动，今日安排一次训练可快速提升状态分';
        detail = '即使 20 分钟爬坡快走或 3 个复合力量动作，也能明显拉高日消耗并防止体能下滑。';
      } else if (summary.mainSleep && scores.sleep.mainSleepMin < 390) {
        headline = '昨晚睡眠偏短（' + Math.floor(scores.sleep.mainSleepMin / 60) + 'h ' + (scores.sleep.mainSleepMin % 60) + 'm），今天训练注意控制疲劳度';
        detail = '建议保持足够饮水（目标 ' + scores.water.targetMl + ' ml）与蛋白摄入，今晚尽量在 23:30 前入睡。';
      } else {
        var wtNote = wt7.deltaKg != null
          ? '近 7 天体重变化 ' + (wt7.deltaKg > 0 ? '+' : '') + wt7.deltaKg + ' kg，'
          : '';
        headline = '今日整体节奏在线' + (scores.overallScore != null ? '（综合 ' + scores.overallScore + ' 分）' : '') + '，继续保持！';
        detail = wtNote + '近 7 天训练 ' + load.activeDays7 + ' 天（' + load.statusLabel + '），今日已喝水 ' + scores.water.ml + '/' + scores.water.targetMl + ' ml。';
      }

      bullets = [
        '热量与蛋白：已摄入 ' + summary.intakeKcal + '/' + t.targetKcal + ' kcal · 蛋白 ' + summary.proteinG + '/' + t.proteinG + 'g',
        '训练状态：今日 ' + summary.netExerciseKcal + ' kcal · 近 7 天 ' + load.activeDays7 + ' 天（负荷比 ' + load.ratio + '，' + load.statusLabel + '）',
        '肌群覆盖：近 7 天已练 ' + muscle7.trainedCount + '/6 大肌群' + (muscle7.untrained.length > 0 ? '（待补：' + muscle7.untrained.slice(0, 3).join('、') + '）' : '（全覆盖）'),
        '饮水与睡眠：饮水 ' + scores.water.ml + '/' + scores.water.targetMl + ' ml · 昨晚主睡 ' + (summary.mainSleep ? Math.floor(scores.sleep.mainSleepMin / 60) + 'h ' + (scores.sleep.mainSleepMin % 60) + 'm' : '未记')
      ];
    }

    return {
      scope: scope,
      headline: headline,
      detail: detail,
      bullets: bullets,
      action: action,
      pendingItems: pendingItems,
      scores: scores
    };
  }

  /**
   * Build compact anonymized prompt context for optional BYOK remote AI deep analysis.
   */
  function buildAiPromptContext(scope, dateStr, state, stateIndex) {
    var local = generateInsights(scope, dateStr, state, stateIndex);
    var cap = computeBodyCapability(dateStr, state, stateIndex, 7);
    var prog = computeProgression(dateStr, state, stateIndex);
    var s = local.scores.summary;
    return [
      '你是专业、克制、鼓励型的中文健身与营养私教，请基于以下 FitPulse 用户真实数据给出 3 条具体、可执行、简短的洞察建议（总字数控制在 220 字以内，不用套话）：',
      '- 日期：' + dateStr + '，目标模式：' + ((Calc.GOAL_DEFAULTS[s.profile.goalMode] || {}).label || '维持') + '，等级：Lv.' + prog.level + '（连续 ' + prog.streakDays + ' 天）',
      '- 身体：体重 ' + s.effectiveWeightKg + 'kg' + (cap.bmi ? '，BMI ' + cap.bmi.bmi + '（' + cap.bmi.levelLabel + '）' : ''),
      '- 今日饮食：摄入 ' + s.intakeKcal + '/' + s.targets.targetKcal + ' kcal，蛋白 ' + s.proteinG + '/' + s.targets.proteinG + 'g，碳水 ' + s.carbsG + 'g，脂肪 ' + s.fatG + 'g，饮水 ' + local.scores.water.ml + '/' + local.scores.water.targetMl + 'ml',
      '- 今日训练：' + s.workoutCount + ' 项，净消耗 ' + s.netExerciseKcal + ' kcal，容量 ' + s.strengthVolumeKg + ' kg；近7天训练 ' + cap.load.activeDays7 + ' 天，负荷比 ' + cap.load.ratio + '（' + cap.load.statusLabel + '），未练肌群：' + (cap.muscle.untrained.join('、') || '无'),
      '- 昨晚主睡眠：' + (s.mainSleep ? Math.floor(local.scores.sleep.mainSleepMin / 60) + 'h' + (local.scores.sleep.mainSleepMin % 60) + 'm，质量 ' + s.mainSleep.quality + '/5' : '未记录'),
      '- 当前关注模块：' + scope
    ].join('\n');
  }

  function requestRemoteAiInsight(aiConfig, scope, dateStr, state, stateIndex, customQuestion) {
    if (!aiConfig || !aiConfig.apiKey || !aiConfig.baseUrl) {
      return Promise.reject(new Error('尚未配置 AI API Key'));
    }
    var base = String(aiConfig.baseUrl).replace(/\/+$/, '');
    var url = /\/chat\/completions$/i.test(base) ? base : (base + '/chat/completions');
    var prompt = buildAiPromptContext(scope, dateStr, state, stateIndex);
    if (customQuestion && String(customQuestion).trim()) {
      prompt += '\n- 用户补充提问：' + String(customQuestion).trim();
    }
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timerId = controller ? setTimeout(function () { controller.abort(); }, 20000) : null;

    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + String(aiConfig.apiKey).trim()
      },
      body: JSON.stringify({
        model: aiConfig.model || 'deepseek-chat',
        temperature: 0.6,
        max_tokens: 380,
        messages: [
          { role: 'system', content: '你是 FitPulse 内置健身与营养洞察教练，回答简洁、精准、有正反馈。' },
          { role: 'user', content: prompt }
        ]
      }),
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        if (timerId) clearTimeout(timerId);
        if (!res.ok) {
          return res.text().then(function (txt) {
            throw new Error('AI 接口返回错误 (' + res.status + ')：' + (txt || '').slice(0, 120));
          });
        }
        return res.json();
      })
      .then(function (data) {
        var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!text) throw new Error('AI 未返回有效内容');
        return String(text).trim();
      })
      .catch(function (err) {
        if (timerId) clearTimeout(timerId);
        if (err && err.name === 'AbortError') {
          throw new Error('AI 探查请求超时（20秒），请检查网络或接口地址');
        }
        throw err;
      });
  }

  return {
    MUSCLE_GROUPS_ORDER: MUSCLE_GROUPS_ORDER,
    getWaterTargetMl: getWaterTargetMl,
    getWaterMlForDate: getWaterMlForDate,
    getLevelThreshold: getLevelThreshold,
    getLevelTitle: getLevelTitle,
    computeBmiStatus: computeBmiStatus,
    computeTrainingLoad: computeTrainingLoad,
    computeDailyScores: computeDailyScores,
    computeMuscleHeatmap: computeMuscleHeatmap,
    computeBodyCapability: computeBodyCapability,
    getAllStrengthPRs: getAllStrengthPRs,
    detectNewStrengthPR: detectNewStrengthPR,
    computeProgression: computeProgression,
    generateInsights: generateInsights,
    buildAiPromptContext: buildAiPromptContext,
    requestRemoteAiInsight: requestRemoteAiInsight
  };
});
