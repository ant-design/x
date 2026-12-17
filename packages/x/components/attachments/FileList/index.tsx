import { PlusOutlined } from '@ant-design/icons';
import omit from '@rc-component/util/lib/omit';
import { Button, type ImageProps, type UploadProps } from 'antd';
import { clsx } from 'clsx';
import React from 'react';
import useXComponentConfig from '../../_util/hooks/use-x-component-config';
import FileCard, { FileCardProps } from '../../file-card';
import { SemanticType as FileCardSemanticType } from '../../file-card/FileCard';
import { SemanticType as FileCardListSemanticType } from '../../file-card/List';
import type { Attachment } from '..';
import { AttachmentContext } from '../context';
import SilentUploader from '../SilentUploader';
import { previewImage } from '../util';
import Progress from './Progress';

type SemanticType = 'list' | 'placeholder' | 'upload';
export interface FileListProps {
  prefixCls: string;
  items: Attachment[];
  style?: React.CSSProperties;
  onRemove: (item: Attachment) => void;
  overflow?: 'scrollX' | 'scrollY' | 'wrap';
  upload: UploadProps;
  className?: string;
  classNames?: Partial<
    Record<SemanticType | FileCardSemanticType | FileCardListSemanticType, string>
  >;
  styles?: Partial<
    Record<SemanticType | FileCardSemanticType | FileCardListSemanticType, React.CSSProperties>
  >;
}

export default function FileList(props: FileListProps) {
  const {
    prefixCls,
    items,
    onRemove,
    overflow,
    upload,
    className,
    classNames = {},
    styles = {},
    style,
  } = props;

  const listCls = `${prefixCls}-list`;

  // ===================== Component Config =========================
  const contextConfig = useXComponentConfig('attachments');

  const { classNames: contextClassNames, styles: contextStyles } = contextConfig;
  const { disabled } = React.useContext(AttachmentContext);

  const [list, setList] = React.useState<FileCardProps[]>([]);

  const getDescription = (item: Attachment) => {
    if (item.description) {
      return item.description;
    }
    if (item.status === 'uploading') {
      return `${item.percent ?? 0}%`;
    }
    if (item.status === 'error') {
      return typeof item.response === 'string' ? item.response : 'error';
    }
    return '';
  };

  const getList = async (items: Attachment[], isActive: () => boolean) => {
    const fileCardMap: FileCardProps[] = [];
    for (let i = 0; i < items.length; i++) {
      const desc = getDescription(items[i]);
      let previewImg: any;
      if (items[i].originFileObj) {
        previewImg = await previewImage(items[i].originFileObj!);
      }
      const previewUrl = items[i].thumbUrl || items[i].url || previewImg;
      const cardCls = `${prefixCls}-list-card`;
      const status = items[i].status;
      let preview: ImageProps['preview'];
      if (previewUrl && (status === 'uploading' || status === 'error')) {
        const percent = items[i].percent;
        const cover = (
          <div className={`${cardCls}-file-img-mask`}>
            {status === 'uploading' && percent !== undefined && (
              <Progress percent={percent} prefixCls={cardCls} />
            )}
            {status === 'error' && (
              <div className={`${cardCls}-desc`}>
                <div className={`${cardCls}-ellipsis`}>{desc}</div>
              </div>
            )}
          </div>
        );
        preview = {
          cover,
        };
      }
      fileCardMap.push({
        key: items[i].uid || i,
        description: desc,
        src: previewUrl,
        classNames: {
          file: clsx(`${cardCls}-status-${status}`, classNames.file),
          description: clsx(`${cardCls}-desc`, classNames.description),
        },
        byte: items[i].size,
        ...(omit(items[i], ['type', 'cardType']) as FileCardProps),
        type: items[i].cardType,
        size: undefined,
        imageProps: {
          preview: preview,
        },
      });
    }
    if (isActive()) {
      setList(fileCardMap);
    }
  };

  React.useEffect(() => {
    let active = true;
    getList(items, () => active);
    return () => {
      active = false;
    };
  }, [items]);

  const handleRemove = (item: FileCardProps) => {
    // The displayed cards can still reflect a previous items prop while a preview is pending.
    if ('uid' in item && typeof item.uid === 'string') {
      const attachment = items.find(({ uid }) => uid === item.uid);
      if (attachment) {
        onRemove(attachment);
      }
    }
  };

  const showExtension =
    !disabled && (typeof upload.maxCount === 'undefined' || upload.maxCount > items.length);
  // ================================= Render =================================
  return (
    <FileCard.List
      items={list}
      className={clsx(`${prefixCls}-list`, className)}
      classNames={{
        root: clsx(classNames.list, contextClassNames.list),
        card: clsx(classNames.card, contextClassNames.card),
        file: clsx(classNames.file, contextClassNames.file),
        description: clsx(classNames.description, contextClassNames.description),
        icon: clsx(classNames.icon, contextClassNames.icon),
        name: clsx(classNames.name, contextClassNames.title),
      }}
      styles={{
        root: { ...styles.list, ...contextStyles.list },
        card: { ...styles.card, ...contextStyles.card },
        file: { ...styles.file, ...contextStyles.file },
        description: { ...styles.description, ...contextStyles.description },
        icon: { ...styles.icon, ...contextStyles.icon },
        name: { ...styles.name, ...contextStyles.title },
      }}
      style={style}
      removable={!disabled}
      onRemove={handleRemove}
      overflow={overflow}
      extension={
        <SilentUploader visible={showExtension} upload={upload}>
          <Button
            className={clsx(classNames.upload, contextClassNames.upload, `${listCls}-upload-btn`)}
            style={{ ...styles.upload, ...contextStyles.upload }}
            type="dashed"
          >
            <PlusOutlined className={`${listCls}-upload-btn-icon`} />
          </Button>
        </SilentUploader>
      }
    />
  );
}
