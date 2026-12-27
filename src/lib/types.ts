export type FolderColor = 'teal' | 'sky' | 'amber' | 'rose' | 'indigo' | 'slate' | 'emerald';

export type SharePermission = 'view' | 'download';

export interface User {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
}

export interface Folder {
  id: string;
  owner_id: string;
  name: string;
  color: FolderColor;
  is_default: boolean;
  sort_order: number;
  created_at: string;
}

export interface DocumentItem {
  id: string;
  owner_id: string;
  folder_id: string;
  title: string;
  doc_number: string | null;
  expiry_date: string | null;
  notes: string | null;
  file_name: string | null;
  file_mime: string | null;
  file_size: number | null;
  has_file: boolean;
  created_at: string;
  updated_at: string;
}

export interface SharedDocumentItem extends DocumentItem {
  folder_name: string;
  owner_name: string;
  owner_email: string;
  permission: SharePermission;
  shared_via: string;
  share_id: string;
}

export interface SharedFolderItem {
  share_id: string;
  folder_id: string;
  name: string;
  color: FolderColor;
  owner_name: string;
  owner_email: string;
  permission: SharePermission;
  doc_count: number;
}

export interface ShareRecord {
  id: string;
  owner_id: string;
  target_type: 'folder' | 'document';
  target_id: string;
  target_name: string;
  shared_with_email: string;
  label: string;
  permission: SharePermission;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  owner_id: string;
  actor_email: string;
  action: string;
  detail: string;
  created_at: string;
}

export interface WorkspaceData {
  user: User;
  folders: Folder[];
  documents: DocumentItem[];
  shares: ShareRecord[];
  sharedWithMeDocs: SharedDocumentItem[];
  sharedWithMeFolders: SharedFolderItem[];
  logs: ActivityLog[];
}

export interface UploadFilePayload {
  name: string;
  type: string;
  data_base64: string;
}

export const FOLDER_COLORS: Record<
  FolderColor,
  { bg: string; text: string; ring: string; dot: string; label: string }
> = {
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    ring: 'ring-teal-200/80',
    dot: 'bg-teal-600',
    label: 'Teal',
  },
  sky: {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    ring: 'ring-sky-200/80',
    dot: 'bg-sky-600',
    label: 'Blue',
  },
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    ring: 'ring-amber-200/80',
    dot: 'bg-amber-500',
    label: 'Amber',
  },
  rose: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    ring: 'ring-rose-200/80',
    dot: 'bg-rose-600',
    label: 'Rose',
  },
  indigo: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    ring: 'ring-indigo-200/80',
    dot: 'bg-indigo-600',
    label: 'Indigo',
  },
  emerald: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    ring: 'ring-emerald-200/80',
    dot: 'bg-emerald-600',
    label: 'Green',
  },
  slate: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    ring: 'ring-slate-200/80',
    dot: 'bg-slate-600',
    label: 'Slate',
  },
};

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
