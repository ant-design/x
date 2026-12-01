---
title: 流式渲染
order: 4
---

处理 **LLM 流式返回的 Markdown**：语法补全和缓存、动画以及尾缀。

## 代码示例

<code src="./demo/streaming/preset.tsx" description="左边不做流式处理，右边 streaming={isStreaming}。用 slow 档看差别">流式预设对比</code> <code src="./demo/streaming/format.tsx" description="不完整语法修复与占位">语法处理</code> <code src="./demo/streaming/animation.tsx">渲染控制</code>

## API

### streaming

`streaming` 接受布尔值或对象。传布尔值即预设：`true` 表示流式进行中，等同 `hasNextChunk: true` 并打开 `incremental`、`incompleteMarkdown: 'complete'`、`typewriter`；`false` 表示流已结束，按最终内容渲染。把应用里现成的 `isStreaming` 直接传进来即可：`<XMarkdown content={content} streaming={isStreaming} />`。传对象则逐项控制，对象形式的行为和默认值没有变化。

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| hasNextChunk | 是否还有后续 chunk | `boolean` | `false` |
| incremental | 按标题切段，每个 chunk 只重新解析、渲染正在增长的最后一段。传对象可设置 `minSectionChars`（短于该长度的段并入下一段）和 `keepSectionsOnEnd`（默认 `true`：流结束后各段保持不变、已挂载的自定义组件不重新挂载；`false`：流结束时回到整篇一次性渲染，用了带全局状态的 marked 扩展时请关掉） | `boolean \| { minSectionChars?: number; keepSectionsOnEnd?: boolean }` | `false` |
| incompleteMarkdown | 未写完的语法如何显示：`placeholder` 扣住或显示占位组件；`complete` 把写到一半的强调、行内代码、链接文字、列表项当作完整文本立刻显示 | `'placeholder' \| 'complete'` | `'placeholder'` |
| incompleteMarkdownComponentMap | 未完成语法的组件映射，对某个语法显式配置后以占位组件为准 | `Partial<Record<Exclude<StreamCacheTokenType, 'text'>, string>>` | `{}` |
| typewriter | 打字机效果：新到的内容按 chunk 节奏匀速放出，而不是整块出现 | `boolean \| TypewriterConfig` | `false` |
| enableAnimation | 是否启用淡入动画 | `boolean` | `false` |
| animationConfig | 动画参数 | `AnimationConfig` | `{ fadeDuration: 200, easing: 'ease-in-out' }` |
| animateInsideComponents | `dom` 淡入时，自定义组件（`components`）内部的文字是否也淡入。开启后这些组件收到的 `children` 会从字符串变为元素，依赖字符串 `children` 的组件需自行处理；`code` 组件内的文字始终保持字符串，CodeHighlighter、Mermaid 等代码块渲染不受影响。`highlight` 淡入不改动 DOM，组件内文字本来就会淡入，无需开启 | `boolean` | `false` |
| tail | 是否启用尾部指示器 | `boolean \| TailConfig` | `false` |

> `incremental` 只在顶格的 ATX 标题前切分；围栏代码、HTML 块（`<div>`、`<pre>`、`<script>`、注释等）、`$$` 公式里的 `#` 行不算标题。文档里出现链接引用定义或脚注定义、或自定义组件标签跨越切点时不切分。各段渲染在同一个根节点里，DOM 与整篇一次渲染完全一致。

### TypewriterConfig

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| unit | 放出单位。`char` 逐字；`sentence` 攒到分隔符一起放出（围栏代码、行内代码里的分隔符不算，换行总是分隔符） | `'char' \| 'sentence'` | `'char'` |
| delimiters | 句子分隔符 | `string[]` | `['。', '！', '？', '.', '!', '?', '\n']` |
| minCps | 最低速度（字/秒），速度随 chunk 到达节奏自适应 | `number` | `24` |
| maxCps | 最高速度（字/秒） | `number` | `3000` |
| pauseMs | `unit` 为 `char` 时放出分隔符后的停顿（毫秒） | `number` | `0` |
| maxSentenceChars | `unit` 为 `sentence` 时，自上一个分隔符起最多攒多少个字符；超过后退回逐字放出直到下一个分隔符，防止长 URL、单行 JSON 长时间不显示 | `number` | `120` |

> 放出的永远是 `content` 的前缀，且不会切在一个 emoji（含 👨‍👩‍👧‍👦、🇨🇳、👍🏽、❤️ 这类多码点序列）或带变音符号的字符中间；`hasNextChunk` 变为 `false` 时立即放完。

### TailConfig

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| content | 尾部显示的内容 | `string` | `'▋'` |
| component | 自定义尾部组件，优先级高于 content | `React.ComponentType<{ content?: string }>` | - |

### AnimationConfig

| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| fadeDuration | 动画时长（毫秒） | `number` | `200` |
| easing | 缓动函数 | `string` | `'ease-in-out'` |
| splitBy | 淡入单位。`chunk` 每次新到的文本单独淡入；`sentence` 并入当前句子，到分隔符才开始下一个淡入单元。与 `typewriter` 同时使用时选 `sentence` | `'chunk' \| 'sentence'` | `'chunk'` |
| delimiters | `splitBy` 为 `sentence` 时的分隔符 | `string[]` | `['。', '！', '？', '.', '!', '?', '\n']` |
| maxSentenceChars | `splitBy` 为 `sentence` 时一个淡入单元最多容纳的字符数，超过后新到的文本另起一个单元 | `number` | `120` |
| engine | 淡入的实现方式。`dom` 把文本包进 `<span>` 做 CSS 动画；`highlight` 用 CSS Custom Highlight API 渐变新到文字的颜色，不改动 DOM，Markdown 结构变化时已显示的文字不会重新淡入，详见 [Highlight 淡入](#highlight-淡入) | `'dom' \| 'highlight'` | `'dom'` |

> 尾部默认显示 `▋`。可通过 `content` 自定义字符，或通过 `component` 传入自定义 React 组件实现动画、延迟显示等效果。
>
> ```tsx
> // 自定义尾部组件示例
> const DelayedTail: React.FC<{ content?: string }> = ({ content }) => {
>   const [visible, setVisible] = useState(false);
>
>   useEffect(() => {
>     const timer = setTimeout(() => setVisible(true), 2000);
>     return () => clearTimeout(timer);
>   }, []);
>
>   if (!visible) return null;
>   return <span className="my-tail">{content}</span>;
> };
> ```

### Highlight 淡入

`animationConfig.engine: 'highlight'` 用 [CSS Custom Highlight API](https://developer.mozilla.org/zh-CN/docs/Web/API/CSS_Custom_Highlight_API) 实现淡入：新到的文字通过 `::highlight()` 从透明渐变到原本的颜色，不包 `<span>`、不改动 DOM。流式过程中 `**加` 变成加粗、段落变成列表这类结构变化不会让已显示的文字重新淡入，解决 `dom` 方式在这些时刻的闪烁。

- 支持版本：`>=2.11.0`
- MDN 文档：[CSS Custom Highlight API](https://developer.mozilla.org/zh-CN/docs/Web/API/CSS_Custom_Highlight_API)、[color-mix()](https://developer.mozilla.org/zh-CN/docs/Web/CSS/color_value/color-mix)
- 浏览器兼容性：[caniuse](https://caniuse.com/mdn-api_highlight)
- 最低支持版本：Chrome / Edge 111、Safari 17.2、Firefox 140（取 Highlight API 与 `color-mix()` 中较高者），高于 XMarkdown 的[兼容环境](/x-markdowns/introduce-cn#兼容环境)
- 默认启用：否，需同时设置 `enableAnimation: true` 与 `animationConfig.engine: 'highlight'`

```tsx
<XMarkdown
  content={content}
  streaming={{
    hasNextChunk,
    enableAnimation: true,
    animationConfig: { engine: 'highlight', fadeDuration: 200 },
  }}
/>
```

兼容与降级：

- 运行时按能力检测（`CSS.highlights`、`Highlight`、`color-mix()`、`::highlight()` 选择器），不判断浏览器版本，WebView 等 UA 不可靠的环境也能得到正确结果。不满足时自动退回 `dom` 淡入，页面照常渲染。
- 运行中出错（如注册高亮失败）会停止该方式并退回 `dom` 淡入，不会抛错影响渲染。
- 服务端渲染输出 `dom` 方式的结构，客户端在 hydration 后再切换，不会出现 hydration 不一致。
- 系统开启「减少动态效果」（`prefers-reduced-motion: reduce`）时不淡入。

使用限制：

- 只淡入 `hasNextChunk` 为 `true` 期间到达的文字；`easing`、`splitBy`、`delimiters`、`maxSentenceChars` 只对 `dom` 生效，`fadeDuration` 两种方式都生效。
- `::highlight()` 只能改变颜色，图片、表格边框、列表符号、彩色 emoji、渐变文字等不会淡入，直接显示。
- 流式期间按元素缓存文字颜色，期间切换主题时正在淡入的文字可能短暂沿用旧颜色。

### debug

| 属性  | 说明                 | 类型      | 默认值  |
| ----- | -------------------- | --------- | ------- |
| debug | 是否启用性能监控面板 | `boolean` | `false` |

> ⚠️ **debug** 仅限开发环境使用，生产环境请关闭以避免性能开销与信息泄露。

## 支持的不完整语法

| TokenType | 示例                     |
| --------- | ------------------------ |
| `link`    | `[text](https://example` |
| `image`   | `![alt](https://img...`  |
| `heading` | `###`                    |
| `table`   | `\| col1 \| col2 \|`     |
| `xml`     | `<div class="`           |

## 最小配置示例

```tsx
<XMarkdown
  content={content}
  streaming={{
    hasNextChunk,
    enableAnimation: true,
    tail: true,
    incompleteMarkdownComponentMap: {
      link: 'link-loading',
      table: 'table-loading',
    },
  }}
  components={{
    'link-loading': LinkSkeleton,
    'table-loading': TableSkeleton,
  }}
/>
```

## 自定义组件的重渲染

每次解析都会给自定义组件传一个新的 `domNode`，所以直接套 `React.memo` 在流式期间永远比不相等：一个代码高亮组件会随每个 chunk 重新高亮，哪怕它显示的内容没变。用 `arePropsEqualIgnoringDomNode` 作比较函数即可，它忽略 `domNode`、浅比较其余 props：

```tsx
import XMarkdown, { arePropsEqualIgnoringDomNode, type ComponentProps } from '@ant-design/x-markdown';

const Code = React.memo(
  (props: ComponentProps) => <CodeHighlighter lang={props.lang}>{String(props.children)}</CodeHighlighter>,
  arePropsEqualIgnoringDomNode,
);
// 在组件外部固定：行内字面量每次渲染都是新对象
const components = { code: Code };

<XMarkdown content={content} streaming={isStreaming} components={components} />;
```

对 `children` 是元素数组的容器型组件（如 `table`）它不起作用，这类组件由 `incremental` 覆盖。`components`、`config`、`streaming` 等对象请在组件外部固定或用 `useMemo` 缓存，行内字面量会让每次渲染都重建解析器。

## FAQ

### `hasNextChunk` 可以一直是 `true` 吗？

不建议。最后一个 chunk 到达后应切换为 `false`，否则未完成语法会持续停留在占位状态。用布尔形式时把 `isStreaming` 直接传给 `streaming` 就不会漏。
