/**
 * @jest-environment node
 */
import DOMPurify from 'dompurify';
import React from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import Latex from '../../plugins/Latex';
import { sanitizeHtmlToDomForSSR } from '../core/ssrSanitize';
import { sanitizeHtmlToDomForSSR as sanitizeBrowserStub } from '../core/ssrSanitize.browser';
import XMarkdown from '../index';
import type { ComponentProps } from '../interface';

describe('XMarkdown in pure Node SSR (@jest-environment node)', () => {
  it('runs without window/document and DOMPurify.sanitize is absent', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof DOMPurify.sanitize).toBe('undefined');
  });

  it('renders standard Markdown and GFM syntax on the server', () => {
    const md = [
      '# Title',
      '',
      'Hello **world**, *italic*, ~~strike~~, **重点：**中文强调与 `inline` 代码。',
      '',
      '- [x] done',
      '- [ ] todo',
      '',
      '| col1 | col2 |',
      '| ---- | ---- |',
      '| a    | b    |',
      '',
      '[Ant Design X](https://x.ant.design)',
    ].join('\n');

    const html = renderToStaticMarkup(<XMarkdown content={md} openLinksInNewTab />);
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<strong>world</strong>');
    expect(html).toContain('<strong>重点：</strong>');
    expect(html).toContain('<del>strike</del>');
    expect(html).toContain('<table>');
    expect(html).toContain('target="_blank"');
  });

  it('renders custom components, code blocks, Latex, and streaming presets without touching DOM globals', () => {
    const CustomCard: React.FC<ComponentProps> = ({ children, streamStatus, ...rest }) => (
      <section data-status={streamStatus} data-id={(rest as Record<string, string>)['data-id']}>
        {children}
      </section>
    );
    const CustomCode: React.FC<ComponentProps> = ({ block, lang, streamStatus, children }) => {
      if (!block) return <code>{children}</code>;
      return (
        <pre data-lang={lang} data-status={streamStatus}>
          {children}
        </pre>
      );
    };

    const md = [
      '# Section 1',
      '',
      'Formula: $c = \\sqrt{a^2 + b^2}$',
      '',
      '<custom-card data-id="42">card body</custom-card>',
      '',
      '# Section 2',
      '',
      '```ts',
      'const x: number = 1;',
      '```',
    ].join('\n');

    const html = renderToString(
      <XMarkdown
        content={md}
        paragraphTag="div"
        config={{ extensions: Latex() }}
        components={{ 'custom-card': CustomCard, code: CustomCode }}
        streaming={{
          hasNextChunk: true,
          incremental: true,
          typewriter: true,
          enableAnimation: true,
          animationConfig: { engine: 'highlight' },
          tail: true,
        }}
        debug
      />,
    );

    expect(html).toContain('katex');
    expect(html).toContain('<svg');
    expect(html).toContain('viewBox=');
    expect(html).toContain('data-id="42"');
    expect(html).toContain('data-lang="ts"');
    expect(html).toContain('const x: number = 1;');
  });

  it('filters disallowed elements, event attributes, non-allowlisted URI schemes, and handles deep nesting without stack overflow in Node SSR', () => {
    const input = [
      '<style>.pre-body-dropped { opacity: 0; }</style>',
      'Safe text',
      '<iframe src="https://example.com/frame"></iframe>',
      '<img src="https://example.com/a.png" onload="noop" />',
      '<img src="data:image/png;base64,AAAA" />',
      '<img src="data:image/avif;base64,BBBB" />',
      '<a href="data:text/plain,blocked">data-link</a>',
      '<video poster="data:image/png;base64,AAAA" src="data:video/mp4;base64,CCCC"></video>',
      '<a href="customscheme:blocked">link1</a>',
      '<a href="https://x.ant.design">link2</a>',
      '<svg><title>Accessible SVG</title><foreignObject><div>dropped</div></foreignObject><path d="M0 0" /></svg>',
      '<span style="background: url(blob:https://example.com/1); color: red">styled1</span>',
      '<span style="background-image: url(https://example.com/bg.png); grid-template-columns: minmax(10px, 1fr); scroll-behavior: smooth">styled2</span>',
    ].join('\n');

    const html = renderToStaticMarkup(<XMarkdown content={input} />);
    expect(html).toContain('Safe text');
    expect(html).not.toContain('pre-body-dropped');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('onload');
    expect(html).toContain('data:image/png;base64,AAAA');
    expect(html).toContain('data:image/avif;base64,BBBB');
    expect(html).not.toContain('data:text/plain');
    expect(html).not.toContain('poster=');
    expect(html).toContain('data:video/mp4;base64,CCCC');
    expect(html).not.toContain('customscheme:');
    expect(html).toContain('href="https://x.ant.design"');
    expect(html).toContain('<title>Accessible SVG</title>');
    expect(html).not.toContain('foreignObject');
    expect(html).not.toContain('dropped');
    expect(html).toContain('blob:https://example.com/1');
    expect(html).toContain('https://example.com/bg.png');
    expect(html).toContain('minmax(10px, 1fr)');
    expect(html).toContain('scroll-behavior:smooth');

    // Deeply nested HTML (4096 <div>s, 5000 unknown <foo>s, 12000 <html>s) must not cause Maximum call stack size exceeded
    const deepHtml = `${'<div>'.repeat(4096)}deep-safe-leaf<foo>unwrapped-leaf</foo><textarea>deep &amp; text</textarea>${'</div>'.repeat(4096)}`;
    const deepOut = renderToStaticMarkup(<XMarkdown content={deepHtml} />);
    expect(deepOut).toContain('deep-safe-leaf');
    expect(deepOut).toContain('unwrapped-leaf');
    expect(deepOut).toContain('deep &amp; text');

    const deepUnknown = `${'<foo>'.repeat(5000)}unknown-safe-leaf${'</foo>'.repeat(5000)}`;
    expect(renderToStaticMarkup(<XMarkdown content={deepUnknown} />)).toContain(
      'unknown-safe-leaf',
    );

    const deepHtmlTag = `${'<html>'.repeat(6000)}<head><title>t</title><p>head-body-leaf</p></head><body>body-leaf</body>${'</html>'.repeat(6000)}`;
    const deepHtmlOut = renderToStaticMarkup(<XMarkdown content={deepHtmlTag} />);
    expect(deepHtmlOut).toContain('head-body-leaf');
    expect(deepHtmlOut).toContain('body-leaf');
  });

  it('covers browser stub, SVG/HTML style raw markup filtering, textarea entities, MathML integration points, custom elements, and advanced DOMPurify options', () => {
    expect(sanitizeBrowserStub('<p>stub</p>', {})).toEqual([]);
    expect(sanitizeHtmlToDomForSSR('', {})).toEqual([]);

    // SVG and HTML <style> containing raw markup are dropped (even with SAFE_FOR_XML: false for SVG)
    const svgStyleRaw = renderToStaticMarkup(
      <XMarkdown
        content='<svg><style><img src="x" onload="noop"></style><path d="M0 0"/></svg>'
        dompurifyConfig={{ SAFE_FOR_XML: false }}
      />,
    );
    expect(svgStyleRaw).not.toContain('<style');
    expect(svgStyleRaw).not.toContain('<img');
    expect(svgStyleRaw).toContain('<path');

    const htmlStyleRaw = renderToStaticMarkup(
      <XMarkdown content='<div><style><img src="x"></style>safe-after-style</div>' />,
    );
    expect(htmlStyleRaw).not.toContain('<style');
    expect(htmlStyleRaw).toContain('safe-after-style');

    // <textarea> decodes entities once (both default and SAFE_FOR_TEMPLATES)
    const textareaOut = renderToStaticMarkup(
      <XMarkdown content="<div><textarea>draft &amp; &lt;b&gt;</textarea></div>" />,
    );
    expect(textareaOut).toContain('<textarea>draft &amp; &lt;b&gt;</textarea>');

    const textareaTplOut = renderToStaticMarkup(
      <XMarkdown
        content="<div><textarea>{{secret}}</textarea><textarea>draft &amp; &lt;b&gt;</textarea></div>"
        dompurifyConfig={{ SAFE_FOR_TEMPLATES: true }}
      />,
    );
    expect(textareaTplOut).toContain('<textarea>draft &amp; &lt;b&gt;</textarea>');
    expect(textareaTplOut).not.toContain('{{secret}}');

    // MathML text integration points vs annotation-xml, custom integration points, and USE_PROFILES
    const mathOut = renderToStaticMarkup(
      <XMarkdown content='<math><mtext><mi>dropped</mi><mglyph alt="g"/></mtext><annotation-xml><mrow><mi>kept</mi></mrow><svg><path d="M1 1"/></svg></annotation-xml></math>' />,
    );
    expect(mathOut).not.toContain('dropped');
    expect(mathOut).toContain('<mglyph');

    const mathIntegrationOut = renderToStaticMarkup(
      <XMarkdown
        content='<math><mtext><p data-extra="1">html-in-math</p><svg><path d="M1 1"/></svg></mtext></math><svg><foreignObject><math><mi>m</mi></math><p>html-in-svg</p></foreignObject></svg>'
        dompurifyConfig={{
          ADD_TAGS: ['foreignobject'],
          ADD_ATTR: ['data-extra'],
          HTML_INTEGRATION_POINTS: { foreignobject: true },
          MATHML_TEXT_INTEGRATION_POINTS: { mtext: true },
        }}
      />,
    );
    expect(mathIntegrationOut).toContain('html-in-math');
    expect(mathIntegrationOut).toContain('html-in-svg');
    expect(mathIntegrationOut).toContain('<mi>m</mi>');

    // Direct sanitizeHtmlToDomForSSR coverage for function ADD_TAGS/ADD_ATTR, non-HTML root NAMESPACE,
    // allowText=false (KEEP_CONTENT: false + ALLOWED_TAGS without #text), SAFE_FOR_TEMPLATES <style>, and deep textarea/style
    const fnDirectNodes = sanitizeHtmlToDomForSSR('<x-fn extra="1">ok</x-fn>', {
      ADD_TAGS: (tag: string) => tag === 'x-fn',
      ADD_ATTR: (attr: string) => attr === 'extra',
    } as never);
    expect(fnDirectNodes).toHaveLength(1);

    const svgRootNodes = sanitizeHtmlToDomForSSR('<circle r="2"/>', {
      NAMESPACE: 'http://www.w3.org/2000/svg',
    });
    expect(svgRootNodes).toHaveLength(1);

    const noTextNodes = sanitizeHtmlToDomForSSR(
      `<p>drop-text</p>${'<div>'.repeat(270)}deep-no-text${'</div>'.repeat(270)}`,
      { ALLOWED_TAGS: ['p', 'div'], KEEP_CONTENT: false },
    );
    expect(noTextNodes.length).toBeGreaterThan(0);

    const tplStyleNodes = sanitizeHtmlToDomForSSR(
      '<style>.a{color:red}</style><p>{<!--c-->{secret}<!--c-->}</p>',
      { ADD_TAGS: ['style'], FORBID_CONTENTS: ['script'], SAFE_FOR_TEMPLATES: true },
    );
    expect(tplStyleNodes.length).toBeGreaterThan(0);

    const deepTaStyle = renderToStaticMarkup(
      <XMarkdown
        content={`${'<div>'.repeat(270)}<textarea>deep &amp; ta</textarea><style><img src="x"></style>${'</div>'.repeat(270)}`}
      />,
    );
    expect(deepTaStyle).toContain('deep &amp; ta');
    expect(deepTaStyle).not.toContain('<img');

    // USE_PROFILES: svg, svgFilters, mathMl
    const profilesOut = renderToStaticMarkup(
      <XMarkdown
        content='<svg><filter id="f"><feGaussianBlur stdDeviation="1"/></filter><circle r="3"/></svg><math><mi>x</mi></math>'
        dompurifyConfig={{ USE_PROFILES: { svg: true, svgFilters: true, mathMl: true } }}
      />,
    );
    expect(profilesOut).toContain('<feGaussianBlur');
    expect(profilesOut).toContain('<mi>x</mi>');

    // CUSTOM_ELEMENT_HANDLING (RegExp and function), ADD_URI_SAFE_ATTR, ADD_DATA_URI_TAGS, srcset, WHOLE_DOCUMENT, FORCE_BODY, ALLOW_SELF_CLOSE_IN_ATTR, SAFE_FOR_XML, animate attributeName="href"
    const customElemRegExp = renderToStaticMarkup(
      <XMarkdown
        content='<x-widget custom-prop="customscheme:ok" bad-prop="1">w</x-widget><button is="x-widget">btn</button>'
        dompurifyConfig={{
          CUSTOM_ELEMENT_HANDLING: {
            tagNameCheck: /^x-/,
            attributeNameCheck: /^custom-/,
            allowCustomizedBuiltInElements: true,
          },
          ADD_URI_SAFE_ATTR: ['custom-prop'],
        }}
      />,
    );
    expect(customElemRegExp).toContain('<x-widget custom-prop="customscheme:ok">w</x-widget>');
    expect(customElemRegExp).toContain('is="x-widget"');

    const customElemFn = renderToStaticMarkup(
      <XMarkdown
        content='<y-card card-src="data:image/png;base64,AAAA" self-close="a/>b" xml-comment="a-->b">c</y-card><svg><set attributeName="href" to="x"/></svg><img srcset="https://a.com/1.png 1x, https://a.com/2.png 2x" /><img srcset="https://a.com/1.png 1x, customscheme:bad 2x" />'
        dompurifyConfig={{
          CUSTOM_ELEMENT_HANDLING: {
            tagNameCheck: (t) => t === 'y-card',
            attributeNameCheck: (a) => a === 'src' || a === 'self-close' || a === 'xml-comment',
          },
          ADD_TAGS: ['set'],
          ADD_ATTR: ['src'],
          ADD_DATA_URI_TAGS: ['y-card'],
          ALLOW_SELF_CLOSE_IN_ATTR: false,
          FORCE_BODY: true,
          WHOLE_DOCUMENT: true,
        }}
      />,
    );
    expect(customElemFn).toContain('<y-card');
    expect(customElemFn).not.toContain('self-close');
    expect(customElemFn).not.toContain('xml-comment');
    expect(customElemFn).not.toContain('attributeName');
    expect(customElemFn).toContain('https://a.com/2.png 2x');
    expect(customElemFn).not.toContain('customscheme:bad');

    // Table with mixed col, caption, tr, and whitespace text nodes
    const tableOut = renderToStaticMarkup(
      <XMarkdown content="<table><col /> <col /><caption>cap</caption><tr><td>1</td></tr> <tr><td>2</td></tr></table>" />,
    );
    expect(tableOut).toContain('<colgroup>');
    expect(tableOut).toContain('<caption>cap</caption>');
    expect(tableOut).toContain('<tbody>');
  });
});
