/**
 * Streaming fade-in on top of the CSS Custom Highlight API.
 *
 * New text is found by diffing the root's text content, and painted through
 * `::highlight()` ranges whose colour steps from transparent to the element's
 * own colour. Nothing in the DOM changes, so the fade survives the markdown
 * re-rendering into a different structure (`**bo` becoming `<strong>`, a
 * paragraph becoming a list) without anything fading in twice.
 *
 * The API is newer than x-markdown's browser baseline, so every entry point
 * is guarded: callers check `isHighlightFadeSupported()` and fall back to the
 * DOM (`AnimationText`) fade, and a runtime failure marks the engine broken so
 * that the next render falls back too.
 */

/** Prefix of the names registered in `CSS.highlights` */
const HIGHLIGHT_PREFIX = 'x-md-fade';
/** Opacity steps between transparent and the final colour */
const LEVELS = 12;
/** Below the default 0 so selection and find-in-page highlights stay on top */
const HIGHLIGHT_PRIORITY = -1;

interface HighlightLike {
  priority: number;
  add(range: AbstractRange): void;
  clear(): void;
}

interface HighlightApi {
  registry: { set(name: string, highlight: HighlightLike): unknown };
  Highlight: new () => HighlightLike;
}

export interface FadeSegment {
  /** Start offset in the root's text content */
  start: number;
  /** End offset (exclusive) */
  end: number;
  /** Timestamp at which the text arrived */
  at: number;
}

// ============================ Support ============================

const getHighlightApi = (): HighlightApi | null => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const scope = globalThis as unknown as {
    CSS?: { highlights?: HighlightApi['registry'] };
    Highlight?: HighlightApi['Highlight'];
  };
  const registry = scope.CSS?.highlights;
  if (!registry || typeof scope.Highlight !== 'function') return null;
  return { registry, Highlight: scope.Highlight };
};

let supported: boolean | undefined;
let broken = false;
const listeners = new Set<() => void>();

/**
 * Whether this environment can run the highlight fade: `CSS.highlights` and
 * `Highlight` exist, `color-mix()` is understood and `::highlight()` parses as
 * a selector. Checked on the actual capabilities rather than the browser
 * version, which is unreliable in embedded WebViews.
 */
export const isHighlightFadeSupported = (): boolean => {
  if (broken) return false;
  if (supported !== undefined) return supported;
  try {
    supported =
      !!getHighlightApi() &&
      typeof CSS.supports === 'function' &&
      CSS.supports('color', 'color-mix(in srgb, red 50%, transparent)') &&
      CSS.supports(`selector(::highlight(${HIGHLIGHT_PREFIX}-probe))`);
  } catch {
    supported = false;
  }
  return supported;
};

const prefersReducedMotion = (): boolean => {
  try {
    return (
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
};

/** Store for `useSyncExternalStore`: flips to `false` when the engine breaks */
export const highlightFadeStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: isHighlightFadeSupported,
  // The server cannot tell, so it renders the DOM fade; the client switches
  // after hydration instead of mismatching.
  getServerSnapshot: () => false,
};

// ============================ Timeline ============================

/**
 * Carry fade segments over a text change and record the inserted text.
 * The change is located by the common prefix and suffix, so segments after
 * the edit shift with it and the replaced range starts a new segment.
 */
export const updateSegments = (
  segments: FadeSegment[],
  prevText: string,
  nextText: string,
  now: number,
  recordNew: boolean,
): FadeSegment[] => {
  if (prevText === nextText) return segments;

  let prefix = 0;
  if (nextText.startsWith(prevText)) {
    prefix = prevText.length;
  } else {
    const max = Math.min(prevText.length, nextText.length);
    while (prefix < max && prevText.charCodeAt(prefix) === nextText.charCodeAt(prefix)) {
      prefix += 1;
    }
  }

  let suffix = 0;
  const maxSuffix = Math.min(prevText.length, nextText.length) - prefix;
  while (
    suffix < maxSuffix &&
    prevText.charCodeAt(prevText.length - 1 - suffix) ===
      nextText.charCodeAt(nextText.length - 1 - suffix)
  ) {
    suffix += 1;
  }

  const prevEnd = prevText.length - suffix;
  const nextEnd = nextText.length - suffix;
  const shift = nextEnd - prevEnd;

  const result: FadeSegment[] = [];
  for (const segment of segments) {
    if (segment.start < prefix) {
      result.push({ ...segment, end: Math.min(segment.end, prefix) });
    }
    if (segment.end > prevEnd) {
      result.push({
        start: Math.max(segment.start, prevEnd) + shift,
        end: segment.end + shift,
        at: segment.at,
      });
    }
  }
  if (recordNew && nextEnd > prefix) {
    result.push({ start: prefix, end: nextEnd, at: now });
  }
  return result;
};

/**
 * Opacity level (0 = transparent … LEVELS - 1) for text that arrived
 * `elapsed` ms ago, eased out; `null` once fully visible.
 */
export const fadeLevel = (elapsed: number, duration: number): number | null => {
  if (duration <= 0) return null;
  const progress = Math.max(0, elapsed) / duration;
  if (progress >= 1) return null;
  // progress < 1, so the eased value is < 1 and the level < LEVELS.
  return Math.floor((1 - (1 - progress) ** 3) * LEVELS);
};

// ============================ Painter ============================

type AddRange = (range: Range, level: number, color: string) => void;

/**
 * One per document: owns the highlight registrations and the style rules, and
 * repaints every active controller on each animation frame.
 */
class FadePainter {
  private controllers = new Set<FadeController>();
  private highlights = new Map<string, HighlightLike>();
  private colorIndexes = new Map<string, number>();
  private styleSheet: CSSStyleSheet | null = null;
  private rafId: number | null = null;

  register(controller: FadeController) {
    this.controllers.add(controller);
  }

  unregister(controller: FadeController) {
    this.controllers.delete(controller);
    this.paint(performance.now());
  }

  /** Repaint now (new text must turn transparent before this frame paints) and keep frames running */
  refresh() {
    this.paint(performance.now());
    if (this.rafId === null && this.hasActive()) {
      this.rafId = requestAnimationFrame(this.onFrame);
    }
  }

  private hasActive() {
    for (const controller of this.controllers) {
      if (controller.isAnimating()) return true;
    }
    return false;
  }

  private onFrame = (timestamp: number) => {
    this.rafId = null;
    this.paint(timestamp);
    if (this.hasActive()) {
      this.rafId = requestAnimationFrame(this.onFrame);
    }
  };

  private paint(now: number) {
    const api = getHighlightApi();
    if (!api || broken) return;
    try {
      for (const highlight of this.highlights.values()) highlight.clear();
      const add: AddRange = (range, level, color) => {
        this.highlightFor(api, level, color)?.add(range);
      };
      for (const controller of [...this.controllers]) controller.collect(now, add);
    } catch {
      this.fail();
    }
  }

  /** Stop every fade, leave the text fully visible and fall back to the DOM fade */
  private fail() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const controller of [...this.controllers]) controller.dispose();
    try {
      for (const highlight of this.highlights.values()) highlight.clear();
    } catch {
      // Nothing left to clean up.
    }
    if (!broken) {
      broken = true;
      for (const listener of [...listeners]) listener();
    }
  }

  private highlightFor(api: HighlightApi, level: number, color: string) {
    // Without a computed colour there is nothing to fade towards; leave it visible.
    if (!color) return null;
    let colorIndex = this.colorIndexes.get(color);
    if (colorIndex === undefined) {
      colorIndex = this.colorIndexes.size;
      // A colour the rule cannot express stays fully visible instead.
      if (!this.insertColorRules(colorIndex, color)) return null;
      this.colorIndexes.set(color, colorIndex);
    }
    const name = `${HIGHLIGHT_PREFIX}-${colorIndex}-${level}`;
    let highlight = this.highlights.get(name);
    if (!highlight) {
      highlight = new api.Highlight();
      highlight.priority = HIGHLIGHT_PRIORITY;
      this.highlights.set(name, highlight);
      api.registry.set(name, highlight);
    }
    return highlight;
  }

  private insertColorRules(colorIndex: number, color: string) {
    if (!this.styleSheet) {
      const style = document.createElement('style');
      style.dataset.xMarkdownFade = '';
      document.head.appendChild(style);
      this.styleSheet = style.sheet;
    }
    if (!this.styleSheet) return false;
    try {
      for (let level = 0; level < LEVELS; level += 1) {
        const percent = Math.round((level / LEVELS) * 100);
        this.styleSheet.insertRule(
          `::highlight(${HIGHLIGHT_PREFIX}-${colorIndex}-${level}) { color: color-mix(in srgb, ${color} ${percent}%, transparent); }`,
          this.styleSheet.cssRules.length,
        );
      }
      return true;
    } catch {
      return false;
    }
  }
}

let painter: FadePainter | null = null;
const getPainter = () => {
  painter ??= new FadePainter();
  return painter;
};

// ============================ Controller ============================

/** Watches one XMarkdown root and reports its fading ranges to the painter */
export class FadeController {
  private segments: FadeSegment[] = [];
  private text = '';
  private streaming = true;
  private disposed = false;
  private readonly observer: MutationObserver;
  // An element's computed colour does not change while streaming, and new
  // elements are simply not cached yet; not invalidating per frame avoids a
  // forced style recalculation every frame.
  private colorCache = new WeakMap<Element, string>();
  // Text per top-level child: while streaming only the last section changes,
  // so only changed children are re-read instead of the whole textContent.
  private childTextCache = new WeakMap<Node, string>();

  /**
   * `baseline` is the text considered already on screen: whatever differs
   * from it fades in right away. `null` takes the current text as is.
   */
  constructor(
    private readonly root: HTMLElement,
    private duration: number,
    baseline: string | null,
  ) {
    this.observer = new MutationObserver((records) => this.sync(records));
    this.observer.observe(root, { childList: true, subtree: true, characterData: true });
    getPainter().register(this);
    if (baseline === null) {
      this.text = this.readText([]);
    } else {
      this.text = baseline;
      this.sync([]);
    }
  }

  /** The text as of the last observed change */
  getText() {
    return this.text;
  }

  setDuration(duration: number) {
    this.duration = duration;
  }

  /** After the stream ends nothing new fades in; fades in flight finish */
  setStreaming(streaming: boolean) {
    this.streaming = streaming;
  }

  isAnimating() {
    return this.segments.length > 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.observer.disconnect();
    this.segments = [];
    getPainter().unregister(this);
  }

  private readText(records: MutationRecord[]) {
    for (const record of records) {
      let node: Node | null = record.target;
      while (node && node.parentNode !== this.root) node = node.parentNode;
      if (node) this.childTextCache.delete(node);
    }
    let text = '';
    for (const child of this.root.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        text += (child as Text).data;
        continue;
      }
      let childText = this.childTextCache.get(child);
      if (childText === undefined) {
        childText = child.textContent ?? '';
        this.childTextCache.set(child, childText);
      }
      text += childText;
    }
    return text;
  }

  private applyRecords(records: MutationRecord[], now: number) {
    const next = this.readText(records);
    if (next === this.text) return false;
    this.segments = updateSegments(this.segments, this.text, next, now, this.streaming);
    this.text = next;
    return true;
  }

  private sync(records: MutationRecord[]) {
    if (this.disposed) return;
    if (this.applyRecords(records, performance.now())) getPainter().refresh();
  }

  /** Report the ranges still fading at `now` */
  collect(now: number, add: AddRange) {
    const pending = this.observer.takeRecords();
    if (pending.length > 0) this.applyRecords(pending, now);

    this.segments = this.segments.filter((segment) => now - segment.at < this.duration);
    if (this.segments.length === 0) return;

    const fading: (FadeSegment & { level: number })[] = [];
    for (const segment of this.segments) {
      const level = fadeLevel(now - segment.at, this.duration);
      if (level !== null && segment.end > segment.start) fading.push({ ...segment, level });
    }
    if (fading.length === 0) return;
    fading.sort((a, b) => a.start - b.start);

    // New text is at the end, so walk text nodes backwards from the last one
    // and stop at the earliest fading offset.
    const firstStart = fading[0].start;
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT);
    let last: Node = this.root;
    while (last.lastChild) last = last.lastChild;
    walker.currentNode = last;
    let node = last.nodeType === Node.TEXT_NODE ? last : walker.previousNode();
    let end = this.text.length;
    while (node && end > firstStart) {
      const length = (node as Text).data.length;
      const start = end - length;
      if (length > 0) this.addNodeRanges(node as Text, start, end, fading, add);
      end = start;
      node = walker.previousNode();
    }
  }

  private addNodeRanges(
    node: Text,
    nodeStart: number,
    nodeEnd: number,
    fading: (FadeSegment & { level: number })[],
    add: AddRange,
  ) {
    let color: string | undefined;
    for (const segment of fading) {
      const start = Math.max(segment.start, nodeStart);
      const end = Math.min(segment.end, nodeEnd);
      if (start >= end) continue;
      color ??= this.colorOf(node);
      const range = document.createRange();
      range.setStart(node, start - nodeStart);
      range.setEnd(node, end - nodeStart);
      add(range, segment.level, color);
    }
  }

  private colorOf(node: Text) {
    const element = node.parentElement ?? this.root;
    let color = this.colorCache.get(element);
    if (!color) {
      color = getComputedStyle(element).color;
      this.colorCache.set(element, color);
    }
    return color;
  }
}

/**
 * Start fading new text inside `root`, relative to `baseline` (see
 * `FadeController`). Returns `null` when the environment
 * cannot run it or the user prefers reduced motion; the caller then shows the
 * text without a fade.
 */
export const createFadeController = (
  root: HTMLElement,
  duration: number,
  baseline: string | null,
) => {
  if (!isHighlightFadeSupported() || prefersReducedMotion()) return null;
  try {
    return new FadeController(root, duration, baseline);
  } catch {
    return null;
  }
};

/** Test-only: forget cached detection and the broken flag */
export const resetHighlightFadeForTest = () => {
  supported = undefined;
  broken = false;
  painter = null;
};
