import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/** True when the person came to this page from another one in the app (the router counts its pages in `idx`). */
export function hasEarlierPage(state: unknown): boolean {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}

/**
 * For Back buttons: returns to the page the person was on before. Opened straight from a link or
 * the home screen there is no earlier page, so it goes to `fallback` instead of leaving the site.
 */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hasEarlierPage(window.history.state)) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
