import { useEffect, useRef, useState } from 'react';
import { GlassCard, RippleButton } from '../ui';
import { SECURITY_CONFIG } from '../../config';
import { t } from '../../lib/i18n';

interface ScreenshotUploaderProps {
  screenshotBase64: string | null;
  onError: (error: string | null) => void;
  onScreenshotChange: (base64: string | null) => void;
}

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp']);

async function readScreenshot(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Both provider adapters use image/png; normalize all accepted formats.
    const data = canvas.toDataURL('image/png').split(',')[1];
    if (!data) throw new Error('Invalid screenshot');
    return data;
  } finally {
    bitmap.close();
  }
}

export function ScreenshotUploader({
  screenshotBase64,
  onError,
  onScreenshotChange,
}: ScreenshotUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  useEffect(() => () => { selection.current++; }, []);

  const selectFile = async (file?: File) => {
    if (!file) return;
    const request = ++selection.current;
    if (!imageTypes.has(file.type)) {
      setReading(false);
      onError(t('screenshot.notImage'));
      return;
    }
    if (file.size > SECURITY_CONFIG.maxScreenshotSize) {
      setReading(false);
      onError(t('screenshot.tooLarge', { size: (file.size / 1024 / 1024).toFixed(1) }));
      return;
    }
    onError(null);
    setReading(true);
    try {
      const data = await readScreenshot(file);
      if (request !== selection.current) return;
      if (data.length * 0.75 > SECURITY_CONFIG.maxScreenshotSize) {
        onError(t('screenshot.tooLargeShort'));
        return;
      }
      onScreenshotChange(data);
    } catch {
      if (request === selection.current) onError(t('screenshot.readFailed'));
    } finally {
      if (request === selection.current) setReading(false);
    }
  };

  const clearScreenshot = () => {
    selection.current++;
    setReading(false);
    onError(null);
    onScreenshotChange(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <GlassCard className="p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-gray-200">{t('screenshot.title')}</h3>
      <div
        onDragOver={event => { event.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={event => {
          event.preventDefault();
          setIsDragging(false);
          void selectFile(event.dataTransfer.files[0]);
        }}
        aria-busy={reading}
        className={`rounded-lg border border-dashed p-4 text-center ${isDragging
          ? 'border-teal-600 bg-teal-500/10' : 'border-gray-300 dark:border-gray-600'}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            void selectFile(file);
          }}
        />
        {screenshotBase64 && (
          <img src={`data:image/png;base64,${screenshotBase64}`} alt={t('screenshot.previewAlt')}
            className="mx-auto mb-3 max-h-56 max-w-full rounded-md object-contain" />
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {!screenshotBase64 && <span className="text-xs text-gray-600 dark:text-gray-400">{t('screenshot.dragDrop')}</span>}
          <RippleButton onClick={() => fileInputRef.current?.click()} variant="secondary" className="!px-3 !py-2 !text-xs">
            {t('screenshot.browse')}
          </RippleButton>
          {screenshotBase64 && (
            <RippleButton onClick={clearScreenshot} variant="secondary" className="!px-3 !py-2 !text-xs">
              {t('screenshot.remove')}
            </RippleButton>
          )}
        </div>
      </div>
    </GlassCard>
  );
}
