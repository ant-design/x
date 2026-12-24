import XRequest from '../index';

const baseURL = 'https://api.example.com/v1/chat';
const errorResponse = {
  success: false,
  name: 'ValidationError',
  message: 'Invalid input parameters',
};

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('XRequest JSON state', () => {
  it.each(['before the first response', 'inside onUpdate'])(
    'keeps a newer request started %s active after an older success',
    async (when) => {
      let resolveNewer!: (response: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        resolveNewer = resolve;
      });
      const fetch = jest
        .fn()
        .mockResolvedValueOnce(jsonResponse({ id: 1 }))
        .mockReturnValueOnce(pending);
      const onSuccess = jest.fn();
      const onUpdate = jest.fn().mockImplementationOnce(() => {
        if (when === 'inside onUpdate') request.run();
      });
      const request = XRequest(baseURL, {
        manual: true,
        fetch,
        callbacks: { onUpdate, onSuccess, onError: jest.fn() },
      });

      request.run();
      const first = request.asyncHandler;
      if (when === 'before the first response') request.run();
      await first;
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onSuccess.mock.calls[0][0]).toEqual([{ id: 1 }]);
      expect(request.isRequesting).toBe(true);

      resolveNewer(jsonResponse({ id: 2 }));
      await request.asyncHandler;
      expect(request.isRequesting).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(2);
      expect(onSuccess.mock.calls[1][0]).toEqual([{ id: 2 }]);
    },
  );

  it('keeps the newer request active when an older JSON body fails to parse', async () => {
    const invalid = new Response('{', { headers: { 'Content-Type': 'application/json' } });
    let resolveNewer!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      resolveNewer = resolve;
    });
    const onError = jest.fn();
    const onSuccess = jest.fn();
    const fetch = jest.fn().mockResolvedValueOnce(invalid).mockReturnValue(pending);
    const request = XRequest(baseURL, {
      manual: true,
      fetch,
      retryInterval: 50,
      retryTimes: 1,
      callbacks: { onError, onSuccess },
    });

    jest.useFakeTimers();
    try {
      request.run();
      const first = request.asyncHandler;
      request.run();
      await first;
      await jest.advanceTimersByTimeAsync(50);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
    expect(onError).toHaveBeenCalledTimes(1);
    expect(request.isRequesting).toBe(true);

    resolveNewer(jsonResponse({ id: 2 }));
    await request.asyncHandler;
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(request.isRequesting).toBe(false);
  });

  it('retries a late fetch failure once without reporting the timeout twice', async () => {
    jest.useFakeTimers();
    try {
      let fail!: (reason: Error) => void;
      const pending = new Promise<Response>((_, reject) => {
        fail = reject;
      });
      const fetch = jest
        .fn()
        .mockReturnValueOnce(pending)
        .mockRejectedValue(new Error('retry failed'));
      const onError = jest.fn();
      const request = XRequest(baseURL, {
        timeout: 100,
        retryInterval: 50,
        retryTimes: 1,
        fetch,
        callbacks: { onError, onSuccess: jest.fn() },
      });

      await jest.advanceTimersByTimeAsync(100);
      expect(onError).toHaveBeenCalledWith(new Error('TimeoutError'));
      fail(new Error('late failure'));
      await request.asyncHandler;
      expect(onError).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(100);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onError).toHaveBeenLastCalledWith(new Error('retry failed'));
      expect(request.isRequesting).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps timeout ownership across overlapping manual requests', async () => {
    jest.useFakeTimers();
    try {
      let resolveSecond!: (response: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        resolveSecond = resolve;
      });
      const onError = jest.fn();
      const onSuccess = jest.fn();
      const request = XRequest(baseURL, {
        manual: true,
        timeout: 100,
        fetch: jest
          .fn()
          .mockResolvedValueOnce(jsonResponse({ id: 1 }))
          .mockReturnValueOnce(pending)
          .mockResolvedValueOnce(jsonResponse({ id: 3 })),
        callbacks: { onError, onSuccess },
      });

      request.run();
      const first = request.asyncHandler;
      jest.advanceTimersByTime(50);
      request.run();
      const second = request.asyncHandler;
      await first;
      jest.advanceTimersByTime(50);
      expect(onError).not.toHaveBeenCalled();
      expect(request.isRequesting).toBe(true);

      jest.advanceTimersByTime(50);
      expect(onError).toHaveBeenCalledWith(new Error('TimeoutError'));
      expect(request.isTimeout).toBe(true);
      request.run();
      await request.asyncHandler;
      expect(request.isTimeout).toBe(false);
      resolveSecond(jsonResponse({ id: 2 }));
      await second;
      expect(onSuccess.mock.calls.map(([chunks]) => chunks)).toEqual([[{ id: 1 }], [{ id: 3 }]]);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([true, false])('finishes a business failure with callbacks=%s', async (withCallbacks) => {
    const callbackStates: boolean[] = [];
    const onError = jest.fn(() => {
      callbackStates.push(request.isRequesting);
    });
    const onSuccess = jest.fn();
    const onUpdate = jest.fn();
    const response = jsonResponse(errorResponse);
    const fetch = jest.fn().mockResolvedValue(response);
    const request = XRequest(baseURL, {
      manual: true,
      fetch,
      callbacks: withCallbacks ? { onError, onSuccess, onUpdate } : undefined,
    });

    request.run();
    expect(request.isRequesting).toBe(true);
    await request.asyncHandler;

    expect(request.isRequesting).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(callbackStates).toEqual(withCallbacks ? [false] : []);
    if (withCallbacks) {
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ name: errorResponse.name, message: errorResponse.message }),
        errorResponse,
        response.headers,
      );
    }
  });

  it('keeps a new request started in onError active until its response arrives', async () => {
    let resolveResponse!: (response: Response) => void;
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    const callbackStates: boolean[] = [];
    const onError = jest.fn(() => {
      callbackStates.push(request.isRequesting);
      request.run();
    });
    const onSuccess = jest.fn();
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(errorResponse))
      .mockReturnValueOnce(pendingResponse);
    const request = XRequest(baseURL, { manual: true, fetch, callbacks: { onError, onSuccess } });

    request.run();
    const firstRequest = request.asyncHandler;
    await firstRequest;

    expect(callbackStates).toEqual([false]);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(request.isRequesting).toBe(true);
    resolveResponse(jsonResponse({ success: true }));
    await request.asyncHandler;
    expect(request.isRequesting).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it.each(['response', 'body'])(
    'keeps a newer request active when an older business failure is awaiting its %s',
    async (pendingStage) => {
      let resolveOlderResponse!: (response: Response) => void;
      let resolveNewerResponse!: (response: Response) => void;
      let resolveOlderBody!: (body: unknown) => void;
      let notifyBodyStarted!: () => void;
      const olderResponse = jsonResponse(errorResponse);
      const pendingOlderResponse = new Promise<Response>((resolve) => {
        resolveOlderResponse = resolve;
      });
      const pendingNewerResponse = new Promise<Response>((resolve) => {
        resolveNewerResponse = resolve;
      });
      const pendingOlderBody = new Promise((resolve) => {
        resolveOlderBody = resolve;
      });
      const bodyStarted = new Promise<void>((resolve) => {
        notifyBodyStarted = resolve;
      });
      jest.spyOn(olderResponse, 'json').mockImplementation(() => {
        notifyBodyStarted();
        return pendingOlderBody;
      });
      const callbackStates: boolean[] = [];
      const onError = jest.fn(() => {
        callbackStates.push(request.isRequesting);
      });
      const onSuccess = jest.fn();
      const onUpdate = jest.fn();
      const fetch = jest
        .fn()
        .mockReturnValueOnce(pendingOlderResponse)
        .mockReturnValueOnce(pendingNewerResponse);
      const request = XRequest(baseURL, {
        manual: true,
        fetch,
        callbacks: { onError, onSuccess, onUpdate },
      });

      request.run();
      const olderRequest = request.asyncHandler;
      if (pendingStage === 'body') {
        resolveOlderResponse(olderResponse);
        await bodyStarted;
      }
      request.run();
      const newerRequest = request.asyncHandler;
      expect(request.isRequesting).toBe(true);

      resolveOlderResponse(olderResponse);
      resolveOlderBody(errorResponse);
      await olderRequest;

      expect(request.asyncHandler).toBe(newerRequest);
      expect(request.isRequesting).toBe(true);
      expect(callbackStates).toEqual([true]);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ name: errorResponse.name, message: errorResponse.message }),
        errorResponse,
        olderResponse.headers,
      );
      expect(onSuccess).not.toHaveBeenCalled();
      expect(onUpdate).not.toHaveBeenCalled();

      resolveNewerResponse(jsonResponse({ success: true }));
      await newerRequest;
      expect(request.isRequesting).toBe(false);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onUpdate).toHaveBeenCalledTimes(1);
    },
  );
});
