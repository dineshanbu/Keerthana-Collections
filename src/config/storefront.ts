const envThreshold = Number((import.meta as any).env?.VITE_MIN_PURCHASE_COUNT_DISPLAY);

/**
 * Minimum unique customer purchases required before showing the purchase count badge on listing cards.
 * Keeps product cards clean until genuine traction exists (configurable via VITE_MIN_PURCHASE_COUNT_DISPLAY).
 */
export const MIN_PURCHASE_COUNT_DISPLAY =
  Number.isFinite(envThreshold) && envThreshold >= 0 ? envThreshold : 10;
