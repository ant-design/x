import katex, { type KatexOptions } from 'katex';
import type { TokenizerAndRendererExtension } from 'marked';

import 'katex/dist/katex.min.css';

const inlineDollarRule = /^(\${1,2})((?:\\.|[^\\$]){1,10000}?)\1/;
const inlineRuleNonStandard = /^(?:\\\(([\s\S]{1,10000}?)\\\)|\\\[((?:\\.|[^\\]){1,10000}?)\\\])/;
const blockRule =
  /^(\${1,2})\n([\s\S]{1,10000}?)\n\1(?:\s*(?:\n|$))|^\\\[((?:\\.|[^\\]){1,10000}?)\\\]/;

export const LATEX_EXTENSION_BRAND = Symbol.for('x-markdown.latex');
export const LATEX_STATEFUL_BRAND = Symbol.for('x-markdown.latex.stateful-macros');
export const LATEX_ORIG_RENDERER = Symbol.for('x-markdown.latex.orig-renderer');
export const LATEX_ORIG_TOKENIZER = Symbol.for('x-markdown.latex.orig-tokenizer');
export const LATEX_ORIG_START = Symbol.for('x-markdown.latex.orig-start');

const MAX_KATEX_CACHE_SIZE = 512;

type LatexOption = {
  katexOptions?: KatexOptions;
  replaceAlignStart?: boolean;
};

type Token = {
  text: string;
  displayMode: boolean;
  isBlock?: boolean;
};

type Render = (token: Token) => string;

type ILevel = 'inline' | 'block';

// fix katex not support align*: https://github.com/KaTeX/KaTeX/issues/1007
function replaceAlign(text: string) {
  return text ? text.replace(/\{align\*\}/g, '{aligned}') : text;
}

// Follow Pandoc's single-dollar delimiter rules to avoid parsing currency as math.
function isValidInlineDollarMatch(match: RegExpMatchArray, src: string) {
  const [, delimiter, text] = match;
  if (delimiter === '$$') return true;

  return !/^\s|\s$/.test(text) && !/^\d/.test(src.slice(match[0].length));
}

function createRenderer(options: KatexOptions, newlineAfter: boolean, enableCache: boolean) {
  if (!enableCache) {
    return (token: Token) =>
      katex.renderToString(token.text, {
        ...options,
        displayMode: token.displayMode,
      }) + (newlineAfter ? '\n' : '');
  }

  const cache = new Map<string, string>();

  return (token: Token) => {
    const cacheKey = `${token.displayMode ? '1' : '0'}\0${token.text}`;
    const cached = cache.get(cacheKey);
    if (cached !== undefined) {
      cache.delete(cacheKey);
      cache.set(cacheKey, cached);
      return cached;
    }

    const rendered =
      katex.renderToString(token.text, {
        ...options,
        displayMode: token.displayMode,
      }) + (newlineAfter ? '\n' : '');

    if (cache.size >= MAX_KATEX_CACHE_SIZE) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(cacheKey, rendered);
    return rendered;
  };
}

function inlineKatex(renderer: Render, replaceAlignStart: boolean) {
  return {
    name: 'inlineKatex',
    level: 'inline' as ILevel,
    start(src: string) {
      const dollarIndex = src.indexOf('$');
      const parenIndex = src.indexOf('\\(');
      const bracketIndex = src.indexOf('\\[');

      const indices = [dollarIndex, parenIndex, bracketIndex].filter((idx) => idx !== -1);
      return indices.length > 0 ? Math.min(...indices) : undefined;
    },
    tokenizer(src: string) {
      const dollarMatch = src.match(inlineDollarRule);
      if (dollarMatch && !isValidInlineDollarMatch(dollarMatch, src)) return;

      const nonStandardMatch = src.match(inlineRuleNonStandard);
      const match = dollarMatch || nonStandardMatch;
      if (!match) return;

      const rawText = dollarMatch?.[2] || nonStandardMatch?.[1] || nonStandardMatch?.[2] || '';
      const text = replaceAlignStart ? replaceAlign(rawText.trim()) : rawText.trim();

      // 对于 \[...\] 语法，如果内容包含换行，标记为块级公式
      // 注意：换行检测必须在 trim 之前进行
      const isBracketSyntax = nonStandardMatch?.[2] !== undefined;
      const hasNewline = rawText.includes('\n');

      return {
        type: 'inlineKatex',
        raw: match[0],
        text,
        displayMode: true,
        isBlock: isBracketSyntax && hasNewline,
      };
    },
    renderer: (token: Token & { isBlock?: boolean }) => {
      const html = renderer(token);
      // 如果标记为块级，使用 block 级别的 HTML 结构
      if (token.isBlock) {
        return `<span class="block-katex">${html}</span>`;
      }
      return `<span class="inline-katex">${html}</span>`;
    },
  };
}

function blockKatex(renderer: Render, replaceAlignStart: boolean) {
  return {
    name: 'blockKatex',
    level: 'block' as ILevel,
    tokenizer(src: string) {
      const match = src.match(blockRule);
      if (match) {
        let text = replaceAlign(match[2] || match[3].trim());
        if (replaceAlignStart) {
          text = replaceAlign(text);
        }
        return {
          type: 'blockKatex',
          raw: match[0],
          text,
          displayMode: true,
        };
      }
    },
    renderer,
  };
}

const Latex = (options?: LatexOption): TokenizerAndRendererExtension[] => {
  const { replaceAlignStart = true, katexOptions: customKatexOptions } = options || {};

  const katexOptions = {
    output: 'html' as const,
    throwOnError: false,
    ...(customKatexOptions || {}),
  };

  const hasSharedMacros = Boolean(customKatexOptions?.macros);
  const hasCallbackOption = Boolean(
    customKatexOptions && Object.values(customKatexOptions).some((v) => typeof v === 'function'),
  );
  const isStateful = hasSharedMacros || hasCallbackOption;

  const inlineRenderer = createRenderer(katexOptions, true, !isStateful);
  const blockRenderer = createRenderer(katexOptions, true, !isStateful);
  const inlineExt = inlineKatex(inlineRenderer, replaceAlignStart);
  const blockExt = blockKatex(blockRenderer, replaceAlignStart);

  Object.defineProperty(inlineExt, LATEX_EXTENSION_BRAND, { value: true, enumerable: true });
  Object.defineProperty(blockExt, LATEX_EXTENSION_BRAND, { value: true, enumerable: true });
  Object.defineProperty(inlineExt, LATEX_ORIG_RENDERER, {
    value: inlineExt.renderer,
    enumerable: true,
  });
  Object.defineProperty(inlineExt, LATEX_ORIG_TOKENIZER, {
    value: inlineExt.tokenizer,
    enumerable: true,
  });
  Object.defineProperty(inlineExt, LATEX_ORIG_START, {
    value: inlineExt.start,
    enumerable: true,
  });
  Object.defineProperty(blockExt, LATEX_ORIG_RENDERER, {
    value: blockExt.renderer,
    enumerable: true,
  });
  Object.defineProperty(blockExt, LATEX_ORIG_TOKENIZER, {
    value: blockExt.tokenizer,
    enumerable: true,
  });
  if (isStateful) {
    Object.defineProperty(inlineExt, LATEX_STATEFUL_BRAND, {
      value: true,
      enumerable: true,
    });
    Object.defineProperty(blockExt, LATEX_STATEFUL_BRAND, {
      value: true,
      enumerable: true,
    });
  }
  return [inlineExt, blockExt];
};

export default Latex;
