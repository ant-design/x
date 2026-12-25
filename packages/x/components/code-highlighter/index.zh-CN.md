---
category: Components
group:
  title: 反馈
  order: 4
title: CodeHighlighter
subtitle: 代码高亮
description: 用于高亮代码格式。
cover: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/_KKkTrXq7wcAAAAAKuAAAAgADtFMAQFr/original
coverDark: https://mdn.alipayobjects.com/huamei_lkxviz/afts/img/c62-S4SH1tUAAAAANuAAAAgADtFMAQFr/original
tag: 2.1.0
---

## 何时使用

CodeHighlighter 组件用于需要展示带有语法高亮的代码片段的场景。

- 用于展示带语法高亮的代码片段，并提供复制功能及头部语言信息。
- 与 XMarkdown 结合使用，可在 Markdown 内容中渲染代码块，并增强高亮显示和交互功能。

## 代码演示

<!-- prettier-ignore -->
<code src="./demo/basic.tsx">基本</code>
<code src="./demo/custom-header.tsx">自定义 Header</code>
<code src="./demo/flexible-config.tsx">灵活配置</code>
<code src="./demo/with-xmarkdown.tsx">配合 XMarkdown</code>

## API

通用属性参考：[通用属性](/docs/react/common-props)。

### CodeHighlighterProps

`classNames` 和 `styles` 可分别设置 `root`、`header`、`headerTitle` 和 `code` 四个语义节点的样式类名和内联样式。`SemanticType` 表示这些节点名。

`children` 为空字符串时，组件不渲染任何内容。`children` 非空且 `lang` 未传入或为空字符串时，组件只渲染原生 `<code>` 元素，`className`、`style`、`classNames` 和 `styles` 均不生效。

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| lang | 代码语言类型 | `string` | - |
| children | 代码内容 | `string` | - |
| header | 头部内容，为 `false` 时不显示头部 | `React.ReactNode \| (() => React.ReactNode \| false) \| false` | - |
| className | 根节点的样式类名 | `string` | - |
| classNames | 各语义节点的样式类名 | `Partial<Record<SemanticType, string>>` | - |
| styles | 各语义节点的内联样式 | `Partial<Record<SemanticType, React.CSSProperties>>` | - |
| highlightProps | 代码高亮配置，透传给 react-syntax-highlighter | [`SyntaxHighlighterProps`](https://github.com/react-syntax-highlighter/react-syntax-highlighter?tab=readme-ov-file#props) | - |
| showLineNumber | 是否显示行号 | `boolean` | `false` |
| wrapLongLines | 是否自动换行 | `boolean` | `false` |
| showCopyButton | 是否显示复制按钮，仅在默认 header 下生效 | `boolean` | `true` |
| prismLightMode | 是否使用 Prism 轻量模式，根据 `lang` 自动按需加载语言支持以减少打包体积 | `boolean` | `true` |

### CodeHighlighterRef

| 属性          | 说明              | 类型          | 版本 |
| ------------- | ----------------- | ------------- | ---- |
| nativeElement | 获取原生 DOM 节点 | `HTMLElement` | -    |

## Semantic DOM

<code src="./demo/_semantic.tsx" simplify="true"></code>

## 主题变量（Design Token）

<ComponentTokenTable component="CodeHighlighter"></ComponentTokenTable>

## 兼容环境

CodeHighlighter 的语法高亮基于 [react-syntax-highlighter](https://github.com/react-syntax-highlighter/react-syntax-highlighter)，它依赖的 refractor 用到了 `Object.hasOwn`，因此要求：

| Edge | Firefox | Chrome | Safari / iOS | Opera |
| --- | --- | --- | --- | --- |
| >= 93 | >= 92 | >= 93 | >= 15.4 | >= 79 |

如果需要支持更低版本，请在业务中引入 `Object.hasOwn` 的 polyfill（如 core-js）。
