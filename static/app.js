const BOOKS = ['pu', 'ku suli', 'ku lili'];
const CONSONANTS = 'ptksmnljw';
const VOWELS = 'aeiou';
const MAX_RESULTS = 200;

// Each line looks like: "F1901  SITELEN PONA IDEOGRAPH AKESI"
async function loadWords() {
  const entries = [];
  for (const book of BOOKS) {
    const res = await fetch(`nimi/${encodeURIComponent(book)}.txt`);
    if (!res.ok) throw new Error(`Could not load nimi/${book}.txt`);
    for (const line of (await res.text()).split('\n')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 5) entries.push({ word: parts[4].toLowerCase(), book });
    }
  }
  return entries;
}

// Split into morae. A syllable-final "n" (before a consonant or at the end) is its own mora;
// an "n" before a vowel starts the next syllable.
function splitMorae(word) {
  const morae = [];
  let i = 0;
  while (i < word.length) {
    const mora = CONSONANTS.includes(word[i]) && VOWELS.includes(word[i + 1]) ? word.slice(i, i + 2) : word[i];
    morae.push(mora);
    i += mora.length;
  }
  return morae;
}

// The prefixes of a word that it can stand for in a cartouche, with how to mark them:
// bare glyph = first letter, one dot per extra mora, ":" = the whole word.
function wordPrefixes(word) {
  if (word.length === 1) return [{ mora: word, mark: '' }];
  const morae = splitMorae(word);
  const vowelInitial = VOWELS.includes(word[0]);
  const out = [];
  if (!vowelInitial) out.push({ mora: word[0], mark: '' });
  let prefix = '';
  morae.forEach((m, i) => {
    prefix += m;
    if (i === morae.length - 1) out.push({ mora: prefix, mark: ':' });
    else out.push({ mora: prefix, mark: '.'.repeat(vowelInitial ? i : i + 1) });
  });
  return out;
}

function validateWord(word) {
  if (word === 'n') return null;
  if (!/^[a-z]+$/.test(word)) return 'Use only the letters a e i j k l m n o p s t u w.';
  if (!/^[ptksmnljw]?[aeiou]n?([ptksmnljw][aeiou]n?)*$/.test(word)) {
    return 'That doesn’t follow Toki Pona syllable structure: each syllable is an optional consonant, a vowel, and an optional final n, and only the first syllable may start with a vowel.';
  }
  const bad = ['ti', 'ji', 'wo', 'wu', 'nn', 'nm'].find(s => word.includes(s));
  if (bad) return `Toki Pona doesn’t allow “${bad}”.`;
  return null;
}

function findCombinations(word, moraIndex) {
  // Longest morae first, so the shortest combinations are found before the cap is hit
  const morae = [...moraIndex.keys()].sort((a, b) => b.length - a.length);
  const results = [];
  const walk = (rest, combo) => {
    if (results.length >= MAX_RESULTS) return;
    if (!rest) { results.push(combo); return; }
    for (const m of morae) if (rest.startsWith(m)) walk(rest.slice(m.length), [...combo, m]);
  };
  walk(word, []);
  return results.sort((a, b) => a.length - b.length);
}

function buildIndex(entries, allowed) {
  const index = new Map();
  for (const { word, book } of entries) {
    if (!allowed.has(book)) continue;
    for (const { mora, mark } of wordPrefixes(word)) {
      if (!index.has(mora)) index.set(mora, []);
      index.get(mora).push({ word, mark, book });
    }
  }
  return index;
}

// ---- UI ----

const applyTheme = theme => {
  const root = document.documentElement;
  root.classList.remove('theme-light', 'theme-dark');
  if (theme === 'light' || theme === 'dark') root.classList.add(`theme-${theme}`);
};

const storage = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

(function initThemeButtons() {
  const btns = [...document.querySelectorAll('.theme-btn')];
  const setActive = theme => btns.forEach(b => b.classList.toggle('active', b.dataset.theme === theme));
  const stored = storage.get('theme') || 'auto';
  applyTheme(stored);
  setActive(stored);
  btns.forEach(btn => btn.addEventListener('click', () => {
    const theme = btn.dataset.theme || 'auto';
    storage.set('theme', theme);
    applyTheme(theme);
    setActive(theme);
  }));
})();

const form = document.getElementById('moraeForm');
const input = document.getElementById('word');
const kuSuli = document.getElementById('allowKuSuli');
const kuLili = document.getElementById('allowKuLili');
const resultsDiv = document.getElementById('results');

const message = (text, cls = 'error') => {
  const p = document.createElement('p');
  p.className = cls;
  p.textContent = text;
  resultsDiv.replaceChildren(p);
};

// Size a select to its chosen option instead of its longest one
const measureCtx = document.createElement('canvas').getContext('2d');
function fitSelect(select) {
  const style = getComputedStyle(select);
  measureCtx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  select.style.width = `${Math.ceil(measureCtx.measureText(select.value).width) + 48}px`;
}

const wordsPromise = loadWords();

async function run() {
  const word = input.value.trim().toLowerCase();
  const params = new URLSearchParams(location.search);
  if (word) params.set('nimi', word); else params.delete('nimi');
  history.replaceState(null, '', params.size ? `?${params}` : location.pathname);

  if (!word) { resultsDiv.replaceChildren(); return; }

  const error = validateWord(word);
  if (error) { message(error); return; }

  let entries;
  try { entries = await wordsPromise; } catch (e) { message(e.message); return; }

  const allowed = new Set(['pu']);
  if (kuSuli.checked) allowed.add('ku suli');
  if (kuLili.checked) allowed.add('ku lili');
  const index = buildIndex(entries, allowed);
  const combos = findCombinations(word, index);

  const heading = document.createElement('h2');
  heading.textContent = `Results for “${word}”`;
  resultsDiv.replaceChildren(heading);

  if (!combos.length) {
    message(`No combination of the allowed words spells “${word}”. Try enabling more word sets.`);
    resultsDiv.prepend(heading);
    return;
  }

  const list = document.createElement('ul');
  list.className = 'results-list';
  for (const combo of combos) {
    const item = document.createElement('li');
    item.className = 'combo-row';
    const breakdown = document.createElement('span');
    breakdown.className = 'mora-breakdown';
    breakdown.textContent = combo.join('+\u200B'); // zero-width space: long splits may wrap after a +
    item.appendChild(breakdown);
    const piecesBox = document.createElement('div');
    piecesBox.className = 'pieces';
    item.appendChild(piecesBox);
    // A dropdown per mora, or plain text when only one glyph fits
    const pieces = combo.map(mora => {
      const choices = index.get(mora).map(({ word: w, mark }) => w + mark);
      if (choices.length === 1) {
        const fixed = document.createElement('span');
        fixed.className = 'fixed-glyph';
        fixed.textContent = choices[0];
        piecesBox.appendChild(fixed);
        return { value: choices[0] };
      }
      const select = document.createElement('select');
      select.setAttribute('aria-label', `Glyph for “${mora}”`);
      for (const choice of choices) {
        const option = document.createElement('option');
        option.value = option.textContent = choice;
        select.appendChild(option);
      }
      piecesBox.appendChild(select);
      return select;
    });
    const selects = pieces.filter(p => p instanceof HTMLSelectElement);

    const cartouche = document.createElement('span');
    cartouche.className = 'cartouche font';
    const update = () => {
      const glyphs = pieces.flatMap(p => p.value.match(/[a-z]+|[:.]/g) || []);
      // A space before each mark, and between two words that would otherwise touch
      // ("a" + "li" would read as the word "ali"). Never a space after ":" (Firefox ends the
      // cartouche there) and never non-breaking spaces (same problem); .cartouche uses
      // white-space: nowrap to keep it on one line instead.
      const text = glyphs.map((g, i) => {
        const isMark = g === ':' || g === '.';
        const prevIsWord = i > 0 && !/[:.]/.test(glyphs[i - 1]);
        return isMark || prevIsWord ? ' ' + g : g;
      }).join('');
      cartouche.textContent = `[${text}]`;
    };
    selects.forEach(s => s.addEventListener('change', () => { fitSelect(s); update(); }));
    update();
    item.insertBefore(cartouche, piecesBox); // before the choices, so it stays put
    list.appendChild(item);
  }
  resultsDiv.appendChild(list);
  const fitAll = () => list.querySelectorAll('select').forEach(fitSelect);
  fitAll();
  document.fonts.ready.then(fitAll); // re-measure once web fonts have loaded
  if (combos.length >= MAX_RESULTS) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = `Showing the first ${MAX_RESULTS} combinations.`;
    resultsDiv.appendChild(p);
  }
}

form.addEventListener('submit', e => { e.preventDefault(); run(); });
kuSuli.addEventListener('change', () => input.value.trim() && run());
kuLili.addEventListener('change', () => input.value.trim() && run());

const initial = new URLSearchParams(location.search).get('nimi');
if (initial) { input.value = initial; run(); }
