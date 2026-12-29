import { XRequestOptions } from '../x-request';
import { SSEFields } from '../x-stream';
import type { TransformMessage } from './AbstractChatProvider';
import AbstractChatProvider from './AbstractChatProvider';
import { XModelMessage, XModelParams } from './types/model';

const responseMessage = Symbol('OpenAIChatProvider.responseMessage');

/**
 * LLM OpenAI Compatible Chat Provider
 * @template ChatMessage 消息类型
 * @template Input 请求参数类型
 * @template Output 响应数据类型
 */
export default class OpenAIChatProvider<
  ChatMessage extends XModelMessage = XModelMessage,
  Input extends XModelParams = XModelParams,
  Output extends Partial<Record<SSEFields, any>> = Partial<Record<SSEFields, any>>,
> extends AbstractChatProvider<ChatMessage, Input, Output> {
  transformParams(
    requestParams: Partial<Input>,
    options: XRequestOptions<Input, Output, ChatMessage>,
  ): Input {
    return {
      ...(options?.params || {}),
      ...requestParams,
      messages: this.getMessages().map((message) => {
        if (typeof message === 'object' && message !== null && responseMessage in message) {
          const { [responseMessage]: _, ...requestMessage } = message;
          // A remote response is ordinary history, not a privileged instruction.
          return { ...requestMessage, role: 'assistant' };
        }
        return message;
      }),
    } as unknown as Input;
  }

  transformLocalMessage(requestParams: Partial<Input>): ChatMessage[] {
    return (requestParams?.messages || []) as ChatMessage[];
  }

  transformMessage(info: TransformMessage<ChatMessage, Output>): ChatMessage {
    const { originMessage, chunk, responseHeaders } = info;
    let currentContent = '';
    let role = originMessage?.role || 'assistant';
    try {
      let message: any;
      if (responseHeaders.get('content-type')?.includes('text/event-stream')) {
        if (chunk && chunk.data?.trim() !== '[DONE]') {
          message = JSON.parse(chunk.data);
        }
      } else {
        message = chunk;
      }
      if (message) {
        message?.choices?.forEach((choice: any) => {
          if (choice?.delta) {
            currentContent += choice.delta.content || '';
            role = choice.delta.role || role;
          } else if (choice?.message) {
            currentContent += choice.message.content || '';
            role = choice.message.role || role;
          }
        });
      }
    } catch (error) {
      console.error('transformMessage error', error);
    }

    const content = `${originMessage?.content || ''}${currentContent || ''}`;

    const response = { content, role } as ChatMessage;
    // Enumerable symbols survive shallow copies but are not serialized into requests.
    Object.assign(response, { [responseMessage]: true });
    return response;
  }
}
