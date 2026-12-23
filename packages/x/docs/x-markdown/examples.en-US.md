---
title: Code Examples
order: 2
tag: 2.0.0
category: Components
componentName: XMarkdown
packageName: x-markdown
---

## When to Use

Use this page to get a minimal setup for rendering LLM Markdown output.

## Code Examples

<!-- prettier-ignore -->
<code src="./demo/codeDemo/basic.tsx" title="Basic Rendering" description="Smallest working setup"></code>
<code src="./demo/streaming/combined.tsx" title="Streaming Rendering" description="Syntax completion and caching, animation, and tail suffix"></code>
<code src="./demo/components/codeHighlighter.tsx" title="Component Extension" description="Map code block to CodeHighlighter"></code>
<code src="./demo/codeDemo/supersets.tsx" title="Plugin Extension" description="Extend Markdown syntax"></code>
<code src="./demo/codeDemo/escape-raw-html.tsx" title="Security & Links" description="Escape raw HTML and open links in new tab; see Streaming format demo for dompurifyConfig"></code>
<code src="./demo/codeDemo/cjk-friendly.tsx" title="CJK Emphasis" description="Bold, italic and strikethrough work right next to CJK text, e.g. `**重点：**请注意`"></code>

## API

| Property | Description | Type | Default |
| --- | --- | --- | --- |
| content | Markdown content to render | `string` | - |
| children | Markdown content (use either `content` or `children`) | `string` | - |
| components | Map HTML nodes to custom React components | `Record<string, React.ComponentType<ComponentProps> \| keyof JSX.IntrinsicElements>` | - |
| componentsProps | Extra props passed to custom components in `components` by tag name, keeping component references stable and avoiding remounts caused by inline functions | `Record<string, Record<string, unknown>>` | - |
| streaming | Streaming behavior config | `StreamingOption` | - |
| config | Marked parse config, applied last and may override built-in renderers | [`MarkedExtension`](https://marked.js.org/using_advanced#options) | `{ gfm: true }` |
| rootClassName | Extra CSS class for the root element | `string` | - |
| className | Extra CSS class for the root container | `string` | - |
| paragraphTag | HTML tag for paragraphs (avoids validation issues when custom components contain block elements) | `keyof JSX.IntrinsicElements` | `'p'` |
| style | Inline styles for the root container | `CSSProperties` | - |
| prefixCls | CSS class name prefix for component nodes | `string` | - |
| openLinksInNewTab | Add `target="_blank"` to all links so they open in a new tab | `boolean` | `false` |
| dompurifyConfig | DOMPurify config for HTML sanitization and XSS protection | [`DOMPurify.Config`](https://github.com/cure53/DOMPurify#can-i-configure-dompurify) | - |
| protectCustomTagNewlines | Whether to protect blank-line paragraph breaks inside custom tags so paragraph splitting does not break the tag structure | `boolean` | `false` |
| disableCustomTagBlockMarkdown | Whether to disable block Markdown parsing inside custom tags so lists, headings, blockquotes, and other block Markdown are not parsed; inline Markdown still works | `boolean` | `false` |
| escapeRawHtml | Escape raw HTML in Markdown as plain text (do not parse as real HTML), to prevent XSS while keeping content visible | `boolean` | `false` |
| cjkFriendly | Whether bold, italic and strikethrough work next to CJK text. Under CommonMark, `**重点：**请注意` (punctuation before the closing `**`, CJK right after it) is not bold; when enabled, CJK characters count as punctuation for that check. ASCII-only content is parsed exactly as before | `boolean` | `true` |
| disableDefaultStyles | Disable built-in default styles for tags. Pass `true` to disable all, or an array to disable specific tags (e.g. `['ul', 'ol', 'li']`), useful to prevent default styles from polluting elements inside custom components | `boolean \| Array<'p' \| 'ul' \| 'ol' \| 'li' \| 'pre' \| 'code' \| 'table' \| 'th' \| 'td' \| 'img' \| 'hr'>` | `false` |
| debug | Enable debug mode (performance overlay) | `boolean` | `false` |

### StreamingOption

| Field | Description | Type | Default |
| --- | --- | --- | --- |
| hasNextChunk | Whether more chunks are expected. Set `false` to flush cache and finish rendering | `boolean` | `false` |
| enableAnimation | Whether to enable fade-in animation for block elements | `boolean` | `false` |
| animationConfig | Animation options (for example fade duration and easing) | `AnimationConfig` | - |
| tail | Enable tail indicator | `boolean \| TailConfig` | `false` |
| incompleteMarkdownComponentMap | Map incomplete Markdown fragments to custom loading components | `Partial<Record<'link' \| 'image' \| 'html' \| 'emphasis' \| 'list' \| 'table' \| 'inline-code', string>>` | `{ link: 'incomplete-link', image: 'incomplete-image' }` |

### TailConfig

| Property | Description | Type | Default |
| --- | --- | --- | --- |
| content | Content to display as tail | `string` | `'▋'` |
| component | Custom tail component, takes precedence over content | `React.ComponentType<{ content?: string }>` | - |

### AnimationConfig

| Property     | Description         | Type     | Default         |
| ------------ | ------------------- | -------- | --------------- |
| fadeDuration | Duration in ms      | `number` | `200`           |
| easing       | CSS easing function | `string` | `'ease-in-out'` |

## Related Docs

- [Component Extension](/x-markdowns/components)
- [Streaming](/x-markdowns/streaming)
