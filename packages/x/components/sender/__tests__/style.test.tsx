import { createCache, StyleProvider } from '@ant-design/cssinjs';
import { theme } from 'antd';
import React from 'react';
import { render } from '../../../tests/utils';
import XProvider, { type XProviderProps } from '../../x-provider';
import Sender, { type SenderProps } from '../index';

describe('Sender.style', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  const getBackground = (themeConfig?: XProviderProps['theme'], props?: SenderProps) => {
    const { container } = render(
      <StyleProvider cache={createCache()}>
        <XProvider theme={themeConfig}>
          <Sender autoSize={false} {...props} />
        </XProvider>
      </StyleProvider>,
    );
    return getComputedStyle(container.querySelector('.ant-sender')!).background;
  };

  it('should use the container background of the default theme', () => {
    expect(getBackground()).toBe('#ffffff');
  });

  it('should follow the dark theme', () => {
    expect(getBackground({ algorithm: theme.darkAlgorithm })).toBe('#141414');
  });

  it('should support customizing the background by token', () => {
    expect(getBackground({ components: { Sender: { colorBgContainer: '#123456' } } })).toBe(
      '#123456',
    );
  });

  it('should keep the disabled background', () => {
    expect(getBackground(undefined, { disabled: true })).toBe('rgba(0, 0, 0, 0.04)');
  });

  it('should not add a background to Sender.Header and Sender.Switch', () => {
    const { container } = render(
      <StyleProvider cache={createCache()}>
        <XProvider theme={{ hashed: false }}>
          <Sender
            autoSize={false}
            header={<Sender.Header title="Header" open />}
            footer={<Sender.Switch>Switch</Sender.Switch>}
          />
        </XProvider>
      </StyleProvider>,
    );
    const background = (selector: string) =>
      getComputedStyle(container.querySelector(selector)!).background;
    expect(background('.ant-sender-main')).toBe('#ffffff');
    expect(background('.ant-sender-header')).not.toBe('#ffffff');
    expect(background('.ant-sender-switch')).not.toBe('#ffffff');
  });

  it('should allow className to override the background', () => {
    const style = document.createElement('style');
    style.innerHTML = '.custom-sender { background: #abcdef; }';
    document.body.appendChild(style);
    expect(getBackground(undefined, { className: 'custom-sender' })).toBe('#abcdef');
    style.remove();
  });
});
