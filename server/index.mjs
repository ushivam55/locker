import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'locker-db.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const PORT = Number(process.env.PORT || 3001);
const SESSION_COOKIE = 'locker_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB JSON payload (~5 MB file)

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DEFAULT_FOLDERS = [
  { name: 'Government Doc', color: 'teal', is_default: true },
  { name: 'College Doc', color: 'sky', is_default: true },
  { name: 'Personal', color: 'amber', is_default: true },
  { name: 'Private Doc', color: 'rose', is_default: true },
];

const ALLOWED_COLORS = new Set(['teal', 'sky', 'amber', 'rose', 'indigo', 'slate', 'emerald']);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

// -----------------------------------------------------------------------------
// Password hashing (scrypt + random salt + timing-safe comparison)
// -----------------------------------------------------------------------------
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function generateId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function safeFileName(name) {
  return String(name || 'document')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

// -----------------------------------------------------------------------------
// Database persistence (Windows/OneDrive-safe atomic write fallback)
// -----------------------------------------------------------------------------
function createDefaultFoldersForUser(ownerId, now) {
  return DEFAULT_FOLDERS.map((f, idx) => ({
    id: generateId('fld'),
    owner_id: ownerId,
    name: f.name,
    color: f.color,
    is_default: f.is_default,
    sort_order: idx + 1,
    created_at: now,
  }));
}

function createSeedDb() {
  const now = new Date().toISOString();
  const aditiId = 'usr_aditi_seed';
  const rohanId = 'usr_rohan_seed';

  const aditiFolders = createDefaultFoldersForUser(aditiId, now);
  const rohanFolders = createDefaultFoldersForUser(rohanId, now);

  const govFolder = aditiFolders[0];
  const collegeFolder = aditiFolders[1];
  const personalFolder = aditiFolders[2];
  const privateFolder = aditiFolders[3];

  const documents = [
    {
      id: 'doc_seed_1',
      owner_id: aditiId,
      folder_id: govFolder.id,
      title: 'Aadhaar Card',
      doc_number: 'XXXX-XXXX-4821',
      expiry_date: null,
      notes: 'Original PDF kept in home blue folder as backup.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'doc_seed_2',
      owner_id: aditiId,
      folder_id: govFolder.id,
      title: 'PAN Card',
      doc_number: 'ABCDE1234F',
      expiry_date: null,
      notes: 'Linked with bank account and tax portal.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'doc_seed_3',
      owner_id: aditiId,
      folder_id: collegeFolder.id,
      title: 'B.Tech Degree Certificate',
      doc_number: 'UNI-2024-8891',
      expiry_date: null,
      notes: 'Issued by university registrar. Keep copy ready for job verification.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'doc_seed_4',
      owner_id: aditiId,
      folder_id: collegeFolder.id,
      title: '12th Standard Marksheet',
      doc_number: 'CBSE-2020-3321',
      expiry_date: null,
      notes: 'Board roll number recorded in school diary.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'doc_seed_5',
      owner_id: aditiId,
      folder_id: personalFolder.id,
      title: 'Health Insurance E-Card',
      doc_number: 'HLTH-99812',
      expiry_date: '2027-08-15',
      notes: 'Cashless hospital helpline: 1800-102-4477.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'doc_seed_6',
      owner_id: aditiId,
      folder_id: privateFolder.id,
      title: 'Property Deed & Safe Location Note',
      doc_number: 'DEED-2023-41',
      expiry_date: null,
      notes: 'Original deed inside bank locker #14. Private — not shared.',
      file_name: null,
      file_mime: null,
      file_size: null,
      storage_key: null,
      created_at: now,
      updated_at: now,
    },
  ];

  // Pre-seed 1 example share: Aditi shared "Government Doc" folder with Rohan (can_download)
  const shares = [
    {
      id: 'shr_seed_1',
      owner_id: aditiId,
      target_type: 'folder',
      target_id: govFolder.id,
      shared_with_email: 'rohan@locker.local',
      label: 'Family Member',
      permission: 'download', // 'view' | 'download'
      created_at: now,
    },
  ];

  return {
    users: [
      {
        id: aditiId,
        email: 'aditi@locker.local',
        password_hash: hashPassword('locker123'),
        full_name: 'Aditi Sharma',
        created_at: now,
      },
      {
        id: rohanId,
        email: 'rohan@locker.local',
        password_hash: hashPassword('locker123'),
        full_name: 'Rohan Sharma',
        created_at: now,
      },
    ],
    sessions: [],
    folders: [...aditiFolders, ...rohanFolders],
    documents,
    shares,
    logs: [
      {
        id: generateId('log'),
        owner_id: aditiId,
        actor_email: 'aditi@locker.local',
        action: 'shared_folder',
        detail: 'Shared "Government Doc" with rohan@locker.local (Can Download)',
        created_at: now,
      },
    ],
  };
}

function loadDb() {
  if (!fs.existsSync(DB_PATH)) {
    const seeded = createSeedDb();
    saveDb(seeded);
    return seeded;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  // If old emergency-vault schema exists, cleanly reset to DigiLocker schema
  if (!Array.isArray(parsed.folders) || !Array.isArray(parsed.documents) || !Array.isArray(parsed.shares)) {
    const seeded = createSeedDb();
    saveDb(seeded);
    return seeded;
  }
  return parsed;
}

function saveDb(db) {
  const payload = JSON.stringify(db, null, 2);
  const tmpPath = `${DB_PATH}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch {
    fs.writeFileSync(DB_PATH, payload, 'utf8');
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
  }
}

function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    created_at: u.created_at,
  };
}

function publicDoc(d) {
  return {
    id: d.id,
    owner_id: d.owner_id,
    folder_id: d.folder_id,
    title: d.title,
    doc_number: d.doc_number,
    expiry_date: d.expiry_date,
    notes: d.notes,
    file_name: d.file_name,
    file_mime: d.file_mime,
    file_size: d.file_size,
    has_file: Boolean(d.storage_key),
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
}

function addLog(db, ownerId, actorEmail, action, detail) {
  db.logs.unshift({
    id: generateId('log'),
    owner_id: ownerId,
    actor_email: actorEmail,
    action,
    detail,
    created_at: new Date().toISOString(),
  });
  if (db.logs.length > 400) db.logs.length = 400;
}

function userCanAccessDocument(db, user, doc) {
  if (doc.owner_id === user.id) return { allowed: true, permission: 'owner' };
  const email = user.email.toLowerCase();
  const docShare = db.shares.find(
    (s) => s.target_type === 'document' && s.target_id === doc.id && s.shared_with_email === email
  );
  if (docShare) return { allowed: true, permission: docShare.permission };
  const folderShare = db.shares.find(
    (s) => s.target_type === 'folder' && s.target_id === doc.folder_id && s.shared_with_email === email
  );
  if (folderShare) return { allowed: true, permission: folderShare.permission };
  return { allowed: false, permission: 'none' };
}

function buildWorkspace(db, user) {
  const email = user.email.toLowerCase();
  const folders = db.folders
    .filter((f) => f.owner_id === user.id)
    .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99) || a.created_at.localeCompare(b.created_at));

  const documents = db.documents
    .filter((d) => d.owner_id === user.id)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map(publicDoc);

  const myShares = db.shares
    .filter((s) => s.owner_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((s) => {
      const targetName =
        s.target_type === 'folder'
          ? db.folders.find((f) => f.id === s.target_id)?.name || 'Deleted folder'
          : db.documents.find((d) => d.id === s.target_id)?.title || 'Deleted document';
      return { ...s, target_name: targetName };
    });

  // Compute items shared WITH current user by other owners
  const incomingShares = db.shares.filter((s) => s.shared_with_email === email && s.owner_id !== user.id);
  const sharedDocMap = new Map();

  for (const share of incomingShares) {
    const owner = db.users.find((u) => u.id === share.owner_id);
    const ownerName = owner ? owner.full_name : 'Unknown';
    const ownerEmail = owner ? owner.email : '';

    if (share.target_type === 'document') {
      const doc = db.documents.find((d) => d.id === share.target_id);
      if (!doc) continue;
      const folder = db.folders.find((f) => f.id === doc.folder_id);
      sharedDocMap.set(doc.id, {
        ...publicDoc(doc),
        folder_name: folder?.name || 'Folder',
        owner_name: ownerName,
        owner_email: ownerEmail,
        permission: share.permission,
        shared_via: 'Document share',
        share_id: share.id,
      });
    } else if (share.target_type === 'folder') {
      const folder = db.folders.find((f) => f.id === share.target_id);
      if (!folder) continue;
      const folderDocs = db.documents.filter((d) => d.folder_id === folder.id);
      for (const doc of folderDocs) {
        if (!sharedDocMap.has(doc.id) || share.permission === 'download') {
          sharedDocMap.set(doc.id, {
            ...publicDoc(doc),
            folder_name: folder.name,
            owner_name: ownerName,
            owner_email: ownerEmail,
            permission: share.permission,
            shared_via: `Folder: ${folder.name}`,
            share_id: share.id,
          });
        }
      }
    }
  }

  const sharedWithMeFolders = incomingShares
    .filter((s) => s.target_type === 'folder')
    .map((s) => {
      const folder = db.folders.find((f) => f.id === s.target_id);
      if (!folder) return null;
      const owner = db.users.find((u) => u.id === s.owner_id);
      const count = db.documents.filter((d) => d.folder_id === folder.id).length;
      return {
        share_id: s.id,
        folder_id: folder.id,
        name: folder.name,
        color: folder.color,
        owner_name: owner?.full_name || 'Owner',
        owner_email: owner?.email || '',
        permission: s.permission,
        doc_count: count,
      };
    })
    .filter(Boolean);

  const logs = db.logs
    .filter((l) => l.owner_id === user.id || l.actor_email === email)
    .slice(0, 120);

  return {
    user: publicUser(user),
    folders,
    documents,
    shares: myShares,
    sharedWithMeDocs: Array.from(sharedDocMap.values()),
    sharedWithMeFolders,
    logs,
  };
}

// -----------------------------------------------------------------------------
// HTTP helpers
// -----------------------------------------------------------------------------
function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  res.end(body);
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) {
        reject(new Error('File is too large (max ~5 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getAuth(req, db) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const now = Date.now();
  const sess = db.sessions.find((s) => s.token === token && new Date(s.expires_at).getTime() > now);
  if (!sess) return null;
  const user = db.users.find((u) => u.id === sess.user_id);
  if (!user) return null;
  return { token, user };
}

function setSessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function saveUploadedFile(fileObj) {
  if (!fileObj || !fileObj.data_base64 || !fileObj.name) return null;
  const mime = ALLOWED_MIME_TYPES.has(fileObj.type) ? fileObj.type : 'application/octet-stream';
  const buf = Buffer.from(fileObj.data_base64, 'base64');
  if (buf.length > 5 * 1024 * 1024) {
    throw new Error('Attached file exceeds 5 MB limit.');
  }
  const key = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}_${safeFileName(fileObj.name)}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, key), buf);
  return {
    file_name: String(fileObj.name).slice(0, 140),
    file_mime: mime,
    file_size: buf.length,
    storage_key: key,
  };
}

function deleteUploadedFile(storageKey) {
  if (!storageKey) return;
  const fullPath = path.join(UPLOADS_DIR, path.basename(storageKey));
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    // ignore cleanup error
  }
}

// -----------------------------------------------------------------------------
// Route Handler
// -----------------------------------------------------------------------------
async function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const method = (req.method || 'GET').toUpperCase();
  const pathname = url.pathname;

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
  }

  const db = loadDb();

  try {
    // --- AUTH ---
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!fullName) return sendJson(res, 400, { error: 'Full name is required.' });
      if (!email.includes('@')) return sendJson(res, 400, { error: 'Enter a valid email address.' });
      if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      if (db.users.some((u) => u.email === email)) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const now = new Date().toISOString();
      const newUser = {
        id: generateId('usr'),
        email,
        password_hash: hashPassword(password),
        full_name: fullName,
        created_at: now,
      };
      db.users.push(newUser);
      db.folders.push(...createDefaultFoldersForUser(newUser.id, now));
      addLog(db, newUser.id, newUser.email, 'create_account', 'Created personal locker with 4 default folders');

      const token = crypto.randomBytes(32).toString('hex');
      db.sessions.push({
        token,
        user_id: newUser.id,
        expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      });
      saveDb(db);
      return sendJson(res, 201, buildWorkspace(db, newUser), {
        'Set-Cookie': setSessionCookie(token),
      });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.users.find((u) => u.email === email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      const token = crypto.randomBytes(32).toString('hex');
      db.sessions = db.sessions.filter((s) => new Date(s.expires_at).getTime() > Date.now());
      db.sessions.push({
        token,
        user_id: user.id,
        expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      });
      addLog(db, user.id, user.email, 'sign_in', 'Signed in');
      saveDb(db);
      return sendJson(res, 200, buildWorkspace(db, user), {
        'Set-Cookie': setSessionCookie(token),
      });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = getAuth(req, db);
      if (auth) {
        db.sessions = db.sessions.filter((s) => s.token !== auth.token);
        saveDb(db);
      }
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
    }

    // Require session for everything below
    const auth = getAuth(req, db);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const me = auth.user;

    // --- WORKSPACE ---
    if (method === 'GET' && pathname === '/api/workspace') {
      return sendJson(res, 200, buildWorkspace(db, me));
    }

    // --- FOLDERS CRUD ---
    if (method === 'POST' && pathname === '/api/folders') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const color = ALLOWED_COLORS.has(body.color) ? body.color : 'indigo';
      if (!name) return sendJson(res, 400, { error: 'Folder name is required.' });
      const exists = db.folders.some(
        (f) => f.owner_id === me.id && f.name.toLowerCase() === name.toLowerCase()
      );
      if (exists) return sendJson(res, 409, { error: 'A folder with this name already exists.' });

      const userFolders = db.folders.filter((f) => f.owner_id === me.id);
      const folder = {
        id: generateId('fld'),
        owner_id: me.id,
        name: name.slice(0, 50),
        color,
        is_default: false,
        sort_order: userFolders.length + 1,
        created_at: new Date().toISOString(),
      };
      db.folders.push(folder);
      addLog(db, me.id, me.email, 'create_folder', `Created folder "${folder.name}"`);
      saveDb(db);
      return sendJson(res, 201, { folder, workspace: buildWorkspace(db, me) });
    }

    const folderMatch = pathname.match(/^\/api\/folders\/([^/]+)$/);
    if (folderMatch) {
      const folderId = decodeURIComponent(folderMatch[1]);
      const folder = db.folders.find((f) => f.id === folderId && f.owner_id === me.id);
      if (!folder) return sendJson(res, 404, { error: 'Folder not found.' });

      if (method === 'PUT' || method === 'PATCH') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return sendJson(res, 400, { error: 'Folder name is required.' });
        folder.name = name.slice(0, 50);
        if (ALLOWED_COLORS.has(body.color)) folder.color = body.color;
        addLog(db, me.id, me.email, 'rename_folder', `Renamed folder to "${folder.name}"`);
        saveDb(db);
        return sendJson(res, 200, { folder, workspace: buildWorkspace(db, me) });
      }

      if (method === 'DELETE') {
        if (folder.is_default) {
          return sendJson(res, 400, { error: 'Default folders cannot be deleted.' });
        }
        const docsInFolder = db.documents.filter((d) => d.folder_id === folder.id);
        for (const d of docsInFolder) {
          deleteUploadedFile(d.storage_key);
        }
        db.documents = db.documents.filter((d) => d.folder_id !== folder.id);
        db.shares = db.shares.filter(
          (s) =>
            !(s.target_type === 'folder' && s.target_id === folder.id) &&
            !docsInFolder.some((d) => s.target_type === 'document' && s.target_id === d.id)
        );
        db.folders = db.folders.filter((f) => f.id !== folder.id);
        addLog(db, me.id, me.email, 'delete_folder', `Deleted folder "${folder.name}" (${docsInFolder.length} docs)`);
        saveDb(db);
        return sendJson(res, 200, { ok: true, workspace: buildWorkspace(db, me) });
      }
    }

    // --- DOCUMENTS CRUD ---
    if (method === 'POST' && pathname === '/api/documents') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      const folderId = String(body.folder_id || '').trim();
      if (!title) return sendJson(res, 400, { error: 'Document name is required.' });
      const folder = db.folders.find((f) => f.id === folderId && f.owner_id === me.id);
      if (!folder) return sendJson(res, 400, { error: 'Select a valid folder.' });

      let fileMeta = null;
      if (body.file) {
        fileMeta = saveUploadedFile(body.file);
      }
      const now = new Date().toISOString();
      const doc = {
        id: generateId('doc'),
        owner_id: me.id,
        folder_id: folder.id,
        title: title.slice(0, 120),
        doc_number: String(body.doc_number || '').trim() || null,
        expiry_date: String(body.expiry_date || '').trim().slice(0, 10) || null,
        notes: String(body.notes || '').trim() || null,
        file_name: fileMeta?.file_name || null,
        file_mime: fileMeta?.file_mime || null,
        file_size: fileMeta?.file_size || null,
        storage_key: fileMeta?.storage_key || null,
        created_at: now,
        updated_at: now,
      };
      db.documents.unshift(doc);
      addLog(
        db,
        me.id,
        me.email,
        'upload_doc',
        `Added "${doc.title}" in ${folder.name}${doc.file_name ? ` (${doc.file_name})` : ''}`
      );
      saveDb(db);
      return sendJson(res, 201, { document: publicDoc(doc), workspace: buildWorkspace(db, me) });
    }

    // Download / preview attached file (owner OR explicitly shared user)
    const fileMatch = pathname.match(/^\/api\/documents\/([^/]+)\/file$/);
    if (method === 'GET' && fileMatch) {
      const docId = decodeURIComponent(fileMatch[1]);
      const doc = db.documents.find((d) => d.id === docId);
      if (!doc || !doc.storage_key) return sendJson(res, 404, { error: 'File not found.' });
      const access = userCanAccessDocument(db, me, doc);
      if (!access.allowed) return sendJson(res, 403, { error: 'You do not have access to this file.' });

      const wantDownload = url.searchParams.get('download') === '1';
      if (wantDownload && access.permission === 'view') {
        return sendJson(res, 403, { error: 'You have view-only access. Downloads are disabled.' });
      }

      const fullPath = path.join(UPLOADS_DIR, path.basename(doc.storage_key));
      if (!fs.existsSync(fullPath)) return sendJson(res, 404, { error: 'Stored file is missing.' });
      const fileBuf = fs.readFileSync(fullPath);

      addLog(
        db,
        doc.owner_id,
        me.email,
        wantDownload ? 'download_file' : 'view_file',
        `${wantDownload ? 'Downloaded' : 'Previewed'} "${doc.title}"`
      );
      saveDb(db);

      res.writeHead(200, {
        'Content-Type': doc.file_mime || 'application/octet-stream',
        'Content-Length': fileBuf.length,
        'Content-Disposition': `${wantDownload ? 'attachment' : 'inline'}; filename="${safeFileName(doc.file_name || doc.title)}"`,
      });
      res.end(fileBuf);
      return;
    }

    const docMatch = pathname.match(/^\/api\/documents\/([^/]+)$/);
    if (docMatch) {
      const docId = decodeURIComponent(docMatch[1]);
      const doc = db.documents.find((d) => d.id === docId);
      if (!doc) return sendJson(res, 404, { error: 'Document not found.' });

      if (method === 'GET') {
        const access = userCanAccessDocument(db, me, doc);
        if (!access.allowed) return sendJson(res, 403, { error: 'Access denied.' });
        addLog(db, doc.owner_id, me.email, 'view_doc', `Opened "${doc.title}"`);
        saveDb(db);
        return sendJson(res, 200, {
          document: publicDoc(doc),
          permission: access.permission,
          workspace: buildWorkspace(db, me),
        });
      }

      if (method === 'PUT' || method === 'PATCH') {
        if (doc.owner_id !== me.id) return sendJson(res, 403, { error: 'Only the owner can edit this document.' });
        const body = await readJsonBody(req);
        const title = String(body.title ?? doc.title).trim();
        if (!title) return sendJson(res, 400, { error: 'Document name is required.' });
        if (body.folder_id) {
          const targetFolder = db.folders.find((f) => f.id === body.folder_id && f.owner_id === me.id);
          if (!targetFolder) return sendJson(res, 400, { error: 'Invalid folder.' });
          doc.folder_id = targetFolder.id;
        }
        doc.title = title.slice(0, 120);
        doc.doc_number = String(body.doc_number ?? doc.doc_number ?? '').trim() || null;
        doc.expiry_date = String(body.expiry_date ?? doc.expiry_date ?? '').trim().slice(0, 10) || null;
        doc.notes = String(body.notes ?? doc.notes ?? '').trim() || null;
        if (body.remove_file) {
          deleteUploadedFile(doc.storage_key);
          doc.file_name = null;
          doc.file_mime = null;
          doc.file_size = null;
          doc.storage_key = null;
        } else if (body.file) {
          deleteUploadedFile(doc.storage_key);
          const fileMeta = saveUploadedFile(body.file);
          Object.assign(doc, fileMeta);
        }
        doc.updated_at = new Date().toISOString();
        addLog(db, me.id, me.email, 'edit_doc', `Updated "${doc.title}"`);
        saveDb(db);
        return sendJson(res, 200, { document: publicDoc(doc), workspace: buildWorkspace(db, me) });
      }

      if (method === 'DELETE') {
        if (doc.owner_id !== me.id) return sendJson(res, 403, { error: 'Only the owner can delete this document.' });
        deleteUploadedFile(doc.storage_key);
        db.documents = db.documents.filter((d) => d.id !== doc.id);
        db.shares = db.shares.filter((s) => !(s.target_type === 'document' && s.target_id === doc.id));
        addLog(db, me.id, me.email, 'delete_doc', `Deleted "${doc.title}"`);
        saveDb(db);
        return sendJson(res, 200, { ok: true, workspace: buildWorkspace(db, me) });
      }
    }

    // --- SHARES / ACCESS PERMISSIONS (grant access to family member or anyone) ---
    if (method === 'POST' && pathname === '/api/shares') {
      const body = await readJsonBody(req);
      const targetType = body.target_type === 'document' ? 'document' : 'folder';
      const targetId = String(body.target_id || '').trim();
      const email = String(body.shared_with_email || '').trim().toLowerCase();
      const permission = body.permission === 'download' ? 'download' : 'view';
      const label = String(body.label || 'Family Member').trim().slice(0, 40) || 'Anyone';

      if (!email.includes('@')) return sendJson(res, 400, { error: 'Enter a valid email address.' });
      if (email === me.email.toLowerCase()) {
        return sendJson(res, 400, { error: 'You already own this item.' });
      }

      let targetName = '';
      if (targetType === 'folder') {
        const folder = db.folders.find((f) => f.id === targetId && f.owner_id === me.id);
        if (!folder) return sendJson(res, 404, { error: 'Folder not found.' });
        targetName = folder.name;
      } else {
        const doc = db.documents.find((d) => d.id === targetId && d.owner_id === me.id);
        if (!doc) return sendJson(res, 404, { error: 'Document not found.' });
        targetName = doc.title;
      }

      const existing = db.shares.find(
        (s) =>
          s.owner_id === me.id &&
          s.target_type === targetType &&
          s.target_id === targetId &&
          s.shared_with_email === email
      );
      if (existing) {
        existing.permission = permission;
        existing.label = label;
      } else {
        db.shares.unshift({
          id: generateId('shr'),
          owner_id: me.id,
          target_type: targetType,
          target_id: targetId,
          shared_with_email: email,
          label,
          permission,
          created_at: new Date().toISOString(),
        });
      }

      addLog(
        db,
        me.id,
        me.email,
        'grant_access',
        `Gave ${email} (${permission === 'download' ? 'Can Download' : 'View Only'}) access to "${targetName}"`
      );
      saveDb(db);
      return sendJson(res, 201, { workspace: buildWorkspace(db, me) });
    }

    const shareMatch = pathname.match(/^\/api\/shares\/([^/]+)$/);
    if (shareMatch) {
      const shareId = decodeURIComponent(shareMatch[1]);
      const share = db.shares.find((s) => s.id === shareId && s.owner_id === me.id);
      if (!share) return sendJson(res, 404, { error: 'Share permission not found.' });

      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        share.permission = body.permission === 'download' ? 'download' : 'view';
        addLog(
          db,
          me.id,
          me.email,
          'update_access',
          `Changed ${share.shared_with_email} to ${share.permission === 'download' ? 'Can Download' : 'View Only'}`
        );
        saveDb(db);
        return sendJson(res, 200, { workspace: buildWorkspace(db, me) });
      }

      if (method === 'DELETE') {
        db.shares = db.shares.filter((s) => s.id !== shareId);
        addLog(db, me.id, me.email, 'revoke_access', `Removed access for ${share.shared_with_email}`);
        saveDb(db);
        return sendJson(res, 200, { workspace: buildWorkspace(db, me) });
      }
    }

    return sendJson(res, 404, { error: `Unknown endpoint: ${method} ${pathname}` });
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}

const server = http.createServer((req, res) => {
  void handleRequest(req, res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Locker DigiLocker API listening on http://127.0.0.1:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
  console.log(`Uploads: ${UPLOADS_DIR}`);
});
