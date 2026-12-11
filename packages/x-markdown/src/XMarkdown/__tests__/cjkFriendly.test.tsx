import { act, render } from '@testing-library/react';
import React from 'react';
import Parser from '../core/Parser';
import XMarkdown from '../index';

const inline = (md: string, options?: ConstructorParameters<typeof Parser>[0]) =>
  new Parser(options).parse(md).trim();

describe('cjkFriendly', () => {
  // Under plain CommonMark the closing `**` here is preceded by punctuation and
  // followed by a CJK character, so it cannot close.
  const fixed: [string, string][] = [
    ['这是**加粗：**后文', '<p>这是<strong>加粗：</strong>后文</p>'],
    ['**“引号”**后文', '<p><strong>“引号”</strong>后文</p>'],
    ['前文**（括号）**后文', '<p>前文<strong>（括号）</strong>后文</p>'],
    ['日本語の**「強調」**です', '<p>日本語の<strong>「強調」</strong>です</p>'],
    ['한국어**“강조”**입니다', '<p>한국어<strong>“강조”</strong>입니다</p>'],
    ['中文*斜体，*后文', '<p>中文<em>斜体，</em>后文</p>'],
    ['~~删除。~~后文', '<p><del>删除。</del>后文</p>'],
    [
      '**重点：**请注意**另一处。**结束',
      '<p><strong>重点：</strong>请注意<strong>另一处。</strong>结束</p>',
    ],
  ];

  it.each(fixed)('closes emphasis next to CJK text: %s', (md, html) => {
    expect(inline(md)).toBe(html);
  });

  it('keeps links intact inside CJK-adjacent strong', () => {
    expect(inline('参见**[文档](https://a.com/x_y*z*)**获取')).toBe(
      '<p>参见<strong><a href="https://a.com/x_y*z*">文档</a></strong>获取</p>',
    );
    const autolink = '看 https://a.com/x**重点**后文';
    expect(inline(autolink)).toBe(inline(autolink, { cjkFriendly: false }));
  });

  it('parses content that does not hinge on CJK flanking exactly as before', () => {
    const cases = [
      '**foo.**bar',
      'foo**(bar)**baz',
      'a**b**c',
      '*a*b',
      'snake**_case_**x',
      '计算 3*4*5等于60',
      '文件__init__.py里',
      '变量 snake_case_name 中',
      '中文_斜体_中文',
      '**加粗**和**加粗**',
      '**注意**：内容',
      '价格是 2**3** 次方',
      '~~del~~ and ~one~',
      // The extension's own del tokenizer disagrees with GFM here; ASCII must not reach it.
      '~.~*',
      '~~.~~*',
      ' ~_*~a(,, ',
      ',],`~_~b',
      // Non-ASCII but not CJK.
      '~*~é',
      'é~*~',
      '**x:**é',
      'café**(x)**',
    ];
    for (const md of cases) {
      expect(inline(md)).toBe(inline(md, { cjkFriendly: false }));
    }
  });

  it('leaves random input without CJK untouched', () => {
    const alphabet = ['*', '~', '_', 'a', 'b', '.', ',', ' ', '(', ')', '!', '`', '[', ']', 'é', '😀'];
    let seed = 2102;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 3000; i += 1) {
      let md = '';
      const length = 2 + Math.floor(random() * 9);
      for (let j = 0; j < length; j += 1) md += alphabet[Math.floor(random() * alphabet.length)];
      expect(inline(md)).toBe(inline(md, { cjkFriendly: false }));
    }
  });

  it('handles astral Han and variation selectors next to delimiters', () => {
    expect(inline('**(code)**\u{30000}')).toBe('<p><strong>(code)</strong>\u{30000}</p>');
    expect(inline('\u{20000}**(code)**')).toBe('<p>\u{20000}<strong>(code)</strong></p>');
    expect(inline('漢︀**(code)**')).toBe('<p>漢︀<strong>(code)</strong></p>');
    expect(inline('漢\u{E0100}**(code)**')).toBe('<p>漢\u{E0100}<strong>(code)</strong></p>');
    expect(inline('**x:**\u{30000}')).toBe('<p><strong>x:</strong>\u{30000}</p>');
    // An emoji is a surrogate pair too, but not CJK.
    expect(inline('😀**(code)**')).toBe(inline('😀**(code)**', { cjkFriendly: false }));
  });

  it('never parses a subtree twice on deeply nested emphasis', () => {
    for (const [left, right] of [
      ['a ', ' a'],
      ['中', '中'],
    ]) {
      let md = 'z';
      for (let i = 0; i < 20; i += 1) {
        const delimiter = i % 2 ? '*' : '**';
        md = `${delimiter}${left}${md}${right}${delimiter}`;
      }
      const start = Date.now();
      inline(md);
      expect(Date.now() - start).toBeLessThan(1000);
    }
  });

  it('keeps pedantic mode as before', () => {
    const markedConfig = { pedantic: true };
    expect(inline('**foo:**bar', { markedConfig })).toBe(
      inline('**foo:**bar', { markedConfig, cjkFriendly: false }),
    );
  });

  it("can be turned off to restore marked's default emphasis rules", () => {
    expect(inline('这是**加粗：**后文', { cjkFriendly: false })).toBe('<p>这是**加粗：**后文</p>');
    const { container } = render(<XMarkdown content="这是**加粗：**后文" cjkFriendly={false} />);
    expect(container.querySelector('strong')).toBeNull();
  });

  it('lets user config tokenizers take precedence', () => {
    const html = inline('这是**加粗：**后文', {
      markedConfig: {
        tokenizer: {
          // `false` would defer to the previous tokenizer; `undefined` means "no token".
          emStrong() {
            return undefined;
          },
        },
      },
    });
    expect(html).toBe('<p>这是**加粗：**后文</p>');
  });

  it('falls back to the marked tokenizer when the extension throws', () => {
    jest.isolateModules(() => {
      jest.doMock('marked-cjk-friendly', () => ({
        __esModule: true,
        default: () => ({
          tokenizer: {
            emStrong() {
              throw new Error('incompatible marked');
            },
          },
        }),
      }));
      const { default: IsolatedParser } = require('../core/Parser');
      expect(new IsolatedParser().parse('**bold** text').trim()).toBe(
        '<p><strong>bold</strong> text</p>',
      );
    });
    jest.dontMock('marked-cjk-friendly');
  });

  it('skips the extension when its factory throws', () => {
    jest.isolateModules(() => {
      jest.doMock('marked-cjk-friendly', () => ({
        __esModule: true,
        default: () => {
          throw new Error('unsupported regex');
        },
      }));
      const { default: IsolatedParser } = require('../core/Parser');
      expect(new IsolatedParser().parse('这是**加粗：**后文').trim()).toBe(
        '<p>这是**加粗：**后文</p>',
      );
      expect(new IsolatedParser().parse('**bold** text').trim()).toBe(
        '<p><strong>bold</strong> text</p>',
      );
    });
    jest.dontMock('marked-cjk-friendly');
  });

  describe('streaming', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const doc =
      '**重点：**请注意这里，**另一处。**结束。\n\n' +
      '1. **步骤一：**执行命令\n2. **步骤二（可选）**跳过\n\n' +
      '| 名称 | 说明 |\n|---|---|\n| **粗：**体 | ~~删除。~~后文 |\n';
    const count = (el: HTMLElement) => el.querySelectorAll('strong,em,del').length;

    it.each([
      ['placeholder', { hasNextChunk: true }],
      ['complete', { hasNextChunk: true, incompleteMarkdown: 'complete' as const }],
    ])('never drops finished emphasis while streaming (%s)', (_, streaming) => {
      const { container, rerender } = render(<XMarkdown content="" streaming={streaming} />);
      let prev = 0;
      for (let i = 1; i <= doc.length; i += 1) {
        act(() => {
          rerender(<XMarkdown content={doc.slice(0, i)} streaming={streaming} />);
        });
        const n = count(container);
        expect(n).toBeGreaterThanOrEqual(prev);
        prev = n;
      }
      act(() => {
        rerender(<XMarkdown content={doc} streaming={{ ...streaming, hasNextChunk: false }} />);
      });
      const oneShot = render(<XMarkdown content={doc} />).container;
      expect(count(container)).toBe(6);
      expect(container.innerHTML).toBe(oneShot.innerHTML);
    });
  });
});
