// ============================================================
//  pwa.js — ホーム画面への追加・オフライン・友達への共有
// ============================================================
const ua = navigator.userAgent;
const native = !!window.Capacitor;
const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
export const available = !native && !framed;
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const inApp = /Line\/|Instagram|FBAN|FBAV|Twitter/i.test(ua);      // アプリ内ブラウザでは追加できない

let prompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });

/** ブラウザ標準の追加画面を出す。出せない環境では false(手順を案内する) */
export async function install() {
  if (!prompt) return false;
  const p = prompt; prompt = null;
  await p.prompt();
  return true;
}

// LINE から開いた時に、通常のブラウザで開かせる指定つき
export const shareUrl = () => new URL('./?openExternalBrowser=1', location.href).href;
/** 'shared' | 'copied' | 'cancel' | 'failed' */
export async function share(text) {
  const data = { title: '群衆大戦 ARMY RUSH', text, url: shareUrl() };
  if (navigator.share) {
    try { await navigator.share(data); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${data.url}`); return 'copied'; } catch { return 'failed'; }
}

/** onUpdate: 新しい版の準備ができた時に呼ばれる */
export function register(onUpdate) {
  if (!available || !('serviceWorker' in navigator)) return;
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) onUpdate(); had = true; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch((e) => console.warn('sw', e));
  navigator.storage?.persist?.().catch(() => {});       // セーブが自動削除されにくくする
}
