import React, { useRef, useState } from 'react';
import { Upload, X, RefreshCw, AlertCircle, Image as ImageIcon, CheckCircle2, FileText } from 'lucide-react';
import { ImageKitService } from '../services/imageKitService';

export interface UploadedOfferingImage {
  url: string;
  fileId?: string;
  filePath?: string;
  thumbnailUrl?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
}

interface ServiceImageUploadProps {
  uploadType:
    | 'service'
    | 'education'
    | 'hospitality_menu'
    | 'hospitality_service'
    | 'carpenter_portfolio'
    | 'carpenter_service'
    | 'architect_portfolio'
    | 'architect_service'
    | 'architect_document'
    | 'beauty_service'
    | 'beauty_package'
    | 'beauty_portfolio'
    | 'salon_service'
    | 'salon_package'
    | 'salon_portfolio'
    | 'other_service'
    | 'other_portfolio'
    | 'mechanic_service';
  providerId: string;
  value: UploadedOfferingImage | null;
  disabled?: boolean;
  label?: string;
  helperText?: string;
  onUploadStart?: () => void;
  onUploadComplete: (asset: UploadedOfferingImage) => void;
  onRemove: () => void;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
]);

const ALLOWED_ARCHITECT_PORTFOLIO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml'
]);

const ALLOWED_ARCHITECT_DOC_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml'
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DOC_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB for architectural PDFs/plans

export const ServiceImageUpload: React.FC<ServiceImageUploadProps> = ({
  uploadType,
  providerId,
  value,
  disabled = false,
  label = 'Offering Image (Optional)',
  helperText = 'JPEG, PNG, WebP, GIF, or AVIF up to 10 MB.',
  onUploadStart,
  onUploadComplete,
  onRemove
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingRetryFile, setPendingRetryFile] = useState<File | null>(null);
  const [previewLoadError, setPreviewLoadError] = useState(false);

  const isArchitectDoc = uploadType === 'architect_document';
  const isArchitectPortfolio = uploadType === 'architect_portfolio';
  const maxBytes = isArchitectDoc ? MAX_DOC_SIZE_BYTES : MAX_FILE_SIZE_BYTES;

  const validateFile = (file: File): string | null => {
    const mime = String(file.type || '').toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (isArchitectDoc) {
      const hasValidExt = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg'].includes(ext);
      if (!ALLOWED_ARCHITECT_DOC_MIME_TYPES.has(mime) && !hasValidExt) {
        return `Unsupported file format (${file.type || file.name}). Please upload a PDF, PNG, JPEG, WebP, or SVG drawing.`;
      }
    } else if (isArchitectPortfolio) {
      const hasValidExt = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg'].includes(ext);
      if (!ALLOWED_ARCHITECT_PORTFOLIO_MIME_TYPES.has(mime) && !hasValidExt) {
        return `Unsupported image or drawing format (${file.type || file.name}). Please upload a JPEG, PNG, WebP, AVIF, or SVG file.`;
      }
    } else {
      const hasValidExt = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext);
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) && !hasValidExt) {
        return `Unsupported image format (${file.type || file.name}). Please upload a JPEG, PNG, WebP, GIF, or AVIF image.`;
      }
    }
    if (file.size > maxBytes) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      return `File is too large (${mb} MB). Maximum allowed size is ${Math.round(maxBytes / (1024 * 1024))} MB.`;
    }
    return null;
  };

  const executeUpload = async (file: File) => {
    const cleanProviderId = String(providerId || '').trim();
    if (!cleanProviderId) {
      setErrorMsg('Your verified provider profile must be loaded before uploading files.');
      return;
    }

    const validationError = validateFile(file);
    if (validationError) {
      setErrorMsg(validationError);
      setPendingRetryFile(null);
      return;
    }

    setErrorMsg(null);
    setPreviewLoadError(false);
    setPendingRetryFile(file);
    setIsUploading(true);
    setProgress(5);
    onUploadStart?.();

    try {
      const folder =
        uploadType === 'education'
          ? '/findora/education'
          : uploadType === 'hospitality_menu'
            ? '/findora/hospitality-menu'
            : uploadType === 'hospitality_service'
              ? '/findora/hospitality-services'
              : uploadType === 'carpenter_portfolio'
                ? '/findora/carpenter-portfolio'
                : uploadType === 'carpenter_service'
                  ? '/findora/carpenter-services'
                  : uploadType === 'architect_portfolio'
                    ? '/findora/architect-portfolio'
                    : uploadType === 'architect_service'
                      ? '/findora/architect-services'
                      : uploadType === 'architect_document'
                        ? '/findora/architect-documents'
                        : uploadType === 'beauty_service'
                          ? '/findora/beauty-services'
                          : uploadType === 'beauty_package'
                            ? '/findora/beauty-packages'
                            : uploadType === 'beauty_portfolio'
                              ? '/findora/beauty-portfolio'
                              : uploadType === 'salon_service'
                                ? '/findora/salon-services'
                                : uploadType === 'salon_package'
                                  ? '/findora/salon-packages'
                                  : uploadType === 'salon_portfolio'
                                    ? '/findora/salon-portfolio'
                                    : uploadType === 'other_portfolio'
                                      ? '/findora/other-portfolio'
                                      : uploadType === 'other_service'
                                        ? '/findora/other-services'
                                        : uploadType === 'mechanic_service'
                                          ? '/findora/mechanic-services'
                                          : '/findora/services';
      const uploaded = await ImageKitService.uploadImage(file, {
        uploadType,
        providerId: cleanProviderId,
        folder,
        onProgress: (pct) => setProgress(pct)
      });

      setPendingRetryFile(null);
      setProgress(100);
      onUploadComplete({
        url: uploaded.url,
        fileId: uploaded.fileId,
        filePath: uploaded.filePath,
        thumbnailUrl: uploaded.thumbnailUrl || uploaded.url,
        fileName: file.name || uploaded.name,
        mimeType: file.type || undefined,
        fileSize: file.size || uploaded.size
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'File upload failed. Please try again.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void executeUpload(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void executeUpload(file);
    }
  };

  const handleRemoveClick = () => {
    setErrorMsg(null);
    setPendingRetryFile(null);
    setPreviewLoadError(false);
    onRemove();
  };

  const triggerPicker = () => {
    if (disabled || isUploading) return;
    fileInputRef.current?.click();
  };

  const acceptAttr = isArchitectDoc
    ? 'application/pdf,image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml'
    : isArchitectPortfolio
      ? 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml'
      : 'image/jpeg,image/png,image/webp,image/gif,image/avif';

  const isPdfValue = Boolean(
    value?.mimeType?.toLowerCase().includes('pdf') ||
      value?.fileName?.toLowerCase().endsWith('.pdf') ||
      value?.url?.toLowerCase().includes('.pdf')
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#31372B]">
          {label}
        </label>
        {value?.url && !isUploading && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isArchitectDoc ? 'File ready' : 'Image ready'}</span>
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={acceptAttr}
        onChange={handleFileChange}
        disabled={disabled || isUploading}
        className="hidden"
        aria-label={isArchitectDoc ? 'Choose project document file' : 'Choose offering image file'}
      />

      {value?.url ? (
        <div className="rounded-2xl glass-surface shadow-[0_10px_24px_-12px_rgba(49,55,43,0.14)] overflow-hidden">
          {isPdfValue ? (
            <div className="p-4 bg-[#E8DEC8]/35 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FAF7EE]/75 shadow-xs text-[#C93B2B] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#31372B] truncate">
                    {value.fileName || value.filePath?.split('/').pop() || 'Architectural Document (PDF)'}
                  </div>
                  <div className="text-xs text-[#5C6355] font-mono tabular-nums">
                    PDF Document{value.fileSize ? ` · ${(value.fileSize / 1024).toFixed(0)} KB` : ''}
                  </div>
                </div>
              </div>
              {isUploading && (
                <span className="text-xs font-semibold text-[#C93B2B] shrink-0 tabular-nums">Uploading {progress}%</span>
              )}
            </div>
          ) : (
            <div className="relative aspect-16/9 w-full bg-[#E8DEC8]/30 overflow-hidden">
              {!previewLoadError ? (
                <img
                  src={value.url}
                  alt="Uploaded preview"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewLoadError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-4 text-center text-[#5C6355]">
                  <ImageIcon className="w-6 h-6 text-[#C93B2B]" />
                  <span className="text-xs font-medium">Preview unavailable, but file URL is saved.</span>
                </div>
              )}

              {isUploading && (
                <div className="absolute inset-0 bg-[#22261E]/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 p-4 text-[#FAF7EE]">
                  <span className="text-xs font-semibold tabular-nums">Uploading replacement file... {progress}%</span>
                  <div className="w-40 h-1.5 bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#F95C4B] transition-all duration-150"
                      style={{ width: `${Math.min(100, Math.max(5, progress))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="px-3.5 py-2.5 bg-[#FAF7EE]/65 backdrop-blur-xl flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs text-[#5C6355] truncate max-w-[200px]" title={value.filePath || value.url}>
              {value.fileName || (value.filePath ? value.filePath.split('/').pop() : 'Uploaded asset')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={triggerPicker}
                className="min-h-[34px] px-3 py-1 text-xs font-semibold glass-btn-secondary text-[#31372B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isArchitectDoc ? 'Replace File' : 'Replace Image'}
              </button>
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={handleRemoveClick}
                className="min-h-[34px] px-3 py-1 text-xs font-semibold text-red-700 bg-red-50/85 hover:bg-red-100 rounded-xl inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <X className="w-3 h-3" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled && !isUploading) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`rounded-2xl p-5 text-center transition-all ${
            isDragging
              ? 'bg-[#F95C4B]/10 shadow-[0_12px_28px_-12px_rgba(249,92,75,0.28)]'
              : 'glass-surface hover:bg-[#FAF7EE]/75'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          {isUploading ? (
            <div className="space-y-2 py-2">
              <div className="text-xs font-semibold text-[#31372B] tabular-nums">
                {isArchitectDoc ? 'Uploading file...' : 'Uploading image...'} {progress}%
              </div>
              <div className="w-full max-w-xs mx-auto h-2 bg-[#E8DEC8]/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F95C4B] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(5, progress))}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2.5 py-1">
              <div className="w-10 h-10 rounded-xl bg-[#FAF7EE]/75 shadow-xs text-[#C93B2B] flex items-center justify-center">
                <Upload className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={triggerPicker}
                  className="min-h-[38px] px-4 py-1.5 findora-btn-coral text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isArchitectDoc ? 'Upload file' : 'Upload image'}
                </button>
                <p className="text-xs text-[#5C6355] pt-1">
                  or drag and drop a file here · {helperText}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50/85 backdrop-blur-xl text-red-800 text-xs flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span className="break-words">{errorMsg}</span>
          </div>
          {pendingRetryFile && !isUploading && (
            <button
              type="button"
              onClick={() => void executeUpload(pendingRetryFile)}
              className="px-2.5 py-1 bg-[#FAF7EE]/85 hover:bg-red-100 rounded-lg font-semibold text-xs text-red-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ServiceImageUpload;
