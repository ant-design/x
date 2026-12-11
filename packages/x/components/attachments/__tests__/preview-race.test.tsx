import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import Attachments, { type Attachment } from '..';

describe('Attachments preview updates', () => {
  const pdf: Attachment = { uid: 'pdf', name: 'current.pdf' };
  const gif: Attachment = {
    uid: 'gif',
    name: 'delayed.gif',
    originFileObj: Object.assign(new File(['gif'], 'delayed.gif', { type: 'image/gif' }), {
      uid: 'gif',
      lastModifiedDate: new Date(0),
    }),
  };

  let readers: FileReader[];

  beforeEach(() => {
    readers = [];
    jest.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (
      this: FileReader,
    ) {
      readers.push(this);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const finishPreview = async () => {
    expect(readers).toHaveLength(1);
    const [reader] = readers;
    await act(async () => {
      Object.defineProperty(reader, 'result', { value: 'data:image/gif;base64,R0lGODlh' });
      reader.onload?.call(reader, new ProgressEvent('load') as ProgressEvent<FileReader>);
    });
  };

  it('does not replace the current files when an older preview finishes', async () => {
    const { rerender } = render(<Attachments items={[gif]} />);
    rerender(<Attachments items={[pdf]} />);
    await screen.findByText('current');

    await finishPreview();

    expect(screen.queryByAltText(gif.name)).toBeNull();
    expect(screen.getByText('current')).toBeTruthy();
  });

  it('does not remove a replacement file when clicking an outgoing card', async () => {
    const onRemove = jest.fn((_file: Attachment) => false);
    const { container, rerender } = render(<Attachments items={[pdf]} onRemove={onRemove} />);
    await screen.findByText('current');

    rerender(<Attachments items={[gif]} onRemove={onRemove} />);
    fireEvent.click(container.querySelector('.ant-file-card-list-remove')!);

    expect(onRemove).not.toHaveBeenCalled();
    await finishPreview();
  });

  it('uses the latest attachment when its position changes while a preview is pending', async () => {
    const onRemove = jest.fn((_file: Attachment) => false);
    const { container, rerender } = render(<Attachments items={[pdf]} onRemove={onRemove} />);
    await screen.findByText('current');

    const updatedPdf = { ...pdf, status: 'done' } as const;
    rerender(<Attachments items={[gif, updatedPdf]} onRemove={onRemove} />);
    fireEvent.click(container.querySelector('.ant-file-card-list-remove')!);

    expect(onRemove.mock.calls[0][0].uid).toBe(pdf.uid);
    expect(onRemove.mock.calls[0][0]).toBe(updatedPdf);
    await finishPreview();
  });

  it('removes the matching attachment by uid even with a custom card key', async () => {
    const onRemove = jest.fn();
    const onChange = jest.fn();
    const file = { ...pdf, key: 'custom-card-key' };
    const { container } = render(
      <Attachments items={[file]} onRemove={onRemove} onChange={onChange} />,
    );
    await screen.findByText('current');

    await act(async () => {
      fireEvent.click(container.querySelector('.ant-file-card-list-remove')!);
    });

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(file);
    expect(onChange).toHaveBeenCalledWith({ file: { ...file, status: 'removed' }, fileList: [] });
  });

  it('can unmount while a preview is pending', async () => {
    const onRemove = jest.fn();
    const { container, unmount } = render(<Attachments items={[gif]} onRemove={onRemove} />);

    unmount();
    await finishPreview();

    expect(container.childElementCount).toBe(0);
    expect(onRemove).not.toHaveBeenCalled();
  });
});
