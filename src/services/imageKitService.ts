import { getSupabaseClient } from '../utils/supabaseClient';

const authHeader = async () => {
  const client = getSupabaseClient();
  const { data } = client ? await client.auth.getSession() : { data: { session: null } };
  return data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {};
};

export interface ImageKitUploadResponse {
  url: string;
  fileId: string;
  filePath: string;
  thumbnailUrl: string;
  name: string;
  size?: number;
  width?: number;
  height?: number;
}

export interface UploadImageOptions {
  storeId?: string;
  providerId?: string;
  uploadType?:
    | 'product'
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
    | 'mechanic_service'
    | 'provider'
    | 'profile'
    | 'onboarding'
    | 'lost_found'
    | 'rental_listing';
  folder?: string;
  tags?: string[];
  onProgress?: (percent: number) => void;
}

export interface DeleteImageScope {
  storeId?: string;
  providerId?: string;
}

export const ImageKitService = {
  async uploadImage(file: File, options?: UploadImageOptions): Promise<ImageKitUploadResponse> {
    const formData = new FormData();
    formData.append('image', file);
    if (options?.storeId) formData.append('storeId', options.storeId);
    if (options?.providerId) formData.append('providerId', options.providerId);
    if (options?.uploadType) formData.append('uploadType', options.uploadType);
    if (options?.folder) formData.append('folder', options.folder);
    if (Array.isArray(options?.tags) && options.tags.length > 0) {
      formData.append('tags', options.tags.join(','));
    }

    const headers = await authHeader();
    options?.onProgress?.(5);

    return new Promise<ImageKitUploadResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/imagekit/upload');
      if (headers.Authorization) {
        xhr.setRequestHeader('Authorization', headers.Authorization);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(92, Math.max(8, Math.round((event.loaded / event.total) * 90)));
          options?.onProgress?.(pct);
        }
      };

      xhr.onload = () => {
        let json: any = {};
        try {
          json = JSON.parse(xhr.responseText || '{}');
        } catch {
          json = {};
        }
        if (xhr.status >= 200 && xhr.status < 300 && json?.success && json?.data) {
          options?.onProgress?.(100);
          resolve(json.data);
          return;
        }
        reject(new Error(json?.error || json?.message || `Image upload failed (HTTP ${xhr.status}).`));
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading image to ImageKit.'));
      };

      xhr.onabort = () => {
        reject(new Error('Image upload was cancelled.'));
      };

      xhr.send(formData);
    });
  },

  async deleteImage(fileId: string, scope?: string | DeleteImageScope): Promise<boolean> {
    try {
      const params = new URLSearchParams();
      if (typeof scope === 'string') {
        if (scope.trim()) params.set('storeId', scope.trim());
      } else if (scope) {
        if (scope.storeId) params.set('storeId', scope.storeId);
        if (scope.providerId) params.set('providerId', scope.providerId);
      }
      const query = params.toString() ? `?${params.toString()}` : '';
      const response = await fetch(`/api/imagekit/files/${encodeURIComponent(fileId)}${query}`, {
        method: 'DELETE',
        headers: await authHeader()
      });
      const json = await response.json().catch(() => ({}));
      return response.ok && Boolean(json.success);
    } catch (err) {
      console.error('Failed to delete ImageKit file:', err);
      return false;
    }
  },

  async cleanupFiles(fileIds: string[], scope?: string | DeleteImageScope): Promise<string[]> {
    const cleanIds = Array.from(new Set(fileIds.map(id => String(id || '').trim()).filter(Boolean)));
    const results = await Promise.all(
      cleanIds.map(async (id) => ({ id, deleted: await this.deleteImage(id, scope) }))
    );
    return results.filter((r) => r.deleted).map((r) => r.id);
  }
};