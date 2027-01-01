import React, { useMemo } from 'react';
import type { FastBlockEngine } from './core';

export interface SectionProps {
  /** Markdown source of this block/section */
  content: string;
  engine: FastBlockEngine;
  /** Whether this block is already followed by another block (immutable) */
  isComplete: boolean;
  /** Whether the streaming tail is appended to this block */
  injectTail: boolean;
}

/**
 * One top-level block of an incrementally rendered document. Memoised on its
 * source string: while streaming, every completed block keeps the same string
 * from chunk to chunk, so React skips this component entirely for them and
 * parsing, sanitization and reconciliation run only for the active tail block.
 *
 * Renders a fragment so the DOM is identical to rendering the whole document.
 */
const Section = React.memo<SectionProps>(({ content, engine, isComplete, injectTail }) => {
  const node = useMemo(
    () => engine.renderSingleBlock(content, injectTail, isComplete, true),
    [content, engine, injectTail, isComplete],
  );
  return <>{node}</>;
});

if (process.env.NODE_ENV !== 'production') {
  Section.displayName = 'XMarkdownSection';
}

export default Section;
