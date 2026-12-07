const BOOKS = ['pu', 'ku suli', 'ku lili'];
const CONSONANTS = 'ptksmnljw';
const VOWELS = 'aeiou';
const PAGE_SIZE = 50;

// Each line looks like: "F1901  SITELEN PONA IDEOGRAPH AKESI"
// Sitelen pona code points (Under-ConScript Unicode Registry), by word
const codepoints = new Map();

async function loadWords() {
  const entries = [];
  for (const book of BOOKS) {
    const res = await fetch(`nimi/${encodeURIComponent(book)}.txt`);
    if (!res.ok) throw new Error(`Could not load nimi/${book}.txt`);
    for (const line of (await res.text()).split('\n')) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 5) continue;
      const word = parts[4].toLowerCase();
      entries.push({ word, book });
      codepoints.set(word, String.fromCodePoint(parseInt(parts[0], 16)));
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

// Every way to spell `word` from the indexed morae, fewest pieces first, generated lazily
// so long names can be paged through without building every combination up front.
function* combinations(word, moraIndex) {
  const morae = [...moraIndex.keys()].sort((x, y) => y.length - x.length);
  const longest = morae[0]?.length ?? 0;
  function* walk(rest, combo, left) {
    if (!rest) { if (!left) yield combo; return; }
    if (!left || rest.length < left || rest.length > left * longest) return;
    for (const m of morae) if (rest.startsWith(m)) yield* walk(rest.slice(m.length), [...combo, m], left - 1);
  }
  for (let k = 1; k <= word.length; k++) yield* walk(word, [], k);
}

function countCombinations(word, moraIndex) {
  const ways = new Array(word.length + 1).fill(0);
  ways[word.length] = 1;
  for (let i = word.length - 1; i >= 0; i--) {
    for (const m of moraIndex.keys()) if (word.startsWith(m, i)) ways[i] += ways[i + m.length];
  }
  return ways[0];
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

const glyphsOf = values => values.flatMap(v => v.match(/[a-z]+|[:.]/g) || []);

// linja laso text. Glyphs are separated by zero-width non-joiners (U+200C), never spaces: the
// font drops out of the cartouche after some words followed by a space ("mi ijo"), Firefox ends
// it at a space after ":", and Chrome's canvas ends it at any space. Words need a separator so
// they don't merge ("a" + "li" reads as "ali"). Marks attach directly, except ":" after a word
// ending in "ni", which the font would otherwise read as the separate glyph "ni:".
// Checked with HarfBuzz against every pair of words and marks.
function cartoucheText(values) {
  const glyphs = glyphsOf(values);
  const text = glyphs.map((g, i) => {
    const prev = glyphs[i - 1];
    if (g === ':' || g === '.') return g === ':' && /ni$/.test(prev) ? '\u200C' + g : g;
    return i > 0 && !/[:.]/.test(prev) ? '\u200C' + g : g;
  }).join('');
  return `[${text}]`;
}

// Unicode sitelen pona: cartouche start/end (U+F1990/F1991), middle dot (U+F199C) and colon (U+F199D)
function unicodeText(values) {
  const marks = { '.': '\u{F199C}', ':': '\u{F199D}' };
  return '\u{F1990}' + glyphsOf(values).map(g => marks[g] || codepoints.get(g)).join('') + '\u{F1991}';
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return 'Copied';
  } catch {
    return 'Copy failed';
  }
}

// Draw the cartouche with the linja laso font and download it, black on white.
async function downloadPng(text, filename) {
  const family = '"linja_laso_0.3"';
  const size = 96;
  const pad = 32;
  await document.fonts.load(`${size}px ${family}`, text);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${size}px ${family}`;
  const m = ctx.measureText(text);
  const ascent = m.actualBoundingBoxAscent;
  const descent = m.actualBoundingBoxDescent;
  canvas.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2);
  canvas.height = Math.ceil(ascent + descent + pad * 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${size}px ${family}`;
  ctx.fillStyle = '#000';
  ctx.fillText(text, pad + m.actualBoundingBoxLeft, pad + ascent);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// One "Export" menu per cartouche; only one is open at a time
let openMenu = null;
const closeMenu = () => {
  if (!openMenu) return;
  openMenu.hidden = true;
  openMenu.previousElementSibling.setAttribute('aria-expanded', 'false');
  openMenu = null;
};
document.addEventListener('click', e => { if (openMenu && !openMenu.parentElement.contains(e.target)) closeMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

function exportMenu(items) {
  const wrap = document.createElement('div');
  wrap.className = 'export';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'small-btn';
  toggle.textContent = 'Export ▾';
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'export-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  toggle.addEventListener('click', () => {
    const wasOpen = openMenu === menu;
    closeMenu();
    if (wasOpen) return;
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    openMenu = menu;
  });
  for (const { label, title, action } of items) {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.textContent = label;
    item.title = title;
    item.addEventListener('click', async () => {
      const result = await action();
      toggle.textContent = result || 'Export ▾';
      closeMenu();
      clearTimeout(toggle._timer);
      if (result) toggle._timer = setTimeout(() => { toggle.textContent = 'Export ▾'; }, 1500);
    });
    menu.appendChild(item);
  }
  wrap.append(toggle, menu);
  return wrap;
}

function renderRow(name, combo, index) {
  const item = document.createElement('li');
  item.className = 'combo-row';

  const breakdown = document.createElement('span');
  breakdown.className = 'mora-breakdown';
  breakdown.textContent = combo.join('+​'); // zero-width space: long splits may wrap after a +

  // A dropdown per mora, or plain text when only one glyph fits
  const piecesBox = document.createElement('div');
  piecesBox.className = 'pieces';
  const pieces = combo.map(mora => {
    const choices = index.get(mora).map(({ word, mark }) => word + mark);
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

  // The cartouche comes before the choices, so it stays put when they change width
  const cell = document.createElement('div');
  cell.className = 'cartouche-cell';
  const cartouche = document.createElement('span');
  cartouche.className = 'cartouche font';
  const values = () => pieces.map(p => p.value);
  const update = () => { cartouche.textContent = cartoucheText(values()); };
  update();
  const actions = exportMenu([
    { label: 'Copy linja laso text', title: 'Text that shows as this cartouche in the linja laso font',
      action: () => copyText(cartouche.textContent) },
    { label: 'Copy Unicode', title: 'Sitelen pona code points; only shows in fonts that support them',
      action: () => copyText(unicodeText(values())) },
    { label: 'Download PNG', title: 'Download as an image', action: () => downloadPng(cartouche.textContent, `${name}.png`) },
  ]);
  cell.append(cartouche, actions);

  for (const p of pieces) {
    if (p instanceof HTMLSelectElement) p.addEventListener('change', () => { fitSelect(p); update(); });
  }

  item.append(breakdown, cell, piecesBox);
  return item;
}

function renderName(name, index, headingText) {
  const section = document.createElement('section');
  section.className = 'name-section';
  const heading = document.createElement('h2');
  heading.textContent = headingText;
  section.appendChild(heading);

  const fail = text => {
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = text;
    section.appendChild(p);
    return section;
  };

  const error = validateWord(name);
  if (error) return fail(error);

  const total = countCombinations(name, index);
  if (!total) return fail(`No combination of the allowed words spells “${name}”. Try enabling more word sets.`);

  const list = document.createElement('ul');
  list.className = 'results-list';
  section.appendChild(list);

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'more-btn';
  section.appendChild(more);

  const gen = combinations(name, index);
  let shown = 0;
  const showPage = () => {
    const rows = [];
    for (let i = 0; i < PAGE_SIZE; i++) {
      const { value, done } = gen.next();
      if (done) break;
      rows.push(renderRow(name, value, index));
    }
    list.append(...rows);
    shown += rows.length;
    const fit = () => rows.forEach(r => r.querySelectorAll('select').forEach(fitSelect));
    fit();
    document.fonts.ready.then(fit); // re-measure once web fonts have loaded
    const left = total - shown;
    more.hidden = left <= 0;
    more.textContent = `Show ${Math.min(PAGE_SIZE, left)} more (${shown.toLocaleString()} of ${total.toLocaleString()})`;
  };
  more.addEventListener('click', showPage);
  showPage();
  return section;
}

let runId = 0;

async function run() {
  const text = input.value.trim().toLowerCase();
  const names = text.split(/\s+/).filter(Boolean);
  const params = new URLSearchParams(location.search);
  if (text) params.set('nimi', names.join(' ')); else params.delete('nimi');
  history.replaceState(null, '', params.size ? `?${params}` : location.pathname);

  const id = ++runId;
  if (!names.length) { resultsDiv.replaceChildren(); return; }

  let entries;
  try { entries = await wordsPromise; } catch (e) { message(e.message); return; }
  if (id !== runId) return; // a newer search started while the word lists loaded

  const allowed = new Set(['pu']);
  if (kuSuli.checked) allowed.add('ku suli');
  if (kuLili.checked) allowed.add('ku lili');
  const index = buildIndex(entries, allowed);

  resultsDiv.replaceChildren(...names.map(name =>
    renderName(name, index, names.length > 1 ? `“${name}”` : `Results for “${name}”`)));
}

let typingTimer;
input.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(run, 250);
});
form.addEventListener('submit', e => { e.preventDefault(); clearTimeout(typingTimer); run(); });
kuSuli.addEventListener('change', run);
kuLili.addEventListener('change', run);

const initial = new URLSearchParams(location.search).get('nimi');
if (initial) { input.value = initial; run(); }
