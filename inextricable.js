const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (tag === 'button') node.type = 'button';
  if (text !== undefined) node.textContent = text;
  return node;
};

const EXCLUDED_BOOKS = new Set(['Numbers', 'Leviticus']);
const EXCLUDED_CHAPTERS = new Set(['Exodus|21', 'Exodus|22', 'Exodus|23', 'Genesis|19', 'Genesis|38', 'Judges|19', '2 Samuel|13', 'Deuteronomy|21', 'Deuteronomy|22', 'Deuteronomy|23', 'Deuteronomy|24', 'Deuteronomy|25']);
const MAX_VERSE = 400;
const MIN_VERSE = 25;
const MIN_WORDS = 8;
const MIN_LOWER = 0.6;
const MAX_WORD = 18;
const STEPS = 12;
const GRACES = [1, 3, 5, 7, 8, 10, 12];
const EPOCH_UTC = Date.UTC(2024, 0, 1);
const DAY_MS = 86400000;
const PREFIX = 'ix.';
const LUMEN = 77700;
const MAX_BEACONS = 10000;
const MAX_LIGHT = MAX_BEACONS * LUMEN;
const FETCH_TIMEOUT_MS = 12000;
const TYPE_FOLD = {
  '\u2019': "'", '\u2018': "'", '\u02bc': "'", '\u2032': "'",
  '\u201c': '"', '\u201d': '"', '\u201e': '"', '\u2033': '"',
  '\u2010': '-', '\u2011': '-', '\u2013': '-', '\u2014': '-', '\u2212': '-',
  '\u2026': '.', '\u00a0': ' '
};
const fold = (ch) => TYPE_FOLD[ch] || ch;

let sighting = null;
const fitKeyboard = () => {
  const vv = window.visualViewport;
  const lift = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  const active = document.activeElement;
  const typing = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
  document.documentElement.style.setProperty('--kb', (typing && lift > 80 ? Math.round(lift) : 0) + 'px');
  if (sighting) sighting();
};
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', fitKeyboard);
  window.visualViewport.addEventListener('scroll', fitKeyboard);
}
fitKeyboard();

const seatDiamond = () => {
  const cross = document.querySelector('header .cross');
  const plaque = document.querySelector('.tagline');
  if (!cross || !plaque) return;
  const a = cross.getBoundingClientRect();
  const b = plaque.getBoundingClientRect();
  const w = plaque.clientWidth;
  if (!w) return;
  const rule = w * 0.16;
  const span = w - rule * 2;
  const lo = rule + 10;
  const hi = w - rule - 10;
  const x = Math.max(lo, Math.min(hi, a.left + a.width / 2 - b.left - plaque.clientLeft));
  plaque.style.setProperty('--dia', x + 'px');
  plaque.style.setProperty('--gold', Math.max(26, Math.min(74, ((x - rule) / span) * 100)) + '%');
};
window.addEventListener('resize', seatDiamond);
window.addEventListener('load', seatDiamond);
seatDiamond();

const isInt = (v) => Number.isInteger(v) && Math.abs(v) < 1e12;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

let pool = [];

const read = (key, valid, fallback) => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    return valid(value) ? value : fallback;
  } catch (err) {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (err) {}
};

const makeSeed = () => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};
const isSeed = (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
let seed = read('seed', isSeed, null);
if (!seed) {
  seed = makeSeed();
  write('seed', seed);
}

const isStreak = (v) => v && isInt(v.count) && isInt(v.last) && v.count >= 0;
const isBest = (v) => v && isNum(v.wpm) && isNum(v.acc);
const isLight = (v) => v && isInt(v.total) && v.total >= 0 && v.total <= MAX_LIGHT;
const isTier = (v) => v && isInt(v.sol) && v.sol >= 0 && isInt(v.flawless) && v.flawless >= 0 && isNum(v.wpm);
const isTally = (v) => v && isInt(v.runs) && v.runs >= 0 && isInt(v.flawless) && v.flawless >= 0 && isInt(v.chars) && v.chars >= 0 && isNum(v.ms) && (v.orbs === undefined || (isInt(v.orbs) && v.orbs >= 0)) && (v.bolts === undefined || (isInt(v.bolts) && v.bolts >= 0)) && (v.tier === undefined || isTier(v.tier));
const isBeacons = (v) => Array.isArray(v) && v.length <= MAX_BEACONS && v.every((b) => b && isInt(b.n) && b.n >= 1 && isInt(b.sol) && b.sol >= 0 && isInt(b.flawless) && b.flawless >= 0 && isNum(b.wpm));
const isWalk = (v) => v && isInt(v.day) && isInt(v.step) && v.step >= 0 && v.step <= STEPS && (v.skips === undefined || (isInt(v.skips) && v.skips >= 0 && v.skips <= GRACES.length)) && (v.stage === 'type' || v.stage === 'way' || v.stage === 'check' || (v.stage === 'done' && v.step === STEPS));
const isMarks = (v) => Array.isArray(v) && v.every((m) => m && typeof m.b === 'string' && m.b.length > 0 && m.b.length <= 80 && isInt(m.c) && m.c >= 0 && isInt(m.v) && m.v >= 0);
const isType = (v) => v && isInt(v.face) && v.face >= 0 && isInt(v.size) && v.size >= 0;
const isDay = (v) => v && isInt(v.n) && isInt(v.i) && v.i >= 0 && (v.r === undefined || typeof v.r === 'boolean');
const isPlace = (v) => v && typeof v.b === 'string' && v.b.length > 0 && v.b.length <= 80 && isInt(v.c) && v.c >= 0;
const isPad = (v) => typeof v === 'boolean';
const isBible = (v) => !!v && Array.isArray(v.books) && v.books.length > 0 && v.books.every((b) => b && typeof b.name === 'string' && b.name.length > 0 && Array.isArray(b.chapters) && b.chapters.every((c) => c && isInt(c.chapter) && c.chapter >= 1 && Array.isArray(c.verses)));
const GUARD = { seed: isSeed, day: isDay, streak: isStreak, best: isBest, light: isLight, tally: isTally, walk: isWalk, marks: isMarks, type: isType, place: isPlace, pad: isPad, beacons: isBeacons };

const MASK64 = (1n << 64n) - 1n;
const rng = (hex) => {
  let state = BigInt('0x' + hex);
  return () => {
    state = (state + 0x9e3779b97f4a7c15n) & MASK64;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
    return z ^ (z >> 31n);
  };
};

const dayNumber = (when = new Date()) =>
  Math.floor((Date.UTC(when.getFullYear(), when.getMonth(), when.getDate()) - EPOCH_UTC) / DAY_MS);

const verified = (text) => {
  if (text.length < MIN_VERSE || /\d/.test(text)) return false;
  if (!/^["'\u201c\u2018]?[A-Z]/.test(text)) return false;
  const quotes = text.match(/["\u201c\u201d]/g);
  if (quotes && quotes.length % 2) return false;
  const singles = text.replace(/([A-Za-z])['\u2019]([A-Za-z])/g, '$1$2');
  if ((singles.match(/'/g) || []).length % 2) return false;
  let openSingles = 0;
  for (const ch of singles) {
    if (ch === '\u2018') openSingles++;
    else if (ch === '\u2019' && openSingles > 0) openSingles--;
  }
  if (openSingles) return false;
  const body = text.replace(/["')\]\u2019\u201d]+$/, '');
  if (!/[.!?]$/.test(body)) return false;
  const words = body.split(' ');
  if (words.length < MIN_WORDS) return false;
  if (words.some((w) => w.length > MAX_WORD)) return false;
  const lower = words.filter((w) => /^[a-z]/.test(w)).length;
  return lower / words.length >= MIN_LOWER;
};

const SHUN_WORDS = /\b(?:abus(?:e|ed|es|er|ers|ing|ive)|abduct\w*|assault\w*|assail\w*|batter(?:ed|s|ing)?|beaten|brutal\w*|bully|bullies|bullying|cruel\w*|enslav\w*|slavery|slave[s]?|harass\w*|kidnap\w*|molest\w*|traffick\w*|rap(?:e|ed|es|ing|ist|ists)|ravish\w*|incest\w*|fornicat\w*|adulter\w*|harlot[s]?|prostitut\w*|whore[s]?|brothel[s]?|concubine[s]?|lust(?:s|ed|ful)?|lewd\w*|obscen\w*|indecen\w*|naked(?:ness)?|nude|defil(?:e|ed|es|ing)|sexual\w*|sodom\w*|eunuch[s]?|castrat\w*|emasculat\w*|murder\w*|kill(?:s|ed|ing)?|slay|slain|slaughter\w*|massacre[sd]?|butcher\w*|behead\w*|decapitat\w*|crucif(?:y|ied|ies|ixion)|tortur\w*|mutilat\w*|dismember\w*|impal(?:e|ed|es)|stab(?:s|bed|bing)?|strangl\w*|flog\w*|scourg\w*|bludgeon\w*|throttl\w*|stoned|stoning|drown\w*|corpse[s]?|carcass\w*|maggot[s]?|vomit\w*|dung|filth\w*|excrement\w*|urine|semen|menstrua\w*|genital\w*|testicl\w*|penis|sperm|bowels?|skulls?|gored|gore|violen\w*|savage\w*|suicid\w*|self[- ]harm\w*|sorcer\w*|witch\w*|soothsay\w*|necromanc\w*|diviner[s]?|divination|drunkard[s]?|drunken\w*|bondservant[s]?|bond-?slave[s]?|bondswoman|bondswomen|bondwoman|bondwomen|handmaid[s]?|maidservant[s]?|servitude|beat(?:s|ing)|miscarr\w*|glutton\w*)\b/i;
const SHUN_PHRASES = /\b(?:cut\s+(?:off|down|him|her|them)|rip(?:ped|s)?\s+open|dash(?:ed|es)?\s+(?:them|their|the\s+little\s+ones)|hang(?:ed|s|ing)?\s+(?:himself|herself|themselves)|drew\s+(?:his|her|the)\s+sword|put\s+to\s+(?:death|the\s+sword)|burn(?:ed|s|t)?\s+alive|beat(?:en|s)?\s+(?:him|her|them)\s+(?:to\s+death|senseless)|smote|struck\s+(?:him|her|them)\s+down|took\s+(?:his|her|their)\s+(?:own\s+)?life|killed\s+(?:himself|herself|themselves)|eat(?:s|ing)?\s+(?:their|his|her|the)\s+(?:own\s+)?(?:children|sons|daughters)|burn(?:ed|s|t|ing)?\s+(?:their|his|her|the)\s+(?:sons|daughters|children)\s+(?:in|as|to)\s+(?:the\s+)?fire|pass(?:ed|es|ing)?\s+(?:his|her|their)\s+(?:son|daughter|children)\s+through\s+the\s+fire|stone[sd]?\s+(?:him|her|them)|cut\s+(?:his|her|their)\s+(?:own\s+)?throat[s]?|hack(?:ed|s|ing)?\s+(?:him|her|them)\s+to\s+pieces|buy(?:s|ing)?\s+(?:\w+\s+){0,3}(?:servant|slave|maid|handmaid|bondservant)|(?:sell(?:s|ing)?|sold)\s+(?:\w+\s+){0,4}(?:servant|slave|maid|handmaid|bondservant)|str(?:ike|ikes|iking|uck|icken)\s+(?:\w+\s+){0,5}(?:servant|slave)|servant[s]?\s*,?\s*obey|obey\s+(?:\w+\s+){0,3}masters?|male\s+or\s+female\s+servant|hebrew\s+(?:male\s+or\s+female\s+)?servant|unclean\s+spirits?|lie\s+with\s+(?:a|his|her|their|your)\s+\w+|sle(?:pt|ep(?:s|ing)?)\s+with\s+(?:\w+\s+){0,2}(?:a|his|her|their|your|the)\b|lay\s+with\s+(?:\w+\s+){0,3}(?:a|his|her|their|your|the)\b|went\s+in\s+to\s+(?:her|him|his\s+wife)|knew\s+(?:her|his\s+wife)|took\s+(?:\w+\s+){0,2}as\s+(?:a|his)\s+wife)\b/i;
const shunned = (text) => SHUN_WORDS.test(text) || SHUN_PHRASES.test(text);
const WARM_MIN = 3;
const WARM_LEAST = 1200;
const BRIGHT_MIN = 7;
const BRIGHT_LEAST = 300;
const LIFT_TIERS = [
  [3, /\b(?:lov(?:e|es|ed|ing)|beloved|grace|gracious|mercy|merciful|salvation|savior|saviour|redeem(?:s|er|ed|ing)?|forgiv(?:e|es|en|eness|ing)?|bless(?:ed|es|ing)?|blessing[s]?|compassion|kindness|goodness|faithful(?:ly|ness)?|unfailing|everlasting|eternal)\b/gi],
  [2, /\b(?:joy(?:ful|fully)?|rejoic(?:e|es|ed|ing)|peace(?:ful|fully)?|hope(?:s|d|ful|fully)?|heal(?:s|ed|ing)?|restor(?:e|es|ed|ing)|renew(?:s|ed|ing)?|comfort(?:s|ed|ing)?|courage(?:ous)?|strength(?:en(?:s|ed|ing)?)?|praise(?:s|d)?|thankful|thanksgiving|delight(?:s|ed|ful)?|glad(?:ness)?|refuge|shelter|satisf(?:y|ies|ied)|uphold(?:s|ing)?|sustain(?:s|ing)?|trust(?:s|ed|ing)?|glorious|glory|laughter|sing(?:s|ing)?|shine(?:s|ing)?|radiant|dawn|light|life|living|gift)\b/gi],
  [1, /\b(?:rest(?:s|ed|ing)?|safe(?:ty)?|guid(?:e|es|ed|ance)|lead(?:s|ing)?|lamp|morning|spring|rain|water(?:s)?|fountain|bread|feast|vine|harvest|garden|flock|shepherd|path|wisdom|understanding|knowledge|teach(?:es|ing|er)?|instruct(?:s|ion|ed|ing)?|upright|righteous(?:ness)?|good|wonder(?:ful|fully)?|exalt(?:s|ed|ing)?|lift(?:s|ed|ing)?|bounty|plenty|increase(?:s|d)?|flourish(?:es|ing)?|prosper(?:s|ed|ity|ing)?|reward(?:s|ed)?)\b/gi]
];
const LIFT_GLUM = /\b(?:wicked(?:ness)?|evil|iniquity|transgression|sin(?:s|ned|ner|ners|ful)?|guilt(?:y)?|ashamed|shame|dishonou?r|angry|anger|wrath|fury|vengeance|curse(?:d|s|ing)?|grief|weep(?:s|ing)?|wept|mourn(?:s|ing)?|sorrow(?:s)?|tears?|cry|cries|cried|crying|lament(?:s|ing)?|anguish|distress|despair|afflict(?:s|ed|ion|ions)?|crushed|broken(?:hearted)?|ruin(?:ed|s)?|desolate|desolation|waste|wasted|devour(?:s|ed|ing)?|destroy(?:s|ed|er|ing)?|abandon(?:s|ed|ing)?|forsak(?:e|en|es|ing)|reject(?:s|ed|ing)?|despis(?:e|ed|es|ing)?|hate(?:s|ed|d|ful|ing)?|enemies|enemy|persecut\w*|slay|slain|death|die|dies|died|dying|kill(?:ed|s)?|fear(?:s|ed|ful)?|afraid|terror|weary|faint(?:s|ed|ing)?|weak(?:ness)?|hunger|famine|sword|plague|pestilence|wilderness|pit|snare|trap|net|bound|prison|chains|captive[s]?|captivity|exile|suffer(?:s|ed|ing)?|suffering|pain(?:s|ful)?|wound(?:s|ed)?|burn(?:s|ed|ing)?|blood|rod|rebuke|chastis\w*|punish\w*|condemn\w*|deprived|forgotten|forget(?:s|ful)?|lost|lose|loses|losing|perish\w*|empty|emptied|void|stripped|denied|refused|bereft)\b/gi;
const LIFT_NEGATE = /\b(?:no|not|never|nothing|nor|neither|without|none|cannot|can't|won't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|deprived|lacks?|lacking|forgotten|forgets?|lost|lose|loses|stripped|denied|refused|bereft|emptied|empty|free from|far from)\b(?:\s+[\w\u2019'-]+){0,3}\s*$/i;
const liftTail = (text, at) => text.slice(Math.max(0, at - 44), at);
const liftScore = (text) => {
  let score = 0;
  for (const [points, re] of LIFT_TIERS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      if (!LIFT_NEGATE.test(liftTail(text, m.index))) score += points;
    }
    re.lastIndex = 0;
  }
  LIFT_GLUM.lastIndex = 0;
  let g;
  while ((g = LIFT_GLUM.exec(text))) {
    score += LIFT_NEGATE.test(liftTail(text, g.index)) ? 1 : -2;
  }
  LIFT_GLUM.lastIndex = 0;
  return score;
};
const tuneTiers = (hex) => {
  const count = (t) => pool.reduce((n, v) => n + (v.score >= t ? 1 : 0), 0);
  let lo = WARM_MIN;
  let hi = BRIGHT_MIN;
  while (lo > 1 && count(lo) < WARM_LEAST) lo -= 1;
  while (hi > lo && count(hi) < BRIGHT_LEAST) hi -= 1;
  const all = pool.map((_, i) => i);
  let warm = all.filter((i) => pool[i].score >= lo);
  let bright = all.filter((i) => pool[i].score >= hi);
  if (!warm.length) warm = all.slice();
  if (!bright.length) bright = warm.slice();
  warmSet = new Set(warm);
  warmOrder = shuffle(warm.length, hex).map((k) => warm[k]);
  brightOrder = shuffle(bright.length, hex).map((k) => bright[k]);
};

const flat = (data) => {
  const list = [];
  const seen = new Set();
  if (!data || !Array.isArray(data.books)) return list;
  for (const book of data.books) {
    if (typeof book.name !== 'string' || !book.name || EXCLUDED_BOOKS.has(book.name)) continue;
    if (!Array.isArray(book.chapters)) continue;
    for (const chapter of book.chapters) {
      if (!isInt(chapter.chapter) || chapter.chapter < 1 || !Array.isArray(chapter.verses)) continue;
      if (EXCLUDED_CHAPTERS.has(book.name + '|' + chapter.chapter)) continue;
      for (const verse of chapter.verses) {
        if (!isInt(verse.verse) || verse.verse < 1 || typeof verse.text !== 'string') continue;
        const text = verse.text.replace(/\s+/g, ' ').trim();
        if (!text || text.length > MAX_VERSE || !verified(text) || shunned(text)) continue;
        const key = book.name + '|' + chapter.chapter + '|' + verse.verse;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ book: book.name, chapter: chapter.chapter, verse: verse.verse, text, score: liftScore(text) });
      }
    }
  }
  return list;
};

const shuffle = (count, hex) => {
  const order = Array.from({ length: count }, (_, i) => i);
  const next = rng(hex);
  for (let i = count - 1; i > 0; i--) {
    const j = Number(next() % BigInt(i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  return order;
};

const streak = read('streak', isStreak, { count: 0, last: 0 });
const best = read('best', isBest, { wpm: 0, acc: 0 });
const light = read('light', isLight, { total: 0 });
const tally = read('tally', isTally, { runs: 0, flawless: 0, chars: 0, ms: 0, orbs: 0, bolts: 0, tier: { sol: 0, flawless: 0, wpm: 0 } });
if (!isInt(tally.orbs)) tally.orbs = 0;
if (!isInt(tally.bolts)) tally.bolts = 0;
if (!isTier(tally.tier)) tally.tier = { sol: 0, flawless: 0, wpm: 0 };
const beacons = read('beacons', isBeacons, []);
if (streak.count > 0 && streak.last < dayNumber() - 1) {
  streak.count = 0;
  write('streak', streak);
}

const isTouch = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
const padStored = read('pad', isPad, null);
let pad = padStored === null ? isTouch : padStored;

const markDay = () => {
  const d = dayNumber();
  if (streak.last === d) return;
  streak.count = streak.last === d - 1 ? streak.count + 1 : 1;
  streak.last = d;
  write('streak', streak);
  paintStats();
};
const paintStats = () => {
  $('stat-streak').textContent = streak.count > 0 ? streak.count + (streak.count === 1 ? ' day' : ' days') + ' walked' : 'No streak yet';
  $('stat-best').textContent = best.wpm > 0 ? 'Best ' + Math.round(best.wpm) + ' WPM · ' + Math.round(best.acc) + '%' : 'No best yet';
  $('stat-light').textContent = light.total > 0 ? 'Your Light · ' + Math.round(light.total).toLocaleString() : 'Your Light';
};
paintStats();

const BOLT_BADGE = 'Speed of Light';
const lightFor = (wpm, acc, errors) => {
  const mult = errors === 0 ? 7 : acc >= 98 ? 1.3 : acc >= 95 ? 1.15 : acc >= 90 ? 1 : 0.7;
  const points = Math.max(1, Math.round(wpm * mult));
  const shown = Math.round(wpm);
  const badges = [];
  if (errors === 0) badges.push('Flawless');
  if (shown >= 70) badges.push(BOLT_BADGE);
  else if (shown >= 60) badges.push('Electric');
  else if (shown >= 40) badges.push('Fast');
  return { points, mult, badges };
};
const bankLight = (res) => {
  const gain = lightFor(res.wpm, res.acc, res.errors);
  const before = light.total;
  light.total = Math.min(MAX_LIGHT, light.total + gain.points);
  gain.points = light.total - before;
  tally.runs += 1;
  if (res.errors === 0) {
    tally.flawless += 1;
    tally.tier.flawless += 1;
  }
  if (gain.badges.includes(BOLT_BADGE)) {
    tally.bolts += 1;
    tally.tier.sol += 1;
  }
  if (res.wpm > tally.tier.wpm) tally.tier.wpm = res.wpm;
  tally.chars += res.length;
  tally.ms += res.ms;
  write('light', light);
  write('tally', tally);
  crossBeacon();
  paintStats();
  return gain;
};
const crossBeacon = () => {
  const lit = Math.min(MAX_BEACONS, Math.floor(light.total / LUMEN));
  const fresh = [];
  while (beacons.length < lit) {
    const record = { n: beacons.length + 1, sol: tally.tier.sol, flawless: tally.tier.flawless, wpm: Math.round(tally.tier.wpm) };
    beacons.push(record);
    fresh.push(record);
    tally.tier = { sol: 0, flawless: 0, wpm: 0 };
  }
  if (fresh.length) {
    write('beacons', beacons);
    write('tally', tally);
    celebrate(fresh);
  }
};
const fillBeacons = () => {
  const lit = Math.min(MAX_BEACONS, Math.floor(light.total / LUMEN));
  let grew = false;
  while (beacons.length < lit) {
    beacons.push({ n: beacons.length + 1, sol: 0, flawless: 0, wpm: 0 });
    grew = true;
  }
  if (grew) write('beacons', beacons);
};

let bible = null;
let today = 0;
let todayIndex = 0;
let dayUsed = false;
let warmSet = new Set();
let warmOrder = [];
let brightOrder = [];

const steps = () => Array.from({ length: STEPS }, (_, k) => pool[(todayIndex + k) % pool.length]);

let door = '';

const openFold = (back) => {
  const dlg = el('dialog', 'fold');
  const body = el('div', 'fold-body');
  body.append(el('h2', 'fold-title', 'Stuck?'));
  body.append(el('p', 'fold-lede', 'Some verses carry a mark your keyboard cannot type. Type the teal key instead. Any mark in a row can be typed as any other.'));
  const rows = el('div', 'fold-rows');
  const groups = new Map();
  for (const [from, to] of Object.entries(TYPE_FOLD)) {
    if (!groups.has(to)) groups.set(to, []);
    groups.get(to).push(from);
  }
  const KEY = { "'": 'Apostrophe', '"': 'Quotation mark', '-': 'Hyphen', '.': 'Full stop' };
  for (const [to, from] of groups) {
    if (to === ' ') continue;
    const row = el('div', 'fold-row');
    const glyphs = el('span', 'fold-glyphs');
    for (const ch of from) glyphs.append(el('span', 'fold-glyph', ch));
    row.append(glyphs, el('span', 'fold-arrow', '\u2192'), el('span', 'fold-key word', KEY[to] || to));
    rows.append(row);
  }
  body.append(rows);
  const go = el('button', 'pick', 'Back to typing');
  go.type = 'button';
  go.addEventListener('click', () => dlg.close());
  body.append(go);
  dlg.append(body);
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (back) back();
  });
  document.body.append(dlg);
  dlg.showModal();
};

const typer = (host, text, opts) => {
  const wrap = el('div', 'typing');
  const textEl = el('div', 'type-text');
  const cap = el('input', 'capture');
  cap.type = 'text';
  cap.autocapitalize = 'off';
  cap.autocomplete = 'off';
  cap.spellcheck = false;
  cap.setAttribute('autocorrect', 'off');
  cap.enterKeyHint = 'done';
  const bar = el('div', 'progress');
  const fill = el('i');
  bar.append(fill);
  wrap.append(textEl, cap, bar);
  if ([...text].some((c) => TYPE_FOLD[c])) {
    const row = el('div', 'stuckrow');
    const stuck = el('button', 'stuck', 'Stuck?');
    stuck.type = 'button';
    stuck.addEventListener('click', (event) => {
      event.stopPropagation();
      openFold(() => cap.focus());
    });
    row.append(stuck);
    wrap.append(row);
  }
  host.append(wrap);
  const units = [...text];
  const chars = units.map((c) => {
    const span = el('span', 'ch', c);
    textEl.append(span);
    return span;
  });
  let idx = 0;
  let errors = 0;
  let started = 0;
  let done = false;
  const sight = () => {
    const cur = chars[Math.min(idx, chars.length - 1)];
    if (!cur || !cur.isConnected) return;
    const vv = window.visualViewport;
    const viewTop = vv ? vv.offsetTop : 0;
    const viewBottom = viewTop + (vv ? vv.height : window.innerHeight);
    const band = 96;
    const box = cur.getBoundingClientRect();
    if (box.bottom > viewBottom - band) window.scrollBy(0, box.bottom - (viewBottom - band));
    else if (box.top < viewTop + band) window.scrollBy(0, box.top - (viewTop + band));
  };
  const paint = () => {
    for (let i = 0; i < chars.length; i++) {
      chars[i].className = 'ch' + (i < idx ? ' ok' : '') + (i === idx && !done ? ' cur' : '');
    }
    fill.style.width = (idx / chars.length) * 100 + '%';
    sight();
  };
  const flash = () => {
    if (chars[idx]) chars[idx].className = 'ch cur err';
    wrap.classList.add('shake');
    setTimeout(() => wrap.classList.remove('shake'), 160);
    setTimeout(() => {
      if (!done) paint();
    }, 140);
  };
  const finish = () => {
    done = true;
    sighting = null;
    paint();
    const ms = Math.max(1, performance.now() - started);
    opts.onDone({
      wpm: units.length / 5 / (ms / 60000),
      acc: (units.length / (units.length + errors)) * 100,
      errors,
      ms,
      length: units.length
    });
  };
  const feed = (raw) => {
    for (const ch of raw) {
      if (done || idx >= units.length) break;
      if (ch === '\n' || ch === '\t' || ch === '\r') continue;
      if (!started) started = performance.now();
      if (ch === units[idx] || fold(ch) === fold(units[idx])) {
        idx++;
        paint();
        if (opts.onProgress) opts.onProgress({ typed: idx, errors, started });
        if (idx >= units.length) finish();
      } else {
        errors++;
        if (opts.onProgress) opts.onProgress({ typed: idx, errors, started });
        flash();
      }
    }
  };
  cap.addEventListener('input', () => {
    const raw = cap.value;
    cap.value = '';
    feed(raw);
  });
  cap.addEventListener('keydown', (event) => {
    if (event.key === 'Backspace') event.preventDefault();
  });
  wrap.addEventListener('click', () => cap.focus());
  sighting = sight;
  paint();
  cap.focus();
  fitKeyboard();
  return { focus: () => cap.focus() };
};

let advanceTimer = 0;
const clearAdvance = () => {
  if (advanceTimer) clearTimeout(advanceTimer);
  advanceTimer = 0;
};

const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const reveal = (node) => {
  if (!node) return;
  const box = node.getBoundingClientRect();
  if (box.top < 0 || box.top > window.innerHeight - 120) {
    node.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
};
const landOn = (node, centre) => {
  if (!node) return;
  const box = node.getBoundingClientRect();
  const page = window.scrollY + box.top;
  const top = centre
    ? page - Math.max(14, (window.innerHeight - box.height) / 2)
    : page - 14;
  window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: centre && !calm ? 'smooth' : 'auto' });
};

const topBtn = el('button', 'totop', '\u2191');
topBtn.type = 'button';
topBtn.setAttribute('aria-label', 'Back to the top of the chapter');
topBtn.addEventListener('click', () => {
  const stage = $('stage');
  if (stage) stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
});
document.body.append(topBtn);
let topWatch = null;
let topFrame = 0;
const topGate = () => {
  topFrame = 0;
  const stage = $('stage');
  if (!stage) return;
  const on = stage.getBoundingClientRect().top < (topBtn.classList.contains('on') ? 0 : -32);
  topBtn.classList.toggle('on', on);
};
const watchTop = () => {
  if (topWatch) window.removeEventListener('scroll', topWatch);
  if (topFrame) cancelAnimationFrame(topFrame);
  topWatch = () => {
    if (!topFrame) topFrame = requestAnimationFrame(topGate);
  };
  window.addEventListener('scroll', topWatch, { passive: true });
  topGate();
};
const stopTop = () => {
  if (topWatch) window.removeEventListener('scroll', topWatch);
  if (topFrame) cancelAnimationFrame(topFrame);
  topWatch = null;
  topFrame = 0;
  topBtn.classList.remove('on');
};

const countdown = (host, done) => {
  const box = el('div', 'count');
  const glyph = el('b', 'tick');
  box.append(glyph);
  host.append(box);
  let n = 3;
  const tick = () => {
    glyph.textContent = n > 0 ? String(n) : 'GO';
    glyph.classList.remove('tick');
    void glyph.offsetWidth;
    glyph.classList.add('tick');
    if (n <= 0) {
      advanceTimer = setTimeout(() => {
        advanceTimer = 0;
        box.remove();
        done();
      }, 420);
      return;
    }
    n--;
    advanceTimer = setTimeout(tick, 700);
  };
  tick();
};

let arcadeRaf = 0;
let arcadeStop = null;
let arcadeHold = null;
const stopArcade = () => {
  if (arcadeRaf) cancelAnimationFrame(arcadeRaf);
  arcadeRaf = 0;
  arcadeHold = null;
  if (arcadeStop) {
    const release = arcadeStop;
    arcadeStop = null;
    release();
  }
};

const ARCADE_W = 480;
const ARCADE_H = 360;
const GRAV_TOP = 46;
const GRAV_RUNNER = 26;
const GRAV_RUN_W = 22;
const GRAV_H = 150;
const GRAV_W = 26;
const FLIP_BASE = 17;
const FLIP_STEP = 7;
const FLIP_READY = 3.2;
const ORB_LIGHT = 77;
const ORB_R = 8;

const hashRng = (key) => {
  let state = (0x9e3779b9 ^ Math.imul(key, 2654435761)) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const rounded = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

const fmtClock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

const gravityGuard = (level, target, beat, rnd) => {
  const count = Math.max(1, Math.ceil((target - 0.45) / beat));
  const chance = Math.min(0.85, 0.5 + level * 0.03);
  const maxRun = 3;
  const sides = [];
  let side = rnd() < 0.5 ? 1 : -1;
  let run = 0;
  for (let k = 0; k < count; k++) {
    if (k > 0 && (run >= maxRun || rnd() < chance)) {
      side = -side;
      run = 1;
    } else {
      run++;
    }
    sides.push(side);
  }
  const orbs = [];
  for (let t = 0.45 + beat * 1.5; t < target; t += beat * 4) {
    const k = Math.floor((t - 0.45) / beat);
    const a = sides[Math.min(k, sides.length - 1)];
    const b = sides[Math.min(k + 1, sides.length - 1)];
    orbs.push({ t, side: a === b ? -a : a });
  }
  return { sides, orbs };
};

const arcadeGame = (host, level, onDone, onSkip) => {
  stopArcade();
  host.replaceChildren();
  const target = FLIP_BASE + FLIP_STEP * (level - 1);
  const rnd = hashRng(today * 977 + level * 31 + (parseInt(seed.slice(0, 8), 16) % 7919));
  const top = GRAV_TOP;
  const bottom = ARCADE_H - GRAV_TOP;
  const span = bottom - top;
  const blockH = span - GRAV_H;
  const beat = Math.max(0.55, 0.9 - level * 0.03);
  const plan = gravityGuard(level, target, beat, rnd);
  const cruise = () => Math.min(430, 150 + level * 8 + elapsed * 2.4);

  const head = el('div', 'arcade-head');
  const scoreEl = el('b', '', 'Cross 0:00 / ' + fmtClock(target));
  const orbEl = el('b', '', 'Orbs 0 / ' + plan.orbs.length);
  const pips = el('span', 'pips');
  const pipLife = el('i', 'pip', 'Life');
  const pipMercy = el('i', 'pip', 'Mercy');
  const pipGrace = el('i', 'pip', 'Grace');
  pips.append(pipLife, pipMercy, pipGrace);
  head.append(scoreEl, orbEl, pips);

  const canvas = el('canvas', 'arcade');
  canvas.width = ARCADE_W;
  canvas.height = ARCADE_H;
  const ctx = canvas.getContext('2d');
  const tip = el('p', 'say tip');
  tip.dataset.say = 'play';
  const keycap = el('kbd', '', 'Space');
  const playLine = el('span');
  playLine.append('Tap, click or', keycap, 'flips gravity. Orbs of light are worth ', el('b', '', String(ORB_LIGHT)), ' Light.');
  const mercyLine = el('span');
  mercyLine.append(el('b', '', 'Mercy'), ' — you are restored.');
  const graceLine = el('span');
  graceLine.append(el('b', '', 'Grace'), ' — undeserved favour, given freely.');
  tip.append(playLine, mercyLine, graceLine);
  const space = el('button', 'spacebar', 'Space');
  space.type = 'button';
  const padToggle = el('button', 'pad-toggle');
  padToggle.type = 'button';
  const padKnob = el('span', 'pad-knob');
  const padArrow = el('span', 'pad-arrow');
  padKnob.append(padArrow);
  const padTrack = el('span', 'pad-track');
  const padLabel = el('span');
  padTrack.append(padKnob);
  padToggle.append(padTrack, padLabel);
  const paintPad = () => {
    space.hidden = !pad;
    padToggle.classList.toggle('on', pad);
    padArrow.textContent = pad ? '‹' : '›';
    padLabel.textContent = 'Space bar · ' + (pad ? 'on' : 'off');
  };
  paintPad();
  const board = el('div', 'arcade-wrap');
  board.append(head, tip, canvas, space, padToggle);
  if (onSkip) {
    const row = el('div', 'skiprow');
    const skip = el('button', 'ghost small', 'Skip minigame');
    skip.type = 'button';
    skip.addEventListener('click', onSkip);
    row.append(skip, el('span', 'note', 'The orbs of light stay behind.'));
    board.append(row);
  }
  host.append(board);

  const sky = ctx.createLinearGradient(0, 0, 0, ARCADE_H);
  sky.addColorStop(0, '#0d1a20');
  sky.addColorStop(1, '#0a1216');
  const gatePaint = ctx.createLinearGradient(0, 0, 0, ARCADE_H);
  gatePaint.addColorStop(0, '#c563a6');
  gatePaint.addColorStop(1, '#7c3470');
  const bodyPaint = ctx.createLinearGradient(0, 0, 0, ARCADE_H);
  bodyPaint.addColorStop(0, '#3ee8d2');
  bodyPaint.addColorStop(1, '#1aa896');
  const railPaint = ctx.createLinearGradient(0, 0, ARCADE_W, 0);
  railPaint.addColorStop(0, '#1d3a44');
  railPaint.addColorStop(1, '#16303a');

  const runner = { x: 96, w: GRAV_RUN_W, h: GRAV_RUNNER, side: 1, y: bottom - GRAV_RUNNER, target: bottom - GRAV_RUNNER };
  const blocks = [];
  const orbs = [];
  const particles = [];
  const stars = [];
  for (let i = 0; i < 26; i++) {
    stars.push({ x: rnd() * ARCADE_W, y: top + rnd() * span, r: 0.6 + rnd() * 1.2, k: 0.05 + rnd() * 0.1 });
  }
  let gateIdx = 0;
  let spawn = 0.45;
  let mercy = true;
  let grace = true;
  let life = true;
  let ended = false;
  let invuln = 0;
  let shake = 0;
  let pace = 1;
  let paceHold = 0;
  let last = 0;
  let ready = FLIP_READY;
  let running = false;
  let elapsed = 0;
  let goFlash = 0;
  let lastSecond = -1;
  let paused = false;
  let got = 0;
  let orbIdx = 0;
  const started = performance.now();

  const paintPips = () => {
    pipLife.classList.toggle('spent', !life);
    pipMercy.classList.toggle('spent', !mercy);
    pipGrace.classList.toggle('spent', !grace);
  };
  paintPips();

  const burst = (x, y, colour, n) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 220;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, colour });
    }
  };

  const take = (orb) => {
    got += 1;
    orbEl.textContent = 'Orbs ' + got + ' / ' + plan.orbs.length;
    light.total = Math.min(MAX_LIGHT, light.total + ORB_LIGHT);
    tally.orbs += 1;
    write('light', light);
    write('tally', tally);
    crossBeacon();
    paintStats();
    burst(orb.x, orb.y, 'rgba(230,185,92,.95)', 26);
  };

  const showEnd = (win) => {
    const card = el('div', 'result' + (win ? ' win' : ''));
    if (win) {
      card.append(el('b', '', 'Crossing complete'));
      card.append(el('div', 'big', level + ' / ' + GRACES.length));
      card.append(el('span', '', 'Every gate passed. The step is yours.'));
    } else {
      card.append(el('b', '', 'Life spent'));
      card.append(el('span', '', 'The crossing is lost. Try again.'));
    }
    card.append(el('span', '', 'Orbs of light ' + got + ' of ' + plan.orbs.length));
    const again = el('button', 'ghost', win ? 'To the checkpoint' : 'Cross again');
    again.addEventListener('click', () => {
      if (win) onDone();
      else arcadeGame(host, level, onDone, onSkip);
    });
    if (!win && onSkip) {
      const leave = el('button', 'ghost small', 'Skip minigame');
      leave.type = 'button';
      leave.addEventListener('click', onSkip);
      const row = el('div', 'choices');
      row.append(again, leave);
      card.append(row);
    } else {
      card.append(again);
    }
    host.replaceChildren();
    host.append(card);
  };

  const end = (win) => {
    ended = true;
    stopArcade();
    showEnd(win);
  };

  const flip = () => {
    if (ended || !running || paused) return;
    runner.side = -runner.side;
    runner.target = runner.side === 1 ? bottom - GRAV_RUNNER : top;
    burst(runner.x + runner.w / 2, runner.y + GRAV_RUNNER / 2, 'rgba(45,212,191,.9)', 8);
  };

  const strike = (block) => {
    shake = 14;
    burst(runner.x + runner.w / 2, runner.y + GRAV_RUNNER / 2, 'rgba(239,113,105,.95)', 26);
    if (mercy) {
      mercy = false;
      paintPips();
      invuln = 1.1;
      tip.dataset.say = 'mercy';
      return;
    }
    if (grace) {
      grace = false;
      paintPips();
      invuln = 1.2;
      pace = 0.72;
      paceHold = 1.8;
      const seat = blocks.indexOf(block);
      if (seat >= 0) blocks.splice(seat, 1);
      burst(block.x + GRAV_W / 2, block.side === 1 ? bottom - blockH / 2 : top + blockH / 2, 'rgba(230,185,92,.95)', 30);
      tip.dataset.say = 'grace';
      return;
    }
    life = false;
    paintPips();
    end(false);
  };

  const draw = (now) => {
    ctx.clearRect(0, 0, ARCADE_W, ARCADE_H);
    ctx.save();
    if (shake > 0.4) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, ARCADE_W, ARCADE_H);

    const speedNow = cruise();
    ctx.fillStyle = '#4f7c86';
    ctx.globalAlpha = 0.5;
    for (const s of stars) {
      s.x -= speedNow * s.k * 0.016;
      if (s.x < -2) s.x = ARCADE_W + 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = railPaint;
    ctx.fillRect(0, top - 8, ARCADE_W, 8);
    ctx.fillRect(0, bottom, ARCADE_W, 8);
    ctx.fillStyle = 'rgba(45,212,191,.5)';
    ctx.fillRect(0, top - 9, ARCADE_W, 1.5);
    ctx.fillRect(0, bottom + 8, ARCADE_W, 1.5);

    for (const b of blocks) {
      const y = b.side === 1 ? bottom - blockH : top;
      ctx.save();
      ctx.shadowColor = 'rgba(197,99,166,.55)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = gatePaint;
      rounded(ctx, b.x, y, GRAV_W, blockH, 7);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#e6b95c';
      rounded(ctx, b.x, b.side === 1 ? y - 4 : y + blockH - 2, GRAV_W, 6, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(233,241,239,.14)';
      rounded(ctx, b.x + 4, y + 6, 4, blockH - 12, 2);
      ctx.fill();
    }

    for (const o of orbs) {
      ctx.save();
      ctx.shadowColor = 'rgba(230,185,92,.85)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#f4d488';
      ctx.beginPath();
      ctx.arc(o.x, o.y, ORB_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath();
      ctx.arc(o.x - 2.4, o.y - 2.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const pulse = 0.55 + 0.45 * Math.sin((now - started) / 120);
    ctx.globalAlpha = invuln > 0 ? pulse : 1;
    ctx.save();
    ctx.shadowColor = 'rgba(45,212,191,.75)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = bodyPaint;
    rounded(ctx, runner.x, runner.y, runner.w, GRAV_RUNNER, 8);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#e6b95c';
    rounded(ctx, runner.x + 5, runner.y + GRAV_RUNNER / 2 - 3, runner.w - 10, 6, 3);
    ctx.fill();
    ctx.globalAlpha = 1;

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (!running) {
      ctx.fillStyle = 'rgba(8,13,16,.6)';
      ctx.fillRect(0, 0, ARCADE_W, ARCADE_H);
      ctx.fillStyle = '#2dd4bf';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 92px ui-sans-serif,system-ui,sans-serif';
      ctx.fillText(String(Math.max(1, Math.ceil(ready))), ARCADE_W / 2, ARCADE_H / 2);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
    } else if (goFlash > 0) {
      ctx.globalAlpha = Math.min(1, goFlash * 2);
      ctx.fillStyle = '#e6b95c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 72px ui-sans-serif,system-ui,sans-serif';
      ctx.fillText('GO', ARCADE_W / 2, ARCADE_H / 2);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = 1;
    }
  };

  const step = (now) => {
    if (ended) return;
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (paused) {
      arcadeRaf = requestAnimationFrame(step);
      return;
    }
    if (!running) {
      ready -= dt;
      if (ready <= 0) {
        ready = 0;
        running = true;
        goFlash = 0.55;
      }
      draw(now);
      arcadeRaf = requestAnimationFrame(step);
      return;
    }
    if (goFlash > 0) goFlash -= dt;
    elapsed += dt;
    const remain = Math.max(0, target - elapsed);
    const sec = Math.ceil(remain);
    if (sec !== lastSecond) {
      lastSecond = sec;
      scoreEl.textContent = 'Cross ' + fmtClock(remain) + ' / ' + fmtClock(target);
    }
    if (elapsed >= target) return end(true);
    const speed = cruise() * pace;
    if (paceHold > 0) {
      paceHold -= dt;
      if (paceHold <= 0) pace = 1;
    }
    if (invuln > 0) invuln -= dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 60);
    if (runner.y < runner.target) runner.y = Math.min(runner.target, runner.y + 1100 * dt);
    else if (runner.y > runner.target) runner.y = Math.max(runner.target, runner.y - 1100 * dt);
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      b.x -= speed * dt;
      if (b.x + GRAV_W < 0) {
        blocks.splice(i, 1);
        continue;
      }
      if (invuln > 0) continue;
      const by = b.side === 1 ? bottom - blockH : top;
      const hit = runner.x + runner.w > b.x && runner.x < b.x + GRAV_W && runner.y + GRAV_RUNNER > by && runner.y < by + blockH;
      if (hit) {
        strike(b);
        if (ended) return;
      }
    }
    spawn -= dt;
    if (spawn <= 0) {
      if (gateIdx < plan.sides.length) {
        blocks.push({ x: ARCADE_W + GRAV_W, side: plan.sides[gateIdx] });
        gateIdx++;
      }
      spawn += beat;
    }
    while (orbIdx < plan.orbs.length && elapsed >= plan.orbs[orbIdx].t) {
      const lane = plan.orbs[orbIdx].side;
      orbs.push({ x: ARCADE_W + GRAV_W, y: lane === 1 ? bottom - GRAV_RUNNER / 2 : top + GRAV_RUNNER / 2 });
      orbIdx++;
    }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.x -= speed * dt;
      if (orb.x + ORB_R < 0) {
        orbs.splice(i, 1);
        continue;
      }
      if (runner.x + runner.w > orb.x - ORB_R && runner.x < orb.x + ORB_R && runner.y + GRAV_RUNNER > orb.y - ORB_R && runner.y < orb.y + ORB_R) {
        orbs.splice(i, 1);
        take(orb);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    draw(now);
    arcadeRaf = requestAnimationFrame(step);
  };

  const onKey = (event) => {
    if (paused) return;
    if (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      flip();
    }
  };
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    flip();
  });
  space.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    flip();
  });
  const padTravel = () => Math.max(0, padTrack.clientWidth - padKnob.offsetWidth - 4);
  let padFrom = null;
  const padSettle = (next) => {
    padFrom = null;
    if (next !== pad) {
      pad = next;
      write('pad', pad);
      paintPad();
    }
    padToggle.classList.remove('drag');
    padKnob.style.transform = '';
  };
  padToggle.addEventListener('pointerdown', (event) => {
    padFrom = { id: event.pointerId, x: event.clientX };
    padToggle.classList.add('drag');
    padToggle.setPointerCapture(event.pointerId);
  });
  padToggle.addEventListener('pointermove', (event) => {
    if (!padFrom || event.pointerId !== padFrom.id) return;
    const reach = padTravel();
    const start = pad ? reach : 0;
    const at = Math.max(0, Math.min(reach, start + event.clientX - padFrom.x));
    padKnob.style.transform = 'translateX(' + at + 'px)';
  });
  padToggle.addEventListener('pointerup', (event) => {
    if (!padFrom || event.pointerId !== padFrom.id) return;
    const dx = event.clientX - padFrom.x;
    const reach = padTravel();
    padSettle(Math.abs(dx) >= reach / 2 && (dx < 0) === pad ? !pad : pad);
  });
  padToggle.addEventListener('pointercancel', (event) => {
    if (padFrom && event.pointerId === padFrom.id) padSettle(pad);
  });
  padToggle.addEventListener('click', (event) => {
    if (!event.detail) padSettle(!pad);
  });
  window.addEventListener('keydown', onKey);
  arcadeStop = () => window.removeEventListener('keydown', onKey);
  arcadeHold = (on) => {
    paused = on;
  };

  arcadeRaf = requestAnimationFrame(step);
};

const saveWalk = () => write('walk', walk);

let walk = read('walk', isWalk, null);

const paintPath = () => {
  const path = el('div', 'path');
  for (let i = 0; i < STEPS; i++) {
    const node = el('span', 'node' + (i < walk.step ? ' done' : '') + (i === walk.step && walk.step < STEPS ? ' cur' : ''));
    path.append(node);
  }
  return path;
};

const BADGE_CLASS = { [BOLT_BADGE]: ' bolt', Flawless: ' gem' };
const badgeEl = (name) => el('span', 'badge' + (BADGE_CLASS[name] || ''), name);

const rewardStrip = (res, gain, next, onNext) => {
  const card = el('div', 'reward');
  card.append(el('b', '', gain.badges.includes('Flawless') ? 'Verse typed — flawless' : 'Verse typed'));
  card.append(el('div', 'gain', '+' + gain.points + ' Light'));
  card.append(el('span', '', Math.round(res.wpm) + ' WPM · ' + Math.round(res.acc) + '% accuracy · ' + (res.ms / 1000).toFixed(1) + ' s'));
  if (gain.badges.length) {
    const row = el('div', 'badges');
    gain.badges.forEach((name) => row.append(badgeEl(name)));
    card.append(row);
  }
  const go = el('button', 'pick', next);
  go.addEventListener('click', onNext);
  card.append(go);
  return card;
};

const fireworks = () => {
  const field = el('div', 'fireworks');
  field.setAttribute('aria-hidden', 'true');
  const shows = [
    [16, 16, 'teal', 58, 3.4, 0],
    [84, 22, 'magenta', 48, 3.9, 1.2],
    [26, 72, 'magenta', 42, 4.3, 2.3],
    [78, 66, 'teal', 52, 3.6, 0.6],
    [50, 10, 'magenta', 64, 4.6, 3],
    [62, 44, 'teal', 36, 4, 1.8]
  ];
  for (const [x, y, tone, reach, beat, lag] of shows) {
    const burst = el('span', 'burst ' + tone);
    burst.style.setProperty('--x', x + '%');
    burst.style.setProperty('--y', y + '%');
    burst.style.setProperty('--r', reach + 'px');
    burst.style.setProperty('--t', beat + 's');
    burst.style.setProperty('--d', lag + 's');
    for (let k = 0; k < 12; k++) {
      const spark = el('i');
      spark.style.setProperty('--a', k * 30 + 'deg');
      burst.append(spark);
    }
    field.append(burst);
  }
  return field;
};

const renderWalk = () => {
  stopArcade();
  clearAdvance();
  stopTop();
  sighting = null;
  door = 'walk';
  paintDoors();
  const stage = $('stage');
  stage.hidden = false;
  stage.replaceChildren();
  stage.classList.remove('enter');
  void stage.offsetWidth;
  stage.classList.add('enter');
  if (walk.stage === 'way' && !GRACES.includes(walk.step + 1)) {
    walk.stage = 'check';
    saveWalk();
  }
  if (walk.step >= STEPS) {
    const done = el('div', 'pilgrim');
    done.append(fireworks());
    done.append(el('div', 'pilgrim-kicker', 'Pilgrimage complete'));
    done.append(el('h2', 'pilgrim-title', 'The Pilgrimage is sealed'));
    const ring = el('div', 'pilgrim-ring');
    for (let i = 1; i <= STEPS; i++) ring.append(el('span', 'pilgrim-dot' + (GRACES.includes(i) ? ' grace' : '')));
    done.append(ring);
    const skipped = walk.skips || 0;
    const crossed = GRACES.length - skipped;
    const made = skipped ? crossed + ' crossings made, ' + skipped + ' skipped.' : crossed + ' crossings made.';
    done.append(el('p', '', 'Twelve verses typed. ' + made + ' Every step of the way was walked in the Light.'));
    done.append(el('p', '', 'A fresh pilgrimage begins with tomorrow\'s Light.'));
    const row = el('div', 'choices');
    const again = el('button', 'ghost', 'Walk it again');
    again.type = 'button';
    again.addEventListener('click', () => {
      walk = { day: today, step: 0, stage: 'type' };
      saveWalk();
      renderWalk();
    });
    const back = el('button', 'pick', 'Back to the verse');
    back.type = 'button';
    back.addEventListener('click', closeStage);
    row.append(again, back);
    done.append(row);
    stage.append(done);
    landOn(stage, false);
    return;
  }
  const list = steps();
  const verse = list[walk.step];
  const head = el('div', 'run-head');
  head.append(el('b', '', 'Step ' + (walk.step + 1) + ' of ' + STEPS));
  head.append(el('span', 'ref', verse.book + ' ' + verse.chapter + ':' + verse.verse));
  stage.append(head, paintPath());
  const slot = el('div');
  stage.append(slot);
  if (walk.stage === 'type') {
    countdown(slot, () => {
      slot.replaceChildren();
      typer(slot, verse.text, {
        onDone: (res) => {
          markDay();
          const gain = bankLight(res);
          const crossing = GRACES.includes(walk.step + 1);
          walk.stage = crossing ? 'way' : 'check';
          saveWalk();
          slot.replaceChildren(rewardStrip(res, gain, crossing ? 'Play Gravity Graces' : 'To the checkpoint', renderWalk));
        }
      });
    });
  } else if (walk.stage === 'way' && GRACES.includes(walk.step + 1)) {
    const onward = (skipped) => {
      if (skipped) walk.skips = (walk.skips || 0) + 1;
      walk.stage = 'check';
      saveWalk();
      renderWalk();
    };
    arcadeGame(slot, GRACES.indexOf(walk.step + 1) + 1, () => onward(false), () => onward(true));
  } else {
    const check = el('div', 'checkpoint');
    const left = STEPS - walk.step - 1;
    check.append(el('b', '', 'Step ' + (walk.step + 1) + ' sealed'));
    check.append(el('span', '', left === 0 ? 'The path is complete.' : left === 1 ? 'One step remains — the last stretch is lit.' : left + ' steps remain — keep walking in the Light.'));
    check.append(el('span', 'note', 'Progress saved on this device.'));
    const on = el('button', 'pick', walk.step + 1 < STEPS ? 'Walk on' : 'Finish the walk');
    on.addEventListener('click', () => {
      walk.step++;
      walk.stage = walk.step >= STEPS ? 'done' : 'type';
      saveWalk();
      renderWalk();
    });
    check.append(on);
    slot.append(check);
  }
  landOn(stage, false);
};

const paintDoors = () => {
  $('stage').classList.toggle('bible', door === 'bible');
  $('sprint-btn').classList.toggle('on', door === 'sprint');
  $('walk-btn').classList.toggle('on', door === 'walk');
  $('bible-btn').classList.toggle('on', door === 'bible');
};

const closeStage = () => {
  stopArcade();
  clearAdvance();
  stopTop();
  sighting = null;
  door = '';
  paintDoors();
  const stage = $('stage');
  stage.hidden = true;
  stage.replaceChildren();
  reveal(document.querySelector('.panel'));
};

const renderSprint = () => {
  stopArcade();
  clearAdvance();
  stopTop();
  sighting = null;
  door = 'sprint';
  paintDoors();
  const stage = $('stage');
  stage.hidden = false;
  stage.replaceChildren();
  stage.classList.remove('enter');
  void stage.offsetWidth;
  stage.classList.add('enter');
  const verse = pool[todayIndex];
  const head = el('div', 'run-head');
  head.append(el('b', '', 'The Sprint'));
  head.append(el('span', 'ref', verse.book + ' ' + verse.chapter + ':' + verse.verse));
  const meter = el('span', 'right');
  head.append(meter);
  stage.append(head);
  const slot = el('div');
  stage.append(slot);
  countdown(slot, () => {
    slot.replaceChildren();
    typer(slot, verse.text, {
      onProgress: (p) => {
        const mins = Math.max(1, performance.now() - p.started) / 60000;
        meter.textContent = Math.round(p.typed / 5 / mins) + ' WPM';
      },
      onDone: (res) => {
        markDay();
        const fresh = res.wpm > best.wpm;
        if (fresh) {
          best.wpm = res.wpm;
          best.acc = res.acc;
          write('best', best);
          paintStats();
        }
        const gain = bankLight(res);
        const card = el('div', 'result');
        card.append(el('b', '', fresh ? 'New best' : 'The Sprint is complete'));
        card.append(el('div', 'big', Math.round(res.wpm) + ' WPM'));
        card.append(el('span', '', Math.round(res.acc) + '% accuracy · ' + (res.ms / 1000).toFixed(1) + ' s · +' + gain.points + ' Light'));
        if (gain.badges.length) {
          const row = el('div', 'badges');
          gain.badges.forEach((name) => row.append(badgeEl(name)));
          card.append(row);
        }
        const again = el('button', 'ghost', 'The Sprint again');
        again.addEventListener('click', renderSprint);
        const back = el('button', 'ghost', 'Back to the verse');
        back.addEventListener('click', closeStage);
        const row = el('div', 'choices');
        row.append(again, back);
        card.append(row);
        stage.replaceChildren(card);
      }
    });
  });
  landOn(stage, false);
};

const refOf = (m) => m.b + ' ' + m.c + ':' + m.v;
const cleanName = (value, fallback) => {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return text ? text.slice(0, 80) : fallback;
};

const marks = read('marks', isMarks, []).map((m) => ({ b: m.b, c: m.c, v: m.v, n: cleanName(m.n, refOf(m)) }));

const saveMarks = () => write('marks', marks);
const findBook = (name) => ((bible && bible.books) || []).find((b) => b.name === name) || null;
const findChapter = (book, chapter) => ((book && book.chapters) || []).find((c) => c.chapter === chapter) || null;
const findVerse = (book, chapter, verse) => {
  const ch = findChapter(book, chapter);
  return ((ch && ch.verses) || []).find((v) => v.verse === verse) || null;
};
const verseAt = (name, chapter, verse) => findVerse(findBook(name), chapter, verse);
const versesIn = (book) => (book.chapters || []).reduce((n, ch) => n + (ch.verses || []).length, 0);
const isMarked = (b, c, v) => marks.some((m) => m.b === b && m.c === c && m.v === v);
const markOf = (b, c, v) => marks.find((m) => m.b === b && m.c === c && m.v === v) || null;
const todayVerse = () => pool[todayIndex] || null;
let place = read('place', isPlace, null);
const savePlace = () => write('place', place);
const placeRef = () => {
  if (!place) return '';
  const book = findBook(place.b);
  if (!book) return '';
  return place.c && findChapter(book, place.c) ? book.name + ' ' + place.c : book.name;
};
const resumeTo = () => {
  if (!place) return { mode: 'shelf' };
  const book = findBook(place.b);
  if (!book) return { mode: 'shelf' };
  if (place.c && findChapter(book, place.c)) return { mode: 'chapter', book: book.name, chapter: place.c };
  return { mode: 'book', book: book.name };
};

const FACES = [
  ['Serif', 'Georgia,"Times New Roman","Noto Serif",serif'],
  ['Sans', 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif']
];
const SIZES = ['clamp(18px,2.1vw,21px)', 'clamp(20px,2.4vw,25px)', 'clamp(23px,2.8vw,29px)'];
const typePref = read('type', isType, { face: 0, size: 0 });
if (typePref.face >= FACES.length) typePref.face = 0;
if (typePref.size >= SIZES.length) typePref.size = SIZES.length - 1;
const saveType = () => write('type', typePref);
const applyType = (reader) => {
  reader.style.setProperty('--read-font', FACES[typePref.face][1]);
  reader.style.setProperty('--read-size', SIZES[typePref.size]);
};
const pickChip = (chips, index) => chips.forEach((chip, i) => chip.classList.toggle('on', i === index));

const typeBar = (reader) => {
  const bar = el('div', 'typebar');
  const faces = el('span', 'typegroup');
  faces.append(el('i', 'typelabel', 'Font'));
  const faceChips = FACES.map((face, i) => {
    const chip = el('button', 'chip' + (i === typePref.face ? ' on' : ''), face[0]);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      typePref.face = i;
      saveType();
      applyType(reader);
      pickChip(faceChips, i);
    });
    faces.append(chip);
    return chip;
  });
  const sizes = el('span', 'typegroup');
  sizes.append(el('i', 'typelabel', 'Size'));
  const sizeChips = SIZES.map((_, i) => {
    const chip = el('button', 'chip size s' + i + (i === typePref.size ? ' on' : ''), 'A');
    chip.type = 'button';
    chip.addEventListener('click', () => {
      typePref.size = i;
      saveType();
      applyType(reader);
      pickChip(sizeChips, i);
    });
    sizes.append(chip);
    return chip;
  });
  bar.append(faces, sizes);
  return bar;
};

const nameField = (item) => {
  const input = el('input', 'vname');
  input.type = 'text';
  input.maxLength = 80;
  input.value = item.n;
  input.placeholder = refOf(item);
  let wait = 0;
  const flush = () => {
    if (!wait) return;
    clearTimeout(wait);
    wait = 0;
    saveMarks();
  };
  input.addEventListener('input', () => {
    item.n = cleanName(input.value, refOf(item));
    if (wait) clearTimeout(wait);
    wait = setTimeout(flush, 450);
  });
  input.addEventListener('blur', () => {
    input.value = item.n;
    flush();
  });
  return input;
};

const BACKUP_KEYS = ['seed', 'day', 'streak', 'best', 'walk', 'light', 'tally', 'marks', 'type', 'place', 'pad', 'beacons'];

const sayBackup = (line) => {
  $('backup-note').textContent = line;
};

const exportAll = () => {
  sayBackup('');
  const data = { seed, day: read('day', isDay, null), streak, best, walk, light, tally, marks, type: typePref, place, pad, beacons };
  const payload = JSON.stringify({ app: 'Inextricable', kind: 'backup', version: 1, data }, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = el('a');
  link.href = url;
  link.download = 'inextricable-backup.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const restoreInto = (data) => {
  if (!data || typeof data !== 'object' || data.app !== 'Inextricable' || data.kind !== 'backup' || !data.data || typeof data.data !== 'object') return false;
  let kept = 0;
  for (const key of BACKUP_KEYS) {
    if (!(key in data.data)) continue;
    if (!GUARD[key](data.data[key])) continue;
    write(key, data.data[key]);
    kept++;
  }
  return kept > 0;
};

const pickBackup = () => {
  const picker = el('input', 'capture');
  picker.type = 'file';
  picker.accept = 'application/json,.json';
  document.body.append(picker);
  picker.addEventListener('cancel', () => picker.remove());
  picker.addEventListener('change', () => {
    const file = picker.files && picker.files[0];
    picker.remove();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data = null;
      try {
        data = JSON.parse(String(reader.result));
      } catch (err) {
        data = null;
      }
      if (restoreInto(data)) location.reload();
      else sayBackup('That file is not an Inextricable backup.');
    };
    reader.onerror = () => sayBackup('That file could not be read.');
    reader.readAsText(file);
  });
  picker.click();
};

const bookTile = (book) => {
  const lit = todayVerse();
  const verses = versesIn(book);
  const width = Math.max(72, Math.round(Math.sqrt(verses) * 3.6));
  const parts = /^([123]) (.+)$/.exec(book.name);
  const bare = parts ? parts[2] : book.name;
  const longest = bare.split(' ').reduce((n, word) => Math.max(n, word.length), 0);
  const tile = el('button', 'book' + (lit && lit.book === book.name ? ' lit' : ''));
  tile.type = 'button';
  tile.style.width = width + 'px';
  tile.title = book.name + ' — ' + (book.chapters || []).length + ' chapters · ' + verses.toLocaleString() + ' verses';
  if (width < 92) tile.classList.add('tight');
  if (longest > 11) tile.classList.add('tiny');
  if (parts) tile.append(el('sup', '', parts[1]), bare);
  else tile.textContent = bare;
  tile.addEventListener('click', () => bibleTo({ mode: 'book', book: book.name }));
  return tile;
};

const shelfRow = (list) => {
  const row = el('div', 'shelf');
  for (const book of list) row.append(bookTile(book));
  return row;
};

const shelfView = (stage) => {
  const books = bible.books || [];
  const split = books.findIndex((b) => b.name === 'Matthew');
  const head = el('div', 'run-head');
  head.append(el('b', '', 'The Bible'));
  head.append(el('span', 'ref', books.length + ' books, sized to their length'));
  stage.append(head);
  const left = placeRef();
  const lit = todayVerse();
  const todayRef = lit ? lit.book + ' ' + lit.chapter : '';
  const row = el('div', 'resumes');
  const open = el('button', 'ghost small', 'Gathered Verses' + (marks.length ? ' · ' + marks.length : ''));
  open.type = 'button';
  open.addEventListener('click', () => bibleTo({ mode: 'gathered' }));
  row.append(open);
  if (left) {
    const resume = el('button', 'pick', 'Continue reading · ' + left);
    resume.type = 'button';
    resume.addEventListener('click', () => bibleTo(resumeTo()));
    row.append(resume);
  }
  if (lit && left !== todayRef) {
    const jump = el('button', 'ghost small', "Today's verse · " + todayRef);
    jump.type = 'button';
    jump.addEventListener('click', () => bibleTo({ mode: 'chapter', book: lit.book, chapter: lit.chapter, seat: lit.verse }));
    row.append(jump);
  }
  stage.append(row);
  stage.append(el('p', 'say', 'Tap a book to open it — the longer the book, the wider its tile.'));
  if (split > 0) {
    stage.append(el('p', 'eyebrow', 'Old Testament'), shelfRow(books.slice(0, split)));
    stage.append(el('p', 'eyebrow', 'New Testament'), shelfRow(books.slice(split)));
  } else {
    stage.append(shelfRow(books));
  }
};

const bookView = (stage, name) => {
  const book = findBook(name);
  if (!book) return shelfView(stage);
  const head = el('div', 'run-head');
  const back = el('button', 'ghost small', 'The Bible');
  back.type = 'button';
  back.addEventListener('click', () => bibleTo({ mode: 'shelf' }));
  head.append(back, el('b', '', book.name), el('span', 'ref', (book.chapters || []).length + ' chapters · ' + versesIn(book).toLocaleString() + ' verses'));
  const ribbon = el('div', 'chapters');
  const lit = todayVerse();
  for (const ch of book.chapters || []) {
    const bead = el('button', 'bead' + (lit && lit.book === book.name && lit.chapter === ch.chapter ? ' lit' : '') + (marks.some((m) => m.b === book.name && m.c === ch.chapter) ? ' held' : ''), String(ch.chapter));
    bead.type = 'button';
    bead.addEventListener('click', () => bibleTo({ mode: 'chapter', book: book.name, chapter: ch.chapter }));
    ribbon.append(bead);
  }
  stage.append(head, ribbon);
};

const starIco = () => {
  const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  mark.setAttribute('viewBox', '0 0 24 24');
  mark.setAttribute('class', 'hint-star');
  mark.setAttribute('aria-hidden', 'true');
  const point = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  point.setAttribute('d', 'M12 2L14.47 8.6L21.51 8.91L16 13.3L17.88 20.09L12 16.2L6.12 20.09L8 13.3L2.49 8.91L9.53 8.6Z');
  mark.append(point);
  return mark;
};

const chapterView = (stage, bookName, chapterNo, seatVerse) => {
  const book = findBook(bookName);
  const ch = findChapter(book, chapterNo);
  if (!book || !ch) return shelfView(stage);
  const lit = todayVerse();
  const head = el('div', 'run-head');
  const back = el('button', 'ghost small', bookName);
  back.type = 'button';
  back.addEventListener('click', () => bibleTo({ mode: 'book', book: bookName }));
  head.append(back, el('b', '', bookName + ' ' + ch.chapter));
  if (lit && lit.book === bookName && lit.chapter === ch.chapter) head.append(el('span', 'ref', 'The Light is here'));
  const reader = el('div', 'reader');
  applyType(reader);
  const hint = el('p', 'hint');
  hint.append(starIco(), 'Tap a verse ', el('b', '', 'number'), ' to save or release');
  stage.append(head, hint, typeBar(reader));
  let pending = null;
  const dropPending = () => {
    if (pending) {
      pending();
      pending = null;
    }
  };
  for (const v of ch.verses || []) {
    const ref = { b: bookName, c: ch.chapter, v: v.verse };
    const line = el('p', 'line' + (lit && lit.book === bookName && lit.chapter === ch.chapter && lit.verse === v.verse ? ' today' : '') + (v.verse === seatVerse ? ' seat' : ''));
    const num = el('button', 'vnum', String(v.verse));
    num.type = 'button';
    const box = el('span', 'namebox');
    const hold = (item) => {
      line.classList.add('marked');
      num.classList.add('on');
      box.replaceChildren(nameField(item), el('i', 'vheld', '✓ Gathered'));
    };
    const release = () => {
      const found = markOf(ref.b, ref.c, ref.v);
      if (found) marks.splice(marks.indexOf(found), 1);
      saveMarks();
      line.classList.remove('marked');
      num.classList.remove('on');
      box.replaceChildren();
    };
    const prime = () => {
      const draft = { b: ref.b, c: ref.c, v: ref.v, n: refOf(ref) };
      const save = el('button', 'vsave', '✓ Save');
      save.type = 'button';
      save.addEventListener('click', () => {
        pending = null;
        if (!isMarked(draft.b, draft.c, draft.v)) {
          marks.push({ b: draft.b, c: draft.c, v: draft.v, n: cleanName(draft.n, refOf(draft)) });
          saveMarks();
        }
        hold(markOf(ref.b, ref.c, ref.v));
      });
      pending = () => box.replaceChildren();
      box.replaceChildren(nameField(draft), save);
    };
    num.addEventListener('click', () => {
      dropPending();
      if (isMarked(ref.b, ref.c, ref.v)) release();
      else prime();
    });
    line.append(num, el('span', '', v.text), box);
    if (isMarked(ref.b, ref.c, ref.v)) hold(markOf(ref.b, ref.c, ref.v));
    reader.append(line);
  }
  const chapters = book.chapters || [];
  const foot = el('div', 'chapnav');
  const at = chapters.indexOf(ch);
  if (at > 0) {
    const prev = el('button', 'ghost small', bookName + ' ' + chapters[at - 1].chapter);
    prev.type = 'button';
    prev.addEventListener('click', () => bibleTo({ mode: 'chapter', book: bookName, chapter: chapters[at - 1].chapter }));
    foot.append(prev);
  }
  if (at >= 0 && at < chapters.length - 1) {
    const next = el('button', 'ghost small', bookName + ' ' + chapters[at + 1].chapter);
    next.type = 'button';
    next.addEventListener('click', () => bibleTo({ mode: 'chapter', book: bookName, chapter: chapters[at + 1].chapter }));
    foot.append(next);
  }
  stage.append(reader, foot);
  watchTop();
};

const gatheredView = (stage) => {
  const head = el('div', 'run-head');
  const back = el('button', 'ghost small', 'The Bible');
  back.type = 'button';
  back.addEventListener('click', () => bibleTo({ mode: 'shelf' }));
  head.append(back, el('b', '', 'Gathered Verses'));
  stage.append(head);
  if (!marks.length) {
    stage.append(el('p', 'say', 'A basket waiting for its first verse.'));
    return;
  }
  const list = el('div', 'gathered');
  for (const item of marks) {
    const card = el('div', 'mark');
    const top = el('div', 'mark-head');
    const jump = el('button', 'ref mark-ref', refOf(item));
    jump.type = 'button';
    jump.addEventListener('click', () => bibleTo({ mode: 'chapter', book: item.b, chapter: item.c, seat: item.v }));
    const acts = el('div', 'mark-acts');
    const readOn = el('button', 'ghost small', 'Read on');
    readOn.type = 'button';
    readOn.addEventListener('click', () => bibleTo({ mode: 'chapter', book: item.b, chapter: item.c, seat: item.v }));
    const drop = el('button', 'ghost small drop', 'Release');
    drop.type = 'button';
    drop.addEventListener('click', () => {
      const i = marks.indexOf(item);
      if (i >= 0) marks.splice(i, 1);
      saveMarks();
      bibleTo({ mode: 'gathered' });
    });
    acts.append(readOn, drop);
    top.append(jump, acts);
    card.append(top);
    const v = verseAt(item.b, item.c, item.v);
    if (v) card.append(el('p', 'mark-text', v.text));
    card.append(nameField(item));
    list.append(card);
  }
  stage.append(list);
};

const bibleTo = (view) => {
  if (!bible) return;
  stopTop();
  const stage = $('stage');
  stage.hidden = false;
  stage.replaceChildren();
  stage.classList.remove('enter');
  void stage.offsetWidth;
  stage.classList.add('enter');
  if (view.mode === 'chapter') {
    const book = findBook(view.book);
    if (book && findChapter(book, view.chapter)) {
      place = { b: view.book, c: view.chapter };
      savePlace();
    }
  }
  if (view.mode === 'book') bookView(stage, view.book);
  else if (view.mode === 'chapter') chapterView(stage, view.book, view.chapter, view.seat || 0);
  else if (view.mode === 'gathered') gatheredView(stage);
  else shelfView(stage);
  const seat = view.seat ? stage.querySelector('.line.seat') : null;
  if (seat) landOn(seat, true);
  else landOn(stage, false);
};

const readToday = () => {
  const verse = todayVerse();
  if (!verse || !bible) return;
  stopArcade();
  clearAdvance();
  sighting = null;
  door = 'bible';
  paintDoors();
  bibleTo({ mode: 'chapter', book: verse.book, chapter: verse.chapter, seat: verse.verse });
};

const renderBible = () => {
  stopArcade();
  clearAdvance();
  sighting = null;
  door = 'bible';
  paintDoors();
  bibleTo({ mode: 'shelf' });
};

fillBeacons();

const celebrate = (fresh) => {
  const record = fresh[fresh.length - 1];
  const dlg = el('dialog', 'lit');
  const body = el('div', 'lit-body');
  body.append(el('p', 'lit-kicker', fresh.length > 1 ? fresh.length + ' beacons lit' : 'A beacon is lit'));
  body.append(el('h2', 'lit-title', 'Luminosity ' + record.n));
  const halo = el('div', 'lit-halo');
  const disc = el('div', 'lit-disc');
  disc.append(el('b', '', String(record.n)), el('i', '', 'Beacon'));
  halo.append(disc);
  body.append(halo);
  const stats = el('div', 'lit-stats');
  const stat = (label, value) => {
    const box = el('div', 'lit-stat');
    box.append(el('i', '', label), el('b', '', value));
    stats.append(box);
  };
  stat('Speed of Light', String(record.sol));
  stat('Flawless runs', String(record.flawless));
  stat('Best speed', record.wpm ? Math.round(record.wpm) + ' WPM' : '—');
  body.append(stats);
  body.append(el('p', 'lit-note', LUMEN.toLocaleString() + ' Light gathered. The bar starts over, and the next beacon is waiting.'));
  const go = el('button', 'pick', 'Keep the Light');
  go.type = 'button';
  go.addEventListener('click', () => dlg.close());
  body.append(go);
  dlg.append(body);
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (arcadeHold && !$('ledger').open) arcadeHold(false);
  });
  document.body.append(dlg);
  if (arcadeHold) arcadeHold(true);
  dlg.showModal();
};

const openLedger = () => {
  const dlg = $('ledger');
  const body = $('ledger-body');
  body.replaceChildren();
  fillBeacons();
  const avg = tally.runs ? Math.round((tally.chars / Math.max(1, tally.ms / 60000)) / 5) : 0;
  const lumen = Math.floor(light.total / LUMEN);
  const into = light.total - lumen * LUMEN;

  body.append(el('h2', '', 'Your Light'));
  body.append(el('p', 'lede', 'Everything is stored locally on your device — nothing uploaded.'));

  const grid = el('div', 'ledger-grid');
  const cell = (label, value, gold) => {
    const box = el('div', 'ledger-cell');
    box.append(el('i', '', label));
    box.append(el('b', gold ? 'gold' : '', value));
    grid.append(box);
  };
  cell('Light earned', Math.round(light.total).toLocaleString(), true);
  cell('Best speed', best.wpm ? Math.round(best.wpm) + ' WPM' : '—');
  cell('Best accuracy', best.acc ? Math.round(best.acc) + '%' : '—');
  cell('Day streak', String(streak.count));
  cell('Flawless runs', String(tally.flawless));
  cell('Speed of Light runs', String(tally.bolts));
  cell('Verses typed', String(tally.runs));
  cell('Average speed', avg ? avg + ' WPM' : '—');
  body.append(grid);

  body.append(el('p', 'note', 'Luminosity ' + (lumen + 1) + ' · ' + Math.max(0, LUMEN - into).toLocaleString() + ' Light to next beacon'));
  const bar = el('div', 'ledger-bar');
  const fill = el('i');
  fill.style.width = Math.min(100, (into / LUMEN) * 100) + '%';
  bar.append(fill);
  body.append(bar);
  const lumenNote = el('p', 'lumen-note');
  lumenNote.append('Fill the bar with ', el('b', '', LUMEN.toLocaleString()), ' Light to light a beacon. Then the bar starts over.');
  body.append(lumenNote);

  body.append(el('h3', 'sect', 'Beacons'));
  if (!lumen) {
    body.append(el('p', 'note', 'No beacons yet. Fill the bar and the first is lit for you.'));
  } else {
    const recordOf = (n) => beacons.find((b) => b.n === n) || null;
    const card = el('div', 'beacon-card');
    const drawCard = (n) => {
      const record = recordOf(n);
      card.replaceChildren();
      const seal = el('div', 'beacon-seal');
      seal.append(el('b', '', String(n)), el('i', '', 'Beacon'));
      const text = el('div', 'beacon-text');
      text.append(el('h4', '', 'Milestones of this beacon'));
      const stats = el('div', 'beacon-stats');
      const fact = (label, value) => {
        const box = el('div', 'beacon-fact');
        box.append(el('i', '', label), el('b', '', value));
        stats.append(box);
      };
      fact('Speed of Light', record ? String(record.sol) : '—');
      fact('Flawless runs', record ? String(record.flawless) : '—');
      fact('Best speed', record && record.wpm ? Math.round(record.wpm) + ' WPM' : '—');
      text.append(stats);
      card.append(seal, text);
    };
    const cabinet = el('div', 'beacons');
    const buttons = [];
    for (let n = lumen; n > Math.max(0, lumen - 60); n--) {
      const beacon = el('button', 'beacon');
      beacon.type = 'button';
      beacon.title = 'Luminosity ' + n + ' (' + LUMEN.toLocaleString() + ' Light)';
      beacon.append(el('b', '', String(n)), el('i', '', 'Light'));
      if (n === lumen) beacon.classList.add('new');
      beacon.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.toggle('on', b === beacon));
        drawCard(n);
      });
      buttons.push(beacon);
      cabinet.append(beacon);
    }
    buttons[0].classList.add('on');
    drawCard(lumen);
    body.append(cabinet, card);
    if (lumen > 60) body.append(el('p', 'note', 'The ' + (lumen - 60) + ' earliest beacons are kept in the vault.'));
  }

  body.append(el('h3', 'sect', 'How Light is earned'));
  const pay = el('div', 'pay');
  const typing = el('div', 'pay-card');
  typing.append(el('h3', '', 'Typing'));
  typing.append(el('p', 'lead', 'Your speed times the multiplier is the Light for a verse.'));
  const rates = el('ul');
  const rate = (label, value) => {
    const li = el('li', 'row');
    li.append(el('span', '', label), el('b', '', value));
    rates.append(li);
  };
  rate('No mistakes at all', '×7');
  rate('98% accuracy or more', '×1.3');
  rate('95% accuracy or more', '×1.15');
  rate('90% accuracy or more', '×1');
  rate('Under 90%', '×0.7');
  typing.append(rates);
  const rules = el('ul', 'rules');
  const rule = (parts) => {
    const li = el('li');
    for (const part of parts) li.append(Array.isArray(part) ? el('b', '', part[0]) : part);
    rules.append(li);
  };
  rule(['Round your score. You always get ', ['at least 1 Light', ''], '.']);
  rule(['A wrong key never takes Light away. It costs time and accuracy, and it loses the ', ['×7', ''], '.']);
  typing.append(rules);
  const badges = el('div', 'pay-badges');
  badges.append(el('span', 'pay-label', 'Badges'));
  const badge = (name, how) => {
    const chip = el('span', 'pay-badge' + (BADGE_CLASS[name] || ''));
    chip.append(el('b', '', name), how);
    badges.append(chip);
  };
  badge('Flawless', 'no mistakes');
  badge('Speed of Light', '70 WPM or more');
  badge('Electric', '60 to 69 WPM');
  badge('Fast', '40 to 59 WPM');
  typing.append(badges);
  const orbs = el('div', 'pay-card');
  orbs.append(el('h3', '', 'Gravity Graces'));
  orbs.append(el('p', 'lead', 'The orbs of light are the whole reward.'));
  const orbList = el('ul');
  const entry = (parts) => {
    const li = el('li');
    for (const part of parts) li.append(Array.isArray(part) ? el('b', '', part[0]) : part);
    orbList.append(li);
  };
  entry([['Each orb of light', ''], ' is worth ', [ORB_LIGHT + ' Light', ''], '.']);
  entry([['Banked the moment you take it', ''], ' — a crossing later lost keeps every orb it gathered.']);
  orbs.append(orbList);
  pay.append(typing, orbs);
  body.append(pay);

  const credo = el('div', 'credo');
  const creed = el('p', 'creed');
  creed.append(el('i', '', 'Choose'), ' the Light. ', el('i', '', 'Follow'), ' the Light. ', el('i', '', 'Love'), ' the Light.');
  const creedNote = el('p', 'creed-note');
  for (const part of [['Every verse typed', ''], ' and ', ['every orb gathered', ''], ' adds to your Light — and Light, once earned, is ', ['never taken away', ''], '.']) creedNote.append(Array.isArray(part) ? el('b', '', part[0]) : part);
  credo.append(creed, creedNote);
  body.append(credo);
  if (arcadeHold) arcadeHold(true);
  if (!dlg.open) dlg.showModal();
};

const refreshVerse = () => {
  if (dayUsed || !brightOrder.length) return;
  const at = ((today % brightOrder.length) + brightOrder.length) % brightOrder.length;
  const want = brightOrder[at];
  const pick = want === todayIndex ? brightOrder.find((i) => i !== todayIndex) : want;
  if (pick === undefined || pick === todayIndex) return;
  todayIndex = pick;
  dayUsed = true;
  write('day', { n: today, i: todayIndex, r: true });
  paintVerse();
};

const paintVerse = () => {
  const verse = pool[todayIndex];
  $('verse-ref').textContent = verse.book + ' ' + verse.chapter + ':' + verse.verse;
  $('verse-text').textContent = verse.text;
  const flag = el('button', 'refresh', 'REFRESH');
  flag.type = 'button';
  flag.disabled = dayUsed;
  flag.addEventListener('click', refreshVerse);
  const caption = el('span', '', dayUsed ? "Today's verse, refreshed." : "Today's verse.");
  const line = [caption, flag];
  if (!dayUsed) line.push(el('span', 'refnote', "Refreshing also renews the Pilgrimage's verses."));
  $('verse-meta').replaceChildren(...line);
  $('verse-more-ref').textContent = verse.book + ' ' + verse.chapter;
  $('verse-more').disabled = false;
};

const start = async () => {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    let data = null;
    try {
      const response = await fetch('bible.json', { signal: ctrl.signal });
      if (!response.ok) throw new Error('bible.json answered ' + response.status);
      data = await response.json();
    } catch (err) {
      if (err && err.name === 'AbortError') throw new Error('The verse took too long to arrive. Check your connection and reload the page.');
      if (err && err.name === 'TypeError') throw new Error('The verse could not be reached. Check your connection and reload the page.');
      if (err && err.name === 'SyntaxError') throw new Error('The verse text did not arrive whole. Reload the page to fetch it again.');
      throw err;
    } finally {
      clearTimeout(timer);
    }
    if (!isBible(data)) throw new Error('The verse text did not arrive whole. Reload the page to fetch it again.');
    bible = data;
    if (data.translation) $('translation').textContent = String(data.translation).split(': ').pop();
    pool = flat(data);
    if (pool.length < 100) throw new Error('The text is too thin to draw from.');
    tuneTiers(seed);
    today = dayNumber();
    const held = read('day', isDay, null);
    if (held && held.n === today && held.i < pool.length && warmSet.has(held.i)) {
      todayIndex = held.i;
      dayUsed = !!held.r;
    } else {
      todayIndex = warmOrder[((today % warmOrder.length) + warmOrder.length) % warmOrder.length];
      dayUsed = false;
      write('day', { n: today, i: todayIndex, r: false });
    }
    if (!walk || walk.day !== today) walk = { day: today, step: 0, stage: 'type' };
    paintVerse();
    $('sprint-btn').disabled = false;
    $('walk-btn').disabled = false;
    $('bible-btn').disabled = false;
    $('backup-btn').disabled = false;
    $('restore-btn').disabled = false;
  } catch (err) {
    $('verse-ref').textContent = 'The verse could not be loaded';
    $('verse-text').textContent = err.message || String(err);
    $('backup-btn').disabled = false;
    $('restore-btn').disabled = false;
  }
};

$('sprint-btn').addEventListener('click', renderSprint);
$('walk-btn').addEventListener('click', () => {
  if (!walk || walk.day !== today) walk = { day: today, step: 0, stage: 'type' };
  renderWalk();
});
$('bible-btn').addEventListener('click', renderBible);
$('verse-more').addEventListener('click', readToday);
$('stat-light').addEventListener('click', openLedger);
$('backup-btn').addEventListener('click', exportAll);
$('restore-btn').addEventListener('click', pickBackup);
$('ledger-close').addEventListener('click', () => {
  const dlg = $('ledger');
  if (dlg.open) dlg.close();
});
$('ledger').addEventListener('close', () => {
  if (arcadeHold) arcadeHold(false);
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]') && !$('stage').hidden) closeStage();
});

start();
