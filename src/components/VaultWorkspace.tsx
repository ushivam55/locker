import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  Globe,
  History,
  LogOut,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api, readFileAsPayload } from '../lib/api';
import {
  FOLDER_COLORS,
  formatDate,
  formatDateTime,
  formatFileSize,
  type DocumentItem,
  type Folder,
  type FolderColor,
  type SharedDocumentItem,
  type SharedFolderItem,
  type SharePermission,
  type UploadFilePayload,
  type WorkspaceData,
} from '../lib/types';
import { BrandMark } from './Icons';

type ViewMode =
  | { kind: 'locker' }
  | { kind: 'folder'; folderId: string }
  | { kind: 'shared'; folderId?: string }
  | { kind: 'access' }
  | { kind: 'logs' };

interface VaultWorkspaceProps {
  workspace: WorkspaceData;
  onWorkspace: (ws: WorkspaceData) => void;
  onViewHome: () => void;
  onLogout: () => Promise<void>;
}

const COLOR_OPTIONS: FolderColor[] = ['teal', 'sky', 'amber', 'rose', 'indigo', 'emerald', 'slate'];

export const VaultWorkspace: React.FC<VaultWorkspaceProps> = ({
  workspace,
  onWorkspace,
  onViewHome,
  onLogout,
}) => {
  const [view, setView] = useState<ViewMode>({ kind: 'locker' });
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  // Folder Modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderColor, setFolderColor] = useState<FolderColor>('indigo');

  // Document Add/Edit Modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [docFolderId, setDocFolderId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docFile, setDocFile] = useState<UploadFilePayload | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<{
    doc: DocumentItem;
    permission: 'owner' | SharePermission;
    subtitle?: string;
  } | null>(null);

  // Share Modal (from any folder/doc)
  const [shareTarget, setShareTarget] = useState<{
    type: 'folder' | 'document';
    id: string;
    name: string;
  } | null>(null);
  const [shareEmail, setShareEmail] = useState('');
  const [shareLabel, setShareLabel] = useState('Family Member');
  const [sharePermission, setSharePermission] = useState<SharePermission>('view');

  // Direct Grant form inside "Who has access" tab
  const [directTargetKey, setDirectTargetKey] = useState<string>(
    workspace.folders[0] ? `folder:${workspace.folders[0].id}` : ''
  );
  const [directEmail, setDirectEmail] = useState('');
  const [directLabel, setDirectLabel] = useState('Family Member');
  const [directPermission, setDirectPermission] = useState<SharePermission>('download');

  // Live background sync so incoming shares appear automatically
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void api.getWorkspace().then(onWorkspace).catch(() => {});
      }
    }, 4000);
    return () => window.clearInterval(interval);
  }, [onWorkspace]);

  const notify = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 3500);
  };

  const activeFolder =
    view.kind === 'folder'
      ? workspace.folders.find((f) => f.id === view.folderId) ?? null
      : null;

  const activeSharedFolder: SharedFolderItem | null =
    view.kind === 'shared' && view.folderId
      ? workspace.sharedWithMeFolders.find((f) => f.folder_id === view.folderId) ?? null
      : null;

  const docsInCurrentView = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list =
      view.kind === 'folder' && activeFolder
        ? workspace.documents.filter((d) => d.folder_id === activeFolder.id)
        : workspace.documents;
    if (!q) return list;
    return list.filter((d) =>
      [d.title, d.doc_number, d.notes, d.file_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [workspace.documents, view, activeFolder, search]);

  const sharedDocsFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list =
      view.kind === 'shared' && activeSharedFolder
        ? workspace.sharedWithMeDocs.filter((d) => d.folder_id === activeSharedFolder.folder_id)
        : workspace.sharedWithMeDocs;
    if (!q) return list;
    return list.filter((d) =>
      [d.title, d.doc_number, d.owner_name, d.owner_email, d.folder_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [workspace.sharedWithMeDocs, view, activeSharedFolder, search]);

  const getFolderName = (folderId: string) =>
    workspace.folders.find((f) => f.id === folderId)?.name ?? 'Folder';

  const getSharesFor = (type: 'folder' | 'document', id: string) =>
    workspace.shares.filter((s) => s.target_type === type && s.target_id === id);

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      notify('Could not copy automatically. Please copy manually.', 'err');
    }
  };

  // --- Handlers: Folder ---
  const openCreateFolder = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderColor('indigo');
    setFolderModalOpen(true);
  };

  const openEditFolder = (folder: Folder) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderColor(folder.color);
    setFolderModalOpen(true);
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;
    setBusy(true);
    try {
      if (editingFolder) {
        const res = await api.updateFolder(editingFolder.id, folderName.trim(), folderColor);
        onWorkspace(res.workspace);
        notify(`Renamed folder to "${res.folder.name}".`);
      } else {
        const res = await api.createFolder(folderName.trim(), folderColor);
        onWorkspace(res.workspace);
        notify(`Created folder "${res.folder.name}".`);
      }
      setFolderModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save folder.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFolder = async (folder: Folder) => {
    const ok = window.confirm(`Delete folder "${folder.name}" and all documents inside it?`);
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.deleteFolder(folder.id);
      onWorkspace(res.workspace);
      if (view.kind === 'folder' && view.folderId === folder.id) {
        setView({ kind: 'locker' });
      }
      notify(`Deleted folder "${folder.name}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete folder.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Document ---
  const openAddDoc = (defaultFolderId?: string) => {
    setEditingDoc(null);
    setDocFolderId(
      defaultFolderId ||
        (view.kind === 'folder' ? view.folderId : workspace.folders[0]?.id ?? '')
    );
    setDocTitle('');
    setDocNumber('');
    setDocExpiry('');
    setDocNotes('');
    setDocFile(null);
    setRemoveExistingFile(false);
    setDocModalOpen(true);
  };

  const openEditDoc = (doc: DocumentItem) => {
    setEditingDoc(doc);
    setDocFolderId(doc.folder_id);
    setDocTitle(doc.title);
    setDocNumber(doc.doc_number ?? '');
    setDocExpiry(doc.expiry_date ?? '');
    setDocNotes(doc.notes ?? '');
    setDocFile(null);
    setRemoveExistingFile(false);
    setDocModalOpen(true);
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const payload = await readFileAsPayload(file);
      setDocFile(payload);
      setRemoveExistingFile(false);
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid file.', 'err');
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docFolderId) return;
    setBusy(true);
    try {
      if (editingDoc) {
        const res = await api.updateDocument(editingDoc.id, {
          folder_id: docFolderId,
          title: docTitle.trim(),
          doc_number: docNumber.trim(),
          expiry_date: docExpiry,
          notes: docNotes.trim(),
          file: docFile,
          remove_file: removeExistingFile,
        });
        onWorkspace(res.workspace);
        notify(`Updated "${res.document.title}".`);
      } else {
        const res = await api.createDocument({
          folder_id: docFolderId,
          title: docTitle.trim(),
          doc_number: docNumber.trim(),
          expiry_date: docExpiry,
          notes: docNotes.trim(),
          file: docFile,
        });
        onWorkspace(res.workspace);
        notify(`Added "${res.document.title}".`);
      }
      setDocModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save document.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDoc = async (doc: DocumentItem) => {
    const ok = window.confirm(`Delete "${doc.title}"?`);
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.deleteDocument(doc.id);
      onWorkspace(res.workspace);
      if (previewDoc?.doc.id === doc.id) setPreviewDoc(null);
      notify(`Deleted "${doc.title}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete document.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPreview = async (
    doc: DocumentItem,
    permission: 'owner' | SharePermission,
    subtitle?: string
  ) => {
    setPreviewDoc({ doc, permission, subtitle });
    try {
      const res = await api.getDocument(doc.id);
      setPreviewDoc({ doc: res.document, permission, subtitle });
      onWorkspace(res.workspace);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not open document.', 'err');
    }
  };

  // --- Handlers: Sharing ---
  const handleGrantShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareTarget || !shareEmail.trim()) return;
    setBusy(true);
    try {
      const res = await api.grantAccess({
        target_type: shareTarget.type,
        target_id: shareTarget.id,
        shared_with_email: shareEmail.trim().toLowerCase(),
        label: shareLabel.trim() || 'Family Member',
        permission: sharePermission,
      });
      onWorkspace(res.workspace);
      setShareEmail('');
      notify(`Shared "${shareTarget.name}" (${sharePermission === 'download' ? 'Can Download' : 'View Only'}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not share item.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDirectGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directTargetKey || !directEmail.trim()) return;
    const [targetTypeRaw, targetId] = directTargetKey.split(':');
    const targetType = targetTypeRaw === 'document' ? 'document' : 'folder';
    setBusy(true);
    try {
      const res = await api.grantAccess({
        target_type: targetType,
        target_id: targetId,
        shared_with_email: directEmail.trim().toLowerCase(),
        label: directLabel.trim() || 'Family Member',
        permission: directPermission,
      });
      onWorkspace(res.workspace);
      setDirectEmail('');
      notify(`Access granted to ${directEmail.trim().toLowerCase()}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not grant access.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateShare = async (shareId: string, permission: SharePermission) => {
    setBusy(true);
    try {
      const res = await api.updateSharePermission(shareId, permission);
      onWorkspace(res.workspace);
      notify('Permission updated.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update permission.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    setBusy(true);
    try {
      const res = await api.revokeShare(shareId);
      onWorkspace(res.workspace);
      notify('Access revoked.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to revoke access.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const incomingCount =
    workspace.sharedWithMeFolders.length + workspace.sharedWithMeDocs.length;

  return (
    <div className="min-h-screen bg-[#F6F8F9] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setView({ kind: 'locker' })}
            className="flex items-center gap-2.5"
          >
            <BrandMark className="h-8 w-8" />
            <div className="hidden text-left sm:block">
              <p className="text-sm font-bold leading-tight text-slate-900">Locker</p>
              <p className="text-[10px] font-medium text-slate-500">Personal Doc Vault</p>
            </div>
          </button>

          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pl-9 pr-3 text-xs outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAddDoc()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add doc</span>
            </button>
            <button
              type="button"
              onClick={onViewHome}
              title="Back to website"
              className="hidden rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 sm:inline-flex"
            >
              <Globe className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              title="Sign out"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {/* Clean, Zero-Repetition Sidebar */}
        <aside className="w-full shrink-0 lg:w-60">
          <div className="rounded-2xl border border-slate-200/85 bg-white p-3 shadow-xs">
            <div className="mb-2.5 flex items-center gap-2.5 border-b border-slate-100 px-2 pb-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                {workspace.user.full_name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">{workspace.user.full_name}</p>
                <p className="truncate text-[11px] text-slate-500">{workspace.user.email}</p>
              </div>
            </div>

            <nav className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1">
              <button
                type="button"
                onClick={() => setView({ kind: 'locker' })}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  view.kind === 'locker' || view.kind === 'folder'
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <FolderIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">My Locker</span>
                </span>
                <span className="ml-1 text-[11px] text-slate-400 tabular-nums">
                  {workspace.folders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setView({ kind: 'shared' })}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  view.kind === 'shared'
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Users className="h-4 w-4 shrink-0" />
                  <span className="truncate">Shared with me</span>
                </span>
                {incomingCount > 0 && (
                  <span className="ml-1 rounded-full bg-teal-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {workspace.sharedWithMeDocs.length || workspace.sharedWithMeFolders.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setView({ kind: 'access' })}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  view.kind === 'access'
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Share2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">Who has access</span>
                </span>
                <span className="ml-1 text-[11px] text-slate-400 tabular-nums">
                  {workspace.shares.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setView({ kind: 'logs' })}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  view.kind === 'logs'
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <History className="h-4 w-4 shrink-0" />
                <span className="truncate">Activity Log</span>
              </button>
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-5">
          {notice && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
                notice.tone === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* VIEW: MY LOCKER (Folders + Documents) */}
          {view.kind === 'locker' && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Locker</h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {workspace.folders.length} folders · {workspace.documents.length}{' '}
                    {workspace.documents.length === 1 ? 'document' : 'documents'} saved
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openCreateFolder}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
                  >
                    <FolderPlus className="h-4 w-4 text-teal-700" />
                    <span>New folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddDoc()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Upload doc</span>
                  </button>
                </div>
              </div>

              {/* Clean Folder Grid */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                {workspace.folders.map((folder) => {
                  const c = FOLDER_COLORS[folder.color] ?? FOLDER_COLORS.teal;
                  const count = workspace.documents.filter((d) => d.folder_id === folder.id).length;
                  const folderShares = getSharesFor('folder', folder.id);
                  return (
                    <div
                      key={folder.id}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs transition hover:border-teal-300 hover:shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => setView({ kind: 'folder', folderId: folder.id })}
                        className="text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${c.bg} ${c.text} ring-1 ${c.ring}`}>
                            <FolderIcon className="h-5 w-5" />
                          </div>
                          {folderShares.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700 ring-1 ring-teal-200/70">
                              <Users className="h-2.5 w-2.5" />
                              Shared ({folderShares.length})
                            </span>
                          )}
                        </div>
                        <h2 className="mt-3.5 text-sm font-bold text-slate-900 group-hover:text-teal-800">
                          {folder.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {count} {count === 1 ? 'document' : 'documents'}
                        </p>
                      </button>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShareTarget({ type: 'folder', id: folder.id, name: folder.name });
                            setShareEmail('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>Share</span>
                        </button>

                        {!folder.is_default ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditFolder(folder)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              title="Rename folder"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteFolder(folder)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete folder"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openAddDoc(folder.id)}
                            className="text-[11px] font-medium text-slate-500 hover:text-teal-700"
                          >
                            + Add doc
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={openCreateFolder}
                  className="flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4 text-slate-500 transition hover:border-teal-400 hover:bg-teal-50/40 hover:text-teal-800"
                >
                  <FolderPlus className="h-6 w-6" />
                  <span className="text-xs font-semibold">Create new folder</span>
                </button>
              </div>

              {/* Documents list (only shown when documents exist or searching) */}
              {(docsInCurrentView.length > 0 || search.trim().length > 0) && (
                <div className="space-y-3 pt-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {search ? 'Matching documents' : 'All Documents'} ({docsInCurrentView.length})
                  </h2>
                  {docsInCurrentView.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-xs text-slate-500">
                      No documents match &ldquo;{search}&rdquo;.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {docsInCurrentView.map((doc) => {
                        const docShares = getSharesFor('document', doc.id);
                        return (
                          <div
                            key={doc.id}
                            className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs"
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenPreview(doc, 'owner', getFolderName(doc.folder_id))}
                              className="text-left"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                                    <FileText className="h-4 w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-slate-900">{doc.title}</p>
                                    <p className="text-[11px] text-slate-500">
                                      {getFolderName(doc.folder_id)}
                                      {doc.doc_number ? ` · ${doc.doc_number}` : ''}
                                    </p>
                                  </div>
                                </div>
                                {docShares.length > 0 && (
                                  <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                                    Shared
                                  </span>
                                )}
                              </div>
                              {doc.has_file && (
                                <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-teal-700">
                                  <Paperclip className="h-3 w-3" />
                                  <span className="truncate">{doc.file_name}</span>
                                  <span className="text-slate-400">({formatFileSize(doc.file_size)})</span>
                                </p>
                              )}
                            </button>

                            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenPreview(doc, 'owner', getFolderName(doc.folder_id))}
                                  className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Open</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShareTarget({ type: 'document', id: doc.id, name: doc.title });
                                    setShareEmail('');
                                  }}
                                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                                >
                                  <Share2 className="h-3.5 w-3.5" />
                                  <span>Share</span>
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditDoc(doc)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDoc(doc)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* VIEW: SINGLE FOLDER */}
          {view.kind === 'folder' && activeFolder && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
                    <button type="button" onClick={() => setView({ kind: 'locker' })} className="hover:text-teal-700">
                      My Locker
                    </button>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span className="text-slate-900">{activeFolder.name}</span>
                  </div>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    {activeFolder.name}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShareTarget({ type: 'folder', id: activeFolder.id, name: activeFolder.name });
                      setShareEmail('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddDoc(activeFolder.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add document</span>
                  </button>
                </div>
              </div>

              {docsInCurrentView.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                  <FileText className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">No documents in {activeFolder.name}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Upload a PDF, image, or note to keep it organized here.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddDoc(activeFolder.id)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload document</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {docsInCurrentView.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(doc, 'owner', activeFolder.name)}
                        className="text-left"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{doc.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {doc.doc_number || 'No ID number'}
                              {doc.expiry_date ? ` · Exp ${formatDate(doc.expiry_date)}` : ''}
                            </p>
                          </div>
                        </div>
                        {doc.has_file && (
                          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-teal-700">
                            <Paperclip className="h-3 w-3" />
                            <span className="truncate">{doc.file_name}</span>
                            <span className="text-slate-400">({formatFileSize(doc.file_size)})</span>
                          </p>
                        )}
                      </button>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void handleOpenPreview(doc, 'owner', activeFolder.name)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShareTarget({ type: 'document', id: doc.id, name: doc.title });
                              setShareEmail('');
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>Share</span>
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDoc(doc)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDoc(doc)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* VIEW: SHARED WITH ME */}
          {view.kind === 'shared' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  {activeSharedFolder ? (
                    <div className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500">
                      <button type="button" onClick={() => setView({ kind: 'shared' })} className="hover:text-teal-700">
                        Shared with me
                      </button>
                      <ChevronRight className="h-3.5 w-3.5" />
                      <span className="text-slate-900">{activeSharedFolder.name}</span>
                    </div>
                  ) : null}
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {activeSharedFolder ? activeSharedFolder.name : 'Shared with me'}
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {activeSharedFolder
                      ? `Shared by ${activeSharedFolder.owner_name} (${activeSharedFolder.owner_email}) · ${
                          activeSharedFolder.permission === 'download' ? 'Can Download' : 'View Only'
                        }`
                      : `Documents and folders others have shared with ${workspace.user.email}.`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void copyText(workspace.user.email, () => {
                      setCopiedEmail(true);
                      notify('Email copied! Send this to anyone sharing docs with you.');
                      window.setTimeout(() => setCopiedEmail(false), 1800);
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copiedEmail ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy my email</span>
                </button>
              </div>

              {!activeSharedFolder && workspace.sharedWithMeFolders.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {workspace.sharedWithMeFolders.map((sf) => {
                    const c = FOLDER_COLORS[sf.color] ?? FOLDER_COLORS.teal;
                    return (
                      <button
                        key={sf.share_id}
                        type="button"
                        onClick={() => setView({ kind: 'shared', folderId: sf.folder_id })}
                        className="rounded-2xl border border-slate-200/85 bg-white p-4 text-left shadow-xs transition hover:border-teal-300 hover:shadow-sm"
                      >
                        <div className="flex items-start justify-between">
                          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.bg} ${c.text}`}>
                            <FolderIcon className="h-5 w-5" />
                          </div>
                          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                            {sf.permission === 'download' ? 'Can Download' : 'View Only'}
                          </span>
                        </div>
                        <p className="mt-3 text-sm font-bold text-slate-900">{sf.name}</p>
                        <p className="text-xs text-slate-500">
                          From {sf.owner_name} · {sf.doc_count} docs
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {sharedDocsFiltered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                  <Users className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    {activeSharedFolder ? 'This shared folder has no documents yet' : 'Nothing shared with you yet'}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                    Ask a family member or owner to click <strong>Share</strong> (or open <strong>Who has access</strong>) and enter your email:{' '}
                    <strong className="text-slate-800">{workspace.user.email}</strong>. It appears here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {sharedDocsFiltered.map((doc: SharedDocumentItem) => (
                    <div
                      key={doc.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenPreview(doc, doc.permission, `Shared by ${doc.owner_name} (${doc.shared_via})`)
                        }
                        className="text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{doc.title}</p>
                              <p className="text-[11px] text-slate-500">
                                From {doc.owner_name} · {doc.folder_name}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {doc.permission === 'download' ? 'Can Download' : 'View Only'}
                          </span>
                        </div>
                      </button>

                      <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenPreview(doc, doc.permission, `Shared by ${doc.owner_name} (${doc.shared_via})`)
                          }
                          className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </button>
                        {doc.has_file && doc.permission === 'download' && (
                          <a
                            href={api.fileUrl(doc.id, true)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VIEW: WHO HAS ACCESS (WITH DIRECT GRANT FORM!) */}
          {view.kind === 'access' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Who has access</h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Grant access to any family member or person right here, or revoke access anytime.
                </p>
              </div>

              {/* Direct Grant Access Card */}
              <form
                onSubmit={handleDirectGrant}
                className="rounded-2xl border border-teal-200/80 bg-white p-5 shadow-xs"
              >
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <UserPlus className="h-4 w-4 text-teal-700" />
                  Grant access to someone
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  They will immediately see it inside their <strong>Shared with me</strong> tab after signing in with that email.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      What to share
                    </label>
                    <select
                      required
                      value={directTargetKey}
                      onChange={(e) => setDirectTargetKey(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
                    >
                      <optgroup label="Folders">
                        {workspace.folders.map((f) => (
                          <option key={f.id} value={`folder:${f.id}`}>
                            Folder: {f.name}
                          </option>
                        ))}
                      </optgroup>
                      {workspace.documents.length > 0 && (
                        <optgroup label="Single Documents">
                          {workspace.documents.map((d) => (
                            <option key={d.id} value={`document:${d.id}`}>
                              Doc: {d.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Person&apos;s email
                    </label>
                    <input
                      type="email"
                      required
                      value={directEmail}
                      onChange={(e) => setDirectEmail(e.target.value)}
                      placeholder="e.g. rohan@locker.local"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Label
                    </label>
                    <input
                      value={directLabel}
                      onChange={(e) => setDirectLabel(e.target.value)}
                      placeholder="Family Member"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-600"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      Permission
                    </label>
                    <select
                      value={directPermission}
                      onChange={(e) => setDirectPermission(e.target.value as SharePermission)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
                    >
                      <option value="view">View Only</option>
                      <option value="download">Can Download</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={busy || !directTargetKey}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Grant access</span>
                  </button>
                </div>
              </form>

              {/* Current Active Shares List */}
              {workspace.shares.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
                  All your folders and documents are private right now. Use the form above to share with anyone.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-xs">
                  <ul className="divide-y divide-slate-100">
                    {workspace.shares.map((s) => (
                      <li key={s.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {s.shared_with_email}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              {s.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {s.target_type === 'folder' ? 'Folder' : 'Document'}:{' '}
                            <strong className="text-slate-700">{s.target_name}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(`${window.location.origin}/`, () => {
                                setCopiedShareId(s.id);
                                notify(`Link copied! Ask ${s.shared_with_email} to sign in and check "Shared with me".`);
                                window.setTimeout(() => setCopiedShareId(null), 1800);
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            {copiedShareId === s.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>Copy link</span>
                          </button>

                          <select
                            disabled={busy}
                            value={s.permission}
                            onChange={(e) => void handleUpdateShare(s.id, e.target.value as SharePermission)}
                            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                          >
                            <option value="view">View Only</option>
                            <option value="download">Can Download</option>
                          </select>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevokeShare(s.id)}
                            className="rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Revoke
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* VIEW: ACTIVITY LOG */}
          {view.kind === 'logs' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Activity Log</h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  Every upload, view, download, share, and revoke action is recorded.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-xs">
                <ul className="divide-y divide-slate-100">
                  {workspace.logs.map((log) => (
                    <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                      <div className="min-w-0">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                          {log.action}
                        </code>
                        <span className="ml-2 font-medium text-slate-800">{log.actor_email}</span>
                        <span className="ml-2 text-slate-600">{log.detail}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(log.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: NEW / RENAME FOLDER */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {editingFolder ? 'Rename folder' : 'Create new folder'}
              </h2>
              <button type="button" onClick={() => setFolderModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFolder} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Folder name</label>
                <input
                  required
                  autoFocus
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g. Property, Bank, Travel"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">Color</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFolderColor(color)}
                      className={`h-7 w-7 rounded-full ${FOLDER_COLORS[color].dot} transition ${
                        folderColor === color ? 'ring-2 ring-slate-900 ring-offset-2' : 'opacity-70 hover:opacity-100'
                      }`}
                      title={FOLDER_COLORS[color].label}
                    />
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  {editingFolder ? 'Save' : 'Create folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT DOCUMENT */}
      {docModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-bold text-slate-900">
                {editingDoc ? 'Edit document' : 'Add document'}
              </h2>
              <button type="button" onClick={() => setDocModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDoc} className="max-h-[80vh] space-y-3.5 overflow-y-auto p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Folder *</label>
                <select
                  required
                  value={docFolderId}
                  onChange={(e) => setDocFolderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                >
                  {workspace.folders.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Document name *</label>
                <input
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Aadhaar Card, B.Tech Marksheet, Passport"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Document number (optional)</label>
                  <input
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    placeholder="e.g. XXXX-4821"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Expiry date (optional)</label>
                  <input
                    type="date"
                    value={docExpiry}
                    onChange={(e) => setDocExpiry(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Attach file (optional · PDF, PNG, JPG, max 5 MB)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => void handlePickFile(e)}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Choose file</span>
                  </button>
                  {docFile ? (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-teal-800">
                      <Paperclip className="h-3.5 w-3.5" />
                      {docFile.name}
                      <button type="button" onClick={() => setDocFile(null)} className="text-slate-400 hover:text-rose-600">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ) : editingDoc?.has_file && !removeExistingFile ? (
                    <span className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Paperclip className="h-3.5 w-3.5" />
                      {editingDoc.file_name}
                      <button
                        type="button"
                        onClick={() => setRemoveExistingFile(true)}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">No file attached</span>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Notes (optional)</label>
                <textarea
                  rows={2}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Where original is kept or any helpful note..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => setDocModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">
                  {busy ? 'Saving...' : editingDoc ? 'Save changes' : 'Save document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PREVIEW DOCUMENT */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">{previewDoc.doc.title}</h2>
                <p className="text-xs text-slate-500">
                  {previewDoc.subtitle}
                  {previewDoc.doc.doc_number ? ` · ${previewDoc.doc.doc_number}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase text-slate-400">Document No.</span>
                  <p className="mt-0.5 font-medium text-slate-900">{previewDoc.doc.doc_number || '—'}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase text-slate-400">Expiry Date</span>
                  <p className="mt-0.5 font-medium text-slate-900">{formatDate(previewDoc.doc.expiry_date)}</p>
                </div>
              </div>
              {previewDoc.doc.notes && (
                <p className="whitespace-pre-wrap rounded-xl border border-slate-200 p-3 leading-relaxed text-slate-700">
                  {previewDoc.doc.notes}
                </p>
              )}
              {previewDoc.doc.has_file && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      Attached file: {previewDoc.doc.file_name} ({formatFileSize(previewDoc.doc.file_size)})
                    </span>
                    {(previewDoc.permission === 'owner' || previewDoc.permission === 'download') && (
                      <a
                        href={api.fileUrl(previewDoc.doc.id, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </a>
                    )}
                  </div>
                  {previewDoc.doc.file_mime?.startsWith('image/') ? (
                    <img
                      src={api.fileUrl(previewDoc.doc.id, false)}
                      alt={previewDoc.doc.title}
                      className="max-h-96 w-full rounded-xl border border-slate-200 object-contain bg-slate-50"
                    />
                  ) : previewDoc.doc.file_mime === 'application/pdf' ? (
                    <iframe
                      src={api.fileUrl(previewDoc.doc.id, false)}
                      title={previewDoc.doc.title}
                      className="h-96 w-full rounded-xl border border-slate-200"
                    />
                  ) : (
                    <a
                      href={api.fileUrl(previewDoc.doc.id, false)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-teal-700 hover:underline"
                    >
                      Open file in new tab
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SHARE / GRANT ACCESS */}
      {shareTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Share &ldquo;{shareTarget.name}&rdquo;</h2>
                <p className="text-[11px] text-slate-500">
                  Give access to any family member or anyone by email
                </p>
              </div>
              <button type="button" onClick={() => setShareTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <form onSubmit={handleGrantShare} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email address</label>
                  <input
                    type="email"
                    required
                    value={shareEmail}
                    onChange={(e) => setShareEmail(e.target.value)}
                    placeholder="e.g. rohan@locker.local"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Who is this?</label>
                    <input
                      value={shareLabel}
                      onChange={(e) => setShareLabel(e.target.value)}
                      placeholder="Family, Friend..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Permission</label>
                    <select
                      value={sharePermission}
                      onChange={(e) => setSharePermission(e.target.value as SharePermission)}
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-teal-600"
                    >
                      <option value="view">View Only</option>
                      <option value="download">Can Download</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Grant access
                </button>
              </form>

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  People with access ({getSharesFor(shareTarget.type, shareTarget.id).length})
                </p>
                {getSharesFor(shareTarget.type, shareTarget.id).length === 0 ? (
                  <p className="text-xs text-slate-500">Private — only you can access this.</p>
                ) : (
                  <ul className="space-y-2">
                    {getSharesFor(shareTarget.type, shareTarget.id).map((s) => (
                      <li
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{s.shared_with_email}</p>
                          <p className="text-[10px] text-slate-500">{s.label}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={s.permission}
                            onChange={(e) => void handleUpdateShare(s.id, e.target.value as SharePermission)}
                            className="rounded-lg border border-slate-200 px-1.5 py-1 text-[11px]"
                          >
                            <option value="view">View</option>
                            <option value="download">Download</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleRevokeShare(s.id)}
                            className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                            title="Revoke access"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
