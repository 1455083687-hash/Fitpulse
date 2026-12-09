/**
 * SVG chart renderers for FitPulse (Today micro-charts + Cycle interactive & multi-range trends).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./calc.js'));
  } else {
    root.FitCharts = factory(root.FitCalc);
  }
})(typeof self !== 'undefined' ? self : this, function (Calc) {
  'use strict';

  function renderWorkoutMiniBarsSvg(activeDate, state, stateIndex) {
    var range = Calc.getCycleRange(activeDate, 'natural_week', activeDate);
    var vals = [];
    for (var i = 0; i < 7; i++) {
      var dStr = Calc.addDays(range.startDate, i);
      var daySum = Calc.summarizeDay(dStr, state, stateIndex);
      vals.push({ date: dStr, kcal: daySum.netExerciseKcal });
    }
    var maxV = Math.max(200, Math.max.apply(null, vals.map(function (v) { return v.kcal; })));
    var bars = vals.map(function (v, idx) {
      var x = 4 + idx * 18;
      var h = v.kcal > 0 ? Math.max(7, Math.round((v.kcal / maxV) * 30)) : 5;
      var y = 34 - h;
      var isAct = v.date === activeDate;
      var fill = v.kcal > 0 ? 'var(--accent-teal)' : 'var(--track-bg)';
      var op = isAct ? '1' : (v.kcal > 0 ? '0.58' : '0.9');
      return '<rect x="' + x + '" y="' + y + '" width="10" height="' + h + '" rx="5" fill="' + fill + '" fill-opacity="' + op + '" />';
    }).join('');
    return '<svg class="mini-bars-svg" viewBox="0 0 130 36" aria-hidden="true">' + bars + '</svg>';
  }

  function renderWeightSparklineSvg(activeDate, bodyLogs) {
    var sorted = (bodyLogs || [])
      .filter(function (b) { return typeof b.weightKg === 'number' && b.weightKg >= 25 && b.weightKg <= 250 && b.date <= activeDate; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .slice(-8);

    if (sorted.length < 2) {
      return '<svg class="sparkline-svg" viewBox="0 0 320 58" aria-hidden="true">' +
        '<line x1="8" y1="36" x2="312" y2="36" stroke="var(--accent-teal)" stroke-width="2.2" stroke-dasharray="5 4" opacity="0.45" />' +
        '<circle cx="160" cy="36" r="4" fill="var(--accent-teal)" />' +
      '</svg>';
    }

    var minW = Math.min.apply(null, sorted.map(function (p) { return p.weightKg; })) - 0.4;
    var maxW = Math.max.apply(null, sorted.map(function (p) { return p.weightKg; })) + 0.4;
    var span = Math.max(0.8, maxW - minW);
    var w = 320;
    var h = 58;
    var padX = 8;
    var topY = 8;
    var botY = 50;

    var pts = sorted.map(function (p, i) {
      var x = padX + (i / (sorted.length - 1)) * (w - padX * 2);
      var y = botY - ((p.weightKg - minW) / span) * (botY - topY);
      return { x: x, y: y };
    });

    var lineD = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (var j = 1; j < pts.length; j++) {
      var prev = pts[j - 1];
      var cur = pts[j];
      var cx = ((prev.x + cur.x) / 2).toFixed(1);
      lineD += ' C ' + cx + ' ' + prev.y.toFixed(1) + ', ' + cx + ' ' + cur.y.toFixed(1) + ', ' + cur.x.toFixed(1) + ' ' + cur.y.toFixed(1);
    }
    var areaD = lineD + ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + h + ' L ' + pts[0].x.toFixed(1) + ' ' + h + ' Z';
    var last = pts[pts.length - 1];

    return '<svg class="sparkline-svg" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
      '<defs><linearGradient id="wtAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="var(--accent-teal)" stop-opacity="0.24" />' +
        '<stop offset="100%" stop-color="var(--accent-teal)" stop-opacity="0" />' +
      '</linearGradient></defs>' +
      '<path d="' + areaD + '" fill="url(#wtAreaGrad)" />' +
      '<path d="' + lineD + '" fill="none" stroke="var(--accent-teal)" stroke-width="2.4" stroke-linecap="round" />' +
      '<circle cx="' + last.x.toFixed(1) + '" cy="' + last.y.toFixed(1) + '" r="4" fill="var(--accent-teal)" stroke="var(--bg-card)" stroke-width="2" />' +
    '</svg>';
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
      var hitX = (padX + slotW * idx).toFixed(1);
      var dayLbl = '<text x="' + cx.toFixed(1) + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + d.date.slice(8) + '日</text>';
      var inner;
      if ((cutoffDate && d.date > cutoffDate) || d.intakeKcal <= 0) {
        inner = '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + (botY - 3) + '" width="' + barW + '" height="3" rx="1.5" fill="rgba(148,163,184,0.16)" />' + dayLbl;
      } else {
        var bh = Math.max(4, (d.intakeKcal / maxVal) * chartH);
        var by = botY - bh;
        var overTarget = d.targets && d.intakeKcal > d.targets.targetKcal * 1.08;
        var fill = !d.isDietComplete
          ? 'var(--accent-amber)'
          : overTarget
            ? 'var(--accent-rose)'
            : 'var(--accent-teal)';
        var opacity = d.isDietComplete ? '0.92' : '0.55';
        inner = '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + fill + '" fill-opacity="' + opacity + '" />' +
          '<text x="' + cx.toFixed(1) + '" y="' + Math.max(11, by - 4).toFixed(1) + '" fill="var(--text-secondary)" font-size="8.5" text-anchor="middle">' + d.intakeKcal + '</text>' +
          dayLbl;
      }
      return '<g class="chart-hit" data-chart-date="' + d.date + '" role="button" tabindex="0">' +
        '<rect x="' + hitX + '" y="0" width="' + slotW.toFixed(1) + '" height="' + h + '" fill="transparent" />' +
        inner +
      '</g>';
    }).join('');

    return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="7天热量摄入柱状图">' +
      '<line x1="' + padX + '" y1="' + targetY + '" x2="' + (w - padX) + '" y2="' + targetY + '" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="4 3" opacity="0.65" />' +
      '<text x="' + (w - padX) + '" y="' + Math.max(10, Number(targetY) - 4) + '" fill="var(--text-muted)" font-size="8.5" text-anchor="end">目标 ≈ ' + avgTarget + '</text>' +
      bars +
    '</svg>';
  }

  function renderWeightTrendSvg(trendData, dailySummaries, cutoffDate) {
    var rangeDays = (trendData && trendData.rangeDays) || 7;
    if (rangeDays === 7 && Array.isArray(dailySummaries)) {
      var pts = [];
      dailySummaries.forEach(function (d, i) {
        if (cutoffDate && d.date > cutoffDate) return;
        if (d.bodyLog && typeof d.bodyLog.weightKg === 'number' && d.bodyLog.weightKg >= 25 && d.bodyLog.weightKg <= 250) {
          pts.push({ idx: i, date: d.date, val: d.bodyLog.weightKg });
        }
      });
      if (pts.length === 0) return '<div class="empty-state">本周期暂无体重数据</div>';
      var minW = Math.min.apply(null, pts.map(function (p) { return p.val; })) - 0.4;
      var maxW = Math.max.apply(null, pts.map(function (p) { return p.val; })) + 0.4;
      var span = Math.max(0.8, maxW - minW);

      var w = 360;
      var h = 114;
      var padX = 24;
      var padY = 18;

      function xPos(idx) { return padX + (idx / 6) * (w - padX * 2); }
      function yPos(val) { return h - padY - ((val - minW) / span) * (h - padY * 2); }

      var poly = pts.map(function (p) { return xPos(p.idx).toFixed(1) + ',' + yPos(p.val).toFixed(1); }).join(' ');
      var circles = pts.map(function (p) {
        var cx = xPos(p.idx).toFixed(1);
        var cy = yPos(p.val).toFixed(1);
        return '<g class="chart-hit" data-chart-date="' + p.date + '" role="button" tabindex="0">' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="12" fill="transparent" />' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="var(--accent-teal)" stroke="var(--bg-card)" stroke-width="2" />' +
          '<text x="' + cx + '" y="' + (Number(cy) - 8) + '" fill="var(--text-primary)" font-size="10" font-weight="600" text-anchor="middle">' + p.val + '</text>' +
        '</g>';
      }).join('');

      var labels = dailySummaries.map(function (d, idx) {
        return '<text x="' + xPos(idx).toFixed(1) + '" y="' + (h - 2) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + d.date.slice(8) + '日</text>';
      }).join('');

      return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="7天体重趋势图">' +
        '<polyline fill="none" stroke="var(--accent-teal)" stroke-width="2.2" points="' + poly + '" />' +
        circles + labels +
      '</svg>';
    }

    var points = (trendData && trendData.points) || [];
    if (points.length === 0) {
      return '<div class="empty-state">近 ' + rangeDays + ' 天暂无体重数据</div>';
    }

    var w2 = 360;
    var h2 = 122;
    var padX2 = 24;
    var topY2 = 20;
    var botY2 = h2 - 20;
    var minV = trendData.minKg - 0.5;
    var maxV = trendData.maxKg + 0.5;
    var span2 = Math.max(1.0, maxV - minV);
    var totalSpanDays = Math.max(1, Calc.diffDays(trendData.startDate, trendData.endDate));

    var mapped = points.map(function (p) {
      var rel = Calc.diffDays(trendData.startDate, p.date) / totalSpanDays;
      var x = padX2 + rel * (w2 - padX2 * 2);
      var y = botY2 - ((p.weightKg - minV) / span2) * (botY2 - topY2);
      return { x: x, y: y, date: p.date, val: p.weightKg };
    });

    var linePath = mapped.map(function (pt, idx) {
      return (idx === 0 ? 'M ' : 'L ') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
    }).join(' ');
    var areaPath = mapped.length >= 2
      ? linePath + ' L ' + mapped[mapped.length - 1].x.toFixed(1) + ' ' + botY2 + ' L ' + mapped[0].x.toFixed(1) + ' ' + botY2 + ' Z'
      : '';

    var dots = mapped.map(function (pt, idx) {
      var isEnd = idx === 0 || idx === mapped.length - 1;
      var r = isEnd ? 4 : 2.8;
      var labelHtml = '';
      if (idx === mapped.length - 1 || (idx === 0 && mapped.length > 1 && Math.abs(mapped[mapped.length - 1].x - pt.x) > 42)) {
        labelHtml = '<text x="' + pt.x.toFixed(1) + '" y="' + Math.max(11, pt.y - 7).toFixed(1) + '" fill="var(--text-primary)" font-size="9.5" font-weight="600" text-anchor="middle">' + pt.val + '</text>';
      }
      return '<g class="chart-hit" data-chart-date="' + pt.date + '" role="button" tabindex="0">' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="10" fill="transparent" />' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + r + '" fill="var(--accent-teal)" stroke="var(--bg-card)" stroke-width="1.5" />' +
        labelHtml +
      '</g>';
    }).join('');

    var midDate = Calc.addDays(trendData.startDate, Math.floor(totalSpanDays / 2));
    var xAxis = '<text x="' + padX2 + '" y="' + (h2 - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="start">' + trendData.startDate.slice(5) + '</text>' +
      '<text x="' + (w2 / 2) + '" y="' + (h2 - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + midDate.slice(5) + '</text>' +
      '<text x="' + (w2 - padX2) + '" y="' + (h2 - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="end">' + trendData.endDate.slice(5) + '</text>';

    return '<svg class="chart-svg" viewBox="0 0 ' + w2 + ' ' + h2 + '" role="img" aria-label="近' + rangeDays + '天体重趋势图">' +
      '<defs><linearGradient id="wtRangeGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="var(--accent-teal)" stop-opacity="0.22" />' +
        '<stop offset="100%" stop-color="var(--accent-teal)" stop-opacity="0" />' +
      '</linearGradient></defs>' +
      (areaPath ? '<path d="' + areaPath + '" fill="url(#wtRangeGrad)" />' : '') +
      (mapped.length >= 2 ? '<path d="' + linePath + '" fill="none" stroke="var(--accent-teal)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />' : '') +
      dots + xAxis +
    '</svg>';
  }

  function renderExerciseProgressSvg(seriesData, metric) {
    var mKey = metric || 'maxWeightKg';
    var points = (seriesData && seriesData.points) || [];
    if (points.length === 0) {
      return '<div class="empty-state">暂无该动作的历史训练数据</div>';
    }

    var vals = points.map(function (p) { return Number(p[mKey]) || 0; });
    var rawMin = Math.min.apply(null, vals);
    var rawMax = Math.max.apply(null, vals);
    var padVal = Math.max(2, (rawMax - rawMin) * 0.18);
    var minV = Math.max(0, rawMin - padVal);
    var maxV = rawMax + padVal;
    var span = Math.max(1, maxV - minV);

    var w = 360;
    var h = 122;
    var padX = 24;
    var topY = 22;
    var botY = h - 20;

    var mapped = points.map(function (p, i) {
      var ratio = points.length === 1 ? 0.5 : i / (points.length - 1);
      var x = padX + ratio * (w - padX * 2);
      var v = Number(p[mKey]) || 0;
      var y = botY - ((v - minV) / span) * (botY - topY);
      return { x: x, y: y, date: p.date, val: v };
    });

    var linePath = mapped.map(function (pt, idx) {
      return (idx === 0 ? 'M ' : 'L ') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
    }).join(' ');
    var areaPath = mapped.length >= 2
      ? linePath + ' L ' + mapped[mapped.length - 1].x.toFixed(1) + ' ' + botY + ' L ' + mapped[0].x.toFixed(1) + ' ' + botY + ' Z'
      : '';

    var prVal = rawMax;
    var dots = mapped.map(function (pt, idx) {
      var isPr = pt.val === prVal && prVal > 0;
      var showLabel = idx === mapped.length - 1 || (idx === 0 && mapped.length <= 8) || (isPr && mapped.length <= 12);
      var r = isPr ? 4.4 : 3.2;
      var fill = isPr ? 'var(--accent-amber)' : 'var(--accent-indigo)';
      return '<g class="chart-hit" data-chart-date="' + pt.date + '" role="button" tabindex="0">' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="10" fill="transparent" />' +
        '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="' + r + '" fill="' + fill + '" stroke="var(--bg-card)" stroke-width="1.6" />' +
        (showLabel ? '<text x="' + pt.x.toFixed(1) + '" y="' + Math.max(11, pt.y - 7).toFixed(1) + '" fill="' + (isPr ? 'var(--accent-amber)' : 'var(--text-primary)') + '" font-size="9" font-weight="600" text-anchor="middle">' + pt.val + '</text>' : '') +
      '</g>';
    }).join('');

    var firstDate = points[0].date.slice(5);
    var lastDate = points[points.length - 1].date.slice(5);
    var axisHtml = points.length === 1
      ? '<text x="' + (w / 2) + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="middle">' + firstDate + '</text>'
      : '<text x="' + padX + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="start">' + firstDate + '</text>' +
        '<text x="' + (w - padX) + '" y="' + (h - 3) + '" fill="var(--text-muted)" font-size="9" text-anchor="end">' + lastDate + '</text>';

    return '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="动作进步趋势图">' +
      '<defs><linearGradient id="exProgGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="var(--accent-indigo)" stop-opacity="0.22" />' +
        '<stop offset="100%" stop-color="var(--accent-indigo)" stop-opacity="0" />' +
      '</linearGradient></defs>' +
      (areaPath ? '<path d="' + areaPath + '" fill="url(#exProgGrad)" />' : '') +
      (mapped.length >= 2 ? '<path d="' + linePath + '" fill="none" stroke="var(--accent-indigo)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />' : '') +
      dots + axisHtml +
    '</svg>';
  }

  return {
    renderWorkoutMiniBarsSvg: renderWorkoutMiniBarsSvg,
    renderWeightSparklineSvg: renderWeightSparklineSvg,
    renderCalorieSvg: renderCalorieSvg,
    renderWeightTrendSvg: renderWeightTrendSvg,
    renderExerciseProgressSvg: renderExerciseProgressSvg
  };
});
