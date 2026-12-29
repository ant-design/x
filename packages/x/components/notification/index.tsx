import { useState } from 'react';
import warning from '../_util/warning';
import type { useNotificationType, XNotificationOpenArgs } from './interface';

let uuid = 0;

class XNotification {
  private static permissionMap = new Map<string, Pick<Notification, 'close'>>();
  static permissible: boolean;
  constructor() {
    XNotification.permissible = !!globalThis?.Notification;
    warning(
      XNotification.permissible,
      'XNotification',
      'Notification API is not supported in this environment.',
    );
  }

  public get permission(): NotificationPermission {
    if (!XNotification.permissible) {
      return 'denied';
    }
    return globalThis.Notification?.permission;
  }

  public open(arg: XNotificationOpenArgs): void {
    if (!XNotification.permissible) return;
    const { title, tag, onClick, duration, onClose, onError, onShow, ...config } = arg || {};
    if (tag && XNotification.permissionMap.has(tag)) return;
    uuid += 1;
    const mergeKey = tag || `x_notification_${uuid}`;
    const notification: Notification = new globalThis.Notification(title, config || {});
    let closeRequested = false;
    const close = () => {
      closeRequested = true;
      notification.close();
    };

    // The browser queues the show event. Reserve the tag before another open or close.
    const entry = { close };
    XNotification.permissionMap.set(mergeKey, entry);
    const timeoutId = typeof duration === 'number' ? setTimeout(close, duration * 1000) : undefined;
    const release = () => {
      clearTimeout(timeoutId);
      if (XNotification.permissionMap.get(mergeKey) === entry) {
        XNotification.permissionMap.delete(mergeKey);
      }
    };

    notification.onclick = (event) => {
      onClick?.(event, close);
    };

    notification.onshow = (event) => {
      // Browsers can ignore close() while the notification is still loading.
      if (closeRequested) notification.close();
      onShow?.(event);
    };

    notification.onclose = (event) => {
      release();
      onClose?.(event);
    };

    notification.onerror = (event) => {
      release();
      onError?.(event);
    };
  }

  public async requestPermission(): Promise<NotificationPermission> {
    return this._requestPermission();
  }
  private async _requestPermission(
    setPermissionState?: React.Dispatch<React.SetStateAction<NotificationPermission>>,
  ): Promise<NotificationPermission> {
    if (!XNotification.permissible) {
      return 'denied';
    }
    const permissionRes = await globalThis.Notification.requestPermission();

    if (typeof setPermissionState === 'function') {
      setPermissionState?.(permissionRes);
    }
    return permissionRes;
  }

  public useNotification(): useNotificationType {
    const [permission, setPermission] = useState<NotificationPermission>(this?.permission);
    return [
      {
        permission,
      },
      {
        open: this.open,
        close: this.close,
        requestPermission: () => this._requestPermission.call(this, setPermission),
      },
    ];
  }
  public close(tags?: string[]): void {
    if (!XNotification.permissible) return;
    Array.from(XNotification.permissionMap.keys()).forEach((key) => {
      if (tags === undefined) {
        XNotification.permissionMap.get(key)?.close?.();
      }
      if (tags?.includes(key)) {
        XNotification.permissionMap.get(key)?.close?.();
      }
    });
  }
}

export type { XNotificationOpenArgs };
export default new XNotification();
export { XNotification };
