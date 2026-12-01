import { act, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import React from 'react';
import { renderToString } from 'react-dom/server';
import XMarkdown from '../../index';
import {
  fadeLevel,
  isHighlightFadeSupported,
  resetHighlightFadeForTest,
  updateSegments,
} from '../animation/highlightFade';
import type { StreamingOption } from '../interface';

class MockHighlight {
  static failOnAdd = false;
  priority = 0;
  ranges = new Set<Range>();
  add(range: Range) {
    if (MockHighlight.failOnAdd) throw new Error('add failed');
    this.ranges.add(range);
  }
  clear() {
    this.ranges.clear();
  }
}

const registry = new Map<string, MockHighlight>();
const scope = globalThis as any;

// jsdom exposes `CSS` as a getter-only property, so plain assignment is ignored.
const setCSS = (value: unknown) => {
  Object.defineProperty(globalThis, 'CSS', { value, configurable: true, writable: true });
};

interface ApiOptions {
  highlights?: boolean;
  highlightCtor?: boolean;
  colorMix?: boolean;
  selector?: boolean;
  /** jsdom cannot parse `::highlight()`; accept the rules as a browser would */
  acceptRules?: boolean;
}

let insertedRules: string[] = [];

const installApi = ({
  highlights = true,
  highlightCtor = true,
  colorMix = true,
  selector = true,
  acceptRules = true,
}: ApiOptions = {}) => {
  // Browsers always compute a colour; jsdom leaves it empty without styles.
  jest.spyOn(window, 'getComputedStyle').mockReturnValue({ color: 'rgb(0, 0, 0)' } as any);
  if (acceptRules) {
    jest.spyOn(CSSStyleSheet.prototype, 'insertRule').mockImplementation((rule: string) => {
      insertedRules.push(rule);
      return insertedRules.length - 1;
    });
  }
  setCSS({
    ...(highlights ? { highlights: registry } : {}),
    supports: (property: string, value?: string) => {
      if (value?.startsWith('color-mix')) return colorMix;
      if (property.startsWith('selector(')) return selector;
      return true;
    },
  });
  if (highlightCtor) scope.Highlight = MockHighlight;
};

/** Text currently painted with a fade, in document order */
const fadingText = () =>
  [...registry.values()]
    .flatMap((highlight) => [...highlight.ranges])
    .sort((a, b) => a.compareBoundaryPoints(Range.START_TO_START, b))
    .map((range) => range.toString())
    .join('')
    // Inter-block newlines fade too, invisibly.
    .replace(/\n/g, '');

let now = 0;
let frames: FrameRequestCallback[] = [];
/** Move the clock and run the pending animation frame */
const advance = (ms: number) => {
  now += ms;
  const pending = frames;
  frames = [];
  act(() => {
    for (const frame of pending) frame(now);
  });
};

const hasDomFade = (container: HTMLElement) =>
  !!container.querySelector('span[style*="x-markdown-fade-in"]');

const highlightStreaming = (
  hasNextChunk: boolean,
  extra: Partial<StreamingOption> = {},
): StreamingOption => ({
  hasNextChunk,
  enableAnimation: true,
  animationConfig: { engine: 'highlight', fadeDuration: 200 },
  ...extra,
});

const flush = async () => {
  // MutationObserver callbacks are microtasks.
  await act(async () => {});
};

const savedCSS = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
const savedHighlight = scope.Highlight;

beforeEach(() => {
  resetHighlightFadeForTest();
  registry.clear();
  MockHighlight.failOnAdd = false;
  insertedRules = [];
  now = 0;
  frames = [];
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  if (savedCSS) Object.defineProperty(globalThis, 'CSS', savedCSS);
  scope.Highlight = savedHighlight;
  for (const style of document.head.querySelectorAll('style[data-x-markdown-fade]')) {
    style.remove();
  }
});

describe('updateSegments', () => {
  it('records appended text', () => {
    expect(updateSegments([], 'Hello', 'Hello world', 10, true)).toEqual([
      { start: 5, end: 11, at: 10 },
    ]);
  });

  it('records only the changed range and shifts later segments', () => {
    const segments = [{ start: 6, end: 9, at: 1 }];
    expect(updateSegments(segments, 'ab cd efg', 'ab XYZ cd efg', 5, true)).toEqual([
      { start: 10, end: 13, at: 1 },
      { start: 3, end: 7, at: 5 },
    ]);
  });

  it('splits a fading segment around an edit inside it', () => {
    const segments = [{ start: 0, end: 5, at: 1 }];
    expect(updateSegments(segments, 'Hello', 'HeXYlo', 5, true)).toEqual([
      { start: 0, end: 2, at: 1 },
      { start: 4, end: 6, at: 1 },
      { start: 2, end: 4, at: 5 },
    ]);
  });

  it('does not record new text once the stream has ended', () => {
    expect(updateSegments([], 'Hello', 'Hello world', 10, false)).toEqual([]);
  });

  it('keeps segments untouched when the text is unchanged', () => {
    const segments = [{ start: 0, end: 3, at: 1 }];
    expect(updateSegments(segments, 'abc', 'abc', 5, true)).toBe(segments);
  });
});

describe('fadeLevel', () => {
  it('starts transparent, eases out and ends visible', () => {
    expect(fadeLevel(0, 200)).toBe(0);
    expect(fadeLevel(100, 200)).toBeGreaterThan(fadeLevel(20, 200)!);
    expect(fadeLevel(200, 200)).toBeNull();
    expect(fadeLevel(50, 0)).toBeNull();
  });
});

describe('isHighlightFadeSupported', () => {
  it.each<[string, ApiOptions | null, boolean]>([
    ['no CSS object', null, false],
    ['no CSS.highlights', { highlights: false }, false],
    ['no Highlight constructor', { highlightCtor: false }, false],
    ['no color-mix()', { colorMix: false }, false],
    ['no ::highlight() selector', { selector: false }, false],
    ['everything available', {}, true],
  ])('%s', (_, options, expected) => {
    setCSS(undefined);
    scope.Highlight = undefined;
    if (options) installApi(options);
    expect(isHighlightFadeSupported()).toBe(expected);
  });

  it('treats a throwing CSS.supports as unsupported', () => {
    installApi();
    scope.CSS.supports = () => {
      throw new Error('boom');
    };
    expect(isHighlightFadeSupported()).toBe(false);
  });
});

describe('XMarkdown highlight fade', () => {
  it('is opt-in: the default engine keeps the DOM fade even when supported', () => {
    installApi();
    const { container } = render(
      <XMarkdown content="Hello" streaming={{ hasNextChunk: true, enableAnimation: true }} />,
    );
    expect(hasDomFade(container)).toBe(true);
    expect(fadingText()).toBe('');
  });

  it('falls back to the DOM fade when the API is missing', () => {
    setCSS(undefined);
    scope.Highlight = undefined;
    const { container } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    expect(hasDomFade(container)).toBe(true);
  });

  it('fades text in without wrapping it, and only the newly arrived text', async () => {
    installApi();
    const { container, rerender } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    await flush();
    expect(hasDomFade(container)).toBe(false);
    expect(container.querySelector('p')?.innerHTML).toBe('Hello');
    expect(fadingText()).toBe('Hello');

    advance(300);
    expect(fadingText()).toBe('');

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe(' world');
  });

  it('does not fade text in again when the markdown structure changes', async () => {
    installApi();
    const { container, rerender } = render(
      <XMarkdown content="Hello wor" streaming={highlightStreaming(true)} />,
    );
    await flush();
    advance(300);

    rerender(<XMarkdown content="# Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(container.querySelector('h1')).not.toBeNull();
    expect(fadingText()).toBe('ld');
  });

  // Under the `dom` engine these re-wrap text that is already on screen in a
  // new <span>, which restarts its fade (links 9 chars, autolinks 11, setext
  // headings 5, bold 3, ordered lists 3, inline code 1).
  it.each([
    ['bold', 'Hello **bold text here** and more words after it.'],
    ['ordered list', '1. one\n2. two\n3. three'],
    ['link', 'See [the docs](https://x.ant.design) for details.'],
    ['inline code', 'Call `useStreaming()` to start.'],
    ['setext heading', 'Title\n=====\n\nbody'],
    ['autolink', 'Visit https://x.ant.design/docs now.'],
  ])('never fades visible text in again while streaming a %s', async (_, full) => {
    installApi();
    const streaming = highlightStreaming(true, { incompleteMarkdown: 'complete' });
    const { container, rerender } = render(<XMarkdown content="" streaming={streaming} />);
    await flush();
    let prev = '';
    for (let i = 1; i <= full.length; i += 1) {
      advance(300);
      rerender(<XMarkdown content={full.slice(0, i)} streaming={streaming} />);
      await flush();
      const next = (container.textContent ?? '').replace(/\n/g, '');
      // Only the changed middle may fade; the unchanged prefix and suffix never do.
      let prefix = 0;
      while (prefix < Math.min(prev.length, next.length) && prev[prefix] === next[prefix]) {
        prefix += 1;
      }
      let suffix = 0;
      while (
        suffix < Math.min(prev.length, next.length) - prefix &&
        prev[prev.length - 1 - suffix] === next[next.length - 1 - suffix]
      ) {
        suffix += 1;
      }
      expect(fadingText().length).toBeLessThanOrEqual(next.length - prefix - suffix);
      prev = next;
    }
  });

  it('registers one colour rule per opacity level, behind selection', async () => {
    installApi();
    render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    expect(insertedRules).toHaveLength(12);
    expect(insertedRules[0]).toMatch(
      /^::highlight\(x-md-fade-0-0\) \{ color: color-mix\(in srgb, .+ 0%, transparent\); \}$/,
    );
    expect([...registry.values()].every((highlight) => highlight.priority === -1)).toBe(true);
  });

  it('keeps text fully visible when there is no computed colour', async () => {
    installApi();
    (window.getComputedStyle as jest.Mock).mockReturnValue({ color: '' });
    render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    expect(insertedRules).toHaveLength(0);
    expect(fadingText()).toBe('');
  });

  it('keeps text fully visible when the browser rejects the colour rule', async () => {
    installApi({ acceptRules: false });
    const { container } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    await flush();
    expect(container.textContent?.trim()).toBe('Hello');
    expect(fadingText()).toBe('');
  });

  it('stops fading new text once the stream ends', async () => {
    installApi();
    const { rerender } = render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    advance(300);

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(false)} />);
    await flush();
    expect(fadingText()).toBe('');
  });

  it('does not fade when the user prefers reduced motion', async () => {
    installApi();
    scope.matchMedia = jest.fn().mockReturnValue({ matches: true });
    const { container } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    await flush();
    expect(hasDomFade(container)).toBe(false);
    expect(fadingText()).toBe('');
    delete scope.matchMedia;
  });

  it('falls back to the DOM fade when painting fails at runtime', async () => {
    installApi();
    MockHighlight.failOnAdd = true;
    const { container, rerender } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    await flush();
    expect(container.textContent?.trim()).toBe('Hello');

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(hasDomFade(container)).toBe(true);
    expect(container.textContent?.trim()).toBe('Hello world');
  });

  it('takes over text already shown by the DOM engine without fading it again', async () => {
    installApi();
    const dom: StreamingOption = { hasNextChunk: true, enableAnimation: true };
    const { container, rerender } = render(<XMarkdown content="Hello" streaming={dom} />);
    expect(hasDomFade(container)).toBe(true);

    rerender(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    expect(hasDomFade(container)).toBe(false);
    expect(fadingText()).toBe('');

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe(' world');
  });

  it('takes over server-rendered text after hydration without fading it again', async () => {
    installApi();
    const element = <XMarkdown content="Hello" streaming={highlightStreaming(true)} />;
    const container = document.createElement('div');
    container.innerHTML = renderToString(element);
    document.body.appendChild(container);
    const root = await act(async () => hydrateRoot(container, element));
    await flush();
    expect(hasDomFade(container)).toBe(false);
    expect(fadingText()).toBe('');

    await act(async () => {
      root.render(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    });
    await flush();
    expect(fadingText()).toBe(' world');
    act(() => root.unmount());
    container.remove();
  });

  it('does not fade text shown before the stream starts', async () => {
    installApi();
    const { rerender } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(false)} />,
    );
    await flush();
    expect(fadingText()).toBe('');

    rerender(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe('');

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe(' world');
  });

  it('does not fade text shown while stopped, before the first stream or after one', async () => {
    installApi();
    const { rerender } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(false)} />,
    );
    rerender(<XMarkdown content="Hello there" streaming={highlightStreaming(false)} />);
    await flush();
    rerender(<XMarkdown content="Hello there" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe('');

    advance(300);
    rerender(<XMarkdown content="Hello there" streaming={highlightStreaming(false)} />);
    // Let the controller be released after the fade duration.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    rerender(<XMarkdown content="Hello there again" streaming={highlightStreaming(false)} />);
    await flush();
    rerender(<XMarkdown content="Hello there again" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe('');
  });

  it('fades only what changed when a finished stream resumes', async () => {
    installApi();
    const { rerender } = render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    advance(300);
    rerender(<XMarkdown content="Hello" streaming={highlightStreaming(false)} />);
    // Let the controller be released after the fade duration.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
    });

    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe(' world');
  });

  it('keeps requesting frames until the fade has finished', async () => {
    installApi();
    render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    advance(50);
    expect(fadingText()).toBe('Hello');
    expect(frames).toHaveLength(1);
    advance(300);
    expect(fadingText()).toBe('');
    expect(frames).toHaveLength(0);
  });

  it('cancels the scheduled frame and falls back when painting fails mid-fade', async () => {
    installApi();
    const { container, rerender } = render(
      <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
    );
    await flush();
    expect(frames).toHaveLength(1);
    MockHighlight.failOnAdd = true;
    rerender(<XMarkdown content="Hello world" streaming={highlightStreaming(true)} />);
    await flush();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(hasDomFade(container)).toBe(true);
    expect(container.textContent?.trim()).toBe('Hello world');
  });

  it('reuses the controller when the stream resumes before it is released', async () => {
    installApi();
    const { rerender } = render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    advance(300);
    rerender(<XMarkdown content="Hello" streaming={highlightStreaming(false)} />);
    rerender(
      <XMarkdown
        content="Hello world"
        streaming={{
          ...highlightStreaming(true),
          animationConfig: { engine: 'highlight', fadeDuration: 400 },
        }}
      />,
    );
    await flush();
    expect(fadingText()).toBe(' world');
  });

  it('fades normally when matchMedia throws', async () => {
    installApi();
    scope.matchMedia = () => {
      throw new Error('no media queries');
    };
    render(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    await flush();
    expect(fadingText()).toBe('Hello');
    delete scope.matchMedia;
  });

  it('shows the text without a fade when the controller cannot start', async () => {
    installApi();
    const savedObserver = window.MutationObserver;
    (window as any).MutationObserver = class {
      constructor() {
        throw new Error('no MutationObserver');
      }
    };
    try {
      const { container } = render(
        <XMarkdown content="Hello" streaming={highlightStreaming(true)} />,
      );
      await flush();
      expect(container.textContent?.trim()).toBe('Hello');
      expect(fadingText()).toBe('');
    } finally {
      window.MutationObserver = savedObserver;
    }
  });

  it('renders the DOM fade on the server so hydration matches', () => {
    installApi();
    const html = renderToString(<XMarkdown content="Hello" streaming={highlightStreaming(true)} />);
    expect(html).toContain('x-markdown-fade-in');
  });
});
