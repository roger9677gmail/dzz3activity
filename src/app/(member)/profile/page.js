'use client';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { APP_VERSION } from '@/lib/version';
import VersionText from '@/components/ui/VersionText';
import PushSubscribe from '@/components/pwa/PushSubscribe';
import { useConfirm } from '@/components/ui/ConfirmDialog';

// Resize an image File to at most maxSize on the longest side, return a JPEG data URL.
async function resizeImage(file, maxSize = 400, quality = 0.85) {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(maxSize / bitmap.width, maxSize / bitmap.height, 1);
  const w = Math.max(1, Math.round(bitmap.width * ratio));
  const h = Math.max(1, Math.round(bitmap.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

export default function ProfilePage() {
  const router = useRouter();
  const confirm = useConfirm();
  const fileInputRef = useRef(null);
  const [user, setUser] = useState(null);
  const [locations, setLocations] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', location_id: '', address: '', receipt_title: '' });
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [updating, setUpdating] = useState(false);

  async function handleForceUpdate() {
    if (!(await confirm({ title: '清除 App 快取', message: '將清除快取並重新載入，確定？', confirmText: '清除' }))) return;
    setUpdating(true);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (err) {
      console.error(err);
    }
    // Cache-busting query keeps iOS Safari / PWA from serving stale HTML.
    window.location.replace(`/profile?_=${Date.now()}`);
  }

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d) => {
      if (d.user) {
        setUser(d.user);
        setForm({
          name: d.user.name || '',
          phone: d.user.phone || '',
          location_id: d.user.location_id || '',
          address: d.user.address || '',
          receipt_title: d.user.receipt_title || '',
        });
      }
    });
    fetch('/api/locations').then((r) => r.json()).then((d) => setLocations(d.locations || [])).catch(() => {});
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone || null,
          location_id: form.location_id || null,
          address: form.address || null,
          receipt_title: form.receipt_title || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || '更新失敗');
      } else {
        setUser(data.user);
        setEditing(false);
        setMessage('已更新');
        setTimeout(() => setMessage(''), 2000);
      }
    } catch {
      setMessage('網路錯誤');
    }
    setSaving(false);
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setMessage('請選擇 PNG / JPEG / WebP 圖片');
      return;
    }
    setUploadingAvatar(true);
    setMessage('');
    try {
      const dataUrl = await resizeImage(file, 400, 0.85);
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || '上傳失敗');
      } else {
        setUser(data.user);
        setMessage('頭像已更新');
        setTimeout(() => setMessage(''), 2000);
      }
    } catch {
      setMessage('圖片處理失敗，請換一張試試');
    }
    setUploadingAvatar(false);
  }

  async function handleAvatarRemove() {
    if (!user?.avatar) return;
    setUploadingAvatar(true);
    setMessage('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || '移除失敗');
      } else {
        setUser(data.user);
      }
    } catch {
      setMessage('網路錯誤');
    }
    setUploadingAvatar(false);
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400">載入中...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="text-lg font-bold">個人資料</h1>
      </div>

      <div className="p-4 space-y-4">
        {/* Avatar and name */}
        <div className="card p-6 flex flex-col items-center">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
            className="relative w-40 h-40 rounded-full overflow-hidden bg-temple-red flex items-center justify-center text-white text-6xl font-bold mb-3 group focus:outline-none focus:ring-2 focus:ring-temple-red focus:ring-offset-2 disabled:opacity-60"
            aria-label="更換大頭照"
          >
            {user.avatar ? (
              // Stored as a data: URL; <img> avoids next/image domain config.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              <span>{user.name?.[0] || '?'}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 bg-black/45 text-xs py-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {uploadingAvatar ? '上傳中…' : '更換照片'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleAvatarChange}
          />
          {user.avatar && (
            <button
              type="button"
              onClick={handleAvatarRemove}
              disabled={uploadingAvatar}
              className="text-xs text-gray-400 hover:text-red-500 mb-2"
            >
              移除照片
            </button>
          )}
          <h2 className="text-xl font-bold text-temple-dark">{user.name}</h2>
          <span className="text-sm text-gray-500 mt-1">{user.is_admin ? '管理員' : '師兄姐'}</span>
        </div>

        {user.is_admin ? (
          <Link
            href="/admin"
            className="block w-full btn-primary text-center text-sm"
          >
            🛡️ 進入後台
          </Link>
        ) : null}

        {/* User info — view or edit */}
        {!editing ? (
          <div className="card divide-y divide-gray-100">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">Email</span>
              <span className="text-sm font-medium">{user.email}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">電話</span>
              <span className="text-sm font-medium">{user.phone || <span className="text-gray-300">未填</span>}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">所屬道場</span>
              <span className="text-sm font-medium">{user.location_name || <span className="text-gray-300">未填</span>}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">地址</span>
              <span className="text-sm font-medium text-right max-w-[55%]">{user.address || <span className="text-gray-300">未填</span>}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">收據抬頭</span>
              <span className="text-sm font-medium text-right max-w-[55%]">
                {user.receipt_title || <span className="text-gray-400">{user.name}<span className="text-gray-300 ml-1">（與姓名同）</span></span>}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-gray-500">加入日期</span>
              <span className="text-sm font-medium">{user.created_at?.slice(0, 10)}</span>
            </div>
            <button onClick={() => setEditing(true)}
              className="w-full px-4 py-3 text-sm text-temple-red font-medium hover:bg-red-50 transition-colors">
              ✏️ 編輯資料
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="card p-4 space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">姓名 *</label>
              <input
                type="text" required className="input-field text-sm"
                value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Email</label>
              <input type="email" disabled className="input-field text-sm bg-gray-50" value={user.email} />
              <p className="text-[11px] text-gray-400 mt-1">Email 為登入帳號，無法修改</p>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">電話</label>
              <input type="tel" className="input-field text-sm" placeholder="選填"
                value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">所屬道場</label>
              <select className="input-field text-sm"
                value={form.location_id}
                onChange={(e) => setForm((p) => ({ ...p, location_id: e.target.value }))}>
                <option value="">— 不選 —</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">地址</label>
              <input type="text" className="input-field text-sm" placeholder="選填"
                value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">收據抬頭</label>
              <input type="text" className="input-field text-sm"
                placeholder={`留空則使用姓名（${form.name || user.name}）`}
                value={form.receipt_title}
                onChange={(e) => setForm((p) => ({ ...p, receipt_title: e.target.value }))} />
              <p className="text-[11px] text-gray-400 mt-1">活動報名 Excel 匯出時使用此欄位</p>
            </div>
            {message && (
              <div className="text-sm text-red-600">{message}</div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => { setEditing(false); setMessage(''); }} className="btn-secondary flex-1 text-sm">取消</button>
              <button type="submit" disabled={saving} className="btn-primary flex-1 text-sm">
                {saving ? '儲存中...' : '儲存'}
              </button>
            </div>
          </form>
        )}

        {message && !editing && (
          <div className="text-sm text-green-700 text-center">{message}</div>
        )}

        {/* Push notification opt-in */}
        <PushSubscribe />

        {/* App info */}
        <div className="card p-4">
          <h3 className="font-medium text-sm text-gray-700 mb-2">關於本系統</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            大自在山活動報名系統讓師兄姐可以便利地報名各項活動，查看報名紀錄，並接收活動提醒通知。
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <VersionText fallback={APP_VERSION} prefix="版本 " className="text-xs text-gray-300" />
            <button
              type="button"
              onClick={handleForceUpdate}
              disabled={updating}
              className="text-xs text-temple-red hover:underline disabled:text-gray-300"
            >
              {updating ? '更新中…' : '🔄 強制更新到最新版'}
            </button>
          </div>
        </div>

        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full btn-secondary text-red-600 border-red-200"
        >
          {loggingOut ? '登出中...' : '登出'}
        </button>
      </div>
    </div>
  );
}
