import React, { useMemo, useRef, useEffect } from 'react';
import { AnimationConfig } from './interface';

export interface AnimationTextProps {
  text: string;
  animationConfig?: AnimationConfig;
}

const DEFAULT_DELIMITERS = ['。', '！', '？', '.', '!', '?', '\n'];
const DEFAULT_MAX_SENTENCE_CHARS = 120;

/**
 * Append `newText` sentence-wise: text that continues the current (unfinished)
 * sentence is merged into its chunk so it does not fade in separately, and a
 * new chunk starts after a delimiter or at the limit. Text already shown is
 * never moved to another chunk, so nothing that has faded in fades in again.
 */
const appendBySentence = (
  chunks: string[],
  newText: string,
  delimiters: string[],
  maxChars: number,
): string[] => {
  const next = chunks.slice();
  const last = next[next.length - 1];
  let sentence = '';
  let length = 0;

  // Only the last span can still grow. Keep its index so it won't fade in again.
  if (last) {
    const chars = Array.from(last);
    if (chars.length < maxChars && !delimiters.includes(chars[chars.length - 1])) {
      sentence = last;
      length = chars.length;
      next.pop();
    }
  }

  // Count code points so a boundary never splits a surrogate pair.
  for (const char of newText) {
    sentence += char;
    length += 1;
    if (delimiters.includes(char) || (maxChars > 0 && length >= maxChars)) {
      next.push(sentence);
      sentence = '';
      length = 0;
    }
  }
  if (sentence) next.push(sentence);
  return next;
};

const AnimationText = React.memo<AnimationTextProps>((props) => {
  const { text, animationConfig } = props;
  const {
    fadeDuration = 200,
    easing = 'ease-in-out',
    splitBy = 'chunk',
    delimiters = DEFAULT_DELIMITERS,
    maxSentenceChars = DEFAULT_MAX_SENTENCE_CHARS,
  } = animationConfig || {};
  const prevTextRef = useRef('');
  const chunksRef = useRef<string[]>([]);

  const prevText = prevTextRef.current;
  let chunks: string[];

  if (text === prevText) {
    chunks = chunksRef.current;
  } else {
    const isAppend = prevText && text.startsWith(prevText);
    const previous = isAppend ? chunksRef.current : [];
    const newText = isAppend ? text.slice(prevText.length) : text;
    chunks =
      splitBy === 'sentence' && newText
        ? appendBySentence(previous, newText, delimiters, maxSentenceChars)
        : [...previous, newText];
  }

  useEffect(() => {
    prevTextRef.current = text;
    chunksRef.current = chunks;
  }, [text, chunks]);

  const animationStyle = useMemo(
    () => ({
      animation: `x-markdown-fade-in ${fadeDuration}ms ${easing} forwards`,
      color: 'inherit',
    }),
    [fadeDuration, easing],
  );

  return (
    <>
      {chunks.map((text, index) => (
        <span style={animationStyle} key={`animation-text-${index}`}>
          {text}
        </span>
      ))}
    </>
  );
});

export default AnimationText;
