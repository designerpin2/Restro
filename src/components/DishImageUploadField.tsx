import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';

const MAX_BYTES = 500 * 1024; // 500 KB
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

interface DishImageUploadFieldProps {
  /** Current preview URL (can be /assets/..., https://..., or data:image/...) */
  previewUrl: string;
  /** Whether an uploaded image or custom photo is currently attached */
  hasCustomImage?: boolean;
  /** Async uploader returning stored reference (e.g. dishMedia:<id>) */
  onUploadFile: (file: File) => Promise<{ imageRef: string; previewDataUrl: string }>;
  /** Reset back to default image */
  onClear?: () => void;
  tone?: 'light' | 'dark';
  label?: string;
}

export const DishImageUploadField: React.FC<DishImageUploadFieldProps> = ({
  previewUrl,
  hasCustomImage,
  onUploadFile,
  onClear,
  tone = 'light',
  label = 'Dish Photo (Optional · Max 500 KB)',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedInfo, setUploadedInfo] = useState<string | null>(null);

  const isDark = tone === 'dark';

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      setError('Unsupported format. Please upload a JPG, PNG, WebP, or GIF photo.');
      return;
    }

    if (file.size > MAX_BYTES) {
      setError(
        `File is ${(file.size / 1024).toFixed(0)} KB. Maximum allowed size is 500 KB.`
      );
      return;
    }

    setIsUploading(true);
    try {
      await onUploadFile(file);
      setUploadedInfo(`${file.name} · ${(file.size / 1024).toFixed(0)} KB`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload dish photo.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div>
      <label
        className={`mb-1 block text-xs font-medium ${
          isDark ? 'text-stone-400' : 'text-stone-600'
        }`}
      >
        {label}
      </label>

      <div
        className={`flex items-center gap-3 rounded-xl border p-2.5 ${
          isDark
            ? 'border-stone-800 bg-stone-950'
            : 'border-stone-200 bg-stone-50/70'
        }`}
      >
        {/* Live Thumbnail */}
        <div
          className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border ${
            isDark
              ? 'border-stone-800 bg-stone-900'
              : 'border-stone-200 bg-white'
          }`}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Dish preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-stone-400">
              <ImagePlus className="h-5 w-5" />
            </div>
          )}
          {isUploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          )}
        </div>

        {/* Upload Button & Info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                isDark
                  ? 'border-stone-700 bg-stone-800 text-stone-100 hover:bg-stone-700'
                  : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100'
              }`}
            >
              {isUploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {isUploading
                ? 'Uploading...'
                : hasCustomImage
                  ? 'Change Photo'
                  : 'Upload Dish Photo'}
            </button>

            {hasCustomImage && onClear && (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => {
                  setUploadedInfo(null);
                  setError(null);
                  onClear();
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  isDark
                    ? 'text-stone-400 hover:bg-stone-800 hover:text-red-400'
                    : 'text-stone-500 hover:bg-red-50 hover:text-red-700'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>

          <p
            className={`mt-1 truncate text-[11px] ${
              isDark ? 'text-stone-400' : 'text-stone-500'
            }`}
          >
            {uploadedInfo
              ? `Uploaded: ${uploadedInfo}`
              : 'JPG, PNG, WebP or GIF · Max 500 KB'}
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileSelected}
          className="hidden"
        />
      </div>

      {error && (
        <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
      )}
    </div>
  );
};
