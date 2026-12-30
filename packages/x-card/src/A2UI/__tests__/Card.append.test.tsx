import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Box from '../Box';
import Card from '../Card';

type Commands = React.ComponentProps<typeof Box>['commands'];

const Field = ({ value, onDataChange }: any) => (
  <input
    data-testid="name"
    value={value ?? ''}
    onChange={(e) => onDataChange('/form/name', e.target.value)}
  />
);
const Text = ({ text, children }: any) => (
  <div>
    {text}
    {children}
  </div>
);
const components = { Field, Text } as any;

const renderCard = (initial: any[]) => {
  let commands = initial;
  const getUI = () => (
    <Box commands={commands as Commands} components={components}>
      <Card id="s1" />
    </Box>
  );
  const { rerender, container } = render(getUI());
  return {
    container,
    append: (...newCommands: any[]) => {
      commands = [...commands, ...newCommands];
      rerender(getUI());
    },
    replace: (newCommands: any[]) => {
      commands = newCommands;
      rerender(getUI());
    },
  };
};

const name = () => (screen.getByTestId('name') as HTMLInputElement).value;
const type = (value: string) => fireEvent.change(screen.getByTestId('name'), { target: { value } });

const updateDataModel = (surfaceId: string, path: string, value: any) => ({
  version: 'v0.9',
  updateDataModel: { surfaceId, path, value },
});
const updateComponents = (nodes: any[]) => ({
  version: 'v0.9',
  updateComponents: { surfaceId: 's1', components: nodes },
});
const surfaceUpdate = (nodes: Record<string, any>) => ({
  surfaceUpdate: {
    surfaceId: 's1',
    components: Object.entries(nodes).map(([id, component]) => ({ id, component })),
  },
});
const beginRendering = (root: string) => ({ beginRendering: { surfaceId: 's1', root } });

describe('Card with appended commands', () => {
  const form = [
    updateComponents([{ id: 'root', component: 'Field', value: { path: '/form/name' } }]),
    updateDataModel('s1', '/form/name', 'initial'),
  ];

  it.each(['s1', 'another-surface'])(
    'keeps the input of the user when a command for %s arrives (v0.9)',
    (surfaceId) => {
      const { append } = renderCard(form);
      expect(name()).toBe('initial');

      type('Ada');
      append(updateDataModel(surfaceId, '/other', 1), updateDataModel('s1', '/other', 2));
      expect(name()).toBe('Ada');
    },
  );

  it('keeps the input of the user when a command arrives (v0.8)', () => {
    const { append } = renderCard([
      surfaceUpdate({ root: { Field: { value: { path: '/form/name' } } } }),
      {
        dataModelUpdate: {
          surfaceId: 's1',
          contents: [{ key: 'form', valueMap: [{ key: 'name', valueString: 'initial' }] }],
        },
      },
      beginRendering('root'),
    ]);
    expect(name()).toBe('initial');

    type('Ada');
    append(surfaceUpdate({ unused: { Text: { text: 'x' } } }));
    expect(name()).toBe('Ada');
  });

  it('still applies a new value for a field the user has changed', () => {
    const { append } = renderCard(form);
    type('Ada');
    append(updateDataModel('s1', '/form/name', 'from agent'));
    expect(name()).toBe('from agent');
  });

  it('processes a replaced queue from the start', () => {
    const { replace } = renderCard(form);
    type('Ada');
    replace(form.map((command) => ({ ...command })));
    expect(name()).toBe('initial');
  });

  it('renders a child that arrives after its parent (v0.9)', () => {
    const { container, append } = renderCard([
      updateComponents([{ id: 'root', component: 'Text', text: 'parent ', children: ['child'] }]),
    ]);
    expect(container.textContent).toBe('parent ');

    append(updateComponents([{ id: 'child', component: 'Text', text: 'child' }]));
    expect(container.textContent).toBe('parent child');
  });

  it('renders a child that arrives together with another beginRendering (v0.8)', () => {
    const { container, append } = renderCard([
      surfaceUpdate({ root: { Text: { text: 'parent ', children: { explicitList: ['child'] } } } }),
      beginRendering('root'),
    ]);
    expect(container.textContent).toBe('parent ');

    append(surfaceUpdate({ child: { Text: { text: 'child' } } }), beginRendering('root'));
    expect(container.textContent).toBe('parent child');
  });

  it('updates a surface whose root has another id (v0.8)', () => {
    const { container, append } = renderCard([
      surfaceUpdate({ main: { Text: { text: 'old' } } }),
      beginRendering('main'),
    ]);
    expect(container.textContent).toBe('old');

    append(surfaceUpdate({ main: { Text: { text: 'new' } } }));
    expect(container.textContent).toBe('new');
  });

  it('renders when the components arrive after beginRendering (v0.8)', () => {
    const { container, append } = renderCard([beginRendering('main')]);
    expect(container.textContent).toBe('');

    append(surfaceUpdate({ main: { Text: { text: 'late' } } }));
    expect(container.textContent).toBe('late');
  });
});
