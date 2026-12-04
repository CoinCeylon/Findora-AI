/**
 * Smooth, non-blocking client-side video keyframe extractor.
 * Downscales frames to <= 640px width at 0.75 JPEG quality and yields via
 * requestAnimationFrame between seeks so the UI stays responsive at 60fps.
 */
export interface ExtractedPreviewFrame {
  timestampSec: number;
  dataUrl: string;
}

function waitNextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      window.setTimeout(resolve, 16);
    }
  });
}

export async function extractOptimizedVideoPreviewFrames(
  videoFile: File,
  maxFrames = 6,
  maxWidth = 640,
  jpegQuality = 0.75
): Promise<ExtractedPreviewFrame[]> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return [];
  }

  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Video metadata timeout')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Video preview decode failed'));
      };
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const rawW = video.videoWidth || 640;
    const rawH = video.videoHeight || 360;
    const scale = rawW > maxWidth ? maxWidth / rawW : 1;
    const targetW = Math.max(1, Math.round(rawW * scale));
    const targetH = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    const count = duration > 1 ? Math.min(maxFrames, Math.max(2, Math.floor(duration / 2))) : 1;
    const frames: ExtractedPreviewFrame[] = [];

    for (let i = 0; i < count; i++) {
      await waitNextAnimationFrame();
      const targetTime = duration > 0 ? Math.min(Math.max(0.1, duration - 0.1), ((i + 0.5) / count) * duration) : 0;

      const seeked = await new Promise<boolean>((resolve) => {
        const seekTimer = window.setTimeout(() => resolve(false), 2500);
        const onSeeked = () => {
          window.clearTimeout(seekTimer);
          video.removeEventListener('seeked', onSeeked);
          resolve(true);
        };
        video.addEventListener('seeked', onSeeked, { once: true });
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(seekTimer);
          resolve(false);
        }
      });

      if (!seeked) continue;
      await waitNextAnimationFrame();

      try {
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
        if (dataUrl && dataUrl.startsWith('data:image/jpeg')) {
          frames.push({
            timestampSec: Math.round(targetTime * 10) / 10,
            dataUrl,
          });
        }
      } catch {
        // Ignore cross-origin or canvas draw issues
      }
    }

    return frames;
  } catch {
    return [];
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore
    }
    URL.revokeObjectURL(objectUrl);
  }
}
