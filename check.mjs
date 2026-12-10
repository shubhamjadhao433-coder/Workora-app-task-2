// check.mjs: checks your app's code the way a reviewer would.
//
// Run it in your Expo project folder (the one with App.js and package.json):
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks call the functions in src/logic with values of
// their own, and read your screens as text, so they run without a phone. Trying the app on a phone is still
// your part: the test plan in the guide says what to try. You do not need to change this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// fakeAsyncStorage(): a stand-in for AsyncStorage. Like the real one, every call returns a Promise and every
// value is kept as text. storage.calls lists what your code asked it to do.
function fakeAsyncStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  const calls = [];
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    data,
    calls,
    getItem: (k) => { calls.push(['getItem', k]); return later(data.has(k) ? data.get(k) : null); },
    setItem: (k, v) => { calls.push(['setItem', k]); data.set(k, String(v)); return later(undefined); },
    removeItem: (k) => { calls.push(['removeItem', k]); data.delete(k); return later(undefined); },
    clear: () => { calls.push(['clear']); data.clear(); return later(undefined); },
    getAllKeys: () => { calls.push(['getAllKeys']); return later([...data.keys()]); },
    multiRemove: (keys) => { calls.push(['multiRemove', keys]); for (const k of keys) data.delete(k); return later(undefined); },
  };
}

// load('./src/logic/split.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "split.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (/react-native|expo|@react-navigation|async-storage/.test(err.message) || /react-native/.test(String(err.stack))) {
    text += '\nThe checks run without a phone, so the files in src/logic must not import react-native or an '
      + 'Expo package: keep those imports in the screens, and pass values to your functions instead';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your files as text
// The checks read your screens the way a reviewer reads the source: what each one draws and which props it
// passes. They never run the screens, so how the app looks and feels is for you to test on a phone.

// fileText('App.js'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

// insideString(line, i): true when position i on this line is inside a string.
function insideString(line, i) {
  let open = null;
  for (let j = 0; j < i; j += 1) {
    const c = line[j];
    if (c === '\\') {
      j += 1;
    } else if (open) {
      if (c === open) open = null;
    } else if (c === '"' || c === "'" || c === '`') {
      if (line.indexOf(c, j + 1) !== -1) open = c;
    }
  }
  return open !== null;
}

// code('App.js'): the file's text with its comments blanked out (line numbers stay the same), so a comment
// that mentions a name does not count as using it.
function code(file) {
  const text = fileText(file).replace(/\r\n/g, '\n');
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return blanked.split('\n').map((line) => {
    for (let i = line.indexOf('//'); i !== -1; i = line.indexOf('//', i + 2)) {
      const before = i === 0 ? ' ' : line[i - 1];
      if (/[\s;,{}()]/.test(before) && !insideString(line, i)) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// The end of the {...} that starts at text[i]: strings are skipped, but only within one line, so an
// apostrophe in words on the screen does not throw the count off.
function braceEnd(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    const c = text[j];
    if (c === '"' || c === "'" || c === '`') {
      const lineEnd = c === '`' ? text.length : (text.indexOf('\n', j) === -1 ? text.length : text.indexOf('\n', j));
      let k = j + 1;
      while (k < lineEnd && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      if (k < lineEnd) j = k;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

// tags(text, 'TextInput'): every <TextInput ...> in the text, as { name, props, line, body }. props maps each
// prop to its value as written: "decimal-pad" for keyboardType="decimal-pad" or keyboardType={'decimal-pad'},
// the code inside the braces for anything else, and 'true' for a prop with no value. body is what sits
// between <TextInput> and </TextInput> (empty for <TextInput />).
function tags(text, name) {
  const found = [];
  const re = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s/>])`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const props = {};
    let i = m.index + m[0].length;
    let closed = false;
    while (i < text.length) {
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '/' && text[i + 1] === '>') {
        closed = true;
        i += 2;
        break;
      }
      if (text[i] === '>') {
        i += 1;
        break;
      }
      if (text[i] === '{') {
        const end = braceEnd(text, i);
        props['...'] = text.slice(i + 1, end).trim();
        i = end + 1;
        continue;
      }
      const key = /^[A-Za-z_$][\w$.:-]*/.exec(text.slice(i, i + 80));
      if (!key) {
        i += 1;
        continue;
      }
      i += key[0].length;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] !== '=') {
        props[key[0]] = 'true';
        continue;
      }
      i += 1;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '"' || text[i] === "'") {
        const end = text.indexOf(text[i], i + 1);
        props[key[0]] = text.slice(i + 1, end);
        i = end + 1;
      } else if (text[i] === '{') {
        const end = braceEnd(text, i);
        const inner = text.slice(i + 1, end).trim();
        const lone = /^(['"])([^'"]*)\1$/.exec(inner);
        props[key[0]] = lone ? lone[2] : inner;
        i = end + 1;
      }
    }
    let body = '';
    if (!closed) {
      const open = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s>])`, 'g');
      const shut = new RegExp(`</${name.replace(/\./g, '\\.')}\\s*>`, 'g');
      let depth = 1;
      let at = i;
      for (;;) {
        open.lastIndex = at;
        shut.lastIndex = at;
        const o = open.exec(text);
        const s = shut.exec(text);
        if (!s) {
          at = text.length;
          break;
        }
        if (o && o.index < s.index) {
          const selfClose = text.slice(o.index, text.indexOf('>', o.index) + 1).endsWith('/>');
          if (!selfClose) depth += 1;
          at = o.index + 1;
        } else {
          depth -= 1;
          at = s.index;
          if (depth === 0) break;
          at = s.index + 1;
        }
      }
      body = text.slice(i, at);
    }
    found.push({ name, props, line: lineAt(text, m.index), body });
  }
  return found;
}

// uses(text, 'useState'): true when the name is called, as in
// useState( or useState<...>(.
function uses(text, name) {
  return new RegExp(`\\b${name.replace(/\./g, '\\.')}\\s*\\(`).test(text);
}

// importsFrom(text, 'react-native'): the names a file imports from a package, as a list.
function importsFrom(text, from) {
  const names = [];
  const re = new RegExp(`import\\s+((?:(?!\\bimport\\b)[\\s\\S])*?)\\s+from\\s+['"]${from.replace(/[/.]/g, '\\$&')}['"]`, 'g');
  for (const m of text.matchAll(re)) {
    const part = m[1];
    const braces = /\{([\s\S]*?)\}/.exec(part);
    if (braces) names.push(...braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean));
    const lead = part.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
    if (lead) names.push(lead.replace(/^\*\s+as\s+/, ''));
  }
  return names;
}

// appConfig(): the "expo" part of app.json. packageJson(): package.json, read as JSON.
function readJson(file) {
  const text = fileText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    return fail(`${file} is not valid JSON: ${err.message}. Look for a missing comma or quote near there`);
  }
}

function appConfig() {
  const json = readJson('app.json');
  ok(json && typeof json.expo === 'object', 'app.json has no "expo": { ... } part');
  return json.expo;
}

function packageJson() {
  return readJson('package.json');
}

// pngSize('assets/icon.png'): { width, height } from the picture's header, or a FAIL if it is not a PNG.
function pngSize(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing`);
  const head = readFileSync(full).subarray(0, 24);
  ok(head.length === 24 && head.readUInt32BE(0) === 0x89504e47 && head.toString('latin1', 12, 16) === 'IHDR',
    `${file} is not a PNG picture (an app icon must be a .png file)`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'done') finish(null);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your app\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
// Your app's .js files use import and export, as Expo reads them, and leave out ".js" in their imports:
// these two small rules let Node.js load them the same way.
const HOOKS = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!/^[.][.]?[/]/.test(specifier)) throw err;
    const [bare, query] = specifier.split('?');
    for (const ending of ['.js', '/index.js']) {
      try {
        return await nextResolve(bare + ending + (query ? '?' + query : ''), context);
      } catch {}
    }
    throw err;
  }
}
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && /[.]js([?]|$)/.test(url) && !url.includes('/node_modules/')) {
    return nextLoad(url, { ...context, format: 'module' });
  }
  return nextLoad(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

const R = '\u20B9';               // the rupee sign

// ---------------------------------------------------------------- your project
check('This is an Expo project, with react-native-safe-area-context installed', () => {
  const deps = { ...packageJson().dependencies };
  for (const name of ['expo', 'react', 'react-native']) {
    ok(deps[name], `package.json does not list ${name}: run node check.mjs in the folder that `
      + 'create-expo-app made, after copying the kit into it');
  }
  ok(deps['react-native-safe-area-context'], 'run: npx expo install react-native-safe-area-context');
});

check('App.js and the three components are the kit\'s, in src/components', () => {
  ok(/from\s+['"]\.\/src\/logic\/money['"]/.test(code('App.js')),
    'App.js does not import ./src/logic/money: copy App.js from the kit over the one create-expo-app made');
  for (const file of ['Field.js', 'ResultCard.js', 'TipPicker.js']) {
    ok(fileExists(`src/components/${file}`), `src/components/${file} is missing: copy the src folder from the kit`);
  }
});

check('TIPS, RUPEE and stepPeople are there (done for you)', async () => {
  const m = await load('./src/logic/money.js');
  expect(m.TIPS, [0, 5, 10, 15], 'TIPS');
  expect(m.RUPEE, R, 'RUPEE');
  expect([m.stepPeople('2', 1), m.stepPeople('1', -1), m.stepPeople('50', 1), m.stepPeople('x', 1)],
    ['3', '1', '50', '2'], 'stepPeople for 2+1, 1-1, 50+1 and x+1');
});

// ---------------------------------------------------------------- src/logic/money.js
check('readAmount reads rupees, with or without paise, commas and spaces (TODO 1)', async () => {
  const { readAmount } = await load('./src/logic/money.js');
  expect(readAmount('1250'), { paise: 125000, error: '' }, "readAmount('1250')");
  expect(readAmount('1250.5'), { paise: 125050, error: '' }, "readAmount('1250.5')");
  expect(readAmount(' 1,250.75 '), { paise: 125075, error: '' }, "readAmount(' 1,250.75 ')");
  expect(readAmount('0.05'), { paise: 5, error: '' }, "readAmount('0.05')");
});

check('readAmount asks for an amount when the box is empty (TODO 1)', async () => {
  const { readAmount } = await load('./src/logic/money.js');
  expect(readAmount(''), { paise: 0, error: 'Enter the bill amount.' }, "readAmount('')");
  expect(readAmount('   '), { paise: 0, error: 'Enter the bill amount.' }, "readAmount('   ')");
});

check('readAmount turns down a negative amount, with a clear message (TODO 1)', async () => {
  const { readAmount } = await load('./src/logic/money.js');
  expect(readAmount('-40'), { paise: 0, error: 'The amount cannot be below zero.' }, "readAmount('-40')");
});

check('readAmount turns down letters and more than two decimals (TODO 1)', async () => {
  const { readAmount } = await load('./src/logic/money.js');
  for (const text of ['abc', '12.345', '1.2.3', '12a', '.']) {
    expect(readAmount(text), { paise: 0, error: 'Enter an amount like 1250 or 1250.50.' }, `readAmount('${text}')`);
  }
});

check('readAmount turns down zero, and more than one lakh rupees (TODO 1)', async () => {
  const { readAmount } = await load('./src/logic/money.js');
  expect(readAmount('0.00'), { paise: 0, error: 'The bill must be more than zero.' }, "readAmount('0.00')");
  expect(readAmount('100000'), { paise: 10000000, error: '' }, "readAmount('100000')");
  expect(readAmount('100000.01'), { paise: 0, error: 'That is more than this app can split.' },
    "readAmount('100000.01')");
});

check('readPeople reads a whole number of people (TODO 2)', async () => {
  const { readPeople } = await load('./src/logic/money.js');
  expect(readPeople('4'), { people: 4, error: '' }, "readPeople('4')");
  expect(readPeople(' 12 '), { people: 12, error: '' }, "readPeople(' 12 ')");
  expect(readPeople('50'), { people: 50, error: '' }, "readPeople('50')");
});

check('readPeople turns down empty, negative, 0, 2.5 and 51, each with its message (TODO 2)', async () => {
  const { readPeople } = await load('./src/logic/money.js');
  expect(readPeople(''), { people: 0, error: 'Enter how many people are paying.' }, "readPeople('')");
  expect(readPeople('-3'), { people: 0, error: 'The number of people cannot be below zero.' }, "readPeople('-3')");
  expect(readPeople('2.5'), { people: 0, error: 'Use a whole number of people, like 4.' }, "readPeople('2.5')");
  expect(readPeople('two'), { people: 0, error: 'Use a whole number of people, like 4.' }, "readPeople('two')");
  expect(readPeople('0'), { people: 0, error: 'At least one person has to pay.' }, "readPeople('0')");
  expect(readPeople('51'), { people: 0, error: 'This app splits between 50 people at most.' }, "readPeople('51')");
});

check('splitBill adds the tip, rounded to the nearest paisa (TODO 3)', async () => {
  const { splitBill } = await load('./src/logic/money.js');
  const a = splitBill({ billPaise: 325000, tipPercent: 10, people: 2, roundUp: false });
  expect([a.tipPaise, a.totalPaise], [32500, 357500], 'tip and total for 3250.00 with 10%');
  const b = splitBill({ billPaise: 12345, tipPercent: 15, people: 1, roundUp: false });
  expect([b.tipPaise, b.totalPaise], [1852, 14197], 'tip and total for 123.45 with 15% (1851.75 paise rounds to 1852)');
});

check('splitBill shares the total exactly, and says who pays one paisa more (TODO 3)', async () => {
  const { splitBill } = await load('./src/logic/money.js');
  expect(splitBill({ billPaise: 300000, tipPercent: 0, people: 3, roundUp: false }),
    { tipPaise: 0, totalPaise: 300000, eachPaise: 100000, onePaisaMore: 0, extraPaise: 0 }, '3000.00 for 3');
  expect(splitBill({ billPaise: 100000, tipPercent: 0, people: 3, roundUp: false }),
    { tipPaise: 0, totalPaise: 100000, eachPaise: 33333, onePaisaMore: 1, extraPaise: 0 }, '1000.00 for 3');
});

check('splitBill with roundUp gives whole rupees each, and what is left over (TODO 3)', async () => {
  const { splitBill } = await load('./src/logic/money.js');
  expect(splitBill({ billPaise: 100000, tipPercent: 0, people: 3, roundUp: true }),
    { tipPaise: 0, totalPaise: 100000, eachPaise: 33400, onePaisaMore: 0, extraPaise: 200 }, '1000.00 for 3, rounded up');
  expect(splitBill({ billPaise: 90000, tipPercent: 0, people: 3, roundUp: true }),
    { tipPaise: 0, totalPaise: 90000, eachPaise: 30000, onePaisaMore: 0, extraPaise: 0 }, '900.00 for 3, rounded up');
});

check('splitBill never loses or makes up a paisa, for 2,000 bills (TODO 3)', async () => {
  const { splitBill } = await load('./src/logic/money.js');
  let seed = 7;
  const next = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  for (let i = 0; i < 2000; i += 1) {
    const billPaise = 1 + next(5000000);
    const tipPercent = [0, 5, 10, 15][next(4)];
    const people = 1 + next(50);
    const exact = splitBill({ billPaise, tipPercent, people, roundUp: false });
    ok(exact.eachPaise * people + exact.onePaisaMore === exact.totalPaise && exact.onePaisaMore < people,
      `for ${billPaise} paise, ${tipPercent}%, ${people} people the shares add up to `
      + `${exact.eachPaise * people + exact.onePaisaMore}, not ${exact.totalPaise}`);
    const up = splitBill({ billPaise, tipPercent, people, roundUp: true });
    ok(up.eachPaise % 100 === 0 && up.extraPaise >= 0 && up.extraPaise < people * 100
      && up.eachPaise * people === up.totalPaise + up.extraPaise,
    `rounded up, for ${billPaise} paise, ${tipPercent}%, ${people} people: ${show(up)}`);
  }
});

check('formatRupees shows paise as rupees, with Indian commas and two decimals (TODO 4)', async () => {
  const { formatRupees } = await load('./src/logic/money.js');
  const cases = [[5, `${R}0.05`], [99900, `${R}999.00`], [100000, `${R}1,000.00`], [125050, `${R}1,250.50`],
    [12345650, `${R}1,23,456.50`], [1000000000, `${R}1,00,00,000.00`]];
  for (const [paise, wanted] of cases) expect(formatRupees(paise), wanted, `formatRupees(${paise})`);
});

// ---------------------------------------------------------------- App.js and the components
check('App keeps the bill, the tip, the people and the round-up choice in state (TODO 5)', () => {
  const app = code('App.js');
  const wanted = [['billText', 'setBillText', "''"], ['tip', 'setTip', '10'], ['peopleText', 'setPeopleText', "'2'"],
    ['roundUp', 'setRoundUp', 'false']];
  for (const [name, setter, start] of wanted) {
    const re = new RegExp(`\\[\\s*${name}\\s*,\\s*${setter}\\s*\\]\\s*=\\s*useState\\(\\s*${start.replace(/'/g, "['\"]")}\\s*\\)`);
    ok(re.test(app), `expected const [${name}, ${setter}] = useState(${start});`);
  }
  ok(!/const\s+(billText|peopleText|roundUp)\s*=\s*['"f]/.test(app), 'remove the stand-in lines (const billText = ...)');
});

check('The boxes are controlled: their value is the state, and typing sets it (TODO 5)', () => {
  const fields = tags(code('App.js'), 'Field');
  const bill = fields.find((f) => /Bill/.test(f.props.label || ''));
  const people = fields.find((f) => /People/.test(f.props.label || ''));
  ok(bill && people, 'App.js should still draw the two Field boxes, Bill amount and People paying');
  expect([bill.props.value, bill.props.onChangeText], ['billText', 'setBillText'], 'the bill box\'s value and onChangeText');
  expect([people.props.value, people.props.onChangeText], ['peopleText', 'setPeopleText'],
    'the people box\'s value and onChangeText');
});

check('The bill box opens the decimal keypad, the people box the number keypad (TODO 5)', () => {
  const fields = tags(code('App.js'), 'Field');
  const bill = fields.find((f) => /Bill/.test(f.props.label || ''));
  const people = fields.find((f) => /People/.test(f.props.label || ''));
  expect(bill && bill.props.keyboardType, 'decimal-pad', 'the bill box\'s keyboardType');
  expect(people && people.props.keyboardType, 'number-pad', 'the people box\'s keyboardType');
});

check('The - and + buttons, the tip and the switch change the state (TODO 5)', () => {
  const app = code('App.js');
  ok(/stepPeople\(\s*peopleText\s*,\s*-\s*1\s*\)/.test(app) && /stepPeople\(\s*peopleText\s*,\s*1\s*\)/.test(app),
    'the - and + buttons should call setPeopleText(stepPeople(peopleText, -1)) and (peopleText, 1)');
  const picker = tags(app, 'TipPicker')[0];
  ok(picker && /setTip/.test(picker.props.onChange || ''), 'give TipPicker onChange={setTip}');
  const toggle = tags(app, 'Switch')[0];
  ok(toggle && /setRoundUp/.test(toggle.props.onValueChange || ''), 'give the Switch onValueChange={setRoundUp}');
});

check('TipPicker draws one Pressable for each tip in TIPS, with key={tip} (TODO 6)', () => {
  const picker = code('src/components/TipPicker.js');
  ok(/TIPS\.map\(/.test(picker), 'make the buttons with TIPS.map((tip) => ...)');
  const chip = tags(picker, 'Pressable')[0];
  ok(chip, 'each tip should be a Pressable');
  expect(chip.props.key, 'tip', 'the Pressable\'s key');
  ok(/onChange\(\s*tip\s*\)/.test(chip.props.onPress || ''), 'onPress should call onChange(tip): onPress={() => onChange(tip)}');
});

check('Each tip button is a "radio" for screen readers, checked when it is the tip (TODO 6)', () => {
  const chip = tags(code('src/components/TipPicker.js'), 'Pressable')[0];
  ok(chip, 'each tip should be a Pressable');
  expect(chip.props.accessibilityRole, 'radio', 'the Pressable\'s accessibilityRole');
  ok(/checked\s*:/.test(chip.props.accessibilityState || ''), 'add accessibilityState={{ checked: tip === value }}');
  ok(/No tip/.test(chip.body) && /%/.test(chip.body), "show 'No tip' for 0 and the per cent, such as 10%, for the rest");
});

check('The result is worked out while the screen is drawn, with no useEffect (TODO 7)', () => {
  const app = code('App.js');
  ok(/readAmount[,)]/.test(app) && /readPeople[,)]/.test(app), 'read the boxes with readAmount and readPeople');
  ok(/splitBill[,)]/.test(app), 'split the bill with splitBill when there is no problem');
  ok(!uses(app, 'useEffect'), 'no useEffect: the result comes from the state each time App is drawn');
  ok(!/TODO 7: work out/.test(app), 'remove the stand-in lines for amount, count, problem and split');
});

check('A problem stops the split, and the card shows it in words (TODO 7)', () => {
  const app = code('App.js');
  ok(/problem\s*=\s*[^;]*amount\.error[^;]*count\.error/.test(app),
    'problem should be the first of the TODO notes, amount.error and count.error (and formatRupees not written yet)');
  const card = tags(app, 'ResultCard')[0];
  ok(card && card.props.problem === 'problem' && card.props.split === 'split', 'ResultCard gets split and problem');
});

check('Taps reach the buttons while the keyboard is open (TODO 8)', () => {
  const scroll = tags(code('App.js'), 'ScrollView')[0];
  ok(scroll, 'App.js should have a ScrollView, so the form scrolls on a small phone');
  expect(scroll.props.keyboardShouldPersistTaps, 'handled', 'the ScrollView\'s keyboardShouldPersistTaps');
});

check('On a large phone or a tablet the form is at most 480 wide, in the middle (TODO 8)', () => {
  const page = /page:\s*\{([^}]*)\}/.exec(code('App.js'));
  ok(page, 'App.js should still have the page style');
  ok(/maxWidth:\s*480/.test(page[1]) && /alignSelf:\s*['"]center['"]/.test(page[1]),
    'give styles.page maxWidth: 480 and alignSelf: \'center\' (and width: \'100%\')');
});

check('On a narrow phone the big number is smaller: useWindowDimensions (TODO 8)', () => {
  const app = code('App.js');
  ok(uses(app, 'useWindowDimensions'), 'read the width with const { width } = useWindowDimensions();');
  ok(/width\s*<\s*360/.test(app) || /360\s*>\s*width/.test(app), 'use 34 for the big number when width < 360');
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
