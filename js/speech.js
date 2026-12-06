/* Text-to-speech for Listening, using the Web Speech API.
   Speaker codes in the data: N (narrator), M, M2, M3 (men), F, F2, F3 (women), I (interviewer = F). */
(function (root) {
  'use strict';
  var synth = root.speechSynthesis;
  var voices = [];
  var queue = [];
  var keep = [];          // keep utterances referenced (iOS garbage-collects them otherwise)
  var timer = null;
  var playing = false;
  var onDone = null, onTurn = null;
  var runId = 0;

  var FEMALE = /(kate|serena|martha|stephanie|fiona|moira|karen|tessa|samantha|victoria|susan|hazel|libby|sonia|maisie|emma|amy|olivia|female|woman|zira|catherine|veena|allison|ava|joanna|kendra|salli|nicky|sandy|shelley|grandma|flo)/i;
  var MALE = /(daniel|arthur|oliver|george|ryan|thomas|alex|fred|aaron|gordon|rishi|male|man\b|david|mark|james|brian|guy|lee|tom|rocko|eddy|reed|grandpa|ralph|albert)/i;

  function load() {
    if (!synth) return;
    voices = synth.getVoices() || [];
  }
  if (synth) {
    load();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', load);
    else synth.onvoiceschanged = load;
  }

  function englishVoices() {
    var en = voices.filter(function (v) { return /^en[-_]/i.test(v.lang) || v.lang === 'en'; });
    function rank(v) {
      var l = v.lang.replace('_', '-').toLowerCase();
      var r = l === 'en-gb' ? 0 : (l === 'en-ie' || l === 'en-au' || l === 'en-nz') ? 1 : 2;
      // Novelty voices on Apple devices sound odd: push them to the end.
      if (/(bad news|bells|boing|bubbles|cellos|wobble|good news|jester|organ|superstar|trinoids|whisper|zarvox|bahh|albert|hysterical)/i.test(v.name)) r += 5;
      if (/(enhanced|premium|neural|natural)/i.test(v.name)) r -= 0.5;
      return r;
    }
    return en.sort(function (a, b) { return rank(a) - rank(b); });
  }

  function gender(v) {
    if (FEMALE.test(v.name)) return 'F';
    if (MALE.test(v.name)) return 'M';
    return '?';
  }

  // Build a cast: speaker code -> {voice, pitch}
  function cast() {
    var en = englishVoices();
    var gb = en.filter(function (v) { return /^en[-_]gb/i.test(v.lang); });
    var pool = gb.length >= 2 ? gb.concat(en.filter(function (v) { return gb.indexOf(v) === -1; })) : en;
    var men = pool.filter(function (v) { return gender(v) === 'M'; });
    var women = pool.filter(function (v) { return gender(v) === 'F'; });
    var other = pool.filter(function (v) { return gender(v) === '?'; });
    if (!men.length) men = other.length ? other : pool;
    if (!women.length) women = other.length ? other : pool;
    function pick(list, i, basePitch) {
      var v = list.length ? list[i % list.length] : null;
      var round = list.length ? Math.floor(i / list.length) : i;
      return { voice: v, pitch: basePitch + round * 0.12 * (i % 2 ? -1 : 1) };
    }
    var c = {
      M: pick(men, 0, 0.95), M2: pick(men, 1, 0.9), M3: pick(men, 2, 1.0),
      F: pick(women, 0, 1.05), F2: pick(women, 1, 1.1), F3: pick(women, 2, 1.0),
      N: pick(gb.length ? gb : pool, 0, 1.0)
    };
    // If no real gender variety exists, separate speakers by pitch.
    if (men.length && women.length && men[0] === women[0]) {
      c.M.pitch = 0.8; c.M2.pitch = 0.7; c.M3.pitch = 0.9;
      c.F.pitch = 1.25; c.F2.pitch = 1.35; c.F3.pitch = 1.15;
    }
    c.I = c.F;
    return c;
  }

  function splitChunks(text) {
    // Short chunks avoid browsers silently stopping long utterances.
    var parts = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text];
    var out = [], cur = '';
    parts.forEach(function (p) {
      if ((cur + p).length > 220 && cur) { out.push(cur.trim()); cur = p; }
      else cur += p;
    });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /** turns: [{s:'F', t:'...'}]; opts: {rate, onDone, onTurn(i, n)} */
  function play(turns, opts) {
    if (!synth) { if (opts && opts.onDone) opts.onDone(false); return false; }
    stop(true);
    opts = opts || {};
    var c = cast();
    var rate = opts.rate || 0.95;
    queue = [];
    turns.forEach(function (turn, ti) {
      var who = c[turn.s] || c[turn.s.charAt(0)] || c.N;
      splitChunks(turn.t).forEach(function (chunk, ci) {
        queue.push({ text: chunk, who: who, pause: ci === 0 && ti > 0 ? (turn.s === turns[ti - 1].s ? 350 : 650) : 120, turn: ti });
      });
    });
    onDone = opts.onDone || null;
    onTurn = opts.onTurn || null;
    playing = true;
    var id = ++runId;
    next(id, 0, turns.length, rate, true);
    return true;
  }

  function next(id, i, nTurns, rate, first) {
    if (id !== runId) return;
    if (i >= queue.length) { finish(true); return; }
    var item = queue[i];
    var go = function () {
      if (id !== runId) return;
      var u = new SpeechSynthesisUtterance(item.text);
      if (item.who.voice) { u.voice = item.who.voice; u.lang = item.who.voice.lang; } else { u.lang = 'en-GB'; }
      u.pitch = Math.max(0.1, Math.min(2, item.who.pitch));
      u.rate = rate;
      u.onend = function () { next(id, i + 1, nTurns, rate, false); };
      u.onerror = function (e) {
        if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
        next(id, i + 1, nTurns, rate, false);
      };
      keep.push(u);
      if (keep.length > 20) keep.shift();
      if (onTurn) onTurn(item.turn, nTurns);
      synth.speak(u);
    };
    // The very first utterance must be spoken synchronously inside the tap (iOS).
    if (first) go(); else timer = setTimeout(go, item.pause);
  }

  function finish(ok) {
    playing = false;
    var cb = onDone; onDone = null;
    if (cb) cb(ok);
  }

  function stop(silent) {
    runId++;
    clearTimeout(timer);
    if (synth) synth.cancel();
    var was = playing;
    playing = false;
    if (!silent && was) finish(false); else onDone = null;
  }

  function describe() {
    load();
    var c = cast();
    var en = englishVoices();
    var gb = en.filter(function (v) { return /^en[-_]gb/i.test(v.lang); });
    return {
      supported: !!synth,
      total: voices.length,
      british: gb.length,
      cast: ['M', 'F', 'M2', 'F2'].map(function (k) {
        var v = c[k].voice;
        return k + ': ' + (v ? v.name + ' (' + v.lang + ')' : 'default') + ', pitch ' + c[k].pitch.toFixed(2);
      })
    };
  }

  root.Speech = { play: play, stop: stop, isPlaying: function () { return playing; }, describe: describe, supported: !!synth };
})(this);
