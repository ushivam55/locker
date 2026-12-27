import type {
  DocumentItem,
  Folder,
  FolderColor,
  SharePermission,
  UploadFilePayload,
  WorkspaceData,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getWorkspace(): Promise<WorkspaceData> {
    return requestJson<WorkspaceData>('/api/workspace');
  },

  login(email: string, password: string): Promise<WorkspaceData> {
    return requestJson<WorkspaceData>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  register(full_name: string, email: string, password: string): Promise<WorkspaceData> {
    return requestJson<WorkspaceData>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  createFolder(name: string, color: FolderColor): Promise<{ folder: Folder; workspace: WorkspaceData }> {
    return requestJson('/api/folders', {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    });
  },

  updateFolder(
    folderId: string,
    name: string,
    color: FolderColor
  ): Promise<{ folder: Folder; workspace: WorkspaceData }> {
    return requestJson(`/api/folders/${encodeURIComponent(folderId)}`, {
      method: 'PUT',
      body: JSON.stringify({ name, color }),
    });
  },

  deleteFolder(folderId: string): Promise<{ ok: boolean; workspace: WorkspaceData }> {
    return requestJson(`/api/folders/${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
    });
  },

  createDocument(payload: {
    folder_id: string;
    title: string;
    doc_number?: string;
    expiry_date?: string;
    notes?: string;
    file?: UploadFilePayload | null;
  }): Promise<{ document: DocumentItem; workspace: WorkspaceData }> {
    return requestJson('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getDocument(
    docId: string
  ): Promise<{ document: DocumentItem; permission: string; workspace: WorkspaceData }> {
    return requestJson(`/api/documents/${encodeURIComponent(docId)}`);
  },

  updateDocument(
    docId: string,
    payload: {
      folder_id?: string;
      title: string;
      doc_number?: string;
      expiry_date?: string;
      notes?: string;
      file?: UploadFilePayload | null;
      remove_file?: boolean;
    }
  ): Promise<{ document: DocumentItem; workspace: WorkspaceData }> {
    return requestJson(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteDocument(docId: string): Promise<{ ok: boolean; workspace: WorkspaceData }> {
    return requestJson(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },

  grantAccess(payload: {
    target_type: 'folder' | 'document';
    target_id: string;
    shared_with_email: string;
    label: string;
    permission: SharePermission;
  }): Promise<{ workspace: WorkspaceData }> {
    return requestJson('/api/shares', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSharePermission(shareId: string, permission: SharePermission): Promise<{ workspace: WorkspaceData }> {
    return requestJson(`/api/shares/${encodeURIComponent(shareId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ permission }),
    });
  },

  revokeShare(shareId: string): Promise<{ workspace: WorkspaceData }> {
    return requestJson(`/api/shares/${encodeURIComponent(shareId)}`, {
      method: 'DELETE',
    });
  },

  fileUrl(docId: string, download = false): string {
    return `/api/documents/${encodeURIComponent(docId)}/file${download ? '?download=1' : ''}`;
  },
};

export function readFileAsPayload(file: File): Promise<UploadFilePayload> {
  return new Promise((resolve, reject) => {
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('File must be smaller than 5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        name: file.name,
        type: file.type || 'application/octet-stream',
        data_base64: base64,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}
