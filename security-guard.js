/**
 * security-guard.js — طبقة الحماية المستقلة لمنصة مُحكَم (MuhkamGuard)
 */
(function (global) {
  'use strict';

  const STAFF_EMAILS = [
    'manager@wolf-club.app',
    'youssef@wolf-club.app',
    'ahmed@wolf-club.app'
  ];

  const LOCK_KEY = 'mk_auth_lock_v1';
  const MAX_ATTEMPTS = 5;
  const LOCK_DURATION_MS = 5 * 60 * 1000;

  function escapeHtml(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeRoomKey(room) {
    const clean = String(room || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    return clean || 'default_room';
  }

  function maskPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 4) return '••••';
    return digits.slice(0, 2) + '••••••' + digits.slice(-2);
  }

  function isJwtExpired(token) {
    if (!token || typeof token !== 'string') return true;
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      const now = Math.floor(Date.now() / 1000);
      return !payload.exp || payload.exp <= now + 30;
    } catch (_) {
      return true;
    }
  }

  function getRoleFromEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    if (e === 'manager@wolf-club.app') return 'manager';
    if (e === 'youssef@wolf-club.app') return 'coach_bx';
    if (e === 'ahmed@wolf-club.app') return 'coach_kb';
    return 'member';
  }

  function checkBruteForceLock() {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (!raw) return { locked: false, remainingMs: 0 };
      const data = JSON.parse(raw);
      if (data.until && Date.now() < data.until) {
        return { locked: true, remainingMs: data.until - Date.now() };
      }
      return { locked: false, remainingMs: 0 };
    } catch (_) {
      return { locked: false, remainingMs: 0 };
    }
  }

  function registerFailedLogin() {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      const data = raw ? JSON.parse(raw) : { count: 0, until: 0 };
      data.count = (data.count || 0) + 1;
      if (data.count >= MAX_ATTEMPTS) {
        data.until = Date.now() + LOCK_DURATION_MS;
        data.count = 0;
      }
      localStorage.setItem(LOCK_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function clearLoginAttempts() {
    try { localStorage.removeItem(LOCK_KEY); } catch (_) {}
  }

  function validateSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return null;
    const n = String(snap.n || '').trim().slice(0, 80);
    const did = String(snap.did || '').trim().slice(0, 64);
    const tp = Number(snap.tp);
    const t = Number(snap.t);
    if (!n || !Number.isFinite(tp) || tp < 0 || tp > 5000000) return null;
    if (!Number.isFinite(t) || t < 0) return null;
    const clean = { n, did, tp: Math.round(tp), t: Math.round(t) };
    if (snap.wp !== undefined && Number.isFinite(Number(snap.wp))) {
      clean.wp = Math.max(0, Math.min(5000000, Math.round(Number(snap.wp))));
    }
    if (snap.td !== undefined && Number.isFinite(Number(snap.td))) {
      clean.td = Math.max(0, Math.min(5000000, Math.round(Number(snap.td))));
    }
    return clean;
  }

  global.MuhkamGuard = {
    STAFF_EMAILS,
    escapeHtml,
    sanitizeRoomKey,
    maskPhone,
    isJwtExpired,
    getRoleFromEmail,
    checkBruteForceLock,
    registerFailedLogin,
    clearLoginAttempts,
    validateSnapshot
  };
})(window);
