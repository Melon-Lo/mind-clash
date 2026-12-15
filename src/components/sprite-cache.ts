export type SpriteImageStatus = 'loading' | 'ready' | 'error';

interface SpriteCacheEntry {
  readonly image: HTMLImageElement;
  status: SpriteImageStatus;
  readonly listeners: Set<() => void>;
}

const spriteCache = new Map<string, SpriteCacheEntry>();

function notifyListeners(entry: SpriteCacheEntry): void {
  for (const listener of entry.listeners) {
    listener();
  }
  entry.listeners.clear();
}

function finalizeEntry(entry: SpriteCacheEntry, status: SpriteImageStatus): void {
  if (entry.status !== 'loading') {
    return;
  }
  entry.status = status;
  notifyListeners(entry);
}

/**
 * 取得或載入精靈圖，並於圖片載入後執行 decode() 預先解碼，
 * 避免手機瀏覽器在切換動作或掛載元件時出現短暫空白與閃爍。
 */
export function getOrLoadSpriteImage(
  src: string,
  onReady?: () => void,
): { readonly image: HTMLImageElement | null; readonly status: SpriteImageStatus } {
  if (typeof Image === 'undefined') {
    return { image: null, status: 'error' };
  }

  let entry = spriteCache.get(src);
  if (!entry) {
    const image = new Image();
    image.decoding = 'async';

    const newEntry: SpriteCacheEntry = {
      image,
      status: 'loading',
      listeners: new Set(),
    };
    spriteCache.set(src, newEntry);
    entry = newEntry;

    image.onload = () => {
      if (typeof image.decode === 'function') {
        image
          .decode()
          .then(() => finalizeEntry(newEntry, 'ready'))
          .catch(() => finalizeEntry(newEntry, 'ready'));
      } else {
        finalizeEntry(newEntry, 'ready');
      }
    };

    image.onerror = () => {
      finalizeEntry(newEntry, 'error');
    };

    image.src = src;

    if (image.complete && image.naturalWidth > 0) {
      finalizeEntry(newEntry, 'ready');
    }
  }

  if (entry.status === 'loading' && onReady) {
    entry.listeners.add(onReady);
  }

  return { image: entry.image, status: entry.status };
}

/**
 * 批次預載並解碼多張精靈圖。
 */
export function preloadSpriteImages(srcs: readonly string[]): void {
  for (const src of srcs) {
    getOrLoadSpriteImage(src);
  }
}
