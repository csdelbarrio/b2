#!/usr/bin/env node
/* Automated QA for B2 content. Run: node tools/validate.js
   Exits with code 1 if any check fails. */
'use strict';
const fs = require('fs');
const path = require('path');
const C = require('../js/check.js');

const dir = path.join(__dirname, '..', 'data');
const read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const errors = [];
const warn = [];
const fail = (where, msg) => errors.push(where + ': ' + msg);
const ids = new Set();
const uniq = (id, where) => { if (ids.has(id)) fail(where, 'duplicate id ' + id); ids.add(id); };
const words = s => s.trim().split(/\s+/).length;
const L = 'ABCDEFGH';
const report = {};

/* ---------- checker self-test ---------- */
const selfTests = [
  ['kwt', 'Can´t have seen', ["can't have seen"], { key: "CAN'T" }, true],
  ['kwt', 'can’t  have seen ', ["can't have seen"], { key: "CAN'T" }, true],
  ['kwt', 'cannot have seen', ["can't have seen"], { key: "CAN'T" }, false],
  ['kwt', 'wish I hadn’t said', ["wish I hadn't said"], { key: 'WISH' }, true],
  ['kwt', 'wish I had not said', ["wish I hadn't said"], { key: 'WISH' }, true],
  ['kwt', 'must have forgot', ['must have forgotten'], { key: 'MUST' }, false],
  ['kwt', 'I wish I had not said that', ["wish I hadn't said"], { key: 'WISH' }, false],
  ['word', 'Although', ['although|though'], {}, true],
  ['word', ' though ', ['although|though'], {}, true],
  ['word', 'even though', ['although|though'], {}, false],
  ['gap', 'a hide', ['hide'], {}, true],
  ['gap', 'The library roof', ['library roof'], {}, true],
  ['form', 'Unreadable.', ['unreadable'], {}, true]
];
selfTests.forEach(([k, input, ans, o, want]) => {
  const got = C.check(k, input, ans, o).ok;
  if (got !== want) fail('checker', `check(${k}, "${input}") = ${got}, expected ${want}`);
});
if (C.countWords("can't have seen") !== 4) fail('checker', "can't have seen should count 4 words");
if (C.countWords('wish I hadn’t said') !== 5) fail('checker', "wish I hadn't said should count 5 words");

/* ---------- Use of English ---------- */
const u1 = read('uoe-part1.json');
u1.items.forEach(it => {
  const w = it.id; uniq(it.id, w);
  if (!Array.isArray(it.options) || it.options.length !== 4) fail(w, 'needs 4 options');
  if (new Set(it.options.map(o => o.toLowerCase())).size !== 4) fail(w, 'duplicate options');
  if (!(it.answer >= 0 && it.answer < 4)) fail(w, 'answer index out of range');
  if ((it.text.match(/_{3}/g) || []).length !== 1) fail(w, 'text needs exactly one ___ gap');
  if (!it.explanation) fail(w, 'missing explanation');
});
report['Use of English Part 1'] = u1.items.length;

const u2 = read('uoe-part2.json');
u2.items.forEach(it => {
  const w = it.id; uniq(it.id, w);
  if ((it.text.match(/_{3}/g) || []).length !== 1) fail(w, 'text needs exactly one ___ gap');
  const list = C.answerList(it.answers);
  if (!list.length) fail(w, 'no answers');
  list.forEach(a => {
    if (/\s/.test(a.trim())) fail(w, 'Part 2 answer must be ONE word: ' + a);
    if (!C.check('word', a, it.answers).ok) fail(w, 'own answer rejected: ' + a);
  });
  if (!it.explanation) fail(w, 'missing explanation');
});
report['Use of English Part 2'] = u2.items.length;

const u3 = read('uoe-part3.json');
u3.items.forEach(it => {
  const w = it.id; uniq(it.id, w);
  if ((it.text.match(/_{3}/g) || []).length !== 1) fail(w, 'text needs exactly one ___ gap');
  if (it.word !== it.word.toUpperCase()) fail(w, 'word must be in CAPITALS');
  const stem = it.word.toLowerCase().slice(0, 3);
  C.answerList(it.answers).forEach(a => {
    if (a.toLowerCase().indexOf(stem) === -1) fail(w, `answer "${a}" is not formed from ${it.word}`);
    if (a.toLowerCase() === it.word.toLowerCase()) fail(w, 'answer is identical to the given word');
    if (/\s/.test(a)) fail(w, 'answer must be one word: ' + a);
    if (!C.check('form', a, it.answers).ok) fail(w, 'own answer rejected: ' + a);
  });
  if (!it.explanation) fail(w, 'missing explanation');
});
report['Use of English Part 3'] = u3.items.length;

const u4 = read('uoe-part4.json');
u4.items.forEach(it => {
  const w = it.id; uniq(it.id, w);
  ['first', 'key', 'start', 'end', 'explanation'].forEach(f => { if (typeof it[f] !== 'string') fail(w, 'missing ' + f); });
  if (it.key !== it.key.toUpperCase()) fail(w, 'key word must be in CAPITALS');
  C.answerList(it.answers).forEach(a => {
    const n = C.countWords(a);
    if (n < 2 || n > 5) fail(w, `answer "${a}" has ${n} words (contractions = 2)`);
    if (!C.hasWord(a, it.key)) fail(w, `answer "${a}" does not contain key word ${it.key} unchanged`);
    if (!C.check('kwt', a, it.answers, { key: it.key }).ok) fail(w, 'own answer rejected: ' + a);
    const curly = a.replace(/'/g, '’');
    if (!C.check('kwt', curly, it.answers, { key: it.key }).ok) fail(w, 'curly-apostrophe version rejected: ' + curly);
  });
});
report['Use of English Part 4'] = u4.items.length;

/* ---------- Reading ---------- */
const r5 = read('reading-part5.json');
r5.sets.forEach(s => {
  uniq(s.id, s.id);
  const n = words(s.text);
  if (n < 480 || n > 650) warn.push(`${s.id}: text is ${n} words (target ~550)`);
  s.wordCount = n;
  if (s.questions.length !== 6) fail(s.id, 'needs 6 questions');
  s.questions.forEach((q, i) => {
    if (q.options.length !== 4) fail(s.id + ' Q' + (i + 1), 'needs 4 options');
    if (!(q.answer >= 0 && q.answer < 4)) fail(s.id + ' Q' + (i + 1), 'answer out of range');
    if (new Set(q.options).size !== 4) fail(s.id + ' Q' + (i + 1), 'duplicate options');
    if (!q.explanation) fail(s.id + ' Q' + (i + 1), 'missing explanation');
  });
});
report['Reading Part 5 sets'] = r5.sets.length + ' (' + r5.sets.map(s => s.wordCount + 'w').join(', ') + ')';

const r6 = read('reading-part6.json');
r6.sets.forEach(s => {
  uniq(s.id, s.id);
  const gaps = (s.text.match(/\{(\d)\}/g) || []).join('');
  if (gaps !== '{1}{2}{3}{4}{5}{6}') fail(s.id, 'gaps must be {1}..{6} in order, found ' + gaps);
  if (s.sentences.length !== 7) fail(s.id, 'needs 7 sentences (A–G)');
  if (s.answers.length !== 6 || new Set(s.answers).size !== 6) fail(s.id, 'needs 6 different answers');
  s.answers.forEach(a => { if (L.indexOf(a) < 0 || L.indexOf(a) > 6) fail(s.id, 'bad letter ' + a); });
  if (!s.explanations || s.explanations.length !== 6) fail(s.id, 'needs 6 explanations');
});
report['Reading Part 6 sets'] = r6.sets.length;

const r7 = read('reading-part7.json');
r7.sets.forEach(s => {
  uniq(s.id, s.id);
  if (s.texts.length !== 4) fail(s.id, 'needs 4 texts');
  if (s.questions.length !== 10) fail(s.id, 'needs 10 questions');
  const used = {};
  s.questions.forEach((q, i) => {
    if ('ABCD'.indexOf(q.answer) < 0 || q.answer.length !== 1) fail(s.id + ' Q' + (i + 1), 'answer must be A–D');
    used[q.answer] = (used[q.answer] || 0) + 1;
    if (!q.explanation) fail(s.id + ' Q' + (i + 1), 'missing explanation');
  });
  'ABCD'.split('').forEach(l => { if (!used[l]) fail(s.id, 'text ' + l + ' is never an answer'); });
});
report['Reading Part 7 sets'] = r7.sets.length;

/* ---------- Listening ---------- */
const scriptText = turns => turns.map(t => t.t).join(' ');
const l1 = read('listening-part1.json');
l1.sets.forEach(s => {
  uniq(s.id, s.id);
  if (s.extracts.length !== 8) fail(s.id, 'needs 8 extracts');
  s.extracts.forEach((x, i) => {
    const w = s.id + ' extract ' + (i + 1);
    if (x.options.length !== 3) fail(w, 'needs 3 options');
    if (!(x.answer >= 0 && x.answer < 3)) fail(w, 'answer out of range');
    if (!x.script || !x.script.length) fail(w, 'no script');
    if (!x.explanation) fail(w, 'missing explanation');
  });
});
report['Listening Part 1 sets'] = l1.sets.length;

const l2 = read('listening-part2.json');
l2.sets.forEach(s => {
  uniq(s.id, s.id);
  if (s.questions.length !== 10) fail(s.id, 'needs 10 questions');
  const text = C.normalize(scriptText(s.script));
  let pos = 0;
  s.questions.forEach((q, i) => {
    const w = s.id + ' Q' + (i + 1);
    const main = C.normalize(C.answerList(q.answers)[0]);
    const at = text.indexOf(main, pos);
    if (at === -1) fail(w, `answer "${main}" is not said in the script after the previous answer`);
    else pos = at + main.length;
    C.answerList(q.answers).forEach(a => { if (!C.check('gap', a, q.answers).ok) fail(w, 'own answer rejected: ' + a); });
    if (words(main) > 3) fail(w, 'answer should be a word or short phrase');
  });
});
report['Listening Part 2 sets'] = l2.sets.length;

const l3 = read('listening-part3.json');
l3.sets.forEach(s => {
  uniq(s.id, s.id);
  if (s.options.length !== 8) fail(s.id, 'needs 8 options (A–H)');
  if (s.speakers.length !== 5) fail(s.id, 'needs 5 speakers');
  const ans = s.speakers.map(sp => sp.answer);
  if (new Set(ans).size !== 5) fail(s.id, 'each speaker needs a different answer');
  ans.forEach(a => { if (!(a >= 0 && a < 8)) fail(s.id, 'answer out of range'); });
});
report['Listening Part 3 sets'] = l3.sets.length;

const l4 = read('listening-part4.json');
l4.sets.forEach(s => {
  uniq(s.id, s.id);
  if (s.questions.length !== 7) fail(s.id, 'needs 7 questions');
  s.questions.forEach((q, i) => {
    if (q.options.length !== 3) fail(s.id + ' Q' + (i + 1), 'needs 3 options');
    if (!(q.answer >= 0 && q.answer < 3)) fail(s.id + ' Q' + (i + 1), 'answer out of range');
  });
});
report['Listening Part 4 sets'] = l4.sets.length;

/* ---------- Flashcards ---------- */
const fc = read('flashcards.json');
fc.cards.forEach(c => {
  uniq(c.id, c.id);
  if (!fc.decks[c.deck]) fail(c.id, 'unknown deck ' + c.deck);
  if (!c.front || !c.back) fail(c.id, 'missing front/back');
});
const perDeck = {};
fc.cards.forEach(c => { perDeck[c.deck] = (perDeck[c.deck] || 0) + 1; });
report['Flashcards'] = fc.cards.length + ' ' + JSON.stringify(perDeck);

/* ---------- minimums from the brief ---------- */
[['Use of English Part 1', u1.items.length, 40], ['Use of English Part 2', u2.items.length, 40], ['Use of English Part 3', u3.items.length, 40],
 ['Use of English Part 4', u4.items.length, 40], ['Reading 5', r5.sets.length, 6], ['Reading 6', r6.sets.length, 6], ['Reading 7', r7.sets.length, 6],
 ['Listening 1', l1.sets.length, 4], ['Listening 2', l2.sets.length, 4], ['Listening 3', l3.sets.length, 4], ['Listening 4', l4.sets.length, 4],
 ['Flashcards', fc.cards.length, 60]].forEach(([n, have, need]) => { if (have < need) fail('minimum', `${n}: ${have} < ${need}`); });

/* ---------- service worker lists every data file ---------- */
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => { if (sw.indexOf('data/' + f) === -1) fail('sw.js', 'data/' + f + ' is not precached'); });

console.log('Content:');
Object.keys(report).forEach(k => console.log('  ' + k + ': ' + report[k]));
warn.forEach(w => console.log('WARN ' + w));
if (errors.length) { errors.forEach(e => console.log('FAIL ' + e)); console.log(errors.length + ' problem(s).'); process.exit(1); }
console.log('All automated checks passed.');
