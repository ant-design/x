---
title: 代码示例
order: 2
tag: 2.0.0
category: Components
componentName: XMarkdown
packageName: x-markdown
---

## 何时使用

用于快速接入 LLM 的 Markdown 输出渲染。

## 代码演示

<!-- prettier-ignore -->
<code src="./demo/codeDemo/basic.tsx" title="基础渲染"></code>
<code src="./demo/streaming/combined.tsx" title="流式渲染" description="语法补全和缓存、动画以及尾缀"></code>
<code src="./demo/components/codeHighlighter.tsx" title="组件扩展" description="将 code 块映射为 CodeHighlighter"></code>
<code src="./demo/codeDemo/supersets.tsx" title="插件扩展" description="扩展 Markdown 语法"></code>
<code src="./demo/codeDemo/escape-raw-html.tsx" title="安全与链接" description="原始 HTML 转义与新标签链接"></code>
<code src="./demo/codeDemo/cjk-friendly.tsx" title="中日韩强调" description="`**重点：**请注意` 这类紧跟中文的加粗、斜体、删除线也能生效"></code>

## API

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| content | 需要渲染的 Markdown 内容 | `string` | - |
| children | Markdown 内容（与 `content` 二选一） | `string` | - |
| components | 将 HTML 节点映射为自定义 React 组件 | `Record<string, React.ComponentType<ComponentProps> \| keyof JSX.IntrinsicElements>` | - |
| componentsProps | 按标签名向 `components` 中的自定义组件传递额外 props，保持组件引用稳定，避免内联函数导致的重复挂载 | `Record<string, Record<string, unknown>>` | - |
| streaming | 流式渲染行为配置 | `StreamingOption` | - |
| config | Marked 解析配置，后应用且可能覆盖内置 renderer | [`MarkedExtension`](https://marked.js.org/using_advanced#options) | `{ gfm: true }` |
| rootClassName | 根元素的额外 CSS 类名 | `string` | - |
| className | 根容器的额外 CSS 类名 | `string` | - |
| paragraphTag | 段落使用的 HTML 标签（避免自定义组件含块级元素时的校验问题） | `keyof JSX.IntrinsicElements` | `'p'` |
| style | 根容器的内联样式 | `CSSProperties` | - |
| prefixCls | 组件节点 CSS 类名前缀 | `string` | - |
| openLinksInNewTab | 是否为所有链接添加 `target="_blank"` 并在新标签页打开 | `boolean` | `false` |
| dompurifyConfig | HTML 净化与 XSS 防护的 DOMPurify 配置 | [`DOMPurify.Config`](https://github.com/cure53/DOMPurify#can-i-configure-dompurify) | - |
| protectCustomTagNewlines | 是否保护自定义标签内部的空行分段，避免段落切分破坏标签结构 | `boolean` | `false` |
| disableCustomTagBlockMarkdown | 是否禁用自定义标签内的块级 Markdown 解析，避免列表、标题、引用等被解析；行内 Markdown 仍会生效 | `boolean` | `false` |
| escapeRawHtml | 是否将 Markdown 中的原始 HTML 转义为纯文本展示（不解析为真实 HTML），用于防 XSS 同时保留内容 | `boolean` | `false` |
| cjkFriendly | 是否让加粗、斜体、删除线在中日韩文字旁正常生效。CommonMark 下 `**重点：**请注意` 这类以标点结尾且紧跟中文的写法不会加粗，开启后按标点处理中日韩字符；纯英文内容的解析不变 | `boolean` | `true` |
| disableDefaultStyles | 是否关闭内置标签的默认样式。`true` 关闭全部，数组按标签关闭（如 `['ul', 'ol', 'li']`），用于避免默认样式污染自定义组件内部元素 | `boolean \| Array<'p' \| 'ul' \| 'ol' \| 'li' \| 'pre' \| 'code' \| 'table' \| 'th' \| 'td' \| 'img' \| 'hr'>` | `false` |
| debug | 是否开启调试模式（显示性能监控浮层） | `boolean` | `false` |

### StreamingOption

| 字段 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| hasNextChunk | 是否还有后续内容块。为 `false` 时会刷新缓存并完成渲染 | `boolean` | `false` |
| enableAnimation | 是否为块级元素启用文字淡入动画 | `boolean` | `false` |
| animationConfig | 动画配置（如淡入时长、缓动函数） | `AnimationConfig` | - |
| tail | 是否启用尾部指示器 | `boolean \| TailConfig` | `false` |
| incompleteMarkdownComponentMap | 将未闭合 Markdown 片段映射到自定义 loading 组件 | `Partial<Record<'link' \| 'image' \| 'html' \| 'emphasis' \| 'list' \| 'table' \| 'inline-code', string>>` | `{ link: 'incomplete-link', image: 'incomplete-image' }` |

### TailConfig

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| content | 尾部显示的内容 | `string` | `'▋'` |
| component | 自定义尾部组件，优先级高于 content | `React.ComponentType<{ content?: string }>` | - |

### AnimationConfig

| 属性         | 说明             | 类型     | 默认值          |
| ------------ | ---------------- | -------- | --------------- |
| fadeDuration | 动画时长（毫秒） | `number` | `200`           |
| easing       | 缓动函数         | `string` | `'ease-in-out'` |
