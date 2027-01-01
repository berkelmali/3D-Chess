// İngilizce arayüz. Arayüz Türkçe yazılmıştır; İngilizce seçilince ekrandaki metinler bu sözlükle çevrilir.
// React ve 3D motorun yazdığı her metin (bildirimler, sıra yazısı, düğmeler, ipuçları) bir MutationObserver ile
// yakalanır; Türkçeye dönülünce özgün metinler geri yazılır. Sözlük: src/game/en.json (tam metinler + kalıplar).
import EN from './en.json';

type Lang = 'tr' | 'en';
const exact = new Map<string, string>(Object.entries((EN as { exact: Record<string, string> }).exact));
const patterns: { re: RegExp; en: string }[] = (((EN as unknown) as { patterns: [string, string][] }).patterns || [])
  .map(([tr, en]) => {
    const parts = tr.split(/\{(\d+)\}/);
    let src = '^';
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) src += parts[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      else src += '([\\s\\S]*?)';
    }
    return { re: new RegExp(src + '$'), en, len: tr.length };
  })
  .sort((a, b) => b.len - a.len)
  .map(({ re, en }) => ({ re, en }));

const LETTER = /[A-Za-zÇĞİÖŞÜçğıöşüâî]/;
const TR_HINT = /[ÇĞİÖŞÜçğıöşüâî]|\b(ve|bir|ile|için|maç|oyna|hamle|taş|rakip|altın|kazan|seç|geri|yeni|puan|süre|oda|kod|mod|gün|sefer|rün|ipucu|pencere|kupa|beyazla|hamlesine)\b/i;

/** Tek bir metni çevirir (bulunamazsa null) */
export function translate(text: string): string | null {
  const key = text.replace(/\s+/g, ' ').trim();
  if (!key || !LETTER.test(key)) return null;
  const hit = exact.get(key);
  let out: string | null = hit ?? null;
  if (out === null && TR_HINT.test(key)) {
    for (const p of patterns) {
      const m = p.re.exec(key);
      if (!m) continue;
      out = p.en.replace(/\{(\d+)\}/g, (_, n) => {
        const g = m[Number(n)] ?? '';
        return translate(g) ?? g;
      });
      break;
    }
  }
  if (out === null) return null;
  // baştaki/sondaki boşlukları koru (React metin düğümleri arasında boşluk taşır)
  const lead = text.match(/^\s*/)![0];
  const trail = text.match(/\s*$/)![0];
  return lead + out + trail;
}

let lang: Lang = 'tr';
let observer: MutationObserver | null = null;
const origText = new WeakMap<Text, { tr: string; en: string }>();
const origAttr = new WeakMap<Element, Record<string, { tr: string; en: string }>>();
const ATTRS = ['title', 'placeholder', 'aria-label'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS', 'svg']);

function doText(n: Text) {
  const p = n.parentElement;
  if (!p || SKIP.has(p.tagName) || p.closest('[data-no-i18n]')) return;
  const v = n.nodeValue || '';
  const prev = origText.get(n);
  if (prev && prev.en === v) return;
  const t = translate(v);
  if (t !== null && t !== v) {
    origText.set(n, { tr: v, en: t });
    n.nodeValue = t;
  }
}
function doAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const rec = origAttr.get(el) || {};
    if (rec[a] && rec[a].en === v) continue;
    const t = translate(v);
    if (t !== null && t !== v) {
      rec[a] = { tr: v, en: t };
      origAttr.set(el, rec);
      el.setAttribute(a, t);
    }
  }
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName)) return;
  doAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = tw.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else doAttrs(n as Element);
    n = tw.nextNode();
  }
}
function restore() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = tw.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) {
      const o = origText.get(n as Text);
      if (o && n.nodeValue === o.en) n.nodeValue = o.tr;
      origText.delete(n as Text);
    } else {
      const rec = origAttr.get(n as Element);
      if (rec) {
        for (const a of Object.keys(rec)) if ((n as Element).getAttribute(a) === rec[a].en) (n as Element).setAttribute(a, rec[a].tr);
        origAttr.delete(n as Element);
      }
    }
    n = tw.nextNode();
  }
}

export function getLanguage(): Lang {
  return lang;
}
export function setLanguage(next: Lang) {
  if (next === lang) return;
  lang = next;
  document.documentElement.lang = next;
  if (next === 'en') {
    walk(document.body);
    observer = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') doText(m.target as Text);
        else if (m.type === 'attributes') doAttrs(m.target as Element);
        else m.addedNodes.forEach((x) => walk(x));
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  } else {
    observer?.disconnect();
    observer = null;
    restore();
  }
}
