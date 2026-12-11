#!/usr/bin/env node
// Starts a Fables Lab game: a small first try at a new game idea (see docs/LAB.md).
//
//   node tools/new-lab-game.js <RepoName> "Name A" "Name B" "Name C" [--id lab-something] [--out folder]
//
// Writes a starter folder (by default beside FablesCore: ../<RepoName>) with FablesCore vendored,
// a sample set of 5 puzzles whose answers its own builder checks, the Lab settings (lab: true, the
// three name ideas, a stable id for storage), noindex, the README with the Lab notice and the
// GitHub Desktop steps, the licenses, and the publish and FablesCore-update workflows. Then prints
// what to do next. Creating the GitHub repository stays a step for Mike (see the README it writes).
'use strict';
const { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const CORE = resolve(__dirname, '..');

function usage(msg) {
  if (msg) console.error(`${msg}\n`);
  console.error('Usage: node tools/new-lab-game.js <RepoName> "Name A" "Name B" "Name C" [--id lab-something] [--out folder]');
  process.exit(1);
}

function parse(argv) {
  const words = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--id') opts.id = argv[++i];
    else if (argv[i] === '--out') opts.out = argv[++i];
    else words.push(argv[i]);
  }
  const [repo, ...names] = words;
  if (!repo || !/^[A-Za-z][A-Za-z0-9-]*$/.test(repo)) usage('The repository name is letters, digits and hyphens, starting with a letter.');
  if (names.length !== 3 || names.some((n) => !n.trim())) usage('Give exactly three name ideas.');
  const base = repo.replace(/Fables$/i, '').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '') || 'game';
  const id = opts.id ?? `lab-${base}`;
  if (!/^lab-[a-z0-9-]+$/.test(id)) usage('The stable id is lab- then lower-case letters, digits and hyphens, such as lab-steps.');
  return { repo, names: names.map((n) => n.trim()), id, out: resolve(opts.out ?? join(CORE, '..', repo)) };
}

const write = (dir, file, text) => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), text);
};

// The Lab icon with the first name's initial: a flask on the game's color.
const icon = (letter) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Fables Lab experiment">
  <rect width="64" height="64" rx="14" fill="#3d4f7a"/>
  <path d="M25 10h14M28 10v14L15 48a5 5 0 0 0 4.4 7.4h25.2A5 5 0 0 0 49 48L36 24V10" fill="none" stroke="#fdf6e3" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M20 44h24l3.6 6.6a2 2 0 0 1-1.8 2.9H18.2a2 2 0 0 1-1.8-2.9z" fill="#7dd3c0"/>
  <text x="32" y="42" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#fdf6e3">${letter}</text>
</svg>
`;

function files({ repo, names, id }) {
  const url = `https://collegeville.github.io/${repo}/`;
  const title = names.map((n) => `${n}?`).join(' ');
  return {
    'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <!-- A Fables Lab experiment: kept off search engines by default. -->
  <meta name="robots" content="noindex">
  <title>${title} (Fables Lab)</title>
  <link rel="icon" href="icons/icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="fables-core/fables.css">
  <link rel="stylesheet" href="game.css">
  <script src="fables-core/fables.js" defer></script>
  <script src="fables-core/lab.js" defer></script>
  <script src="puzzles/bank.js" defer></script>
  <script src="game.js" defer></script>
</head>
<body>
  <noscript>This game needs JavaScript.</noscript>
</body>
</html>
`,
    'game.js': `// ${names.join(' / ')}: a Fables Lab experiment (see README.md). Built on FablesCore: lab: true
// plays the fixed set in order with Play again, shows the strip and the name ideas, and adds Give
// feedback. Progress is kept under the stable id ${id}, which never changes, even if the game is
// promoted and renamed. Code: MIT, © 2026 Michael A. Heroux.
(function () {
  'use strict';
  const bank = window.LAB_BANK;
  Fables.start({
    game: {
      id: '${id}', // stable: storage keys use it; never change it
      name: '${names[0]}',
      nameIdeas: ${JSON.stringify(names)},
      lab: true,
      tagline: 'A new game idea, trying it out.',
      icon: 'icons/icon.svg',
      color: '#3d4f7a',
      colorDark: '#9fb3e0',
      year: 2026,
      maxAttempts: 2,
      url: '${url}',
      version: bank.version,
      feedbackUrl: 'https://github.com/Collegeville/${repo}/issues/new?title=Puzzle%20{id}',
      help: \`
        <h2>How to play</h2>
        <p>A few puzzles, played in order. Tap the answer you think is right; you get two tries.
        When you finish, you can play again, share your result, or give feedback.</p>
        <p>This is a <strong>Fables Lab</strong> experiment: a first try at a new game idea. Its
        puzzles may change or reset.</p>\`,
    },
    bank,
    render(puzzle, area, play) {
      const p = document.createElement('p');
      p.className = 'lab-prompt';
      p.textContent = puzzle.prompt;
      const list = document.createElement('div');
      list.className = 'lab-choices';
      puzzle.choices.forEach((text, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fables-choice';
        const tried = play.answers.includes(i);
        const reveal = play.done && i === puzzle.answer;
        if (tried) b.classList.add('tried');
        if (reveal) b.classList.add('is-answer');
        b.disabled = play.done || tried;
        b.textContent = text;
        b.addEventListener('click', () => play.submit(i));
        list.append(b);
      });
      area.append(p, list);
    },
    check: (puzzle, answer) => (answer === puzzle.answer ? { correct: true, mark: 'hit' } : { correct: false, mark: 'miss' }),
  });
})();
`,
    'game.css': `.lab-prompt { font-size: 1.15rem; }
.lab-choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
`,
    'tools/build-bank.js': `#!/usr/bin/env node
// Builds the sample puzzles: node tools/build-bank.js. Replace the puzzles with the experiment's own,
// keeping the rule that every answer is worked out by code (or listed in a reviewed table) and
// checked: here, each sum is computed and the right choice is the only one equal to it.
'use strict';
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SAMPLES = [[2, 3], [4, 5], [7, 6], [8, 9], [12, 15]];

function build() {
  const set = SAMPLES.map(([a, b], i) => {
    const sum = a + b;
    const choices = [sum, sum + 1, sum - 1, sum + 10].map(String);
    // A fixed order that isn't always "right answer first".
    const order = [i % 4, (i + 1) % 4, (i + 2) % 4, (i + 3) % 4];
    const shown = order.map((k) => choices[k]);
    return {
      id: \`${id}-\${i + 1}\`,
      prompt: \`What is \${a} + \${b}?\`,
      choices: shown,
      answer: shown.indexOf(String(sum)),
      explanation: \`\${a} + \${b} = \${sum}.\`,
      moral: 'Count on from the bigger number.',
    };
  });
  for (const p of set) {
    const [a, b] = p.prompt.match(/\\d+/g).map(Number);
    if (p.choices.filter((c) => Number(c) === a + b).length !== 1 || Number(p.choices[p.answer]) !== a + b) throw new Error(\`\${p.id}: the answer doesn't check\`);
  }
  return { game: '${repo}', set, daily: [], unlimited: [] };
}

module.exports = { build };

if (require.main === module) {
  const bank = build();
  writeFileSync(join(__dirname, '..', 'puzzles', 'bank.js'), \`// Generated by tools/build-bank.js. Do not edit by hand.\\nwindow.LAB_BANK = \${JSON.stringify(bank, null, 1)};\\n\`);
  console.log(\`Wrote \${bank.set.length} puzzles.\`);
}
`,
    'tools/build-site.js': `#!/usr/bin/env node
// Builds the published site into dist/: node tools/build-site.js. A Lab game publishes its whole set.
'use strict';
const { join } = require('node:path');
const { siteBuilder } = require('../fables-core/build-site.js');

module.exports = siteBuilder({ root: join(__dirname, '..'), bank: 'LAB_BANK' });

if (require.main === module) {
  const r = module.exports.buildSite(process.argv[2]);
  console.log(\`dist/ built for \${r.today}.\`);
}
`,
    'test/bank.test.js': `'use strict';
// The Lab game's checks: the bank is what the builder makes and every answer checks; the page is a
// Lab page (noindex, the strip and the feedback panel); progress is under the stable id; and no
// email address or phone number appears anywhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { build } = require('../tools/build-bank.js');

const ROOT = join(__dirname, '..');
const committed = (() => {
  const w = {};
  new Function('window', readFileSync(join(ROOT, 'puzzles', 'bank.js'), 'utf8'))(w);
  return w.LAB_BANK;
})();

test('the committed bank is what the builder makes, and every answer checks', () => {
  assert.deepEqual(committed, JSON.parse(JSON.stringify(build())));
  assert.ok(committed.set.length >= 5);
  for (const p of committed.set) assert.ok(Number.isInteger(p.answer) && p.choices[p.answer] !== undefined, p.id);
});

test('a Lab page: noindex, lab.js, lab: true, the three name ideas and a stable id', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /fables-core\\/lab\\.js/);
  const js = readFileSync(join(ROOT, 'game.js'), 'utf8');
  assert.match(js, /lab: true/);
  assert.match(js, /id: '${id}'/);
  assert.equal(JSON.parse(js.match(/nameIdeas: (\\[.*\\])/)[1]).length, 3);
});

test('no email address or phone number in any file', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => (['node_modules', '.git', 'dist'].includes(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(ROOT)) {
    if (!/\\.(js|html|css|md|json|yml|txt)$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/, \`\${f} has an email address\`);
    assert.doesNotMatch(text, /(?:\\+?1[ .-]?)?\\(?\\b\\d{3}\\)?[ .-]\\d{3}[ .-]\\d{4}\\b/, \`\${f} has a phone number\`);
  }
});
`,
    'package.json': `${JSON.stringify({ name: repo.toLowerCase(), version: '0.1.0', private: true, description: `${title} A Fables Lab experiment.`, license: 'MIT', author: 'Michael A. Heroux', scripts: { test: 'node --test test/*.test.js', bank: 'node tools/build-bank.js', site: 'node tools/build-site.js' }, engines: { node: '>=20' } }, null, 2)}\n`,
    '.gitignore': 'node_modules/\ndist/\n.DS_Store\n.claude/\n',
    'README.md': `# ${title}

> **Fables Lab experiment.** A first try at a new game idea, with just a few puzzles. It may change, move or disappear, and progress may reset. Working names: ${names.join(', ')}; the name is picked later. See [Fables Lab](https://collegeville.github.io/lab/).

Play it at ${url} once it is published. Part of the Fables family, built on [FablesCore](https://github.com/Collegeville/FablesCore).

## What this is

A small first version (a fixed set of puzzles, played in order, with Play again) to try with a few invited testers before deciding whether to build a full game. Testers send feedback themselves with the game's **Give feedback** panel, which writes a message for them to send to the person who invited them; the site itself sends nothing. Progress is kept on the player's device under the stable id \`${id}\`, which stays the same if the game is promoted and renamed.

## Setting it up (GitHub Desktop)

1. On github.com, create an empty public repository **Collegeville/${repo}** (no README, no license: this folder has them).
2. In GitHub Desktop: **File > Add Local Repository**, choose this folder, and if asked, **create a repository** here. Then **Publish repository** (or **Push origin**) to send it to Collegeville/${repo}.
3. On github.com, in the repository's **Settings**:
   - **Pages > Build and deployment > Source:** choose **GitHub Actions**.
   - **Actions > General > Workflow permissions:** tick **Allow GitHub Actions to create and approve pull requests**, so FablesCore updates arrive as pull requests.
4. Add the game to the Lab: a \`status: lab\` entry in the Collegeville site's \`_data/games.yml\` (see FablesCore's docs/LAB.md).

## Making puzzles

\`tools/build-bank.js\` makes the puzzles and checks every answer; \`npm test\` checks the bank, the Lab page and that no email address or phone number appears anywhere. Rebuild with \`node tools/build-bank.js\`.

## License

Code is under the [MIT License](LICENSE). Puzzles, text and pictures are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead. Icons and pictures are originals made with Claude, licensed CC BY 4.0.

## Privacy

Nothing leaves the device: no accounts, no forms, no analytics. A feedback message leaves only when a tester shares it themselves.
`,
    'icons/icon.svg': icon(names[0][0].toUpperCase()),
  };
}

function main() {
  const opts = parse(process.argv.slice(2));
  if (existsSync(opts.out)) usage(`${opts.out} already exists; choose another --out.`);
  mkdirSync(opts.out, { recursive: true });
  for (const [file, text] of Object.entries(files(opts))) write(opts.out, file, text);
  cpSync(join(CORE, 'fables-core'), join(opts.out, 'fables-core'), { recursive: true });
  for (const f of ['LICENSE', 'LICENSE-CONTENT']) cpSync(join(CORE, f), join(opts.out, f));
  write(opts.out, '.github/workflows/update-fables-core.yml', readFileSync(join(CORE, 'templates', 'update-fables-core.yml'), 'utf8'));
  write(opts.out, '.github/workflows/publish.yml', readFileSync(join(__dirname, 'lab-publish.yml'), 'utf8'));
  // The sample bank, made by the starter's own builder.
  const { build } = require(join(opts.out, 'tools', 'build-bank.js'));
  write(opts.out, 'puzzles/bank.js', `// Generated by tools/build-bank.js. Do not edit by hand.\nwindow.LAB_BANK = ${JSON.stringify(build(), null, 1)};\n`);
  console.log(`Wrote a Fables Lab starter in ${opts.out} (stable id ${opts.id}).

Next:
  1. Make the puzzles: edit tools/build-bank.js, then run node tools/build-bank.js and npm test.
  2. Create the empty repository Collegeville/${opts.repo} on github.com, then add this folder in
     GitHub Desktop and publish it (README.md, "Setting it up", has the steps).
  3. Turn on Pages (GitHub Actions) and allow Actions to create pull requests.
  4. Add a status: lab entry to the Collegeville site's _data/games.yml (docs/LAB.md).`);
  return opts;
}

module.exports = { parse, files };
if (require.main === module) main();
