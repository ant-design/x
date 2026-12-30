import React from 'react';
import { act, render } from '../../../tests/utils';

class MockNotification {
  title: string;
  options?: NotificationOptions;
  close: jest.Mock;
  visible = false;
  onclick: ((this: MockNotification, ev: Event) => any) | null;
  onclose: ((ev: Event) => void) | null = null;
  onshow: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  badge: string;
  static permission: NotificationPermission = 'default';
  constructor(title: string, options?: NotificationOptions) {
    this.title = title;
    this.options = options;
    this.close = jest.fn(() => {
      if (!this.visible) return;
      this.visible = false;
      Promise.resolve().then(() => this.onclose?.(new Event('close')));
    });
    this.onclick = null;
    this.badge = '';
  }

  show() {
    this.visible = true;
    this.onshow?.(new Event('show'));
  }

  static requestPermission() {
    const permission = Promise.resolve('granted');
    MockNotification.permission = 'granted';
    return permission;
  }
}

let notification: any = null;
let XNotification: any = null;

describe('XNotification', () => {
  beforeEach(() => {
    (globalThis.Notification as any) = MockNotification;
    notification = require('../index').default;
    XNotification = require('../index').XNotification;
    (XNotification as any).permissionMap = new Map();
  });

  describe('open and close', () => {
    let mockFn: jest.Mock;
    beforeEach(() => {
      mockFn = jest
        .fn()
        .mockImplementation((title, options) => new MockNotification(title, options));
      globalThis.Notification = mockFn as any;
      notification = require('../index').default;
      XNotification = require('../index').XNotification;
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should create notification with title', () => {
      notification.open({ title: 'Test' });
      expect(globalThis.Notification).toHaveBeenCalledWith('Test', {});
    });

    it('deduplicates tagged notifications before and after the show event', () => {
      const onShow = jest.fn();
      const open = () => notification.open({ title: 'Test', tag: 'test-tag', onShow });
      open();
      open();
      expect(mockFn).toHaveBeenCalledTimes(1);

      mockFn.mock.results[0].value.show();
      expect(onShow).toHaveBeenCalledTimes(1);
      open();
      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('keeps explicit tags separate from untagged notifications', () => {
      jest.isolateModules(() => {
        const api = require('../index').default;
        api.open({ title: 'Tagged', tag: 'x_notification_2' });
        api.open({ title: 'Untagged' });
        const [tagged, untagged] = mockFn.mock.results.map(({ value }) => value);
        tagged.show();
        untagged.show();

        api.close(['x_notification_2']);
        expect(tagged.visible).toBe(false);
        expect(untagged.visible).toBe(true);

        api.close();
        expect(untagged.visible).toBe(false);
      });
    });

    it('closes a pending tag when it is shown without closing other tags', async () => {
      const onClose = jest.fn();
      notification.open({ title: 'Pending', tag: 'pending', onClose });
      notification.open({ title: 'Other', tag: 'other' });
      const [pending, other] = mockFn.mock.results.map(({ value }) => value);

      notification.close(['pending']);
      await Promise.resolve();
      expect(onClose).not.toHaveBeenCalled();

      pending.show();
      other.show();
      expect(pending.visible).toBe(false);
      expect(other.visible).toBe(true);
      await Promise.resolve();
      expect(onClose).toHaveBeenCalledTimes(1);
      notification.open({ title: 'Again', tag: 'pending' });
      expect(mockFn).toHaveBeenCalledTimes(3);
    });

    it('honors a duration that expires before the show event', async () => {
      jest.useFakeTimers();
      const onClose = jest.fn();
      notification.open({ title: 'Pending', duration: 5, onClose });
      const instance = mockFn.mock.results[0].value;

      jest.advanceTimersByTime(5000);
      await Promise.resolve();
      expect(onClose).not.toHaveBeenCalled();
      instance.show();
      await Promise.resolve();
      expect(instance.visible).toBe(false);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('releases a failed tag before retrying and ignores late close events', () => {
      const retry = () => notification.open({ title: 'Retry', tag: 'retry' });
      notification.open({ title: 'Pending', tag: 'retry', onError: retry });
      const first = mockFn.mock.results[0].value;
      first.onerror(new Event('error'));
      expect(mockFn).toHaveBeenCalledTimes(2);

      first.onclose(new Event('close'));
      retry();
      expect(mockFn).toHaveBeenCalledTimes(2);
    });

    it('should call onClick callback', () => {
      const onClick = jest.fn();
      notification.open({ title: 'Test', onClick });

      // 获取 open 创建的 Notification 实例
      const instance = (globalThis.Notification as unknown as jest.Mock).mock.results[0].value;
      instance?.onclick?.({} as any);
      expect(onClick).toHaveBeenCalled();
    });

    it('should auto close after duration', () => {
      jest.useFakeTimers();
      notification.open({ title: 'Test', duration: 5 });
      const instance = (globalThis.Notification as unknown as jest.Mock).mock.results[0].value;
      instance.show();
      jest.advanceTimersByTime(5000);
      expect(instance.close).toHaveBeenCalledTimes(1);
    });

    it('should close all notifications', async () => {
      notification.open({ title: 'Test1', tag: 'key1' });
      notification.open({ title: 'Test2', tag: 'key2' });
      for (const { value } of mockFn.mock.results) value.show();
      expect(XNotification.permissionMap.size).toBe(2);
      notification.close();
      await Promise.resolve();
      expect(XNotification.permissionMap.size).toBe(0);
    });
  });

  describe('requestPermission', () => {
    it('should update permission state', async () => {
      const permission = await notification.requestPermission();
      expect(permission).toEqual('granted');
      expect(notification.permission).toEqual('granted');
    });
  });

  describe('useNotification', () => {
    beforeEach(() => {
      (globalThis as any).Notification = MockNotification;
      MockNotification.permission = 'default';

      (XNotification as any).permissionMap = new Map();
    });

    it('should return permission state and methods', () => {
      const TestComponent = () => {
        const [{ permission }, { open }] = notification.useNotification();
        return (
          <>
            <div data-testid="permission">{permission}</div>
            <div data-testid="open">{typeof open === 'function' ? 'open' : ''}</div>
          </>
        );
      };
      const { getByTestId } = render(<TestComponent />);

      expect(getByTestId('permission').textContent).not.toBeNull();
      expect(getByTestId('open').textContent).not.toBeNull();
    });

    describe('in React components', () => {
      it('should update when permission changes', async () => {
        const TestComponent = () => {
          const [{ permission }] = notification.useNotification();
          return <div data-testid="permission">{permission}</div>;
        };
        const { getByTestId } = render(<TestComponent />);
        expect(getByTestId('permission').textContent).toBe('default');

        await act(async () => {
          await notification.requestPermission();
        });

        expect(globalThis.Notification.permission).toBe('granted');
      });

      it('should share state between components', () => {
        const ComponentA = () => {
          const [{ permission }] = notification.useNotification();
          return <div data-testid="compA">{permission}</div>;
        };

        const ComponentB = () => {
          const [{ permission }] = notification.useNotification();
          return <div data-testid="compB">{permission}</div>;
        };

        const { getByTestId } = render(
          <>
            <ComponentA />
            <ComponentB />
          </>,
        );

        expect(getByTestId('compA').textContent).toBe('default');
        expect(getByTestId('compB').textContent).toBe('default');
      });

      it('should handle component unmount', () => {
        const TestComponent = () => {
          const [{ permission }] = notification.useNotification();
          return <div data-testid="permission">{permission}</div>;
        };
        const { unmount } = render(<TestComponent />);

        expect(() => unmount()).not.toThrow();
      });
    });
  });
});

describe('XNotification with not permission able', () => {
  beforeEach(() => {
    (globalThis.Notification as any) = null;
    notification = require('../index').default;
    XNotification = require('../index').XNotification;
    XNotification.permissible = !!globalThis.Notification;
  });
  it('should permission is denied', async () => {
    notification.requestPermission();
    expect(notification.permission).toBe('denied');
  });
});
