import React, { createRef } from 'react';
import { fireEvent, render, waitFor } from '../../../tests/utils';
import type { SenderRef, SlotConfigType } from '../index';
import Sender from '../index';

const textSlotConfig: SlotConfigType = { type: 'text', value: 'Text Value' };

const inputSlotConfig: SlotConfigType = {
  type: 'input',
  key: 'input1',
  props: { placeholder: 'Enter input' },
};

const inputSlotConfigWithValue: SlotConfigType = {
  type: 'input',
  key: 'input2',
  props: { defaultValue: 'Input Value', placeholder: 'Enter input 2' },
};

const contentSlotConfig: SlotConfigType = {
  type: 'content',
  key: 'content1',
  props: { placeholder: 'Enter content' },
};

const contentSlotConfigWithValue: SlotConfigType = {
  type: 'content',
  key: 'content2',
  props: { defaultValue: 'Content Value', placeholder: 'Enter content 2' },
};

const selectSlotConfig: SlotConfigType = {
  type: 'select',
  key: 'select1',
  props: { options: ['A', 'B'], placeholder: 'Select option' },
};

const selectSlotConfigWithValue: SlotConfigType = {
  type: 'select',
  key: 'select2',
  props: { options: ['A', 'B'], defaultValue: 'A', placeholder: 'Select option 2' },
};

const tagSlotConfig: SlotConfigType = {
  type: 'tag',
  key: 'tag1',
  props: { value: 'tag1', label: 'Tag Label' },
};

const customSlotConfig: SlotConfigType = {
  type: 'custom',
  key: 'custom1',
  props: {
    defaultValue: 'Custom Value',
  },
  customRender: (value: any, onChange: (value: any) => void) => (
    <button type="button" data-testid="custom-btn" onClick={() => onChange('Custom Value Change')}>
      {value || 'Custom'}
    </button>
  ),
  formatResult: (v: any) => `[${v}]`,
};

const contentSlotConfigWithFormat: SlotConfigType = {
  type: 'content',
  key: 'content_fmt',
  props: { defaultValue: 'Content Value', placeholder: 'Enter content' },
  formatResult: (v: any) => `[formatted:${v}]`,
};

const errorTypeSlotConfig: any = {
  type: 'error',
  key: 'error1',
};

interface MockRange {
  startContainer: HTMLElement;
  endContainer: HTMLElement;
  startOffset: number;
  endOffset: number;
  collapsed: boolean;
  collapse: jest.MockedFunction<() => void>;
  selectNodeContents: jest.MockedFunction<(node: Node) => void>;
  insertNode: jest.MockedFunction<(node: Node) => void>;
  setStart: jest.MockedFunction<(node: Node, offset: number) => void>;
  setEnd: jest.MockedFunction<(node: Node, offset: number) => void>;
  setStartAfter: jest.MockedFunction<(node: Node) => void>;
  setEndAfter: jest.MockedFunction<(node: Node) => void>;
  cloneRange: jest.MockedFunction<() => MockRange>;
  toString: any;
  deleteContents: jest.MockedFunction<() => void>;
}

// Mock 配置工具函数
const createMockRange = (config: Partial<MockRange> = {}): MockRange => {
  const mockRange: MockRange = {
    startContainer: document.createElement('div'),
    endContainer: document.createElement('div'),
    startOffset: 0,
    collapsed: false,
    endOffset: 0,
    collapse: jest.fn(),
    selectNodeContents: jest.fn(),
    deleteContents: jest.fn(),
    insertNode: jest.fn(),
    setStart: jest.fn(),
    setEnd: jest.fn(),
    setStartAfter: jest.fn(),
    setEndAfter: jest.fn(),
    cloneRange: jest.fn(),
    toString: jest.fn(() => ''),
    ...config,
  };

  // 修复自引用问题
  mockRange.cloneRange = jest.fn(() => mockRange);

  return mockRange;
};

const setupDOMMocks = (selectionConfig: any = {}, rangeConfig: Partial<MockRange> = {}) => {
  // Mock document.createRange
  if (!document.createRange) {
    document.createRange = jest.fn(
      () =>
        ({
          setStart: jest.fn(),
          insertNode: jest.fn(),
          collapse: jest.fn(),
          selectNodeContents: jest.fn(),
          commonAncestorContainer: document.body,
          cloneContents: jest.fn(),
          cloneRange: jest.fn(),
          deleteContents: jest.fn(),
          extractContents: jest.fn(),
          setEnd: jest.fn(),
          setEndAfter: jest.fn(),
          setEndBefore: jest.fn(),
          setStartAfter: jest.fn(),
          setStartBefore: jest.fn(),
          surroundContents: jest.fn(),
          detach: jest.fn(),
          getBoundingClientRect: jest.fn(),
          getClientRects: jest.fn(),
          toString: jest.fn(),
        }) as unknown as Range,
    );
  }

  // 创建 mock range
  const mockRange = createMockRange(rangeConfig);

  // Mock window.getSelection
  Object.defineProperty(window, 'getSelection', {
    value: () => ({
      rangeCount: 1,
      getRangeAt: () => mockRange,
      deleteContents: jest.fn(),
      removeAllRanges: jest.fn(),
      addRange: jest.fn(),
      collapse: jest.fn(),
      selectAllChildren: jest.fn(),
      ...selectionConfig,
    }),
    writable: true,
  });

  return { mockRange };
};

describe('Sender Slot Component', () => {
  // Set up global DOM API mock
  beforeEach(() => {
    setupDOMMocks();
  });
  it('disables the slot editor and restores it when enabled', () => {
    const slotConfig = [textSlotConfig];
    const onChange = jest.fn();
    const onSubmit = jest.fn();
    const { getByRole, rerender } = render(
      <Sender slotConfig={slotConfig} disabled onChange={onChange} onSubmit={onSubmit} />,
    );
    const editor = getByRole('textbox');
    expect(editor).toHaveAttribute('contenteditable', 'false');
    expect(editor).toHaveAttribute('tabindex', '-1');
    expect(editor).toHaveAttribute('aria-disabled', 'true');

    onChange.mockClear();
    fireEvent.input(editor);
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onChange).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<Sender slotConfig={slotConfig} onChange={onChange} onSubmit={onSubmit} />);
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(editor).toHaveAttribute('tabindex', '0');
    expect(editor).not.toHaveAttribute('aria-disabled');
    onChange.mockClear();
    fireEvent.input(editor);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('keeps the editor disabled after starting a composition', () => {
    const slotConfig = [textSlotConfig];
    const onSubmit = jest.fn();
    const onChange = jest.fn();
    const attributes = { tabIndex: 1, 'aria-disabled': false };
    const { getByRole, rerender } = render(<Sender slotConfig={slotConfig} onSubmit={onSubmit} />);
    const editor = getByRole('textbox');
    fireEvent.compositionStart(editor);

    rerender(
      <Sender
        {...attributes}
        slotConfig={slotConfig}
        disabled
        onSubmit={onSubmit}
        onChange={onChange}
      />,
    );
    expect(editor).toHaveAttribute('contenteditable', 'false');
    expect(editor).toHaveAttribute('tabindex', '-1');
    onChange.mockClear();
    fireEvent.input(editor);
    expect(onChange).not.toHaveBeenCalled();

    // A browser may stop composition on disable without an end event.
    rerender(<Sender slotConfig={slotConfig} onSubmit={onSubmit} />);
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('disables built-in slots and restores them without losing edits', async () => {
    const slotConfig = [contentSlotConfigWithValue, inputSlotConfigWithValue, selectSlotConfig];
    const onChange = jest.fn();
    const onSubmit = jest.fn();
    const ref = createRef<SenderRef>();
    const { container, getByText, getByPlaceholderText, queryByText, rerender } = render(
      <Sender ref={ref} slotConfig={slotConfig} onChange={onChange} onSubmit={onSubmit} />,
    );
    const content = container.querySelector('.ant-sender-slot-content[data-slot-key="content2"]')!;
    const input = getByPlaceholderText('Enter input 2') as HTMLInputElement;
    const select = container.querySelector('[data-placeholder="Select option"]')!;
    const editor = ref.current!.inputElement as HTMLElement;

    content.textContent = 'Edited content';
    fireEvent.input(content);
    fireEvent.change(input, { target: { value: 'Edited input' } });

    rerender(
      <Sender ref={ref} slotConfig={slotConfig} disabled onChange={onChange} onSubmit={onSubmit} />,
    );
    expect(content).toHaveAttribute('contenteditable', 'false');
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute('tabindex', '-1');
    expect(content).toHaveTextContent('Edited content');
    expect(input.value).toBe('Edited input');
    onChange.mockClear();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(select);
    expect(queryByText('B')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<Sender ref={ref} slotConfig={slotConfig} onChange={onChange} onSubmit={onSubmit} />);
    expect(content).toHaveAttribute('contenteditable', 'true');
    expect(input).not.toBeDisabled();
    expect(input).toHaveAttribute('tabindex', '0');
    expect(content).toHaveTextContent('Edited content');
    expect(input.value).toBe('Edited input');
    fireEvent.change(input, { target: { value: 'Enabled input' } });
    fireEvent.click(select);
    fireEvent.click(await waitFor(() => getByText('B')));
    expect(input.value).toBe('Enabled input');
    expect(select).toHaveTextContent('B');
    fireEvent.keyDown(editor, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('keeps initially disabled built-in slots disabled without affecting custom slots', () => {
    const slotConfig = [contentSlotConfig, inputSlotConfig, selectSlotConfig, customSlotConfig];
    const onSubmit = jest.fn();
    const { container, getByPlaceholderText, queryByText, getByTestId, rerender } = render(
      <Sender slotConfig={slotConfig} disabled onSubmit={onSubmit} />,
    );
    const content = container.querySelector('.ant-sender-slot-content')!;
    const input = getByPlaceholderText('Enter input');
    const select = container.querySelector('[data-placeholder="Select option"]')!;
    expect(content).toHaveAttribute('contenteditable', 'false');
    expect(input).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(select);
    expect(queryByText('B')).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(getByTestId('custom-btn')).not.toBeDisabled();
    rerender(<Sender slotConfig={slotConfig} onSubmit={onSubmit} />);
    expect(content).toHaveAttribute('contenteditable', 'true');
    expect(input).not.toBeDisabled();
  });

  it('ignores selection from a menu opened just before disabling', async () => {
    const slotConfig = [selectSlotConfig];
    const onChange = jest.fn();
    const { container, getByText, queryByText, rerender } = render(
      <Sender slotConfig={slotConfig} onChange={onChange} />,
    );
    const select = container.querySelector('[data-placeholder="Select option"]')!;
    fireEvent.click(select);
    await waitFor(() => getByText('B'));
    rerender(<Sender slotConfig={slotConfig} disabled onChange={onChange} />);
    onChange.mockClear();
    const option = queryByText('B');
    if (option) fireEvent.click(option);
    expect(select).not.toHaveTextContent('B');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps an initially disabled empty skill non-editable until enabled', () => {
    const slotConfig: SlotConfigType[] = [];
    const skill = { value: 'test-skill', title: 'Test Skill' };
    const { container, rerender } = render(
      <Sender slotConfig={slotConfig} skill={skill} placeholder="Enter text" disabled />,
    );
    const skillDom = container.querySelector('.ant-sender-skill-empty')!;
    expect(skillDom).toHaveAttribute('contenteditable', 'false');
    rerender(<Sender slotConfig={slotConfig} skill={skill} placeholder="Enter text" />);
    expect(skillDom).toHaveAttribute('contenteditable', 'true');
    rerender(<Sender slotConfig={slotConfig} skill={skill} placeholder="Enter text" disabled />);
    expect(skillDom).toHaveAttribute('contenteditable', 'false');
  });

  it.each([true, false])(
    'blocks skill removal while Sender is disabled (initially disabled: %s)',
    (initiallyDisabled) => {
      const slotConfig: SlotConfigType[] = [];
      const onChange = jest.fn();
      const onClose = jest.fn();
      const skill = { value: 'test-skill', title: 'Test Skill', closable: { onClose } };
      const { getByRole, queryByText, rerender } = render(
        <Sender
          slotConfig={slotConfig}
          skill={skill}
          onChange={onChange}
          disabled={initiallyDisabled}
        />,
      );
      const close = getByRole('button', { name: 'Close skill' });
      rerender(<Sender slotConfig={slotConfig} skill={skill} onChange={onChange} disabled />);
      onChange.mockClear();
      fireEvent.click(close);
      expect(queryByText('Test Skill')).toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(close).toHaveAttribute('aria-disabled', 'true');
      expect(close).toHaveAttribute('tabindex', '-1');

      rerender(<Sender slotConfig={slotConfig} skill={skill} onChange={onChange} />);
      expect(close).not.toHaveAttribute('aria-disabled', 'true');
      expect(close).toHaveAttribute('tabindex', '0');
      fireEvent.click(close);
      expect(queryByText('Test Skill')).not.toBeInTheDocument();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('should render all slot types correctly', async () => {
    const onChange = jest.fn();
    const slotConfig = [
      textSlotConfig,
      inputSlotConfig,
      selectSlotConfigWithValue,
      inputSlotConfigWithValue,
      contentSlotConfigWithValue,
      contentSlotConfig,
      selectSlotConfig,
      tagSlotConfig,
      customSlotConfig,
    ];
    const { getByText, getByTestId, getByPlaceholderText, getByDisplayValue } = render(
      <Sender slotConfig={slotConfig} onChange={onChange} />,
    );
    expect(getByText('Text Value')).toBeInTheDocument();

    expect(getByDisplayValue('Input Value')).toBeInTheDocument();
    expect(getByText('Content Value')).toBeInTheDocument();
    expect(getByText('Tag Label')).toBeInTheDocument();
    expect(getByText('Custom Value')).toBeInTheDocument();
    expect(getByText('A')).toBeInTheDocument();
    // input

    const input = getByPlaceholderText('Enter input') as HTMLInputElement;
    expect(input).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'New Value' } });
    expect(input.value).toBe('New Value');

    // select
    const selectPlaceholder = document.querySelector(
      '[data-placeholder="Select option"]',
    ) as HTMLInputElement;
    expect(selectPlaceholder).toBeInTheDocument();
    fireEvent.click(selectPlaceholder);
    const optionB = await waitFor(() => getByText('B'));
    fireEvent.click(optionB);
    expect(onChange).toHaveBeenCalled();

    // custom
    const customBtn = getByTestId('custom-btn');
    expect(customBtn.textContent).toBe('Custom Value');
    fireEvent.click(customBtn);
    expect(customBtn.textContent).toBe('Custom Value Change');
  });
  it('should expose ref methods correctly', () => {
    const ref = createRef<SenderRef>();
    const slotConfig = [
      textSlotConfig,
      inputSlotConfig,
      selectSlotConfigWithValue,
      inputSlotConfigWithValue,
      contentSlotConfigWithValue,
      contentSlotConfig,
      selectSlotConfig,
      tagSlotConfig,
      customSlotConfig,
      errorTypeSlotConfig,
    ];
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(<Sender slotConfig={slotConfig} ref={ref} onFocus={onFocus} onBlur={onBlur} />);
    expect(ref.current).toBeDefined();
    expect(ref.current).not.toBeNull();
    expect(typeof ref.current?.nativeElement).toBe('object');
    expect(typeof ref.current?.focus).toBe('function');
    expect(typeof ref.current?.blur).toBe('function');
    expect(typeof ref.current?.clear).toBe('function');
    expect(typeof ref.current?.getValue).toBe('function');
    // ====================== focus =======================
    ref.current?.focus();
    ref.current?.focus({ cursor: 'end' });
    ref.current?.focus({ cursor: 'end', preventScroll: true });
    ref.current?.focus({ cursor: 'all' });
    ref.current?.focus({ cursor: 'all', preventScroll: true });
    ref.current?.focus({ cursor: 'start' });
    ref.current?.focus({ cursor: 'start', preventScroll: true });
    ref.current?.focus({
      cursor: 'slot',
    });
    ref.current?.focus({
      cursor: 'slot',
      key: 'input1',
    });
    ref.current?.focus({
      cursor: 'slot',
      key: 'content1',
    });
    ref.current?.focus({
      cursor: 'slot',
      key: 'select1',
    });
    expect(onFocus).toHaveBeenCalled();
    // ====================== focus =======================
    ref?.current?.blur();
    expect(onBlur).toHaveBeenCalled();
    // ====================== focus =======================
    const fullValue = ref.current?.getValue();
    expect(fullValue?.value).toBe('Text ValueAInput Value Content Value   tag1[Custom Value]');
    expect(fullValue?.slotConfig).toHaveLength(10);
    // ====================== clear =======================
    ref?.current?.clear();
    const clearedValue = ref.current?.getValue();
    expect(clearedValue?.value).toBe('');
    expect(clearedValue?.slotConfig).toEqual([]);
    expect(clearedValue?.skill).toBe(undefined);
  });
  describe('ref insert can be used', () => {
    it('should insert slots default selection range', () => {
      const ref = createRef<SenderRef>();
      const slotConfig = [textSlotConfig];
      render(<Sender slotConfig={slotConfig} ref={ref} />);
      expect(ref.current).toBeDefined();
      expect(ref.current).not.toBeNull();
      expect(typeof ref.current?.insert).toBe('function');
      ref.current?.insert([textSlotConfig]);
      ref.current?.insert([contentSlotConfig]);
      ref.current?.insert([inputSlotConfig]);
      ref.current?.insert([selectSlotConfig]);
      ref.current?.insert([inputSlotConfigWithValue, contentSlotConfigWithValue]);
      ref.current?.insert([textSlotConfig, tagSlotConfig]);
      ref.current?.insert([textSlotConfig], 'end');
      ref.current?.insert([contentSlotConfig], 'start');
    });
    it('should insert slots without selection range', () => {
      window.getSelection = () => null;
      const ref = createRef<SenderRef>();
      const slotConfig = [textSlotConfig];
      render(<Sender slotConfig={slotConfig} ref={ref} />);
      expect(ref.current).toBeDefined();
      expect(ref.current).not.toBeNull();
      expect(typeof ref.current?.insert).toBe('function');
      ref.current?.insert([textSlotConfig]);
    });
    it('should insert slots with selection range', () => {
      const ref = createRef<SenderRef>();
      const slotConfig = [textSlotConfig, inputSlotConfig];
      const { getByText, getByPlaceholderText } = render(
        <Sender slotConfig={slotConfig} ref={ref} />,
      );
      expect(ref.current).toBeDefined();
      expect(ref.current).not.toBeNull();
      const textDom = getByText('Text Value');

      // 使用配置化的 mock
      const mockRange = createMockRange({
        startContainer: document.body,
        endContainer: textDom,
        startOffset: 2,
        endOffset: 2,
      });

      setupDOMMocks({}, mockRange);

      expect(typeof ref.current?.insert).toBe('function');
      ref.current?.insert([textSlotConfig]);
      ref.current?.insert([contentSlotConfig]);

      const input = getByPlaceholderText('Enter input') as HTMLInputElement;

      // 为 input 元素配置新的 mock
      const mockRangeInput = createMockRange({
        startContainer: input,
        endContainer: input,
        startOffset: 2,
        endOffset: 2,
      });

      setupDOMMocks({}, mockRangeInput);

      expect(input).toBeInTheDocument();
      ref.current?.insert([contentSlotConfig]);
    });
    it('should replace characters with slots at cursor position', () => {
      const ref = createRef<SenderRef>();
      const slotConfig: SlotConfigType[] = [{ type: 'text', value: 'Text Value@' }];
      const { getByText } = render(<Sender slotConfig={slotConfig} ref={ref} />);
      expect(ref.current).toBeDefined();
      expect(ref.current).not.toBeNull();
      const textDom = getByText('Text Value@');

      // 使用配置化的 mock
      const mockRange = createMockRange({
        startContainer: textDom,
        endContainer: textDom,
        startOffset: 11,
        endOffset: 11,
        toString: jest.fn(() => 'Text Value@'),
      });

      setupDOMMocks(
        {
          rangeCount: 1,
          collapse: false,
        },
        mockRange,
      );

      expect(typeof ref.current?.insert).toBe('function');
      ref.current?.insert?.(
        [
          {
            type: 'content',
            key: `partner_2_${Date.now()}`,
            props: { placeholder: 'Enter a name' },
          },
        ],
        'cursor',
        '@',
      );
    });
    it('should insert slots with skill', () => {
      const ref = createRef<SenderRef>();
      const slotConfig = [textSlotConfig, inputSlotConfig];
      const { getByText, getByPlaceholderText } = render(
        <Sender
          skill={{
            value: 'test-skill',
            title: 'Test Skill',
          }}
          slotConfig={slotConfig}
          ref={ref}
        />,
      );
      expect(ref.current).toBeDefined();
      expect(ref.current).not.toBeNull();
      const textDom = getByText('Text Value');

      // 使用配置化的 mock
      const mockRange = createMockRange({
        startContainer: textDom,
        collapsed: true,
        endContainer: textDom,
        startOffset: 0,
        endOffset: 2,
      });

      setupDOMMocks({}, mockRange);

      expect(typeof ref.current?.insert).toBe('function');
      ref.current?.insert([textSlotConfig]);
      ref.current?.insert([contentSlotConfig]);

      const input = getByPlaceholderText('Enter input') as HTMLInputElement;

      // 为 input 元素配置新的 mock
      const mockRangeInput = createMockRange({
        startContainer: input,
        endContainer: input,
        startOffset: 2,
        endOffset: 2,
      });

      setupDOMMocks({}, mockRangeInput);

      expect(input).toBeInTheDocument();
      ref.current?.insert([contentSlotConfig]);
    });
  });
  describe('Skill functionality tests', () => {
    it('should render skill with close button', () => {
      const mockClose = jest.fn();
      const { container, getByText } = render(
        <Sender
          slotConfig={[]}
          skill={{
            value: 'test-skill',
            title: 'Test Skill',
            closable: {
              closeIcon: 'Close',
              onClose: mockClose,
            },
          }}
        />,
      );
      expect(getByText('Test Skill')).toBeInTheDocument();
      expect(container.querySelector('#ant-sender-slot-placeholders')).toBeInTheDocument();
    });
    it('should handle non-closable skill', () => {
      const { getByText } = render(
        <Sender
          slotConfig={[]}
          skill={{
            value: 'test-skill',
            closable: false,
          }}
        />,
      );

      expect(getByText('test-skill')).toBeInTheDocument();
    });
    it('should handle skill with placeholder', () => {
      const ref = createRef<SenderRef>();
      const { container } = render(
        <Sender
          ref={ref}
          slotConfig={[]}
          placeholder="Sender placeholder"
          skill={{
            value: 'test-skill',
            title: 'Test Skill',
          }}
        />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      const skillDom = container.querySelector('.ant-sender-skill-empty') as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(skillDom).toBeDefined();

      const customSelectionMock = {
        rangeCount: 1,
        focusOffset: 0,
        anchorNode: skillDom.lastChild,
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
      };

      const customRangeMock = createMockRange();
      setupDOMMocks(customSelectionMock, customRangeMock);
      fireEvent.keyDown(dom, { key: 'Backspace' });
    });
    it('should handle skill removal via keyboard', () => {
      const ref = createRef<SenderRef>();
      const { container } = render(
        <Sender
          ref={ref}
          slotConfig={[]}
          placeholder="Sender placeholder"
          skill={{
            value: 'test-skill',
            title: 'Test Skill',
          }}
        />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      const skillDom = container.querySelector('.ant-sender-skill') as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(skillDom).toBeDefined();

      const customSelectionMock = {
        rangeCount: 1,
        focusOffset: 0,
        anchorNode: dom,
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
      };

      Object.defineProperty(dom, 'previousSibling', {
        value: skillDom,
        configurable: true,
      });

      const customRangeMock = createMockRange();
      setupDOMMocks(customSelectionMock, customRangeMock);
      fireEvent.keyDown(dom, { key: 'Backspace' });
    });
    it('should handle skill removal and addition', () => {
      const { rerender, container } = render(
        <Sender
          slotConfig={[]}
          skill={{
            value: 'test-skill',
            title: 'Test Skill',
          }}
        />,
      );
      rerender(<Sender slotConfig={[]} />);
      rerender(
        <Sender
          slotConfig={[]}
          skill={{
            value: 'new-skill',
            title: 'New Skill',
          }}
        />,
      );

      expect(container.querySelector('[role="textbox"]')).toBeInTheDocument();
    });
  });
  describe('Events', () => {
    it('should handle all event callbacks', () => {
      const onFocus = jest.fn();
      const onBlur = jest.fn();
      const onKeyUp = jest.fn();
      const onKeyDown = jest.fn<false | void, [React.KeyboardEvent<Element>]>(() => false);
      const onChange = jest.fn();
      const slotConfig = [textSlotConfig];
      const { container } = render(
        <Sender
          slotConfig={slotConfig}
          onFocus={onFocus}
          onBlur={onBlur}
          onKeyUp={onKeyUp}
          onKeyDown={onKeyDown}
          onChange={onChange}
        />,
      );

      const inputArea = container.querySelector('[role="textbox"]') as HTMLElement;

      fireEvent.focus(inputArea);
      fireEvent.blur(inputArea);
      fireEvent.keyUp(inputArea, { key: 'Enter' });
      fireEvent.keyDown(inputArea, { key: 'Tab' });

      expect(onFocus).toHaveBeenCalled();
      expect(onBlur).toHaveBeenCalled();
      expect(onKeyUp).toHaveBeenCalled();
      expect(onKeyDown).toHaveBeenCalled();
    });
    it('should handle onCompositionEnd event', () => {
      const slotConfig = [textSlotConfig];
      const ref = createRef<SenderRef>();
      render(<Sender ref={ref} slotConfig={slotConfig} />);
      // Directly trigger compositionend event on the DOM element
      const compositionEvent = new CompositionEvent('compositionend', {
        data: '测试文本',
        bubbles: true,
        cancelable: true,
      });

      ref.current?.inputElement?.dispatchEvent(compositionEvent);

      const compositionStartEvent = new CompositionEvent('compositionstart', {
        data: '测试文本',
        bubbles: true,
        cancelable: true,
      });

      ref.current?.inputElement?.dispatchEvent(compositionStartEvent);
      // The event should be handled without errors
      expect(ref.current?.inputElement).toBeInTheDocument();
    });
    it('should handle paste events', () => {
      const onPasteFile = jest.fn();
      document.execCommand = jest.fn();
      const slotConfig = [textSlotConfig];
      const { container } = render(<Sender slotConfig={slotConfig} onPasteFile={onPasteFile} />);
      const inputArea = container.querySelector('[role="textbox"]') as HTMLElement;
      const mockFile = new File(['content'], 'test.txt', { type: 'text/plain' });
      fireEvent.paste(inputArea, {
        clipboardData: {
          getData: () => '',
          files: [mockFile],
        },
      });
      expect(onPasteFile).toHaveBeenCalledWith([mockFile]);
    });
    it('should handle paste text events', () => {
      const onPaste = jest.fn();
      document.execCommand = undefined as any;
      const slotConfig = [textSlotConfig];
      const { container } = render(<Sender slotConfig={slotConfig} onPaste={onPaste} />);

      const inputArea = container.querySelector('[role="textbox"]') as HTMLElement;

      fireEvent.paste(inputArea, {
        clipboardData: {
          getData: () => 'pasted text',
          files: [],
        },
      });

      expect(onPaste).toHaveBeenCalled();
    });
    it('should handle select all keyboard shortcut', () => {
      const onKeyDown = jest.fn();
      const onSubmit = jest.fn();
      const slotConfig = [textSlotConfig];

      const ref = createRef<SenderRef>();
      render(
        <Sender ref={ref} slotConfig={slotConfig} onKeyDown={onKeyDown} onSubmit={onSubmit} />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(dom).toBeDefined();
      fireEvent.keyDown(dom, { key: 'a', ctrlKey: true });
      fireEvent.keyDown(dom, { key: 'Enter' });
      expect(onSubmit).toHaveBeenCalled();
    });
    it('should handle backspace key deletion', () => {
      const onSubmit = jest.fn();
      const slotConfig = [contentSlotConfigWithValue, textSlotConfig];
      const ref = createRef<SenderRef>();
      const { getByText } = render(
        <Sender ref={ref} slotConfig={slotConfig} onSubmit={onSubmit} />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(dom).toBeDefined();
      const contentDom = getByText('Content Value');
      const textDom = getByText('Text Value') as HTMLElement;
      expect(textDom).toBeTruthy();

      Object.defineProperty(textDom, 'previousSibling', {
        value: contentDom,
        configurable: true,
      });

      const customSelectionMock = {
        rangeCount: 1,
        focusOffset: 0,
        anchorNode: textDom,
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
      };

      const customRangeMock = createMockRange({
        startOffset: 5,
        endOffset: 10,
      });

      setupDOMMocks(customSelectionMock, customRangeMock);
      fireEvent.keyDown(dom, { key: 'Backspace' });
    });
    it('should handle backspace key in content slot', () => {
      const onSubmit = jest.fn();
      const slotConfig = [contentSlotConfigWithValue];
      const ref = createRef<SenderRef>();
      const { getByText } = render(
        <Sender ref={ref} slotConfig={slotConfig} onSubmit={onSubmit} />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(dom).toBeDefined();
      const contentElement = getByText('Content Value');
      let textDom: Node | null = null;
      // 遍历子节点找到文本节点
      for (let i = 0; i < contentElement.childNodes.length; i++) {
        const child = contentElement.childNodes[i];
        if (child.nodeType === Node.TEXT_NODE) {
          textDom = child;
          break;
        }
      }

      if (!textDom) {
        textDom = contentElement.firstChild;
      }

      expect(textDom).toBeTruthy();
      expect(textDom?.nodeType).toBe(Node.TEXT_NODE);

      const customSelectionMock = {
        rangeCount: 1,
        focusOffset: 0,
        anchorNode: textDom,
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
      };

      const customRangeMock = createMockRange({
        startOffset: 0,
        endOffset: 12,
        collapsed: false,
        toString: jest.fn(() => 'Content Value'),
      });

      setupDOMMocks(customSelectionMock, customRangeMock);
      fireEvent.keyDown(dom, { key: 'Backspace' });
    });
    it('should handle cut operation in content slot', () => {
      const onSubmit = jest.fn();
      const slotConfig = [contentSlotConfigWithValue];
      const ref = createRef<SenderRef>();
      const { getByText } = render(
        <Sender ref={ref} slotConfig={slotConfig} onSubmit={onSubmit} />,
      );
      const dom = ref.current?.inputElement as HTMLElement;
      expect(ref.current).toBeDefined();
      expect(dom).toBeDefined();
      const contentElement = getByText('Content Value');
      let textDom: Node | null = null;
      // 遍历子节点找到文本节点
      for (let i = 0; i < contentElement.childNodes.length; i++) {
        const child = contentElement.childNodes[i];
        if (child.nodeType === Node.TEXT_NODE) {
          textDom = child;
          break;
        }
      }

      if (!textDom) {
        textDom = contentElement.firstChild;
      }

      expect(textDom).toBeTruthy();
      expect(textDom?.nodeType).toBe(Node.TEXT_NODE);

      const customSelectionMock = {
        rangeCount: 1,
        focusOffset: 0,
        anchorNode: textDom,
        removeAllRanges: jest.fn(),
        addRange: jest.fn(),
      };

      const customRangeMock = createMockRange({
        startOffset: 0,
        endOffset: 12,
        collapsed: false,
        toString: jest.fn(() => 'Content Value'),
      });

      setupDOMMocks(customSelectionMock, customRangeMock);

      // Also test the cut event directly
      fireEvent.cut(dom, {
        clipboardData: {
          getData: () => 'Content Value',
          setData: jest.fn(),
        },
      });
    });
  });
  describe('content slot formatResult', () => {
    it('should apply formatResult to content slot value in getValue()', () => {
      const ref = createRef<SenderRef>();
      render(
        <Sender
          ref={ref}
          slotConfig={[
            contentSlotConfigWithFormat,
            { type: 'text', value: ' ' },
            {
              type: 'input',
              key: 'input_fmt',
              props: { defaultValue: 'InputVal' },
              formatResult: (v: any) => `[formatted:${v}]`,
            },
          ]}
        />,
      );
      const fullValue = ref.current?.getValue();
      // Both content and input slots should go through formatResult
      expect(fullValue?.value).toContain('[formatted:Content Value]');
      expect(fullValue?.value).toContain('[formatted:InputVal]');
    });

    it('should return raw value when content slot has no formatResult', () => {
      const ref = createRef<SenderRef>();
      render(<Sender ref={ref} slotConfig={[contentSlotConfigWithValue]} />);
      const fullValue = ref.current?.getValue();
      expect(fullValue?.value).toContain('Content Value');
      expect(fullValue?.value).not.toContain('[formatted:');
    });
  });
});
