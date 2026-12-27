import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Folder as FolderIcon,
  FolderPlus,
  Lock,
  Share2,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BrandMark } from './components/Icons';
import { VaultWorkspace } from './components/VaultWorkspace';
import { api } from './lib/api';
import type { WorkspaceData } from './lib/types';

const DEFAULT_FOLDER_PREVIEW = [
  { name: 'Government Doc', count: 'Aadhaar, PAN, Passport', bg: 'bg-teal-50 text-teal-700 ring-teal-200/80' },
  { name: 'College Doc', count: 'Marksheets, Degrees, IDs', bg: 'bg-sky-50 text-sky-700 ring-sky-200/80' },
  { name: 'Personal', count: 'Insurance, Medical, Receipts', bg: 'bg-amber-50 text-amber-700 ring-amber-200/80' },
  { name: 'Private Doc', count: 'Property Deeds, Contracts', bg: 'bg-rose-50 text-rose-700 ring-rose-200/80' },
];

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

  useEffect(() => {
    void api
      .getWorkspace()
      .then((ws) => {
        setWorkspace(ws);
        setShowWorkspace(true);
      })
      .catch(() => {
        // Not signed in
      });
  }, []);

  const openLogin = () => {
    if (workspace) {
      setShowWorkspace(true);
      return;
    }
    setAuthTab('login');
    setAuthOpen(true);
  };

  const openRegister = () => {
    if (workspace) {
      setShowWorkspace(true);
      return;
    }
    setAuthTab('register');
    setAuthOpen(true);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setWorkspace(null);
    setShowWorkspace(false);
  };

  if (workspace && showWorkspace) {
    return (
      <VaultWorkspace
        workspace={workspace}
        onWorkspace={setWorkspace}
        onViewHome={() => setShowWorkspace(false)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8F9] text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <span className="text-base font-bold tracking-tight text-slate-900">Locker</span>
          </a>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openLogin}
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              {workspace ? 'Open locker' : 'Sign in'}
            </button>
            <button
              type="button"
              onClick={openRegister}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              <span>{workspace ? 'My folders' : 'Create free locker'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50/70 px-3 py-1 text-xs font-semibold text-teal-800">
              <Lock className="h-3.5 w-3.5" />
              <span>Simple personal document locker</span>
            </div>

            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]">
              All your important documents. One clean place.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              Store your Government, College, Personal, and Private documents in neat folders — create new folders anytime, upload real files, and share any folder or document with family or anyone you choose.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openLogin}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
              >
                <span>Open your locker</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={openRegister}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                <span>Create account</span>
              </button>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                4 ready folders + custom folders
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Upload PDF, PNG, JPG
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Share View or Download access
              </span>
            </div>
          </div>

          {/* Folder Grid Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200/90 bg-[#F6F8F9] p-5 shadow-xl shadow-slate-900/5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {DEFAULT_FOLDER_PREVIEW.map((item) => (
                  <div
                    key={item.name}
                    className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${item.bg}`}>
                      <FolderIcon className="h-5 w-5" />
                    </div>
                    <h2 className="mt-3 text-sm font-bold text-slate-900">{item.name}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{item.count}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/80 py-3 text-xs font-semibold text-slate-600">
                <FolderPlus className="h-4 w-4 text-teal-700" />
                <span>+ Create unlimited custom folders</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/85 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Upload className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">Upload &amp; organize</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Keep PDFs, photos, ID numbers, expiry dates, and notes neatly inside your folders — searchable in seconds.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/85 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <Share2 className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">Share with anyone</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Enter any email — family member, friend, or office — and grant <strong>View Only</strong> or <strong>Can Download</strong> access. Revoke anytime in one click.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/85 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">Your choice, always</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Share an entire folder or just one single document. Track every view, download, and share in your Activity Log.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            <span className="font-semibold text-slate-800">Locker</span>
            <span>· Simple Personal Document Vault</span>
          </div>
          <p>Pre-seeded accounts available inside Sign in.</p>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        defaultTab={authTab}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(ws) => {
          setWorkspace(ws);
          setShowWorkspace(true);
        }}
      />
    </div>
  );
}

export default App;
