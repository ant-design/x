---
category: Components
group:
  title: Feedback
  order: 4
title: Mermaid
description: Used to render diagrams with Mermaid.
cover: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/yTn9SILS900AAAAAPaAAAAgADtFMAQFr/original
coverDark: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/uYcMRYLDTCMAAAAAQBAAAAgADtFMAQFr/original
tag: 2.1.0
---

## When to Use

- Used to render interactive Mermaid diagrams that support zooming, panning, and switching between image and code views in applications.
- When used together with XMarkdown, it can render Mermaid diagrams within Markdown content and enhance interactive features.

## Code Demo

<!-- prettier-ignore -->
<code src="./demo/basic.tsx">Basic</code>
<code src="./demo/custom-header.tsx">Custom Header</code>
<code src="./demo/header-actions.tsx">Header Actions</code>
<code src="./demo/with-xmarkdown.tsx">With XMarkdown</code>

## API

<!-- prettier-ignore -->
| Property | Description | Type | Default |
| --- | --- | --- | --- |
| children | Code content | `string` | - |
| header | Header | `React.ReactNode \| null` | React.ReactNode |
| className | Style class name | `string` | - |
| classNames | Style class name | `Partial<Record<'root' \| 'header' \| 'graph' \| 'code', string>>` | - |
| styles | Style object | `Partial<Record<'root' \| 'header' \| 'graph' \| 'code', React.CSSProperties>>` | - |
| highlightProps | Code highlighting configuration | [`highlightProps`](https://github.com/react-syntax-highlighter/react-syntax-highlighter?tab=readme-ov-file#props) | - |
| config | Mermaid configuration | `MermaidConfig` | - |
| actions | Actions configuration | `{ enableZoom?: boolean; enableDownload?: boolean; enableCopy?: boolean; customActions?: ItemType[] }` | `{ enableZoom: true, enableDownload: true, enableCopy: true }` |
| onRenderTypeChange | Callback when render type changes | `(value: 'image' \| 'code') => void` | - |
| prefixCls | Style prefix | `string` | - |
| style | Custom style | `React.CSSProperties` | - |

## Semantic DOM

<code src="./demo/_semantic.tsx" simplify="true"></code>

## Theme Variables (Design Token)

<ComponentTokenTable component="Mermaid"></ComponentTokenTable>

## Browser Support

Mermaid's browser requirements come from [mermaid](https://github.com/mermaid-js/mermaid) itself. mermaid 11 uses class static blocks, `structuredClone` and `Object.hasOwn`, so it requires:

| Edge | Firefox | Chrome | Safari / iOS | Opera |
| --- | --- | --- | --- | --- |
| >= 98 | >= 94 | >= 98 | >= 16.4 | >= 84 |

To support older browsers, transpile `mermaid` (and `@mermaid-js/parser`) in your build, because class static blocks are syntax and cannot be polyfilled, and add polyfills for `structuredClone`, `Object.hasOwn` and `Array.prototype.at` (e.g. core-js). Apps that use the ESM entry and tree-shake Mermaid away are not affected; importing other components through the CommonJS root entry (`lib/index.js`) still loads `mermaid`, so those apps need the same transpiling and polyfills.

## FAQ

### How to avoid unnecessary re-renders or re-initialization when using `config`?

When passing the `config` prop, ensure it is a reference-stable object. Avoid passing object literals directly in JSX (e.g., `config={{ theme: 'base' }}`), as this will cause Mermaid to re-initialize on every parent re-render. ✅ Recommended approaches:

```tsx
// Dynamic config: cache with useMemo
const config = React.useMemo(
  () => ({
    theme: isDark ? 'dark' : 'base',
    fontFamily: 'monospace',
  }),
  [isDark],
);

// Static config: extract as a constant
const CONFIG = { theme: 'base', fontFamily: 'monospace' } as const;

<Mermaid config={config}>{code}</Mermaid>;
```
