import { ref, readonly } from "vue";
import {
  createBrowserStorage,
  createConsent,
  loadGoogleAnalytics,
  type Consent,
} from "@neon-pixels/consent";
import { GA_MEASUREMENT_ID } from "../utils/googleAnalytics";

type ConsentState = "granted" | "denied" | "unset";

export const LEGACY_CONSENT_STORAGE_KEY = "analytics-consent";

const state = ref<ConsentState>("unset");
const bannerVisible = ref(false);
// Off until the client confirms the browser has not opted out, so opted-out
// readers never see a control that does nothing.
const canChoose = ref(false);

let consent: Consent | null = null;

function createClientConsent(): Consent {
  return createConsent({
    app: "danholloran",
    legacyKey: LEGACY_CONSENT_STORAGE_KEY,
    services: { analytics: { measurementId: GA_MEASUREMENT_ID } },
    storage: createBrowserStorage(() => window.localStorage),
    navigator,
    window,
  });
}

function loadAnalytics(): void {
  loadGoogleAnalytics(GA_MEASUREMENT_ID, { document, window });
}

// The package skips this removal while a refused write is held in memory, which
// would let a stale legacy grant come back on the next load.
function removeLegacyConsent(): void {
  try {
    window.localStorage.removeItem(LEGACY_CONSENT_STORAGE_KEY);
  } catch {
    // Storage blocked: there is no readable legacy value either.
  }
}

function syncFromConsent(activeConsent: Consent): void {
  const status = activeConsent.status;
  state.value = status === "signal" ? "denied" : status;
  bannerVisible.value = activeConsent.shouldPrompt;
  canChoose.value = status !== "signal";
}

/** Call once on the client after mount. */
export function initAnalyticsConsent(): void {
  consent = createClientConsent();
  if (consent.status === "signal") {
    // Cookies from an earlier grant are cleared on every load, with no choice recorded.
    consent.clearCookies();
    syncFromConsent(consent);
    return;
  }
  syncFromConsent(consent);
  removeLegacyConsent();
  if (consent.status === "granted") {
    loadAnalytics();
  }
}

function accept(): void {
  if (!consent) {
    return;
  }
  consent.grant();
  syncFromConsent(consent);
  if (consent.status === "granted") {
    loadAnalytics();
  }
}

function decline(): void {
  if (!consent) {
    return;
  }
  consent.deny();
  // deny() only expires cookies when it knows of an earlier grant, and the
  // privacy page promises Decline removes them.
  consent.clearCookies();
  syncFromConsent(consent);
}

export function useAnalyticsConsent() {
  return {
    state: readonly(state),
    bannerVisible: readonly(bannerVisible),
    canChoose: readonly(canChoose),
    accept,
    decline,
    reopen: () => {
      bannerVisible.value = canChoose.value;
    },
  };
}

/** Test helper: reset module-level state between tests. */
export function resetAnalyticsConsentState(): void {
  consent = null;
  state.value = "unset";
  bannerVisible.value = false;
  canChoose.value = false;
}
