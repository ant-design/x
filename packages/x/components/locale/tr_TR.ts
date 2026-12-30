import type { xLocale } from './index';

const localeValues: Required<xLocale> = {
  locale: 'tr',
  Conversations: {
    create: 'Yeni sohbet',
  },
  Sender: {
    stopLoading: 'Yüklemeyi durdur',
    speechRecording: 'Ses kaydediliyor',
  },
  Actions: {
    feedbackLike: 'Beğen',
    feedbackDislike: 'Beğenme',
    audio: 'Sesi oynat',
    audioRunning: 'Ses oynatılıyor',
    audioError: 'Oynatma hatası',
    audioLoading: 'Ses yükleniyor',
  },
  Bubble: {
    editableOk: 'Tamam',
    editableCancel: 'İptal',
  },
  Mermaid: {
    zoomIn: 'Yakınlaştır',
    zoomOut: 'Uzaklaştır',
    zoomReset: 'Sıfırla',
    download: 'İndir',
    code: 'Kod',
    image: 'Görsel',
  },
  Folder: {
    selectFile: 'Lütfen bir dosya seçin',
    loadError: 'Dosya yüklenemedi',
    noService: 'Dosya içerik servisi yapılandırılmadı',
    loadFailed: 'Dosya yüklenemedi',
  },
};

export default localeValues;
