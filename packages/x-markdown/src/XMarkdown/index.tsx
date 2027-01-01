import { clsx } from 'clsx';
import React, { useMemo, useRef } from 'react';
import { FastBlockEngine, Parser, Renderer } from './core';
import DebugPanel from './DebugPanel';
import { useStreamingCore, useTypewriter } from './hooks';
import { useHighlightFade, useHighlightFadeSupported } from './hooks/useHighlightFade';
import { XMarkdownProps } from './interface';
import Section from './Section';
import { resolveStreaming } from './utils/streaming';
import { resolveTailContent } from './utils/tail';
import './index.css';

const XMarkdown: React.FC<XMarkdownProps> = React.memo((props) => {
  const {
    streaming: streamingProp,
    config,
    components,
    componentsProps,
    paragraphTag,
    content,
    children,
    rootClassName,
    className,
    style,
    openLinksInNewTab,
    dompurifyConfig,
    protectCustomTagNewlines,
    disableCustomTagBlockMarkdown,
    escapeRawHtml,
    cjkFriendly = true,
    debug,
    disableDefaultStyles,
  } = props;
  // `streaming={true|false}` expands to a frozen preset object, so downstream
  // memos keyed on `streaming` stay stable across renders.
  const streaming = resolveStreaming(streamingProp);
  const tailContent = useMemo(() => resolveTailContent(streaming?.tail), [streaming?.tail]);
  const TailComponent = typeof streaming?.tail === 'object' ? streaming.tail.component : undefined;
  const shouldShowTail = !!streaming?.hasNextChunk && tailContent;

  // ============================ style ============================
  const disableStyleCls = useMemo(() => {
    if (disableDefaultStyles === true) {
      return 'x-md-disable-all';
    }
    if (Array.isArray(disableDefaultStyles)) {
      return disableDefaultStyles.map((tag) => `x-md-disable-${tag}`);
    }
    return undefined;
  }, [disableDefaultStyles]);

  const mergedCls = clsx('x-markdown', disableStyleCls, rootClassName, className);

  // ============================ Streaming ============================
  // The typewriter runs first so that what reaches the streaming cache is
  // always a prefix of the previous value.
  const rawContent = content || children || '';
  const pacedContent = useTypewriter(rawContent, streaming?.typewriter, !!streaming?.hasNextChunk);
  const { output } = useStreamingCore(pacedContent, { streaming, components });

  // Track active incremental streaming sessions so `keepSectionsOnEnd` (default
  // true) preserves mounted block subtrees across the `hasNextChunk: true -> false`
  // transition even when the document had no ATX headings.
  const incrementalSessionRef = useRef<{ active: boolean; lastInput: string }>({
    active: false,
    lastInput: '',
  });
  const incrementalOpt = streaming?.incremental;
  const keepSectionsOnEnd =
    typeof incrementalOpt === 'object' ? incrementalOpt.keepSectionsOnEnd !== false : true;
  const minSectionChars =
    typeof incrementalOpt === 'object' && typeof incrementalOpt.minSectionChars === 'number'
      ? incrementalOpt.minSectionChars
      : 0;
  const hasNextChunk = !!streaming?.hasNextChunk;

  let useIncrementalBlocks = false;
  if (typeof rawContent === 'string' && rawContent.length > 0 && incrementalOpt) {
    if (hasNextChunk) {
      incrementalSessionRef.current = {
        active: true,
        lastInput: typeof pacedContent === 'string' ? pacedContent : '',
      };
      useIncrementalBlocks = true;
    } else if (
      keepSectionsOnEnd &&
      incrementalSessionRef.current.active &&
      rawContent.startsWith(incrementalSessionRef.current.lastInput)
    ) {
      useIncrementalBlocks = true;
    } else {
      incrementalSessionRef.current = { active: false, lastInput: '' };
    }
  } else if (!rawContent) {
    incrementalSessionRef.current = { active: false, lastInput: '' };
  }

  // ============================ Merge components with xmd-tail ============================
  const mergedComponents = useMemo(() => {
    if (!shouldShowTail) {
      return components;
    }

    const TailElement = TailComponent ? (
      React.createElement(TailComponent, { content: tailContent })
    ) : (
      <span className="xmd-tail">{tailContent}</span>
    );

    return {
      ...components,
      'xmd-tail': () => TailElement,
    };
  }, [shouldShowTail, components, TailComponent, tailContent]);

  // ============================ Render ============================
  const parser = useMemo(
    () =>
      new Parser({
        markedConfig: config,
        paragraphTag,
        openLinksInNewTab,
        components: mergedComponents,
        protectCustomTagNewlines,
        disableCustomTagBlockMarkdown,
        escapeRawHtml,
        cjkFriendly,
      }),
    [
      config,
      paragraphTag,
      openLinksInNewTab,
      mergedComponents,
      protectCustomTagNewlines,
      disableCustomTagBlockMarkdown,
      escapeRawHtml,
      cjkFriendly,
    ],
  );

  // The renderer only reads enableAnimation, animationConfig and
  // animateInsideComponents from `streaming`, so depend on those rather than
  // on the object: an inline `streaming={{ hasNextChunk }}` literal (the
  // documented usage) must not
  // rebuild the renderer — and with it every memoised section — per render.
  const animationConfig = streaming?.animationConfig;
  // `engine: 'highlight'` fades text in on the root without touching the DOM;
  // where the API is missing (or broke at runtime) the DOM fade takes over.
  const highlightFadeSupported = useHighlightFadeSupported();
  const highlightFade =
    !!streaming?.enableAnimation &&
    animationConfig?.engine === 'highlight' &&
    highlightFadeSupported;
  const enableAnimation = streaming?.enableAnimation && !highlightFade;
  const animateInsideComponents = streaming?.animateInsideComponents;
  const rootRef = useRef<HTMLDivElement>(null);
  useHighlightFade(
    rootRef,
    !!output,
    highlightFade,
    !!streaming?.hasNextChunk,
    animationConfig?.fadeDuration ?? 200,
  );
  const renderer = useMemo(
    () =>
      new Renderer({
        components: mergedComponents,
        componentsProps,
        dompurifyConfig,
        streaming: { enableAnimation, animationConfig, animateInsideComponents },
      }),
    [
      mergedComponents,
      componentsProps,
      dompurifyConfig,
      enableAnimation,
      animationConfig,
      animateInsideComponents,
    ],
  );

  const engine = useMemo(() => new FastBlockEngine(parser, renderer), [parser, renderer]);

  const blocks = useMemo(() => {
    if (!output || !useIncrementalBlocks) {
      return null;
    }
    const split = engine.splitBlocks(output, minSectionChars);
    return split.length > 0 ? split : null;
  }, [output, useIncrementalBlocks, engine, minSectionChars]);

  const renderedContent = useMemo(() => {
    if (!output || blocks) {
      return null;
    }
    return engine.renderDocument(output, {
      injectTail: !!shouldShowTail,
      freezeCustomComponents: !streaming,
    });
  }, [output, blocks, engine, shouldShowTail, streaming]);

  if (!output) {
    return null;
  }

  const tailBlockIndex = blocks && shouldShowTail ? engine.resolveTailBlockIndex(blocks) : -1;

  // Blocks are rendered as siblings inside the same root element, so the
  // DOM is identical to the whole-document render; only the React tree differs.
  const sectionedContent = blocks
    ? blocks.map((block, index) => (
        <Section
          key={index}
          content={block}
          engine={engine}
          isComplete={index < blocks.length - 1}
          injectTail={index === tailBlockIndex}
        />
      ))
    : null;

  return (
    <>
      <div ref={rootRef} className={mergedCls} style={style}>
        {sectionedContent ?? renderedContent}
      </div>
      {debug ? <DebugPanel /> : null}
    </>
  );
});

if (process.env.NODE_ENV !== 'production') {
  XMarkdown.displayName = 'XMarkdown';
}

export default XMarkdown;
