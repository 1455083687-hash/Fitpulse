/**
 * Wall-clock accurate Gym Rest Timer for FitPulse (survives mobile tab backgrounding).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FitTimer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var totalSec = 90;
  var remainingSec = 90;
  var running = false;
  var endTimeMs = 0;
  var tickId = null;
  var listeners = [];
  var finishListeners = [];
  var audioCtx = null;

  function formatCountdown(sec) {
    var s = Math.max(0, Math.ceil(Number(sec) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function unlockAudio() {
    try {
      var Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
    } catch (_) {}
  }

  function playChime() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([120, 70, 140]);
      }
    } catch (_) {}
    try {
      var Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      var now = audioCtx.currentTime;
      [880, 1174.66].forEach(function (freq, idx) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.24);
      });
    } catch (_) {}
  }

  function getState() {
    var rem = running
      ? Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000))
      : remainingSec;
    return {
      totalSec: totalSec,
      remainingSec: rem,
      running: running,
      formatted: formatCountdown(rem)
    };
  }

  function notify() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](snap); } catch (_) {}
    }
  }

  function clearTicker() {
    if (tickId !== null) {
      clearInterval(tickId);
      tickId = null;
    }
  }

  function checkTick() {
    if (!running) return;
    var rem = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
    remainingSec = rem;
    if (rem <= 0) {
      running = false;
      clearTicker();
      playChime();
      notify();
      for (var i = 0; i < finishListeners.length; i++) {
        try { finishListeners[i](); } catch (_) {}
      }
      return;
    }
    notify();
  }

  function start(seconds) {
    unlockAudio();
    var dur = Math.max(5, Math.min(600, Math.round(Number(seconds) || totalSec || 90)));
    totalSec = dur;
    remainingSec = dur;
    endTimeMs = Date.now() + dur * 1000;
    running = true;
    clearTicker();
    tickId = setInterval(checkTick, 250);
    notify();
  }

  function pause() {
    if (!running) return;
    remainingSec = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
    running = false;
    clearTicker();
    notify();
  }

  function resume() {
    if (running) return;
    unlockAudio();
    if (remainingSec <= 0) remainingSec = totalSec || 90;
    endTimeMs = Date.now() + remainingSec * 1000;
    running = true;
    clearTicker();
    tickId = setInterval(checkTick, 250);
    notify();
  }

  function adjust(deltaSec) {
    var delta = Math.round(Number(deltaSec) || 0);
    if (running) {
      var cur = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
      var next = Math.max(5, Math.min(600, cur + delta));
      remainingSec = next;
      totalSec = Math.max(totalSec, next);
      endTimeMs = Date.now() + next * 1000;
    } else {
      remainingSec = Math.max(5, Math.min(600, remainingSec + delta));
      totalSec = remainingSec;
    }
    notify();
  }

  function stop() {
    running = false;
    remainingSec = totalSec || 90;
    clearTicker();
    notify();
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  function onFinish(fn) {
    if (typeof fn === 'function') finishListeners.push(fn);
    return function () {
      finishListeners = finishListeners.filter(function (f) { return f !== fn; });
    };
  }

  return {
    formatCountdown: formatCountdown,
    getState: getState,
    start: start,
    pause: pause,
    resume: resume,
    adjust: adjust,
    stop: stop,
    subscribe: subscribe,
    onFinish: onFinish
  };
});
