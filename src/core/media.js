// DOM image/exhibit extraction helpers for quiz questions.
(function (root) {
  function isElementVisible(el) {
    if (!el) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(el);
      if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) {
        return false;
      }
    }
    return true;
  }

  async function captureImageElement(img) {
    const rawSrc = (img.currentSrc || img.src || (img.getAttribute && img.getAttribute('src')) || '').trim();
    if (!rawSrc) return null;

    if (rawSrc.startsWith('data:image/')) {
      const match = rawSrc.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
      if (match) return { mimeType: match[1], data: match[2] };
    }

    try {
      if (img.naturalWidth > 0 && img.naturalHeight > 0 && typeof document !== 'undefined' && document.createElement) {
        const canvas = document.createElement('canvas');
        if (canvas && typeof canvas.getContext === 'function') {
          const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            const commaIdx = dataUrl.indexOf(',');
            if (commaIdx !== -1) {
              return { mimeType: 'image/jpeg', data: dataUrl.slice(commaIdx + 1) };
            }
          }
        }
      }
    } catch {
      // Canvas tainted — fall back to URL fetch in background service worker.
    }

    try {
      const baseHref = (typeof window !== 'undefined' && window.location && window.location.href) || 'https://localhost/';
      return { url: new URL(rawSrc, baseHref).href };
    } catch {
      return null;
    }
  }

  async function extractImagesFromElements(imgElements, { maxImages = 3, minSize = 48, ignorePattern = null } = {}) {
    const seen = new Set();
    const captured = [];

    for (const img of imgElements) {
      if (captured.length >= maxImages) break;
      const rawSrc = (img.currentSrc || img.src || (img.getAttribute && img.getAttribute('src')) || '').trim();
      if (!rawSrc) continue;
      if (ignorePattern && ignorePattern.test(rawSrc)) continue;
      if (img.getAttribute && img.getAttribute('aria-hidden') === 'true') continue;
      if (!isElementVisible(img)) continue;

      const rect = typeof img.getBoundingClientRect === 'function' ? img.getBoundingClientRect() : { width: 0, height: 0 };
      if (
        (img.naturalWidth > 0 && img.naturalWidth < minSize && img.naturalHeight > 0 && img.naturalHeight < minSize) ||
        (rect.width > 0 && rect.width < minSize && rect.height > 0 && rect.height < minSize)
      ) {
        continue;
      }

      if (seen.has(rawSrc)) continue;
      seen.add(rawSrc);

      const item = await captureImageElement(img);
      if (item) captured.push(item);
    }

    return captured;
  }

  const api = { isElementVisible, captureImageElement, extractImagesFromElements };
  root.AvaMedia = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
