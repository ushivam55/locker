import React, { useState } from 'react';
import { Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api';
import type { WorkspaceData } from '../lib/types';

interface AuthModalProps {
  open: boolean;
  defaultTab?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (workspace: WorkspaceData) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  defaultTab = 'login',
  onClose,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const doLogin = async (loginEmail: string, loginPass: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const ws = await api.login(loginEmail, loginPass);
      onAuthenticated(ws);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'login') {
      await doLogin(email, password);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const ws = await api.register(fullName, email, password);
      onAuthenticated(ws);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {tab === 'login' ? 'Sign in to Locker' : 'Create your personal locker'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Real authentication with saved folders &amp; files
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/80 p-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`rounded-lg py-2 transition ${
              tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`rounded-lg py-2 transition ${
              tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {tab === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">Full name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Email address</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
          >
            {tab === 'login' ? <Lock className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            <span>{submitting ? 'Please wait...' : tab === 'login' ? 'Sign in' : 'Create my locker'}</span>
          </button>

          {tab === 'login' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="text-[11px] font-semibold text-slate-700">
                Try pre-seeded accounts (password: <code className="rounded bg-white px-1 py-0.5 ring-1 ring-slate-200">locker123</code>)
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void doLogin('aditi@locker.local', 'locker123')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] transition hover:border-teal-300 hover:bg-teal-50/40"
                >
                  <span className="block font-semibold text-slate-900">Aditi (Owner)</span>
                  <span className="text-slate-500">aditi@locker.local</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void doLogin('rohan@locker.local', 'locker123')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] transition hover:border-teal-300 hover:bg-teal-50/40"
                >
                  <span className="block font-semibold text-slate-900">Rohan (Shared)</span>
                  <span className="text-slate-500">rohan@locker.local</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
