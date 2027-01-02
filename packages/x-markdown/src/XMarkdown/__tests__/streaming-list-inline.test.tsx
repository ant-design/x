import { render } from '@testing-library/react';
import React from 'react';
import { useStreaming } from '../hooks';
import type { XMarkdownProps } from '../interface';

// Regression for #1988: an inline construct (link / image / inline code) that
// starts immediately after a list marker used to be committed as raw markdown,
// because the list recognizer only handed over to inline code (backticks).
// GFM task markers ([ ]/[x]/[X]) must still render as list text, not links.

const TestComponent = ({
  input,
  config,
}: {
  input: string;
  config?: { streaming: XMarkdownProps['streaming']; components?: XMarkdownProps['components'] };
}) => <div>{useStreaming(input, config)}</div>;

const withPlaceholders = {
  streaming: { hasNextChunk: true as const },
  components: {
    'incomplete-link': () => null,
    'incomplete-image': () => null,
    'incomplete-inline-code': () => null,
  },
};

const raw = (s: string) => encodeURIComponent(s);

const expectOutput = (input: string, output: string) => {
  const { container } = render(<TestComponent input={input} config={withPlaceholders} />);
  expect(container.textContent).toBe(output);
};

describe('#1988 inline construct right after a list marker', () => {
  it('renders a link placeholder for a list item (the reported bug)', () => {
    expectOutput('- [text](htt', `- <incomplete-link data-raw="${raw('[text](htt')}" />`);
  });

  it('renders an image placeholder for a list item (no orphaned "!")', () => {
    expectOutput('- ![alt](htt', `- <incomplete-image data-raw="${raw('![alt](htt')}" />`);
  });

  it('still hands over to inline code (existing behavior)', () => {
    expectOutput('- `code', `- <incomplete-inline-code data-raw="${raw('`code')}" />`);
  });

  describe('GFM task lists must NOT become link placeholders', () => {
    // A settled task marker is "[ ]/[x]/[X]" followed by whitespace, so these
    // commit as plain list text rather than handing over as a link.
    it('empty task marker with text', () => expectOutput('- [ ] buy milk', '- [ ] buy milk'));
    it('checked task marker with text', () => expectOutput('- [x] done', '- [x] done'));
    it('uppercase checked marker with text', () => expectOutput('- [X] done', '- [X] done'));
    it('task marker followed by a trailing space', () => expectOutput('- [ ] ', '- [ ] '));

    // A bare marker ("- [x]" with nothing after the "]") is ambiguous mid-stream:
    // it may still become a task item ("- [x] text") or a link ("- [x](url)"), so
    // it is held pending until the next char decides. This blank is transient and
    // resolves once streaming completes (hasNextChunk is false -> raw input).
    it('bare marker is held pending mid-stream', () => expectOutput('- [x]', ''));
    it('bare marker renders once streaming completes', () => {
      const done = {
        streaming: { hasNextChunk: false as const },
        components: withPlaceholders.components,
      };
      const { container } = render(<TestComponent input="- [x]" config={done} />);
      expect(container.textContent).toBe('- [x]');
    });
  });

  describe('#1988 single-char-label links after a marker (CodeRabbit)', () => {
    // "[x](url)" is a link whose label happens to be "x" — it must NOT be swallowed
    // by the task-marker rule. Verified for lower/upper/space labels.
    it('checked-looking label is a link', () =>
      expectOutput('- [x](htt', `- <incomplete-link data-raw="${raw('[x](htt')}" />`));
    it('uppercase-looking label is a link', () =>
      expectOutput('- [X](htt', `- <incomplete-link data-raw="${raw('[X](htt')}" />`));
    it('space-looking label is a link', () =>
      expectOutput('- [ ](htt', `- <incomplete-link data-raw="${raw('[ ](htt')}" />`));
  });

  describe('no regression', () => {
    it('plain list item', () => expectOutput('- plain text', '- plain text'));
    it('bare link (no list) still works', () =>
      expectOutput('[text](htt', `<incomplete-link data-raw="${raw('[text](htt')}" />`));
  });
});

describe('brackets that are not a link must not hide the text after them', () => {
  it.each([
    'See [1] for details',
    'arr[0] = 5; arr[1] = 6',
    '- [1] First source',
    '- [Note] text',
    'wow![1] more',
  ])('%s', (input) => expectOutput(input, input));

  it.each(['[1]', '[[PDF] Title', '[a [b', '[a\\]b', '[[1]](htt', '[1][2](htt'])(
    '%s may still be a link',
    (link) => expectOutput(link, `<incomplete-link data-raw="${raw(link)}" />`),
  );

  it.each(['[a `x]y', '[a `x]y` b', '[a `x]y` b](htt', '- [a `x]y` b](htt'])(
    '%s has a bracket inside code',
    (input) => {
      const link = input.replace('- ', '');
      const list = input === link ? '' : '- ';
      expectOutput(input, `${list}<incomplete-link data-raw="${raw(link)}" />`);
    },
  );

  it.each(['[a `x]y` b](https://x.y)', '![a `x]y` b](https://x.y/z.png)', '[a ` b](https://x.y)'])(
    '%s is shown once complete',
    (input) => expectOutput(input, input),
  );

  it.each(['[[[a] b] ', '[[[a] b] c](htt', '- [[[a] b] c](htt'])(
    '%s has brackets nested more than once',
    (input) => {
      const link = input.replace('- ', '');
      const list = input === link ? '' : '- ';
      expectOutput(input, `${list}<incomplete-link data-raw="${raw(link)}" />`);
    },
  );

  it('keeps an image whose text has nested brackets pending', () =>
    expectOutput('![[[a] b] c](htt', `<incomplete-image data-raw="${raw('![[[a] b] c](htt')}" />`));

  it.each([
    ['[1]**重点**后', '[1]**重点**后'],
    ['[1]**bo', '[1]'],
    ['[1]`code', `[1]<incomplete-inline-code data-raw="${raw('`code')}" />`],
    ['[1]<div class="a', '[1]'],
    ['- [1]**bo', '- [1]'],
    ['![1]**bo', '![1]'],
    ['[1]!`code` more', '[1]!`code` more'],
    ['- [1]!**bo', '- [1]!'],
    ['x!<div class="a', 'x!'],
    ['x!| the rest', 'x!| the rest'],
    ['x!![c](htt', `x!<incomplete-image data-raw="${raw('![c](htt')}" />`],
    ['[1]![c](htt', `[1]<incomplete-image data-raw="${raw('![c](htt')}" />`],
  ])('%s keeps the marker after the bracket for its own token', (input, output) =>
    expectOutput(input, output),
  );

  it.each(['[', '![', '- ['])('%s holds back a text of up to 1000 characters', (start) => {
    const link = `${start}${'a'.repeat(1000)}](htt`;
    const tag = start === '![' ? 'image' : 'link';
    const list = start === '- [' ? '- ' : '';
    expectOutput(link, `${list}<incomplete-${tag} data-raw="${raw(link.slice(list.length))}" />`);
  });

  it.each(['[a `code\n\nNext paragraph', '![a `x\n\ny'])(
    '%j is not held back after a line break',
    (input) => expectOutput(input, input),
  );

  it('releases the text once an inner link is complete', () =>
    expectOutput('[see [docs](https://x.y) and', '[see [docs](https://x.y) and'));
});
