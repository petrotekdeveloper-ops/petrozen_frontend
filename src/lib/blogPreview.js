export const PREVIEW_STORAGE_KEY = "petrozen_blog_preview";
export const PREVIEW_PATH = "/preview/blog";

/** Saves the post being edited so the preview page (same browser) can render it. */
export function writePreviewDraft(draft) {
  try {
    localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({ ...draft, _savedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function readPreviewDraft() {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
