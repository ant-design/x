import { XMarkdown } from '@ant-design/x-markdown';
import { Flex, Switch, Typography, theme } from 'antd';
import React, { useState } from 'react';
import '@ant-design/x-markdown/themes/light.css';
import '@ant-design/x-markdown/themes/dark.css';

const markdown = `
1. **步骤一：**安装依赖，**注意（必读）**版本要求
2. 参见**[文档](https://ant.design/x)**获取更多说明
3. 日本語の**「強調」**です，~~已废弃。~~请改用新接口
`;

export default () => {
  const { theme: antdTheme } = theme.useToken();
  const className = antdTheme.id === 0 ? 'x-markdown-light' : 'x-markdown-dark';
  const [cjkFriendly, setCjkFriendly] = useState(true);

  return (
    <Flex vertical gap={16}>
      <Flex align="center" gap={8}>
        <Switch size="small" checked={cjkFriendly} onChange={setCjkFriendly} />
        <Typography.Text code>cjkFriendly</Typography.Text>
      </Flex>
      <XMarkdown className={className} content={markdown} cjkFriendly={cjkFriendly} />
    </Flex>
  );
};
