---
category: Components
group:
  title: Feedback
  order: 4
title: CodeHighlighter
description: Used to highlight code formatting.
cover: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/_KKkTrXq7wcAAAAAKuAAAAgADtFMAQFr/original
coverDark: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/c62-S4SH1tUAAAAANuAAAAgADtFMAQFr/original
tag: 2.1.0
---

## When to Use

The CodeHighlighter component is used in scenarios where you need to display code snippets with syntax highlighting.

- Used to display code snippets with syntax highlighting, providing copy functionality and header language information.
- When used in combination with XMarkdown, it can render code blocks within Markdown content and enhance highlighting display and interactive features.

## Code Examples

<!-- prettier-ignore -->
<code src="./demo/basic.tsx">Basic</code>
<code src="./demo/custom-header.tsx">Custom Header</code>
<code src="./demo/flexible-config.tsx">Flexible Config</code>
<code src="./demo/with-xmarkdown.tsx">With XMarkdown</code>

## API

For common properties, refer to: [Common Properties](/docs/react/common-props).

### CodeHighlighterProps

Use `classNames` and `styles` to target individual parts of the component. The keys (`SemanticType`) are `root`, `header`, `headerTitle`, and `code`.

If `children` is an empty string, the component renders nothing. If `children` is non-empty and `lang` is omitted or empty, it renders a plain `<code>` element without applying `className`, `style`, `classNames`, or `styles`.

| Property | Description | Type | Default |
| --- | --- | --- | --- |
| lang | Language | `string` | - |
| children | Code content | `string` | - |
| header | Header content, set to `false` to hide the header | `React.ReactNode \| (() => React.ReactNode \| false) \| false` | - |
| className | CSS class for the root element | `string` | - |
| classNames | CSS classes for individual parts | `Partial<Record<SemanticType, string>>` | - |
| styles | Inline styles for individual parts | `Partial<Record<SemanticType, React.CSSProperties>>` | - |
| highlightProps | Code highlighting configuration | [`highlightProps`](https://github.com/react-syntax-highlighter/react-syntax-highlighter?tab=readme-ov-file#props) | - |
| showLineNumber | Whether to show line numbers | `boolean` | `false` |
| wrapLongLines | Whether to wrap long lines | `boolean` | `false` |
| showCopyButton | Whether to show the copy button, only works with the default header | `boolean` | `true` |
| prismLightMode | Whether to use Prism light mode to automatically load language support based on lang prop for smaller bundle size | `boolean` | `true` |

### CodeHighlighterRef

| Property      | Description        | Type        | Version |
| ------------- | ------------------ | ----------- | ------- |
| nativeElement | Get native element | HTMLElement | -       |

## Semantic DOM

<code src="./demo/_semantic.tsx" simplify="true"></code>

## Theme Variables (Design Token)

<ComponentTokenTable component="CodeHighlighter"></ComponentTokenTable>

## Browser Support

CodeHighlighter highlights code with [react-syntax-highlighter](https://github.com/react-syntax-highlighter/react-syntax-highlighter), whose refractor dependency uses `Object.hasOwn`, so it requires:

| Edge | Firefox | Chrome | Safari / iOS | Opera |
| --- | --- | --- | --- | --- |
| >= 93 | >= 92 | >= 93 | >= 15.4 | >= 79 |

To support older browsers, add a polyfill for `Object.hasOwn` (e.g. core-js) in your app.
