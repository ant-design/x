import { render } from '@testing-library/react';
import React from 'react';
import Conversations from '../../conversations';
import en_US from '../en_US';
import LocaleProvider, { ANT_MARK } from '../index';
import tr_TR from '../tr_TR';
import zh_CN from '../zh_CN';

// ===================== test for LocaleProvider =====================
describe('LocaleProvider', () => {
  it('should render children correctly', () => {
    const { container } = render(
      <LocaleProvider locale={zh_CN}>
        <div className="test-child">Test</div>
      </LocaleProvider>,
    );
    expect(container.querySelector('.test-child')).toBeTruthy();
  });

  it('should pass locale to context', () => {
    const TestComponent = () => {
      return (
        <LocaleProvider locale={zh_CN}>
          <div className="test-child">Test</div>
        </LocaleProvider>
      );
    };
    const { container } = render(<TestComponent />);
    expect(container.querySelector('.test-child')).toBeTruthy();
  });
  describe('dev warning', () => {
    const originalEnv = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
    });

    it('should show warning when _ANT_MARK__ is invalid in dev', () => {
      process.env.NODE_ENV = 'development';
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

      render(
        <LocaleProvider locale={zh_CN} _ANT_MARK__="wrong-mark">
          <div />
        </LocaleProvider>,
      );

      expect(spy).toHaveBeenCalledWith(expect.stringContaining('`LocaleProvider` is deprecated'));
      spy.mockRestore();
    });

    it('should not show warning when _ANT_MARK__ is valid in dev', () => {
      process.env.NODE_ENV = 'development';
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      render(
        <LocaleProvider locale={zh_CN} _ANT_MARK__={ANT_MARK}>
          <div />
        </LocaleProvider>,
      );

      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it('should not show warning in production', () => {
      process.env.NODE_ENV = 'production';
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      render(
        <LocaleProvider locale={zh_CN} _ANT_MARK__="wrong-mark">
          <div />
        </LocaleProvider>,
      );

      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });
});
// ===================== test for Components =====================
describe('Components', () => {
  it('should Conversations zh_cn', async () => {
    const onClick = jest.fn();
    const { getByText } = render(
      <LocaleProvider locale={zh_CN}>
        <Conversations
          items={[]}
          creation={{
            onClick,
          }}
        />
      </LocaleProvider>,
    );
    expect(getByText('新对话')).toBeTruthy();
  });

  it('should support Turkish locale tr_TR with full key parity', () => {
    const onClick = jest.fn();
    const { getByText } = render(
      <LocaleProvider locale={tr_TR}>
        <Conversations
          items={[]}
          creation={{
            onClick,
          }}
        />
      </LocaleProvider>,
    );
    expect(getByText('Yeni sohbet')).toBeTruthy();
    expect(Object.keys(tr_TR).sort()).toEqual(Object.keys(en_US).sort());
    Object.keys(en_US).forEach((section) => {
      const enVal = en_US[section as keyof typeof en_US];
      const trVal = tr_TR[section as keyof typeof tr_TR];
      if (enVal && typeof enVal === 'object') {
        expect(trVal && typeof trVal === 'object').toBe(true);
        expect(Object.keys(trVal as object).sort()).toEqual(Object.keys(enVal as object).sort());
      }
    });
  });
});
