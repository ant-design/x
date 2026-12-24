/**
 * Guards the browser floor documented in docs/x-markdown/introduce:
 * Chrome / Edge 92, Firefox 90, Safari (iOS) 15.4, Opera 78.
 *
 * Babel only lowers the syntax of our own source; dependencies ship as-is and
 * nobody polyfills built-in methods for us. A dependency release that starts
 * using newer syntax or methods (marked 18.0.11 added `Object.hasOwn`) would
 * silently break rendering on older mobile WebViews, so:
 *   1. marked and its CJK extension are pinned to exact versions;
 *   2. every runtime dependency (and the files it imports) is scanned for
 *      syntax and methods above the floor — CI installs without a lockfile,
 *      so this also catches `^` ranges drifting to a newer release;
 *   3. rendering is exercised with those methods removed.
 */
import { render } from '@testing-library/react';
import DOMPurify from 'dompurify';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Latex from '../../plugins/Latex';
import XMarkdown from '../index';

const acorn = require('acorn');
const walk = require('acorn-walk');

const pkgRoot = path.resolve(__dirname, '../../..');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));

// Not available at the floor, with the first Chrome / Safari that has them.
const FORBIDDEN_GLOBALS = [
  ['Object', 'hasOwn'], // Chrome 93
  ['Object', 'groupBy'], // Chrome 117
  ['Map', 'groupBy'], // Chrome 117
  ['Promise', 'withResolvers'], // Chrome 119
  ['Array', 'fromAsync'], // Chrome 121
] as const;
const FORBIDDEN_PROTO = [
  ['Array', 'findLast'], // Chrome 97
  ['Array', 'findLastIndex'], // Chrome 97
  ['Array', 'toSorted'], // Chrome 110, Safari 16
  ['Array', 'toReversed'],
  ['Array', 'toSpliced'],
  ['Array', 'with'],
  ['String', 'isWellFormed'], // Chrome 111
  ['String', 'toWellFormed'],
] as const;
const FORBIDDEN_METHOD = new RegExp(
  [
    ...FORBIDDEN_GLOBALS.map(([o, m]) => `\\b${o}\\.${m}\\b`),
    '\\bstructuredClone\\(', // Chrome 98
    ...FORBIDDEN_PROTO.filter(([, m]) => m !== 'with').map(([, m]) => `\\.${m}\\(`),
  ].join('|'),
  'g',
);
const LOOKBEHIND = /\(\?<[=!]/; // Safari 16.4
// marked probes lookbehind support and falls back when it's missing.
const LOOKBEHIND_PROBE = /try\s*\{\s*return\s*!!\s*new RegExp\(\s*["']\(\?<=/;

type Kind = 'import' | 'require';
const CONDITIONS: Record<Kind, Set<string>> = {
  import: new Set(['browser', 'import', 'module', 'default']),
  require: new Set(['browser', 'require', 'default']),
};
// Conditions match in the order the package lists them, like Node and bundlers do.
const pickExport = (target: any, kind: Kind): string | null => {
  if (typeof target === 'string') return target;
  if (Array.isArray(target)) return pickExport(target[0], kind);
  if (target && typeof target === 'object') {
    for (const condition of Object.keys(target)) {
      if (!CONDITIONS[kind].has(condition)) continue;
      const found = pickExport(target[condition], kind);
      if (found) return found;
    }
  }
  return null;
};

const findPackageDir = (name: string, from: string) => {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    if (dir === path.dirname(dir)) throw new Error(`Cannot find ${name} from ${from}`);
  }
};

const resolveFile = (file: string) => {
  for (const candidate of [file, `${file}.js`, `${file}.mjs`, `${file}.cjs`]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  for (const index of ['index.js', 'index.mjs']) {
    const candidate = path.join(file, index);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
};

// The file a browser bundler picks for `name` / `name/sub`.
const resolveBrowserEntry = (specifier: string, from: string, kind: Kind) => {
  const parts = specifier.split('/');
  const name = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  const sub = specifier.slice(name.length) ? `.${specifier.slice(name.length)}` : '.';
  const dir = findPackageDir(name, from);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  let entry: string | null = null;
  const { exports } = manifest;
  if (exports) {
    const isMap =
      typeof exports === 'object' &&
      !Array.isArray(exports) &&
      Object.keys(exports).some((key) => key.startsWith('.'));
    entry = pickExport(isMap ? exports[sub] : sub === '.' ? exports : null, kind);
  }
  if (!entry && sub === '.') {
    entry =
      (typeof manifest.browser === 'string' && manifest.browser) ||
      (kind === 'import' && manifest.module) ||
      manifest.main ||
      'index.js';
  }
  return resolveFile(path.join(dir, entry || sub));
};

const parse = (src: string) => {
  const options = { ecmaVersion: 'latest', allowHashBang: true };
  try {
    return acorn.parse(src, { ...options, sourceType: 'module' });
  } catch {
    return acorn.parse(src, { ...options, sourceType: 'script' });
  }
};

const SKIP = new Set(['react', 'react-dom', 'react/jsx-runtime']);

/** Scans every file reachable from x-markdown's runtime dependencies. */
const scanDependencies = () => {
  const problems: string[] = [];
  const seen = new Set<string>();
  const queue: string[] = [];
  const add = (file: string | null) => {
    if (file && !seen.has(file)) {
      seen.add(file);
      queue.push(file);
    }
  };
  // A bundler may reach a package through either `import` or `require` (an ESM wrapper can
  // re-export CommonJS), so every package entry is scanned for both conditions.
  const enqueue = (specifier: string, from: string) => {
    if (SKIP.has(specifier) || specifier.startsWith('node:')) return;
    if (specifier.startsWith('.')) {
      add(resolveFile(path.resolve(path.dirname(from), specifier)));
      return;
    }
    add(resolveBrowserEntry(specifier, from, 'import'));
    add(resolveBrowserEntry(specifier, from, 'require'));
  };
  for (const name of Object.keys(pkg.dependencies)) enqueue(name, pkgRoot);

  while (queue.length) {
    const file = queue.shift()!;
    const label = path.relative(pkgRoot, file).replace(/^(\.\.\/)+/, '');
    const src = fs.readFileSync(file, 'utf8');
    const report = (what: string) => problems.push(`${label}: ${what}`);
    let stringLookbehind = false;
    walk.full(
      parse(src),
      (node: any) => {
        if (node.type === 'StaticBlock') report('class static block (Chrome 94, Safari 16.4)');
        if (node.type === 'Literal' && node.regex) {
          if (node.regex.flags.includes('v')) report(`regex v flag: /${node.regex.pattern}/`);
          if (LOOKBEHIND.test(node.regex.pattern)) {
            report(`regex lookbehind (Safari 16.4): /${node.regex.pattern}/`);
          }
        }
        if (node.type === 'Literal' && typeof node.value === 'string') {
          stringLookbehind ||= LOOKBEHIND.test(node.value);
        }
        const source =
          ((node.type === 'ImportDeclaration' ||
            node.type === 'ExportNamedDeclaration' ||
            node.type === 'ExportAllDeclaration' ||
            node.type === 'ImportExpression') &&
            node.source?.value) ||
          (node.type === 'CallExpression' &&
            node.callee.type === 'Identifier' &&
            node.callee.name === 'require' &&
            node.arguments[0]?.type === 'Literal' &&
            node.arguments[0].value);
        if (typeof source === 'string') enqueue(source, file);
      },
      walk.base,
    );
    if (stringLookbehind && !LOOKBEHIND_PROBE.test(src)) {
      report('builds a lookbehind RegExp without a support probe (Safari 16.4)');
    }
    for (const match of src.match(FORBIDDEN_METHOD) || []) report(match);
  }
  return { problems, files: seen.size };
};

describe('browser compatibility floor', () => {
  it.each(['marked', 'marked-cjk-friendly'])('pins %s to an exact version', (name) => {
    // A range lets consumers resolve a newer release than the one tested here.
    expect(pkg.dependencies[name]).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('dependencies use no syntax or built-ins above the floor', () => {
    const { problems, files } = scanDependencies();
    expect(files).toBeGreaterThan(Object.keys(pkg.dependencies).length);
    expect(problems).toEqual([]);
  });

  it('renders when built-ins above the floor are missing', () => {
    const removed: [any, string, PropertyDescriptor][] = [];
    const remove = (target: any, key: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(target, key);
      if (descriptor) {
        removed.push([target, key, descriptor]);
        delete target[key];
      }
    };
    const content = [
      '# 标题',
      '参见[文档][1]与 <https://ant.design>，**加粗**、*斜体*、~~删除~~、`code`。',
      '',
      '| a | b |\n|---|---|\n| 1 | 2 |',
      '',
      '- [x] 任务\n- 列表',
      '',
      '> 引用',
      '',
      '$$E = mc^2$$',
      '',
      '```js\nconst a = 1;\n```',
      '',
      '[1]: https://x.ant.design',
    ].join('\n');
    const renderAll = () => {
      const config = { extensions: Latex() };
      const originalSanitize = DOMPurify.sanitize;
      let ssrHtml = '';
      (DOMPurify as unknown as { sanitize?: unknown }).sanitize = undefined;
      try {
        ssrHtml = renderToStaticMarkup(<XMarkdown content={content} config={config} />);
      } finally {
        (DOMPurify as unknown as { sanitize?: unknown }).sanitize = originalSanitize;
      }
      const html = [
        render(<XMarkdown content={content} config={config} />).container.innerHTML,
        render(<XMarkdown content={content.slice(0, 60)} config={config} streaming={true} />)
          .container.innerHTML,
        ssrHtml,
      ];
      return html;
    };

    const expected = renderAll();
    try {
      for (const [object, key] of FORBIDDEN_GLOBALS) remove(globalThis[object], key);
      for (const [object, key] of FORBIDDEN_PROTO) remove(globalThis[object].prototype, key);
      remove(globalThis, 'structuredClone');
      expect((Object as { hasOwn?: unknown }).hasOwn).toBeUndefined();
      expect(renderAll()).toEqual(expected);
    } finally {
      for (const [target, key, descriptor] of removed) {
        Object.defineProperty(target, key, descriptor);
      }
    }
  });
});
