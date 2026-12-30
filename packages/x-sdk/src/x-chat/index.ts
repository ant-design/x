import { useEvent } from '@rc-component/util';
import React, { useEffect, useState } from 'react';
import type { AnyObject } from '../_util/type';
import { AbstractChatProvider } from '../chat-providers';
import { ConversationData } from '../x-conversations';
import { AbstractXRequestClass } from '../x-request';
import type { SSEOutput } from '../x-stream';
import { ConversationKey, useChatStore } from './store';

export type SimpleType = string | number | boolean | object;

enum MessageStatusEnum {
  local = 'local',
  loading = 'loading',
  updating = 'updating',
  success = 'success',
  error = 'error',
  abort = 'abort',
}

export type MessageStatus = `${MessageStatusEnum}`;

type RequestPlaceholderFn<Input, Message> = (
  requestParams: Partial<Input>,
  info: { messages: Message[] },
) => Message;

type RequestFallbackFn<Input, MessageInfo, Message> = (
  requestParams: Partial<Input>,
  info: { error: Error; errorInfo?: any; messages: Message[]; messageInfo: MessageInfo },
) => Message | Promise<Message>;

export type RequestParams<Message> = {
  [Key: PropertyKey]: Message;
} & AnyObject;

export interface XChatConfig<
  ChatMessage extends SimpleType = string,
  BubbleMessage extends SimpleType = ChatMessage,
  Input = ChatMessage,
  Output = ChatMessage,
> {
  provider?: AbstractChatProvider<ChatMessage, Input, Output>;
  conversationKey?: ConversationData['key'];
  defaultMessages?:
    | DefaultMessageInfo<ChatMessage>[]
    | ((info: {
        conversationKey?: ConversationData['key'];
      }) => Promise<DefaultMessageInfo<ChatMessage>[]>)
    | ((info?: { conversationKey?: ConversationData['key'] }) => DefaultMessageInfo<ChatMessage>[]);
  /** Convert agent message to bubble usage message type */
  parser?: (message: ChatMessage) => BubbleMessage | BubbleMessage[];
  requestPlaceholder?: ChatMessage | RequestPlaceholderFn<Input, ChatMessage>;
  requestFallback?: ChatMessage | RequestFallbackFn<Input, MessageInfo<ChatMessage>, ChatMessage>;
}

export interface MessageInfo<Message extends SimpleType> {
  id: number | string;
  message: Message;
  status: MessageStatus;
  extraInfo?: AnyObject;
}

export type DefaultMessageInfo<Message extends SimpleType> = Pick<MessageInfo<Message>, 'message'> &
  Partial<Omit<MessageInfo<Message>, 'message'>>;

export type RequestResultObject<Message> = {
  message: Message | Message[];
  status: MessageStatus;
};

export type StandardRequestResult<Message extends SimpleType> = Omit<
  RequestResultObject<Message>,
  'message' | 'status'
> & {
  message: Message;
  status?: MessageStatus;
};

function toArray<T>(item: T | T[]): T[] {
  return Array.isArray(item) ? item : [item];
}

const IsRequestingMap = new Map<ConversationKey, boolean>();
const generateConversationKey = () => Symbol('ConversationKey');

// Shared by all hooks: messages are kept by conversationKey and outlive the component,
// so a counter per component would hand out the same ids again after a remount.
let messageIndex = 0;

export default function useXChat<
  ChatMessage extends SimpleType = string,
  ParsedMessage extends SimpleType = ChatMessage,
  Input = RequestParams<ChatMessage>,
  Output = SSEOutput,
>(config: XChatConfig<ChatMessage, ParsedMessage, Input, Output>) {
  const {
    defaultMessages,
    requestFallback,
    requestPlaceholder,
    parser,
    provider,
    conversationKey: originalConversationKey,
  } = config;

  // ========================= Agent Messages =========================
  const requestHandlerRef =
    React.useRef<AbstractXRequestClass<Input, Output, ChatMessage>>(undefined);
  const [isRequesting, setIsRequesting] = useState<boolean>(false);

  const [conversationKey, setConversationKey] = useState(
    originalConversationKey || generateConversationKey(),
  );

  // 消息队列：存储会话切换后的待发送消息
  const messageQueueRef = React.useRef<
    Map<
      string | symbol,
      Array<{
        requestParams: Partial<Input>;
        opts?: { extraInfo: AnyObject };
      }>
    >
  >(new Map());

  useEffect(() => {
    if (originalConversationKey) {
      setConversationKey(originalConversationKey);
    }
  }, [originalConversationKey]);

  const {
    messages,
    isDefaultMessagesRequesting,
    removeMessage,
    setMessages,
    getMessages,
    setMessage,
  } = useChatStore<MessageInfo<ChatMessage>>(async () => {
    const messageList =
      typeof defaultMessages === 'function'
        ? await defaultMessages({ conversationKey: originalConversationKey })
        : defaultMessages;
    return (messageList || []).map((info, index) => ({
      id: `default_${index}`,
      status: 'local',
      ...info,
    }));
  }, conversationKey);

  const createMessage = (message: ChatMessage, status: MessageStatus, extraInfo?: AnyObject) => {
    // Skip ids that are already used by restored messages, e.g. history from defaultMessages
    const usedIds = new Set(getMessages().map((info) => info.id));
    while (usedIds.has(`msg_${messageIndex}`)) {
      messageIndex += 1;
    }
    const msg: MessageInfo<ChatMessage> = {
      id: `msg_${messageIndex}`,
      message,
      status,
    };
    if (extraInfo) {
      msg.extraInfo = extraInfo;
    }
    messageIndex += 1;

    return msg;
  };

  // ========================= BubbleMessages =========================
  const parsedMessages = React.useMemo(() => {
    const list: MessageInfo<ParsedMessage>[] = [];

    messages.forEach((agentMsg) => {
      const rawParsedMsg = parser ? parser(agentMsg.message) : agentMsg.message;
      const bubbleMsgs = toArray(rawParsedMsg as ParsedMessage);

      bubbleMsgs.forEach((bubbleMsg, bubbleMsgIndex) => {
        let key = agentMsg.id;
        if (bubbleMsgs.length > 1) {
          key = `${key}_${bubbleMsgIndex}`;
        }

        list.push({
          id: key,
          message: bubbleMsg,
          status: agentMsg.status,
        });
      });
    });

    return list;
  }, [messages]);

  // ============================ Request =============================
  const getFilteredMessages = (msgs: MessageInfo<ChatMessage>[]) =>
    msgs.filter((info) => info.status !== 'loading').map((info) => info.message);

  provider?.injectGetMessages(() => {
    return getFilteredMessages(getMessages());
  });
  requestHandlerRef.current = provider?.request;
  // For agent to use. Will filter out loading and error message
  const getRequestMessages = () => getFilteredMessages(getMessages());

  const innerOnRequest = (
    requestParams: Partial<Input>,
    opts?: {
      updatingId?: number | string;
      reload?: boolean;
      extraInfo?: AnyObject;
    },
  ) => {
    if (!provider) {
      return;
    }
    const { updatingId, reload } = opts || {};
    let loadingMsgId: number | string | null | undefined = null;
    const localMessage = provider.transformLocalMessage(requestParams);
    const messages = (Array.isArray(localMessage) ? localMessage : [localMessage]).map((message) =>
      createMessage(message, 'local', opts?.extraInfo),
    );
    if (reload) {
      loadingMsgId = updatingId;
      setMessages((ori: MessageInfo<ChatMessage>[]) => {
        const nextMessages = [...ori];
        if (requestPlaceholder) {
          let placeholderMsg: ChatMessage;
          if (typeof requestPlaceholder === 'function') {
            // typescript has bug that not get real return type when use `typeof function` check
            placeholderMsg = (requestPlaceholder as RequestPlaceholderFn<Input, ChatMessage>)(
              requestParams,
              {
                messages: getFilteredMessages(nextMessages),
              },
            );
          } else {
            placeholderMsg = requestPlaceholder;
          }
          nextMessages.forEach((info) => {
            if (info.id === updatingId) {
              info.status = 'loading';
              info.message = placeholderMsg;
              if (opts?.extraInfo) {
                info.extraInfo = opts?.extraInfo;
              }
            }
          });
        }
        return nextMessages;
      });
    } else {
      // Add placeholder message

      setMessages((ori: MessageInfo<ChatMessage>[]) => {
        let nextMessages = [...ori, ...messages];
        if (requestPlaceholder) {
          let placeholderMsg: ChatMessage;
          if (typeof requestPlaceholder === 'function') {
            // typescript has bug that not get real return type when use `typeof function` check
            placeholderMsg = (requestPlaceholder as RequestPlaceholderFn<Input, ChatMessage>)(
              requestParams,
              {
                messages: getFilteredMessages(nextMessages),
              },
            );
          } else {
            placeholderMsg = requestPlaceholder;
          }
          const loadingMsg = createMessage(placeholderMsg, 'loading');
          loadingMsgId = loadingMsg.id;

          nextMessages = [...nextMessages, loadingMsg];
        }

        return nextMessages;
      });
    }

    // Request
    let updatingMsgId: number | string | null | undefined = null;
    const updateMessage = (
      status: MessageStatus,
      chunk: Output,
      chunks: Output[],
      responseHeaders: Headers,
    ) => {
      let msg = getMessages().find((info) => info.id === updatingMsgId);
      if (!msg) {
        if (reload && updatingId) {
          msg = getMessages().find((info) => info.id === updatingId);
          if (msg) {
            msg.status = status;
            msg.message = provider.transformMessage({ chunk, status, chunks, responseHeaders });
            setMessages((ori: MessageInfo<ChatMessage>[]) => {
              return [...ori];
            });
            updatingMsgId = msg.id;
          }
        } else {
          // Create if not exist
          const transformData = provider.transformMessage({
            chunk,
            status,
            chunks,
            responseHeaders,
          });
          msg = createMessage(transformData, status);
          setMessages((ori: MessageInfo<ChatMessage>[]) => {
            const oriWithoutPending = ori.filter(
              (info: { id: string | number | null | undefined }) => info.id !== loadingMsgId,
            );
            return [...oriWithoutPending, msg!];
          });
          updatingMsgId = msg.id;
        }
      } else {
        // Update directly
        setMessages((ori: MessageInfo<ChatMessage>[]) => {
          return ori.map((info: MessageInfo<ChatMessage>) => {
            if (info.id === updatingMsgId) {
              const transformData = provider.transformMessage({
                originMessage: info.message,
                chunk,
                chunks,
                status,
                responseHeaders,
              });
              return {
                ...info,
                message: transformData,
                status,
              };
            }
            return info;
          });
        });
      }
      msg = getMessages().find((info) => info.id === updatingMsgId) || msg;
      return msg;
    };
    provider.injectRequest({
      onUpdate: (chunk: Output, headers: Headers) => {
        const msg = updateMessage('updating', chunk, [], headers);
        return msg;
      },
      onSuccess: (chunks: Output[], headers: Headers) => {
        setIsRequesting(false);
        conversationKey && IsRequestingMap.delete(conversationKey);
        const msg = updateMessage('success', undefined as Output, chunks, headers);
        return msg;
      },
      onError: async (error: Error, errorInfo: any) => {
        setIsRequesting(false);
        conversationKey && IsRequestingMap.delete(conversationKey);
        let fallbackMsg: ChatMessage;
        if (requestFallback) {
          // Update as error
          if (typeof requestFallback === 'function') {
            // typescript has bug that not get real return type when use `typeof function` check
            const messages = getRequestMessages();
            const msg = getMessages().find(
              (info) => info.id === loadingMsgId || info.id === updatingMsgId,
            );

            fallbackMsg = await (
              requestFallback as RequestFallbackFn<Input, MessageInfo<ChatMessage>, ChatMessage>
            )(requestParams, {
              error,
              errorInfo,
              messageInfo: msg as MessageInfo<ChatMessage>,
              messages,
            });
          } else {
            fallbackMsg = requestFallback;
          }
          setMessages((ori: MessageInfo<ChatMessage>[]) => [
            ...ori.filter(
              (info: { id: string | number | null | undefined }) =>
                info.id !== loadingMsgId && info.id !== updatingMsgId,
            ),
            createMessage(fallbackMsg, error.name === 'AbortError' ? 'abort' : 'error'),
          ]);
        } else {
          // Remove directly
          fallbackMsg = getMessages().find(
            (info) => info.id !== loadingMsgId && info.id !== updatingMsgId,
          ) as ChatMessage;
          setMessages((ori: MessageInfo<ChatMessage>[]) => {
            return ori.map((info: MessageInfo<ChatMessage>) => {
              if (info.id === loadingMsgId || info.id === updatingMsgId) {
                return {
                  ...info,
                  status: error.name === 'AbortError' ? 'abort' : 'error',
                };
              }
              return info;
            });
          });
        }
        return fallbackMsg;
      },
    });
    setIsRequesting(true);
    conversationKey && IsRequestingMap.set(conversationKey, true);
    provider.request.run(provider.transformParams(requestParams, provider.request.options));
  };

  const onRequest = useEvent((requestParams: Partial<Input>, opts?: { extraInfo: AnyObject }) => {
    if (!provider) {
      throw new Error('provider is required');
    }
    innerOnRequest(requestParams, opts);
  });

  const onReload = (
    id: string | number,
    requestParams: Partial<Input>,
    opts?: { extraInfo: AnyObject },
  ) => {
    if (!provider) {
      throw new Error('provider is required');
    }
    if (!id || !getMessages().find((info) => info.id === id)) {
      throw new Error(`message [${id}] is not found`);
    }
    innerOnRequest(requestParams, {
      updatingId: id,
      reload: true,
      extraInfo: opts?.extraInfo,
    });
  };

  // 会话切换完成后处理消息队列
  const processMessageQueue = React.useCallback(() => {
    const requestParamsList = messageQueueRef.current.get(conversationKey);
    if (requestParamsList && requestParamsList.length > 0) {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        requestParamsList.forEach(({ requestParams, opts }) => {
          onRequest(requestParams, opts);
        });
        messageQueueRef.current.delete(conversationKey);
      });
    }
  }, [conversationKey, onRequest]);

  useEffect(() => {
    if (!isDefaultMessagesRequesting) {
      processMessageQueue();
    }
  }, [isDefaultMessagesRequesting]);

  // 添加消息到队列，等待会话切换完成后发送
  const queueRequest = (
    currentConversationKey: string | symbol,
    requestParams: Partial<Input>,
    opts?: { extraInfo: AnyObject },
  ) => {
    if (!messageQueueRef.current.has(currentConversationKey)) {
      messageQueueRef.current.set(currentConversationKey, []);
    }
    messageQueueRef.current.get(currentConversationKey)!.push({
      requestParams,
      opts,
    });
  };

  return {
    onRequest,
    isDefaultMessagesRequesting,
    messages,
    parsedMessages,
    setMessages,
    removeMessage,
    setMessage,
    abort: () => {
      if (!provider) {
        throw new Error('provider is required');
      }
      requestHandlerRef.current?.abort();
    },
    isRequesting: conversationKey ? IsRequestingMap?.get(conversationKey) || false : isRequesting,
    onReload,
    queueRequest,
  } as const;
}
