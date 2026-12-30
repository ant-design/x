import { render } from '@testing-library/react';
import React from 'react';
import { waitFakeTimer } from '../../../tests/utils';
import Bubble from '../Bubble';

// A lone surrogate half renders as a replacement character, so no typing frame may end between the two halves.
const hasLoneSurrogate = (text: string) =>
  /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);

describe('Bubble typing with surrogate pairs', () => {
  beforeAll(() => {
    jest.useFakeTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  it('does not split an emoji across typing steps', async () => {
    const onTyping = jest.fn();
    const text = 'ab😀cd😀ef';

    render(
      <Bubble
        content={text}
        typing={{ effect: 'typing', step: 3, interval: 100 }}
        onTyping={onTyping}
      />,
    );

    await waitFakeTimer(100, 10);

    const frames = onTyping.mock.calls.map(([rendered]) => rendered as string);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.filter(hasLoneSurrogate)).toEqual([]);
    expect(frames[frames.length - 1]).toBe(text);
  });

  it('keeps the common prefix off the middle of a surrogate pair when content is replaced', async () => {
    const typing = { effect: 'typing' as const, step: 2, interval: 100 };

    const { container, rerender } = render(<Bubble content="😀" typing={typing} />);
    await waitFakeTimer(100, 5);

    // 😀 and 😁 share the high surrogate; every rendered text node must hold whole pairs
    rerender(<Bubble content="😁" typing={typing} />);

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes: string[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode.textContent as string);

    expect(nodes.filter(hasLoneSurrogate)).toEqual([]);
  });
});
