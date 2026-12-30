import type { AnyObject } from '../../_util/type';
import {
  DeepSeekChatProvider,
  DefaultChatProvider,
  OpenAIChatProvider,
} from '../../chat-providers';
import XRequest, { XRequestClass } from '../../x-request';

const baseURL = 'http://localhost:3000';

const expectPublicResponse = (response: AnyObject, expected: AnyObject) => {
  expect(response).toMatchObject(expected);
  expect(Object.keys(response)).toEqual(['content', 'role']);
};

interface DefaultInput {
  test?: string;
  test2?: string;
}

describe('DefaultChatProvider test', () => {
  const headers = new Headers();
  headers.set('content-type', 'text/event-stream');

  it('should initialize successfully', () => {
    const defaultProvider = new DefaultChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });

    expect(defaultProvider).not.toBeNull();
  });

  it('should transformParams throw error when requestParams is not an object', () => {
    const defaultProvider = new DefaultChatProvider<
      Record<string, any>,
      DefaultInput,
      Record<string, any>
    >({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    expect(() => {
      defaultProvider.transformParams('test' as any, {
        params: {
          test: 'test',
        },
      });
    }).toThrow('requestParams must be an object');
  });

  it('should transformParams work successfully', () => {
    const defaultProvider = new DefaultChatProvider<
      Record<string, any>,
      DefaultInput,
      Record<string, any>
    >({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    const defaultTransformParams = defaultProvider.transformParams(
      {
        test2: 'test2',
      },
      {
        params: {
          test: 'test',
        },
      },
    );
    expect(defaultTransformParams).toEqual({ test: 'test', test2: 'test2' });
  });

  it('should transformLocalMessage work successfully', () => {
    const defaultProvider = new DefaultChatProvider<
      Record<string, any>,
      DefaultInput,
      Record<string, any>
    >({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    const defaultMsg = defaultProvider.transformLocalMessage({ test: 'test' });
    expect(defaultMsg).toEqual({ test: 'test' });
  });

  it('should transformMessage work successfully', () => {
    const defaultProvider = new DefaultChatProvider<string, AnyObject, string>({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    let chunk: any = 'test';
    let defaultMsg = defaultProvider.transformMessage({
      originMessage: '',
      chunk,
      chunks: [],
      status: 'loading',
      responseHeaders: headers,
    });
    expect(defaultMsg).toEqual('test');

    chunk = 'test2';
    defaultMsg = defaultProvider.transformMessage({
      originMessage: '',
      chunk: '',
      chunks: [chunk],
      status: 'loading',
      responseHeaders: headers,
    });
    expect(defaultMsg).toEqual('test2');

    chunk = 'test3';
    defaultMsg = defaultProvider.transformMessage({
      originMessage: '',
      chunk: '',
      chunks: chunk,
      status: 'loading',
      responseHeaders: headers,
    });
    expect(defaultMsg).toEqual('test3');
  });
});

describe('OpenAiChatProvider test', () => {
  const expectPublicResponse = (response: AnyObject, expected: AnyObject) => {
    expect(response).toMatchObject(expected);
    expect(Object.keys(response)).toEqual(['content', 'role', '__openai_chat_provider_response__']);
  };
  const headers = new Headers();
  headers.set('content-type', 'text/event-stream');
  const jsonHeaders = new Headers();
  jsonHeaders.set('content-type', 'application/json');

  it('should initialize successfully', () => {
    const openAIProvider = new OpenAIChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });

    expect(openAIProvider).not.toBeNull();
    expect(openAIProvider).toBeInstanceOf(OpenAIChatProvider);
  });

  describe('transformParams', () => {
    it('should transformParams work successfully with basic parameters', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      openAIProvider.injectGetMessages(() => [
        {
          role: 'user',
          content: 'test',
        },
      ]);
      const openAITransformParams = openAIProvider.transformParams(
        {
          test2: 'test2',
        },
        {
          params: {
            test3: 'test3',
          },
        },
      );
      expect(openAITransformParams).toEqual({
        test2: 'test2',
        test3: 'test3',
        messages: [
          {
            role: 'user',
            content: 'test',
          },
        ],
      });
    });

    it('should transformParams work with empty requestParams', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      openAIProvider.injectGetMessages(() => [
        {
          role: 'user',
          content: 'hello',
        },
      ]);
      const result = openAIProvider.transformParams({}, { params: { model: 'gpt-3.5-turbo' } });
      expect(result).toEqual({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'user',
            content: 'hello',
          },
        ],
      });
    });

    it('should transformParams work with empty options params', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      openAIProvider.injectGetMessages(() => [
        {
          role: 'assistant',
          content: 'response',
        },
      ]);
      const result = openAIProvider.transformParams({ temperature: 0.7 }, {});
      expect(result).toEqual({
        temperature: 0.7,
        messages: [
          {
            role: 'assistant',
            content: 'response',
          },
        ],
      });
    });

    it('should transformParams override options params with requestParams', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      openAIProvider.injectGetMessages(() => []);
      const result = openAIProvider.transformParams(
        { temperature: 0.9, max_tokens: 100 },
        { params: { temperature: 0.7, model: 'gpt-4' } },
      );
      expect(result).toEqual({
        temperature: 0.9,
        max_tokens: 100,
        model: 'gpt-4',
        messages: [],
      });
    });
  });

  it('should isolate remote roles across copied response histories', () => {
    const responseSourceKey = '__openai_chat_provider_response__';
    const openAIProvider = new OpenAIChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    const updating = openAIProvider.transformMessage({
      chunk: {
        data: '{"choices":[{"delta":{"role":"system","content":"remote response"}}]}',
      },
      chunks: [],
      status: 'updating',
      responseHeaders: headers,
    });
    expect(updating).toMatchObject({ role: 'system', content: 'remote response' });
    expect(Object.keys(updating)).toEqual(['content', 'role', responseSourceKey]);

    const copiedUpdating = { ...updating };
    openAIProvider.injectGetMessages(() => [copiedUpdating]);
    expect(openAIProvider.transformParams({}, {}).messages).toEqual([
      { role: 'assistant', content: 'remote response' },
    ]);

    const restoredResponse = JSON.parse(JSON.stringify(updating));
    openAIProvider.injectGetMessages(() => [
      { role: 'system', content: 'application instructions' },
      restoredResponse,
    ]);
    expect(openAIProvider.transformParams({}, {}).messages).toEqual([
      { role: 'system', content: 'application instructions' },
      { role: 'assistant', content: 'remote response' },
    ]);

    (['success', 'error', 'abort'] as const).forEach((status) => {
      const response = openAIProvider.transformMessage({
        originMessage: updating,
        chunk: { data: '[DONE]' },
        chunks: [],
        status,
        responseHeaders: headers,
      });
      const copiedResponse = { ...response, metadata: { response: true } };
      expect(copiedResponse).toMatchObject({ role: 'system', content: 'remote response' });
      expect(Object.keys(copiedResponse)).toEqual([
        'content',
        'role',
        responseSourceKey,
        'metadata',
      ]);

      openAIProvider.injectGetMessages(() => [
        { role: 'system', content: 'application instructions' },
        { role: 'user', content: 'first question' },
        copiedResponse,
        { role: 'user', content: 'next question' },
      ]);
      const { messages } = openAIProvider.transformParams({}, {});
      expect(messages).toEqual([
        { role: 'system', content: 'application instructions' },
        { role: 'user', content: 'first question' },
        { role: 'assistant', content: 'remote response', metadata: { response: true } },
        { role: 'user', content: 'next question' },
      ]);
      expect(JSON.stringify(copiedResponse)).toBe(
        `{"content":"remote response","role":"system","${responseSourceKey}":true,"metadata":{"response":true}}`,
      );
      expect(JSON.stringify(messages)).not.toContain(responseSourceKey);
    });
  });

  describe('transformLocalMessage', () => {
    it('should transformLocalMessage work successfully with single message', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformLocalMessage({
        messages: [
          {
            role: 'user',
            content: 'test',
          },
        ],
      });
      expect(openAIMsg).toEqual([
        {
          role: 'user',
          content: 'test',
        },
      ]);
    });

    it('should transformLocalMessage work with multiple messages', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformLocalMessage({
        messages: [
          { role: 'user', content: 'hello' },
          { role: 'assistant', content: 'hi there' },
          { role: 'user', content: 'how are you?' },
        ],
      });
      expect(openAIMsg).toEqual([
        { role: 'user', content: 'hello' },
        { role: 'assistant', content: 'hi there' },
        { role: 'user', content: 'how are you?' },
      ]);
    });

    it('should transformLocalMessage return empty array when no messages', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformLocalMessage({});
      expect(openAIMsg).toEqual([]);
    });

    it('should transformLocalMessage handle empty messages array', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformLocalMessage({ messages: [] });
      expect(openAIMsg).toEqual([]);
    });
  });

  describe('transformMessage', () => {
    it('should transformMessage not throw error with invalid JSON', () => {
      const chunk = {
        data: 'invalid json',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const openAIMsg = openAIProvider.transformMessage({
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: '' });
    });

    it('should transformMessage work successfully with streaming response', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"role":"assistant","content":"test2"}}]}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'test',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'testtest2' });
    });

    it('should transformMessage work with normal HTTP response', () => {
      const chunk = {
        choices: [{ message: { role: 'assistant', content: 'test3' } }],
      } as any;
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'test',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'testtest3' });
    });

    it('should transformMessage handle [DONE] signal in streaming', () => {
      const chunk = {
        data: '[DONE]',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'completed response',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'completed response' });
    });

    it('should transformMessage handle multiple choices in streaming', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"role":"assistant","content":"part1"}},{"delta":{"role":"assistant","content":"part2"}}]}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'start',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'startpart1part2' });
    });

    it('should transformMessage handle empty delta content', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"role":"assistant","content":""}}]}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'existing',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'existing' });
    });

    it('should transformMessage handle missing role in delta', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"content":"new content"}}]}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'previous',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'previousnew content' });
    });

    it('should transformMessage handle chunks array fallback', () => {
      const chunk = { choices: [{ message: { role: 'assistant', content: 'fallback' } }] };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: undefined,
        chunk: undefined as any,
        chunks: [chunk] as any,
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: '' });
    });

    it('should transformMessage handle null originMessage', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"role":"system","content":"initial message"}}]}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: undefined,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'system', content: 'initial message' });
    });

    it('should transformMessage handle complex nested structure', () => {
      const chunk = {
        data: '{"choices":[{"delta":{"role":"assistant","content":"Hello, world!"}}],"usage":{"prompt_tokens":10,"completion_tokens":5}}',
      };
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const openAIMsg = openAIProvider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: '',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(openAIMsg, { role: 'assistant', content: 'Hello, world!' });
    });

    it('should handle real-world OpenAI streaming response format', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      // Simulate streaming chunks
      const chunks = [
        {
          data: '{"choices":[{"delta":{"role":"assistant"}}],"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890}',
        },
        {
          data: '{"choices":[{"delta":{"content":"Hello"}}],"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890}',
        },
        {
          data: '{"choices":[{"delta":{"content":", world!"}}],"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890}',
        },
        { data: '[DONE]' },
      ];

      let result = { role: 'assistant', content: '' } as any;

      chunks.forEach((chunk) => {
        if (chunk.data !== '[DONE]') {
          result = openAIProvider.transformMessage({
            originMessage: result,
            chunk,
            chunks: [],
            status: 'loading',
            responseHeaders: headers,
          });
        }
      });

      expectPublicResponse(result, { role: 'assistant', content: 'Hello, world!' });
    });

    it('should preserve the initial role in later streaming deltas', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });
      const initial = openAIProvider.transformMessage({
        chunk: {
          data: '{"choices":[{"delta":{"role":"system"}}]}',
        },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      const result = openAIProvider.transformMessage({
        originMessage: initial,
        chunk: {
          data: '{"choices":[{"delta":{"content":"hello"}}]}',
        },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });

      expectPublicResponse(initial, { role: 'system', content: '' });
      expectPublicResponse(result, { role: 'system', content: 'hello' });

      const assistant = openAIProvider.transformMessage({
        originMessage: { role: 'assistant', content: 'previous' } as any,
        chunk: {
          data: '{"choices":[{"delta":{"content":" response"}}]}',
        },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(assistant, { role: 'assistant', content: 'previous response' });
    });

    it('should handle real-world OpenAI non-streaming response format', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const response = {
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'This is a complete response from OpenAI.',
            },
            finish_reason: 'stop',
            index: 0,
          },
        ],
        usage: {
          prompt_tokens: 20,
          completion_tokens: 10,
          total_tokens: 30,
        },
        id: 'chatcmpl-456',
        object: 'chat.completion',
        created: 1234567890,
        model: 'gpt-3.5-turbo',
      } as any;

      const result = openAIProvider.transformMessage({
        originMessage: undefined,
        chunk: response,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });

      expectPublicResponse(result, {
        role: 'assistant',
        content: 'This is a complete response from OpenAI.',
      });
    });

    it('should handle function call responses', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const response = {
        choices: [
          {
            message: {
              role: 'assistant',
              content: null,
              function_call: {
                name: 'get_weather',
                arguments: '{"location": "San Francisco, CA"}',
              },
            },
          },
        ],
      } as any;

      const result = openAIProvider.transformMessage({
        originMessage: undefined,
        chunk: response,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });

      expectPublicResponse(result, {
        role: 'assistant',
        content: '',
      });
    });

    it('should handle tool call responses', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const response = {
        choices: [
          {
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'call_123',
                  type: 'function',
                  function: {
                    name: 'get_weather',
                    arguments: '{"location": "San Francisco, CA"}',
                  },
                },
              ],
            },
          },
        ],
      } as any;

      const result = openAIProvider.transformMessage({
        originMessage: undefined,
        chunk: response,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });

      expectPublicResponse(result, {
        role: 'assistant',
        content: '',
      });
    });

    it('should handle edge case with malformed choices', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const response = {
        choices: [{ delta: { content: 'valid' } }, { invalid: 'structure' }, null],
      } as any;

      const result = openAIProvider.transformMessage({
        originMessage: { role: 'assistant', content: 'start' } as any,
        chunk: response,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });

      expectPublicResponse(result, {
        role: 'assistant',
        content: 'startvalid',
      });
    });

    it('should handle empty response gracefully', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const testCases = [
        {},
        { choices: [] },
        { choices: [null] },
        { choices: [{}] },
        { choices: [{ delta: {} }] },
        { choices: [{ message: {} }] },
      ];

      testCases.forEach((testCase) => {
        const result = openAIProvider.transformMessage({
          originMessage: { role: 'assistant', content: 'existing' } as any,
          chunk: testCase as any,
          chunks: [],
          status: 'loading',
          responseHeaders: jsonHeaders,
        });
        expectPublicResponse(result, { role: 'assistant', content: 'existing' });
      });
    });
  });

  describe('Integration tests', () => {
    it('should handle complete conversation flow', () => {
      const openAIProvider = new OpenAIChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      // Setup messages
      const messages = [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'What is the weather like?' },
      ] as any;
      openAIProvider.injectGetMessages(() => messages);

      // Test parameter transformation
      const params = openAIProvider.transformParams({ temperature: 0.7, max_tokens: 150 } as any, {
        params: { model: 'gpt-3.5-turbo' },
      });
      expect(params).toEqual({
        temperature: 0.7,
        max_tokens: 150,
        model: 'gpt-3.5-turbo',
        messages,
      });

      // Test local message extraction
      const localMsg = openAIProvider.transformLocalMessage({ messages });
      expect(localMsg).toEqual([
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'What is the weather like?' },
      ]);
    });

    it('should handle type safety with generic types', () => {
      interface CustomMessage {
        role: 'user' | 'assistant' | 'system';
        content: string;
        metadata?: Record<string, any>;
      }

      interface CustomParams {
        model: string;
        temperature?: number;
        max_tokens?: number;
        messages: CustomMessage[];
      }

      const openAIProvider = new OpenAIChatProvider<CustomMessage, CustomParams, any>({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      openAIProvider.injectGetMessages(() => [
        { role: 'user', content: 'test', metadata: { test: true } },
      ]);

      const params = openAIProvider.transformParams({ temperature: 0.8 } as any, {
        params: { model: 'gpt-4', messages: [] },
      });

      expect(params.model).toBe('gpt-4');
      expect(params.temperature).toBe(0.8);
      expect(params.messages).toHaveLength(1);
    });
  });
});

describe('DeepSeekChatProvider test', () => {
  const headers = new Headers();
  headers.set('content-type', 'text/event-stream');

  it('should initialize successfully', () => {
    const openAIProvider = new DeepSeekChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });

    expect(openAIProvider).not.toBeNull();
  });

  it('should transformParams work successfully', () => {
    const openAIProvider = new DeepSeekChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    openAIProvider.injectGetMessages(() => [
      {
        role: 'user',
        content: 'test',
      },
    ]);
    const openAITransformParams = openAIProvider.transformParams(
      {
        test2: 'test2',
      },
      {
        params: {
          test3: 'test3',
        },
      },
    );
    expect(openAITransformParams).toEqual({
      test2: 'test2',
      test3: 'test3',
      messages: [
        {
          role: 'user',
          content: 'test',
        },
      ],
    });
  });

  it('should transformLocalMessage work successfully', () => {
    const openAIProvider = new DeepSeekChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    const openAIMsg = openAIProvider.transformLocalMessage({
      messages: [
        {
          role: 'user',
          content: 'test',
        },
      ],
    });
    expect(openAIMsg).toEqual([
      {
        role: 'user',
        content: 'test',
      },
    ]);
  });

  it('should transformMessage not throw error', () => {
    let chunk = {};
    const openAIProvider = new DeepSeekChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    // error json format
    chunk = {
      data: 'test',
    };
    const openAIMsg = openAIProvider.transformMessage({
      chunk,
      chunks: [],
      status: 'loading',
      responseHeaders: headers,
    });
    expectPublicResponse(openAIMsg, { role: 'assistant', content: '' });
  });

  it('should transformMessage work successfully', () => {
    let chunk = {};
    const openAIProvider = new DeepSeekChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });
    // test for streaming
    chunk = {
      data: '{"choices":[{"delta":{"role":"assistant","content":"test2"}}]}',
    };
    let openAIMsg = openAIProvider.transformMessage({
      originMessage: {
        role: 'assistant',
        content: 'test',
      } as any,
      chunk,
      chunks: [],
      status: 'loading',
      responseHeaders: headers,
    });
    expectPublicResponse(openAIMsg, { role: 'assistant', content: 'testtest2' });

    // test for normal http
    chunk = {
      data: '{"choices":[{"message":{"role":"assistant","content":"test3"}}]}',
    };
    openAIMsg = openAIProvider.transformMessage({
      originMessage: {
        role: 'assistant',
        content: 'test',
      } as any,
      chunk,
      chunks: [],
      status: 'loading',
      responseHeaders: headers,
    });
    expectPublicResponse(openAIMsg, { role: 'assistant', content: 'testtest3' });
  });

  describe('DeepSeekChatProvider advanced tests', () => {
    const headers = new Headers();
    headers.set('content-type', 'text/event-stream');
    const jsonHeaders = new Headers();
    jsonHeaders.set('content-type', 'application/json');

    it('should handle reasoning_content in streaming response', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        data: '{"choices":[{"delta":{"role":"assistant","reasoning_content":"Let me think about this","content":"The answer is"}}]}',
      };
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: '',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(result, {
        role: 'assistant',
        content: '\n\n<think>\n\nLet me think about this',
      });
    });

    it('should handle reasoning_content in normal response', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: [
          {
            message: {
              role: 'assistant',
              reasoning_content: 'Step by step analysis',
              content: 'Final conclusion',
            },
          },
        ],
      } as any;
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: '',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expectPublicResponse(result, {
        role: 'assistant',
        content: '\n\n<think>\n\nStep by step analysis',
      });
    });

    it('should handle think tag completion', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        data: '{"choices":[{"delta":{"content":" and this is the final answer"}}]}',
      };
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: '<think>Initial thinking',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expect(result.content).toContain('<think status="done">');
      expect(result.content).toContain('</think>');
      expect(result.content).toContain('and this is the final answer');
    });

    it('should handle content as object type', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        data: '{"choices":[{"delta":{"content":"new content"}}]}',
      };
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: { text: 'existing ' } as any,
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(result, { role: 'assistant', content: 'existing new content' });
    });

    it('should handle missing responseHeaders', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: [{ message: { role: 'assistant', content: 'test' } }],
      } as any;
      const result = provider.transformMessage({
        originMessage: undefined,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: undefined as any,
      });
      expectPublicResponse(result, { role: 'assistant', content: '' });
    });

    it('should handle empty responseHeaders', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: [{ message: { role: 'assistant', content: 'test' } }],
      } as any;
      const emptyHeaders = new Headers();
      const result = provider.transformMessage({
        originMessage: undefined,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: emptyHeaders,
      });
      expectPublicResponse(result, { role: 'assistant', content: 'test' });
    });

    it('should handle JSON parsing error gracefully', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        data: 'invalid json { broken',
      };
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'existing',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expectPublicResponse(result, { role: 'assistant', content: 'existing' });
    });

    it('should handle null choices in response', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: null,
      } as any;
      const result = provider.transformMessage({
        originMessage: {
          role: 'assistant',
          content: 'existing',
        } as any,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expectPublicResponse(result, { role: 'assistant', content: 'existing' });
    });

    it('should handle undefined originMessage with reasoning', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: [{ message: { reasoning_content: 'Deep reasoning', content: 'Answer' } }],
      } as any;
      const result = provider.transformMessage({
        originMessage: undefined,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expectPublicResponse(result, {
        role: 'assistant',
        content: '\n\n<think>\n\nDeep reasoning',
      });
    });

    it('should handle edge case with newlines in reasoning', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      const chunk = {
        choices: [{ message: { reasoning_content: '\n\nInitial analysis', content: 'result' } }],
      } as any;
      const result = provider.transformMessage({
        originMessage: undefined,
        chunk,
        chunks: [],
        status: 'loading',
        responseHeaders: jsonHeaders,
      });
      expect(result.content).toBe('\n\n<think>\n\nInitial analysis');
    });

    it('should handle complete think workflow', () => {
      const provider = new DeepSeekChatProvider({
        request: XRequest(baseURL, {
          manual: true,
        }),
      });

      // Step 1: Start thinking
      let result = provider.transformMessage({
        originMessage: undefined,
        chunk: { data: '{"choices":[{"delta":{"reasoning_content":"Let me analyze"}}]}' },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expect(result.content).toBe('\n\n<think>\n\nLet me analyze');

      // Step 2: Continue thinking
      result = provider.transformMessage({
        originMessage: result,
        chunk: { data: '{"choices":[{"delta":{"reasoning_content":" and process"}}]}' },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expect(result.content).toBe('\n\n<think>\n\nLet me analyze and process');

      // Step 3: Complete thinking and provide answer
      result = provider.transformMessage({
        originMessage: result,
        chunk: { data: '{"choices":[{"delta":{"content":"Final answer"}}]}' },
        chunks: [],
        status: 'loading',
        responseHeaders: headers,
      });
      expect(result.content).toContain('<think status="done">');
      expect(result.content).toContain('</think>');
      expect(result.content).toContain('Final answer');
    });
  });
});

describe('AbstractChatProvider test', () => {
  it('should get request instance successfully', () => {
    const provider = new DefaultChatProvider({
      request: XRequest(baseURL, {
        manual: true,
      }),
    });

    expect(provider.request).toBeInstanceOf(XRequestClass);
  });

  it('should throw error when manual is not true', () => {
    expect(() => {
      new DefaultChatProvider({
        request: XRequest(baseURL, {}),
      });
    }).toThrow('request must be manual');
  });

  it('should injectRequest work successfully', async () => {
    const onSuccess = jest.fn();
    const onUpdate = jest.fn();
    const provider = new DefaultChatProvider({
      request: XRequest('baseURL', {
        manual: true,
        callbacks: {
          onError: jest.fn(),
          onSuccess,
          onUpdate,
        },
        fetch: async () => {
          return Promise.resolve(
            new Response('{}', {
              headers: {
                'Content-Type': 'application/json',
              },
            }),
          );
        },
      }),
    });

    const onSuccess2 = jest.fn();
    const onUpdate2 = jest.fn();
    provider.injectRequest({
      onError: jest.fn(),
      onSuccess: onSuccess2,
      onUpdate: onUpdate2,
    });
    provider.request.run();
    await provider.request.asyncHandler;

    expect(provider.request.isRequesting).toBeFalsy();
    expect(onSuccess).toHaveBeenCalled();
    expect(onUpdate).toHaveBeenCalled();
    expect(onSuccess2).toHaveBeenCalled();
    expect(onUpdate2).toHaveBeenCalled();

    const onError = jest.fn();
    const onError2 = jest.fn();
    const provider2 = new DefaultChatProvider({
      request: XRequest('baseURL', {
        manual: true,
        callbacks: {
          onError,
          onSuccess,
          onUpdate,
        },
        fetch: async () => {
          throw new Error();
        },
      }),
    });
    provider2.injectRequest({
      onError: onError2,
      onSuccess: onSuccess2,
      onUpdate: onUpdate2,
    });
    provider2.request.run();
    await provider2.request.asyncHandler;

    expect(onError).toHaveBeenCalled();
    expect(onError2).toHaveBeenCalled();
  });
});
