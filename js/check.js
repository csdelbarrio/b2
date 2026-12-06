/* Answer checking for B2. Works in the browser (window.Check) and in Node (require). */
(function (root) {
  'use strict';

  // Straight, curly and "accent" apostrophes all become a straight one.
  var APOS = /[‘’‛´`ʼʹ′]/g;

  function normalize(s) {
    if (s == null) return '';
    s = String(s);
    if (s.normalize) s = s.normalize('NFC');
    s = s.replace(APOS, "'")
      .replace(/[“”"]/g, '')
      .replace(/ /g, ' ')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.,;:!?]+|[.,;:!?]+$/g, '')
      .trim();
    return s;
  }

  // Answers may be stored as ["a", "b"] or "a|b" or a mix.
  function answerList(answers) {
    var list = Array.isArray(answers) ? answers : [answers];
    var out = [];
    list.forEach(function (a) {
      String(a).split('|').forEach(function (x) {
        x = x.trim();
        if (x) out.push(x);
      });
    });
    return out;
  }

  // Expand contractions so "didn't" and "did not" compare equal.
  function expand(s) {
    return (' ' + s + ' ')
      .replace(/\bwon't\b/g, 'will not')
      .replace(/\bshan't\b/g, 'shall not')
      .replace(/\bcan't\b/g, 'can not')
      .replace(/\bcannot\b/g, 'can not')
      .replace(/n't\b/g, ' not')
      .replace(/'ve\b/g, ' have')
      .replace(/'re\b/g, ' are')
      .replace(/'m\b/g, ' am')
      .replace(/'ll\b/g, ' will')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Cambridge rule: contractions count as two words.
  function countWords(s) {
    s = normalize(s);
    if (!s) return 0;
    return s.split(' ').reduce(function (n, w) {
      if (w === "can't" || w === "won't" || w === "shan't") return n + 2;
      return n + (w.indexOf("'") > 0 ? 2 : 1);
    }, 0);
  }

  // The key word must appear unchanged: "must've" keeps MUST, "needn't" keeps NEED,
  // but "cannot" does not keep CAN'T and "didn't" does not keep NOT.
  function hasWord(s, word) {
    var w = normalize(word);
    return normalize(s).split(' ').some(function (t) {
      return t === w || t === w + "n't" || (w.indexOf("'") === -1 && t.split("'")[0] === w && t.indexOf("'") > 0);
    });
  }

  function stripArticle(s) {
    return s.replace(/^(a|an|the) /, '');
  }

  /**
   * kind: 'word' (Part 2), 'form' (Part 3), 'kwt' (Part 4), 'gap' (Listening Part 2)
   * returns {ok, hint}
   */
  function check(kind, input, answers, opts) {
    opts = opts || {};
    var user = normalize(input);
    var list = answerList(answers).map(normalize);
    if (!user) return { ok: false, hint: 'No answer given.' };

    if (kind === 'word') {
      if (user.indexOf(' ') !== -1) {
        var single = list.indexOf(user) !== -1;
        return { ok: single, hint: single ? '' : 'Part 2 needs ONE word only.' };
      }
      return { ok: list.indexOf(user) !== -1, hint: '' };
    }

    if (kind === 'form') {
      return { ok: list.indexOf(user) !== -1, hint: '' };
    }

    if (kind === 'gap') {
      var u = stripArticle(user);
      var ok = list.some(function (a) { return stripArticle(a) === u || a === user; });
      return { ok: ok, hint: '' };
    }

    if (kind === 'kwt') {
      var n = countWords(user);
      var key = opts.key || '';
      var keyOk = key ? hasWord(user, key) : true;
      var match = list.some(function (a) { return expand(a) === expand(user); });
      var hint = '';
      if (!keyOk) hint = 'You must use the key word ' + key.toUpperCase() + ' unchanged.';
      else if (n < 2 || n > 5) hint = 'Your answer has ' + n + ' words (contractions count as two). Use 2–5 words.';
      return { ok: match && keyOk && n >= 2 && n <= 5, hint: hint, words: n };
    }

    return { ok: list.indexOf(user) !== -1, hint: '' };
  }

  // Longest common subsequence over tokens -> marks which model tokens the user had.
  function lcsMarks(a, b) {
    var n = a.length, m = b.length, i, j;
    var dp = [];
    for (i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var inA = new Array(n).fill(false), inB = new Array(m).fill(false);
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { inA[i] = true; inB[j] = true; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    return { len: dp[0][0], inA: inA, inB: inB };
  }

  /**
   * Compare a wrong Part 4 answer with the closest model answer.
   * returns {model:[{w, ok}], user:[{w, ok}]}
   */
  function kwtDiff(input, answers) {
    var userToks = expand(normalize(input)).split(' ').filter(Boolean);
    var best = null;
    answerList(answers).forEach(function (a) {
      var toks = expand(normalize(a)).split(' ');
      var r = lcsMarks(toks, userToks);
      if (!best || r.len > best.r.len) best = { toks: toks, r: r };
    });
    return {
      model: best.toks.map(function (w, i) { return { w: w, ok: best.r.inA[i] }; }),
      user: userToks.map(function (w, i) { return { w: w, ok: best.r.inB[i] }; })
    };
  }

  var api = {
    normalize: normalize, answerList: answerList, expand: expand,
    countWords: countWords, hasWord: hasWord, check: check, kwtDiff: kwtDiff
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Check = api;
})(this);
