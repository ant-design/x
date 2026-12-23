| 属性 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| content | 需要渲染的 Markdown 内容 | `string` | - |
| children | Markdown 内容（与 `content` 二选一） | `string` | - |
| components | 将 HTML 节点映射为自定义 React 组件 | `Record<string, React.ComponentType<ComponentProps> \| keyof JSX.IntrinsicElements>` | - |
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
| cjkFriendly | 让加粗、斜体、删除线在中日韩文字旁正常生效（如 `**重点：**请注意`），纯英文内容解析不变；设为 `false` 关闭该扩展，使用 marked 默认的强调规则 | `boolean` | `true` |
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
