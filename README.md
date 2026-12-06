# B2

A mobile-first Progressive Web App for practising the auto-marked papers of the
**Cambridge B2 First (computer-based)** exam: Reading & Use of English and Listening.
Built for iPhone (Safari → Add to Home Screen). Plain HTML, CSS and vanilla JavaScript:
no build step, no backend, no external services. Works fully offline.

**Live app:** https://csdelbarrio.github.io/b2/

## What's inside

| Section | Content |
|---|---|
| Use of English Part 1 – multiple-choice cloze | 48 items |
| Use of English Part 2 – open cloze | 50 items |
| Use of English Part 3 – word formation | 56 items |
| Use of English Part 4 – key word transformation | 52 items |
| Reading Part 5 – long text + 6 questions | 6 sets (≈525–555 words each) |
| Reading Part 6 – gapped text, A–G | 6 sets |
| Reading Part 7 – 4 texts + 10 matching questions | 6 sets |
| Listening Part 1 – 8 short extracts | 4 sets |
| Listening Part 2 – sentence completion | 4 sets |
| Listening Part 3 – 5 speakers, A–H | 4 sets |
| Listening Part 4 – interview, 7 questions | 4 sets |
| Flashcards | 88 cards (false friends, dependent prepositions, irregular participles, collocations) |

All texts, scripts and items are original.

Features:

- **Home**: days left until 18 December 2026, streak, Review count, Quick 10 and one button per exercise type.
- **Quick 10**: 10 mixed Use of English questions, weighted toward your weak areas. The weighting uses your error rate per tag, items you have never seen and the priority areas listed below.
- **Short items** (Use of English, flashcards): one question per screen, instant feedback, the correct answer and a short explanation. In Part 4, a wrong answer shows the model answer with the missing or wrong words highlighted.
- **Long items** (Reading, Listening): the whole set is shown, then everything is marked at once with explanations. On iPhone, the Reading text and questions sit in two tabs you can switch between quickly.
- **Listening** uses the Web Speech API: British voices when available, different voices or pitch for each speaker, and short pauses between turns. Audio only starts from a tap. Each recording can be played twice; after marking, plays are unlimited (there is also a setting for unlimited plays). The transcript appears only after marking.
- **Review**: every short item you get wrong goes into a Leitner queue: back after 1 day, then 3 days, then 7 days. Get it right in box 3 and it leaves the queue.
- **Session summary**: score plus the list of mistakes.
- **Progress** page: accuracy per part, weakest areas, review boxes and settings (speech speed, unlimited plays, voice test, reset).
- Progress is saved in `localStorage` (every access is wrapped in try/catch).

### Answer checking

- Not case-sensitive. Spaces are trimmed. Straight `'`, curly `’` and the acute accent `´` are treated as the same character.
- Every typed item lists all acceptable answers (array, or `"a|b"`).
- Part 2: one word only.
- Part 4: answers must have 2–5 words, with contractions counting as two (`can't` = 2), and must contain the key word unchanged (`must've` keeps MUST, but `cannot` does not keep CAN'T). Contracted and full forms are compared as equal (`hadn't` = `had not`).
- Listening Part 2: accepted with or without a/an/the, plus the variants listed in each item.

## Install on iPhone

1. Open https://csdelbarrio.github.io/b2/ in **Safari**.
2. Tap the **Share** button (square with an arrow).
3. Tap **Add to Home Screen**, then **Add**.

For the best Listening audio, add a UK voice: Settings → Accessibility → Spoken Content → Voices → English → choose e.g. *Daniel* and *Kate* (UK). Use **Progress → Test voices** to check which voices the app is using.

## Project structure

```
index.html          app shell
manifest.json       PWA manifest
sw.js               service worker (precaches everything; bump CACHE on every change)
css/style.css       styles (light + dark, safe-area insets)
js/check.js         answer normalisation and checking (also used by the validator)
js/speech.js        Web Speech API playback
js/app.js           the app (router, sessions, storage)
icons/              180×180 apple-touch-icon, 192 and 512 icons
data/*.json         all exercise content
tools/validate.js   automated QA for the content
```

To run it locally, serve the folder with any static server (e.g. `python3 -m http.server`) and open `http://localhost:8000`.

## Adding exercises

Edit the JSON files in `/data`. Every `id` must be unique. After any change:

1. Run `node tools/validate.js` and fix anything it reports.
2. **Bump `CACHE` in `sw.js`** (e.g. `b2-v2` → `b2-v3`), and `VERSION` in `js/app.js`, so installed phones download the new files.
3. Commit and push. GitHub Pages redeploys automatically.

`answers` can be an array or a single string with `|` between alternatives. The first answer is shown as the model answer.

### Use of English

```jsonc
// data/uoe-part1.json → items[]
{"id":"p1-49","tags":["collocation"],"text":"She ___ a lot of progress this term.",
 "options":["made","did","took","got"],"answer":0,
 "explanation":"We 'make progress'."}

// data/uoe-part2.json → items[]  (ONE word)
{"id":"p2-51","tags":["linkers"],"text":"___ you hurry, you'll miss the train.",
 "answers":["unless"],"explanation":"Unless = if … not."}

// data/uoe-part3.json → items[]
{"id":"p3-57","tags":["negative prefix"],"text":"That's a very ___ thing to say.",
 "word":"KIND","answers":["unkind"],"explanation":"Negative adjective with un-."}

// data/uoe-part4.json → items[]  (2–5 words, key word unchanged)
{"id":"p4-53","tags":["modal perfect"],"first":"I'm sure she left early.","key":"MUST",
 "start":"She","end":"early.","answers":["must have left","must've left"],
 "explanation":"must + have + past participle for a confident guess about the past."}
```

`tags` drive the weak-area weighting and the Progress page. The priority tags used by Quick 10 are listed in `WEAK` in `js/app.js`.

### Reading

```jsonc
// data/reading-part5.json → sets[]
{"id":"r5-7","title":"…","text":"Paragraph 1\n\nParagraph 2 …",
 "questions":[{"q":"…","options":["A","B","C","D"],"answer":2,"explanation":"…"}]}   // 6 questions

// data/reading-part6.json → sets[]   gaps are {1}…{6} inside the text
{"id":"r6-7","title":"…","text":"… {1} …","sentences":["A …","B …","C …","D …","E …","F …","G …"],
 "answers":["C","A","G","D","B","F"],"explanations":["…"×6],"extraNote":"why the extra sentence doesn't fit"}

// data/reading-part7.json → sets[]
{"id":"r7-7","title":"…","intro":"…","question":"Which person…",
 "texts":[{"title":"…","text":"…"} ×4],
 "questions":[{"q":"…","answer":"B","explanation":"…"} ×10]}
```

### Listening

Speaker codes for voices: `N` narrator, `M`, `M2`, `M3` (men), `F`, `F2`, `F3` (women), `I` interviewer. `names` (optional) sets the labels in the transcript.

```jsonc
// data/listening-part1.json → sets[] → extracts[] (8)
{"context":"You hear two friends…","question":"What do they agree about?",
 "options":["…","…","…"],"answer":1,"script":[{"s":"F","t":"…"},{"s":"M","t":"…"}],"explanation":"…"}

// data/listening-part2.json → sets[]
{"id":"l2-5","title":"…","context":"…","names":{"F":"Emma"},"script":[{"s":"F","t":"…"}],
 "questions":[{"before":"Emma studied","after":".","answers":["geography"],"explanation":"…"}]}  // 10

// data/listening-part3.json → sets[]
{"id":"l3-5","title":"…","context":"…","options":["A …" ×8],
 "speakers":[{"voice":"F","answer":2,"script":"…","explanation":"…"} ×5]}

// data/listening-part4.json → sets[]
{"id":"l4-5","title":"…","context":"…","names":{"I":"Interviewer","M":"Tom"},"script":[…],
 "questions":[{"q":"…","options":["…","…","…"],"answer":0,"explanation":"…"} ×7]}
```

### Flashcards

```jsonc
// data/flashcards.json → cards[]   deck = falsefriends | prepositions | participles | collocations
{"id":"fc-ff29","deck":"falsefriends","front":"Spanish prompt or word","back":"English","note":"why"}
```

## QA report

A content quality check was required before release. It had two parts.

**1. Automated checks** (`node tools/validate.js`, all passing):

- Every multiple-choice item has the right number of distinct options (4 / 4 / 3 / 3) and one valid answer index. Every Part 6 set has gaps {1}–{6} in order, 7 sentences and 6 different answers (so exactly one sentence is extra). Every Part 7 set has 10 answers in A–D, with every text used. Every Listening Part 3 set has 5 different answers out of 8 (so 3 are extra).
- Part 2: every accepted answer is one word. Part 3: every answer is a single word built from the given word (shares its stem) and is not the word itself.
- Part 4: **every accepted answer** is 2–5 words with contractions counted as two, contains the key word unchanged, and is accepted by the checker, including the curly-apostrophe version.
- Listening Part 2: every model answer is said word for word in the script, in question order.
- Every accepted answer passes the app's own checker. Unit tests cover the apostrophe and accent normalisation, contraction counting and article stripping.
- IDs are unique. The minimum counts from the brief are met. Every data file is precached by the service worker.

**2. Item-by-item review**, done by reading each item against its text or script.
These were found and fixed:

- *(a) One correct option only:*
  - p1-18: removed *taken* (*take a decision* is also correct). Replaced *given* with *got*.
  - p1-33: removed *speaking* (*speak the truth* is idiomatic).
  - p1-48: removed *achieved* and *got*, which are arguably acceptable with *agreement*.
  - p1-05: avoided *hint* as a distractor (*show no hint of* is possible).
  - Listening 3, set 2, speaker 4: the concert was originally cancelled because the conductor fell ill, which also matched “Someone became ill”. The reason was changed to a heating problem.
  - Listening 3, set 4, speaker 5: removed a line that also matched “most creative ideas”.
  - Reading 7, set 1: Ricardo said he had no musical ambitions, which overlapped with “no wish to play for others”. Changed to wanting to play in a band one day.
  - Reading 7, set 2: Ahmed was “thinking of changing my degree”, which overlapped with Priya's “changed their plans”. Removed.
  - Reading 7, set 3: Sophie “spent a fortune on equipment” overlapped with “spent more than planned”. Rewritten.
  - Reading 5, set 6: removed “the accounts don't add up”, which made a distractor arguably true.
  - Several Part 1 distractors were replaced where a dictionary would allow them (*look similar*, *owing to*, *took up*, *called off until*, *keep up with*).
- *(b) All acceptable answers listed:*
  - Added *got* (p2-41), *are going to be announced* (p4-45), *such a boring movie* (p4-21), *while/whilst* (p2-01), *upon* (p2-16), *-ize* spellings (p3-51), *café/cafe* and *licence/license* (Listening 2), and number forms such as *eleven / 11 / 11 am*.
  - p3-01: added context so *dispassionately* can't also fit.
  - p3-14, p3-28, p3-35, p3-38, p3-39, p3-47, p3-48: added context so only the positive or only the negative form fits.
- *(c) Part 4 word limits and key word:*
  - p4-30: removed *haven't travelled* (no key word BEEN).
  - p4-13: a *haven't got used to living* answer would be 6 words, so it is not offered.
  - The checker now accepts *must've* and *needn't* as keeping MUST and NEED, but rejects *cannot* for CAN'T.
- *(d) Listening answers in the script and in order:* automated for Part 2. Checked by hand for Parts 1, 3 and 4: each correct option is supported by a specific line, and every distractor is either contradicted or only mentioned (the traps: “it isn't X but Y”, speakers who disagree when the question asks what they agree on, and things mentioned but not the answer). Questions follow the order of the script.
- Reading 5 texts were lengthened to ≈525–555 words. Explanations use names or “the writer” where the text doesn't state a person's gender.

Limits: the automated checks can't judge meaning, so they back up the manual review rather than replace it. Speech quality depends on the voices installed on the device.

## Licence

Personal study project. All exercise content is original and not taken from Cambridge materials.
