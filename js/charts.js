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

    var maxIdx = -1;
    var minIdx = -1;
    dailySummaries.forEach(function (d, idx) {
      if ((cutoffDate && d.date > cutoffDate) || d.intakeKcal <= 0) return;
      if (maxIdx === -1 || d.intakeKcal > dailySummaries[maxIdx].intakeKcal) maxIdx = idx;
      if (minIdx === -1 || d.intakeKcal < dailySummaries[minIdx].intakeKcal) minIdx = idx;
    });
    if (minIdx === maxIdx) minIdx = -1;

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
        var valTag = '';
        if (idx === maxIdx || idx === minIdx) {
          var pillW = 36;
          var pillH = 14;
          var px = Math.max(padX, Math.min(w - padX - pillW, cx - pillW / 2));
          var py = Math.max(2, by - pillH - 3);
          valTag = '<rect x="' + px.toFixed(1) + '" y="' + py.toFixed(1) + '" width="' + pillW + '" height="' + pillH + '" rx="4" fill="' + fill + '" />' +
            '<text x="' + (px + pillW / 2).toFixed(1) + '" y="' + (py + 10.5).toFixed(1) + '" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle" class="chart-pill-text">' + d.intakeKcal + '</text>';
        } else {
          valTag = '<text x="' + cx.toFixed(1) + '" y="' + Math.max(11, by - 4).toFixed(1) + '" fill="var(--text-secondary)" font-size="8.5" text-anchor="middle">' + d.intakeKcal + '</text>';
        }
        inner = '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + fill + '" fill-opacity="' + opacity + '" />' +
          valTag +
          dayLbl;
      }
      return '<g class="chart-hit" data-chart-date="' + d.date + '" role="button" tabindex="0" aria-label="查看 ' + d.date + ' 热量记录">' +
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
        return '<g class="chart-hit" data-chart-date="' + p.date + '" role="button" tabindex="0" aria-label="查看 ' + p.date + ' 体重 ' + p.val + ' kg">' +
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
      return '<g class="chart-hit" data-chart-date="' + pt.date + '" role="button" tabindex="0" aria-label="查看 ' + pt.date + ' 体重 ' + pt.val + ' kg">' +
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
      return '<g class="chart-hit" data-chart-date="' + pt.date + '" role="button" tabindex="0" aria-label="查看 ' + pt.date + ' 训练数据 ' + pt.val + '">' +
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

  function polarPt(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPathD(cx, cy, r, startDeg, endDeg) {
    var s = polarPt(cx, cy, r, startDeg);
    var e = polarPt(cx, cy, r, endDeg);
    var large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return 'M ' + s.x.toFixed(2) + ' ' + s.y.toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + e.x.toFixed(2) + ' ' + e.y.toFixed(2);
  }

  function renderMiniGaugeSvg(score, colorVar, iconSvg) {
    var hasScore = typeof score === 'number' && !isNaN(score);
    var pct = hasScore ? Math.max(0, Math.min(100, score)) / 100 : 0;
    var r = 34;
    var cx = 44;
    var cy = 44;
    var startDeg = -125;
    var endDeg = 125;
    var trackD = arcPathD(cx, cy, r, startDeg, endDeg);
    var fillD = hasScore && pct > 0 ? arcPathD(cx, cy, r, startDeg, startDeg + Math.max(0.03, pct) * (endDeg - startDeg)) : '';
    return '' +
      '<svg class="mini-gauge-svg" viewBox="0 0 88 82" aria-hidden="true">' +
        '<path d="' + trackD + '" fill="none" stroke="var(--track-bg)" stroke-width="5.5" stroke-linecap="round" />' +
        (fillD ? '<path d="' + fillD + '" fill="none" stroke="' + colorVar + '" stroke-width="5.5" stroke-linecap="round" />' : '') +
        '<text x="' + cx + '" y="49" text-anchor="middle" class="num" fill="var(--text-primary)" font-size="' + (hasScore ? '22' : '18') + '" font-weight="800">' + (hasScore ? score : '--') + '</text>' +
        (iconSvg ? '<g transform="translate(36, 61)">' + iconSvg + '</g>' : '') +
      '</svg>';
  }

  function renderHeroGaugeSvg(score, label, colorVar) {
    var hasScore = typeof score === 'number' && !isNaN(score);
    var pct = hasScore ? Math.max(0, Math.min(100, score)) / 100 : 0;
    var r = 72;
    var cx = 96;
    var cy = 90;
    var startDeg = -105;
    var endDeg = 105;
    var trackD = arcPathD(cx, cy, r, startDeg, endDeg);
    var fillD = hasScore && pct > 0 ? arcPathD(cx, cy, r, startDeg, startDeg + Math.max(0.03, pct) * (endDeg - startDeg)) : '';
    var unitX = cx + (hasScore ? (score >= 100 ? 38 : score >= 10 ? 30 : 20) : 24);
    return '' +
      '<svg class="hero-gauge-svg" viewBox="0 0 192 114" aria-hidden="true">' +
        '<path d="' + trackD + '" fill="none" stroke="var(--track-bg)" stroke-width="13" stroke-linecap="butt" />' +
        (fillD ? '<path d="' + fillD + '" fill="none" stroke="' + colorVar + '" stroke-width="13" stroke-linecap="butt" />' : '') +
        '<text x="' + cx + '" y="60" text-anchor="middle" fill="' + colorVar + '" font-size="12" font-weight="700">' + label + '</text>' +
        '<text x="' + cx + '" y="99" text-anchor="middle" class="num" fill="var(--text-primary)" font-size="36" font-weight="800">' + (hasScore ? score : '--') + '</text>' +
        '<text x="' + unitX + '" y="97" text-anchor="start" fill="var(--text-secondary)" font-size="12" font-weight="600">分</text>' +
      '</svg>';
  }

  function renderMacroDonutSvg(proteinG, carbsG, fatG) {
    var pK = (Number(proteinG) || 0) * 4;
    var cK = (Number(carbsG) || 0) * 4;
    var fK = (Number(fatG) || 0) * 9;
    var total = pK + cK + fK;
    var r = 34;
    var c = 2 * Math.PI * r;
    if (total <= 0) {
      return '<svg class="donut-svg" viewBox="0 0 92 92" aria-hidden="true">' +
        '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="var(--track-bg)" stroke-width="11" />' +
      '</svg>';
    }
    var pLen = (pK / total) * c;
    var cLen = (cK / total) * c;
    var fLen = (fK / total) * c;
    return '' +
      '<svg class="donut-svg" viewBox="0 0 92 92" aria-hidden="true">' +
        '<g transform="rotate(-90 46 46)">' +
          '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="var(--accent-sky)" stroke-width="11" stroke-dasharray="' + cLen.toFixed(1) + ' ' + c.toFixed(1) + '" stroke-dashoffset="0" />' +
          '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="var(--accent-teal)" stroke-width="11" stroke-dasharray="' + pLen.toFixed(1) + ' ' + c.toFixed(1) + '" stroke-dashoffset="' + (-cLen).toFixed(1) + '" />' +
          '<circle cx="46" cy="46" r="' + r + '" fill="none" stroke="var(--accent-amber)" stroke-width="11" stroke-dasharray="' + fLen.toFixed(1) + ' ' + c.toFixed(1) + '" stroke-dashoffset="' + (-(cLen + pLen)).toFixed(1) + '" />' +
        '</g>' +
      '</svg>';
  }

  function renderWaterBottleSvg(pct) {
    var p = Math.max(0, Math.min(100, Number(pct) || 0));
    var bodyTop = 18;
    var bodyH = 54;
    var fillH = (p / 100) * bodyH;
    var fillY = bodyTop + bodyH - fillH;
    return '' +
      '<svg class="water-bottle-svg" viewBox="0 0 54 78" aria-hidden="true">' +
        '<defs><clipPath id="fpBottleClip"><rect x="9" y="18" width="36" height="54" rx="9" /></clipPath></defs>' +
        '<rect x="19" y="5" width="16" height="7" rx="2.5" fill="var(--text-muted)" opacity="0.55" />' +
        '<rect x="16" y="12" width="22" height="6" rx="2" fill="var(--track-bg)" />' +
        '<rect x="9" y="18" width="36" height="54" rx="9" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.4" />' +
        '<g clip-path="url(#fpBottleClip)">' +
          (fillH > 0 ? '<rect x="9" y="' + fillY.toFixed(1) + '" width="36" height="' + (fillH + 2).toFixed(1) + '" fill="var(--accent-sky)" opacity="0.78" />' : '') +
          (fillH > 4 ? '<path d="M 9 ' + fillY.toFixed(1) + ' Q 18 ' + (fillY - 3).toFixed(1) + ', 27 ' + fillY.toFixed(1) + ' T 45 ' + fillY.toFixed(1) + ' L 45 ' + (fillY + 5).toFixed(1) + ' L 9 ' + (fillY + 5).toFixed(1) + ' Z" fill="var(--accent-sky)" opacity="0.95" />' : '') +
        '</g>' +
        '<line x1="15" y1="30" x2="15" y2="62" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.4" />' +
      '</svg>';
  }

  function renderMuscleHeatmapSvg(groupsMap) {
    function lvlColor(gName) {
      var lv = (groupsMap && groupsMap[gName] && groupsMap[gName].level) || 0;
      if (lv === 3) return 'var(--muscle-3)';
      if (lv === 2) return 'var(--muscle-2)';
      if (lv === 1) return 'var(--muscle-1)';
      return 'var(--muscle-0)';
    }
    var cChest = lvlColor('胸');
    var cBack = lvlColor('背');
    var cLegs = lvlColor('腿');
    var cShoulders = lvlColor('肩');
    var cArms = lvlColor('手臂');
    var cCore = lvlColor('核心');
    return '' +
      '<svg class="muscle-map-svg" viewBox="0 0 300 205" role="img" aria-label="人体前后肌群热力图">' +
        '<g transform="translate(18, 6)">' +
          '<text x="60" y="196" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-weight="600">正面</text>' +
          '<circle cx="60" cy="18" r="11" fill="var(--body-base)" />' +
          '<rect x="55" y="28" width="10" height="7" rx="3" fill="var(--body-base)" />' +
          '<path d="M 38 38 Q 60 33 82 38 L 78 92 Q 60 98 42 92 Z" fill="var(--body-base)" />' +
          '<ellipse cx="34" cy="45" rx="9" ry="7.5" fill="' + cShoulders + '" class="m-zone" data-inspect-muscle="肩" role="button" tabindex="0" aria-label="查看肩部训练明细" />' +
          '<ellipse cx="86" cy="45" rx="9" ry="7.5" fill="' + cShoulders + '" class="m-zone" data-inspect-muscle="肩" role="button" tabindex="0" aria-label="查看肩部训练明细" />' +
          '<path d="M 41 42 Q 50 40 59 44 L 58 60 Q 48 62 40 56 Z" fill="' + cChest + '" class="m-zone" data-inspect-muscle="胸" role="button" tabindex="0" aria-label="查看胸部训练明细" />' +
          '<path d="M 79 42 Q 70 40 61 44 L 62 60 Q 72 62 80 56 Z" fill="' + cChest + '" class="m-zone" data-inspect-muscle="胸" role="button" tabindex="0" aria-label="查看胸部训练明细" />' +
          '<rect x="48" y="63" width="24" height="28" rx="6" fill="' + cCore + '" class="m-zone" data-inspect-muscle="核心" role="button" tabindex="0" aria-label="查看核心训练明细" />' +
          '<line x1="60" y1="64" x2="60" y2="90" stroke="var(--bg-card)" stroke-width="1.2" opacity="0.7" />' +
          '<line x1="49" y1="72" x2="71" y2="72" stroke="var(--bg-card)" stroke-width="1" opacity="0.7" />' +
          '<line x1="49" y1="81" x2="71" y2="81" stroke="var(--bg-card)" stroke-width="1" opacity="0.7" />' +
          '<path d="M 27 52 L 36 52 L 33 98 L 23 96 Z" fill="' + cArms + '" class="m-zone" data-inspect-muscle="手臂" role="button" tabindex="0" aria-label="查看手臂训练明细" />' +
          '<path d="M 93 52 L 84 52 L 87 98 L 97 96 Z" fill="' + cArms + '" class="m-zone" data-inspect-muscle="手臂" role="button" tabindex="0" aria-label="查看手臂训练明细" />' +
          '<path d="M 42 96 L 58 96 L 56 144 L 44 144 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 78 96 L 62 96 L 64 144 L 76 144 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 45 147 L 55 147 L 54 180 L 46 180 Z" fill="' + cLegs + '" opacity="0.82" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 75 147 L 65 147 L 66 180 L 74 180 Z" fill="' + cLegs + '" opacity="0.82" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
        '</g>' +
        '<g transform="translate(162, 6)">' +
          '<text x="60" y="196" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-weight="600">背面</text>' +
          '<circle cx="60" cy="18" r="11" fill="var(--body-base)" />' +
          '<rect x="55" y="28" width="10" height="7" rx="3" fill="var(--body-base)" />' +
          '<path d="M 38 38 Q 60 33 82 38 L 78 92 Q 60 98 42 92 Z" fill="var(--body-base)" />' +
          '<ellipse cx="34" cy="45" rx="9" ry="7.5" fill="' + cShoulders + '" class="m-zone" data-inspect-muscle="肩" role="button" tabindex="0" aria-label="查看肩部训练明细" />' +
          '<ellipse cx="86" cy="45" rx="9" ry="7.5" fill="' + cShoulders + '" class="m-zone" data-inspect-muscle="肩" role="button" tabindex="0" aria-label="查看肩部训练明细" />' +
          '<path d="M 46 37 L 74 37 L 80 56 L 73 84 L 60 88 L 47 84 L 40 56 Z" fill="' + cBack + '" class="m-zone" data-inspect-muscle="背" role="button" tabindex="0" aria-label="查看背部训练明细" />' +
          '<line x1="60" y1="39" x2="60" y2="86" stroke="var(--bg-card)" stroke-width="1.3" opacity="0.65" />' +
          '<path d="M 27 52 L 36 52 L 33 98 L 23 96 Z" fill="' + cArms + '" class="m-zone" data-inspect-muscle="手臂" role="button" tabindex="0" aria-label="查看手臂训练明细" />' +
          '<path d="M 93 52 L 84 52 L 87 98 L 97 96 Z" fill="' + cArms + '" class="m-zone" data-inspect-muscle="手臂" role="button" tabindex="0" aria-label="查看手臂训练明细" />' +
          '<path d="M 42 92 Q 51 89 59 95 L 58 109 Q 48 112 42 106 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 78 92 Q 69 89 61 95 L 62 109 Q 72 112 78 106 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 43 111 L 57 111 L 55 144 L 45 144 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 77 111 L 63 111 L 65 144 L 75 144 Z" fill="' + cLegs + '" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 45 147 L 55 147 L 54 180 L 46 180 Z" fill="' + cLegs + '" opacity="0.82" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
          '<path d="M 75 147 L 65 147 L 66 180 L 74 180 Z" fill="' + cLegs + '" opacity="0.82" class="m-zone" data-inspect-muscle="腿" role="button" tabindex="0" aria-label="查看腿部训练明细" />' +
        '</g>' +
      '</svg>';
  }

  function renderWeightEditorialSvg(points, targetKg) {
    if (!points || points.length === 0) {
      return '<div class="empty-state">记录体重后即可展示趋势折线</div>';
    }
    var w = 360;
    var h = 148;
    var padL = 34;
    var padR = 26;
    var topY = 22;
    var botY = 122;

    var vals = points.map(function (p) { return p.weightKg; });
    var rawMin = Math.min.apply(null, vals);
    var rawMax = Math.max.apply(null, vals);
    var hasTarget = typeof targetKg === 'number' && Number.isFinite(targetKg) && targetKg >= 25 && targetKg <= 250;
    var refMin = hasTarget ? Math.min(rawMin, targetKg) : rawMin;
    var refMax = hasTarget ? Math.max(rawMax, targetKg) : rawMax;
    var pad = Math.max(0.8, (refMax - refMin) * 0.25);
    var minYVal = Math.floor((refMin - pad) * 10) / 10;
    var maxYVal = Math.ceil((refMax + pad) * 10) / 10;
    var span = Math.max(1.2, maxYVal - minYVal);

    function yAt(v) { return botY - ((v - minYVal) / span) * (botY - topY); }
    function xAt(i) {
      if (points.length === 1) return (padL + (w - padR)) / 2;
      return padL + (i / (points.length - 1)) * (w - padL - padR);
    }

    var minIdx = 0;
    var maxIdx = 0;
    for (var i = 1; i < points.length; i++) {
      if (points[i].weightKg <= points[minIdx].weightKg) minIdx = i;
      if (points[i].weightKg >= points[maxIdx].weightKg) maxIdx = i;
    }

    var gridHtml = [maxYVal, Math.round(((maxYVal + minYVal) / 2) * 10) / 10, minYVal].map(function (gv) {
      var gy = yAt(gv).toFixed(1);
      return '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="var(--border-subtle)" stroke-width="1" />' +
        '<text x="' + (padL - 6) + '" y="' + (Number(gy) + 3.5).toFixed(1) + '" text-anchor="end" fill="var(--text-muted)" font-size="9.5" class="num">' + gv.toFixed(0) + '</text>';
    }).join('');

    var targetHtml = '';
    if (hasTarget && targetKg >= minYVal && targetKg <= maxYVal) {
      var ty = yAt(targetKg).toFixed(1);
      targetHtml = '<line x1="' + padL + '" y1="' + ty + '" x2="' + (w - padR) + '" y2="' + ty + '" stroke="var(--accent-teal)" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.65" />' +
        '<text x="' + (padL + 2) + '" y="' + (Number(ty) - 4).toFixed(1) + '" fill="var(--accent-teal)" font-size="9" font-weight="600" class="num">目标 ' + targetKg + '</text>';
    }

    var lineD = points.map(function (p, idx) {
      return (idx === 0 ? 'M ' : 'L ') + xAt(idx).toFixed(1) + ' ' + yAt(p.weightKg).toFixed(1);
    }).join(' ');
    var areaD = points.length >= 2
      ? lineD + ' L ' + xAt(points.length - 1).toFixed(1) + ' ' + botY + ' L ' + xAt(0).toFixed(1) + ' ' + botY + ' Z'
      : '';

    function renderPill(idx, tagLabel, isBelow) {
      var px = xAt(idx);
      var py = yAt(points[idx].weightKg);
      var boxW = 42;
      var boxH = 26;
      var bx = Math.max(padL, Math.min(w - padR - boxW, px - boxW / 2));
      var by = isBelow ? Math.min(botY - boxH - 2, py + 7) : Math.max(2, py - boxH - 7);
      return '<g>' +
        '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + boxW + '" height="' + boxH + '" rx="5" fill="var(--accent-teal)" />' +
        '<text x="' + (bx + boxW / 2).toFixed(1) + '" y="' + (by + 10.5).toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-size="8.5" font-weight="600" class="chart-pill-text">' + tagLabel + '</text>' +
        '<text x="' + (bx + boxW / 2).toFixed(1) + '" y="' + (by + 21.5).toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700" class="num chart-pill-text">' + points[idx].weightKg.toFixed(1) + '</text>' +
      '</g>';
    }

    var pillsHtml = points.length >= 2 && minIdx !== maxIdx
      ? renderPill(minIdx, '最小', true) + renderPill(maxIdx, '最大', false)
      : renderPill(points.length - 1, '最新', false);

    var dotsHtml = points.map(function (p, idx) {
      var isKey = idx === minIdx || idx === maxIdx || idx === points.length - 1;
      return '<g class="chart-hit" data-chart-date="' + p.date + '" role="button" tabindex="0" aria-label="查看 ' + p.date + ' 体重 ' + p.weightKg.toFixed(1) + ' kg">' +
        '<circle cx="' + xAt(idx).toFixed(1) + '" cy="' + yAt(p.weightKg).toFixed(1) + '" r="10" fill="transparent" />' +
        '<circle cx="' + xAt(idx).toFixed(1) + '" cy="' + yAt(p.weightKg).toFixed(1) + '" r="' + (isKey ? 3.5 : 2.3) + '" fill="var(--bg-card)" stroke="var(--accent-teal)" stroke-width="' + (isKey ? 2.2 : 1.5) + '" />' +
      '</g>';
    }).join('');

    var firstDate = points[0].date.slice(5).replace('-', '/');
    var lastDate = points[points.length - 1].date.slice(5).replace('-', '/');
    var midDate = points.length >= 3 ? points[Math.floor(points.length / 2)].date.slice(5).replace('-', '/') : '';
    var xAxisHtml = '<text x="' + padL + '" y="142" text-anchor="start" fill="var(--text-muted)" font-size="9.5" class="num">' + firstDate + '</text>' +
      (midDate ? '<text x="' + ((padL + w - padR) / 2).toFixed(1) + '" y="142" text-anchor="middle" fill="var(--text-muted)" font-size="9.5" class="num">' + midDate + '</text>' : '') +
      '<text x="' + (w - padR) + '" y="142" text-anchor="end" fill="var(--text-muted)" font-size="9.5" class="num">' + lastDate + '</text>';

    return '' +
      '<svg class="chart-svg editorial-chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="体重趋势折线图">' +
        '<defs><linearGradient id="fpWtEdGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="var(--accent-teal)" stop-opacity="0.18" />' +
          '<stop offset="100%" stop-color="var(--accent-teal)" stop-opacity="0" />' +
        '</linearGradient></defs>' +
        gridHtml + targetHtml +
        (areaD ? '<path d="' + areaD + '" fill="url(#fpWtEdGrad)" />' : '') +
        (points.length >= 2 ? '<path d="' + lineD + '" fill="none" stroke="var(--accent-teal)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />' : '') +
        dotsHtml + pillsHtml + xAxisHtml +
      '</svg>';
  }

  return {
    renderWorkoutMiniBarsSvg: renderWorkoutMiniBarsSvg,
    renderWeightSparklineSvg: renderWeightSparklineSvg,
    renderCalorieSvg: renderCalorieSvg,
    renderWeightTrendSvg: renderWeightTrendSvg,
    renderExerciseProgressSvg: renderExerciseProgressSvg,
    renderMiniGaugeSvg: renderMiniGaugeSvg,
    renderHeroGaugeSvg: renderHeroGaugeSvg,
    renderMacroDonutSvg: renderMacroDonutSvg,
    renderWaterBottleSvg: renderWaterBottleSvg,
    renderMuscleHeatmapSvg: renderMuscleHeatmapSvg,
    renderWeightEditorialSvg: renderWeightEditorialSvg
  };
});
