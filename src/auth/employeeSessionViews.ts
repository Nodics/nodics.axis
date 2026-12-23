/**
 * @module axis/auth/employeeSessionViews
 * @description Retires Axis views sharing a confirmed Profile browser session.
 * @owner nodics.axis
 * @customization Reuse the discovered project endpoints and Profile cookie name. Only an opaque browser-generated marker is shared.
 */
export interface EmployeeSessionView {
  readonly key: string;
  readonly marker: string;
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

/** Partitions notifications by Axis origin (browser storage), BackOffice, Profile and the configured cookie namespace. */
export function employeeSessionViewKey(
  backoffice: string,
  profile: string,
  cookieName: string,
): string {
  const endpoint = (raw: string) => {
    const url = new URL(raw);
    return url.origin + url.pathname.replace(/\/+$/, '');
  };
  return (
    'axis:employee-session-view:' +
    JSON.stringify([endpoint(backoffice), endpoint(profile), cookieName])
  );
}

function confirmationKey(view: EmployeeSessionView): string {
  return view.key + ':logout:' + view.marker;
}

/** Identify the current employee session for screen lock comparisons. */
export function currentEmployeeSessionMarker(
  key: string | undefined,
): string | null | undefined {
  try {
    return key ? window.localStorage.getItem(key) : undefined;
  } catch {
    return undefined;
  }
}

/** Capture the browser state before asking Profile to rotate its refresh proof. */
export function beforeEmployeeSessionRestore(key: string | undefined) {
  const prior = currentEmployeeSessionMarker(key);
  return {
    prior,
    alreadyClosed: Boolean(
      key &&
      prior &&
      uuid.test(prior) &&
      currentEmployeeSessionMarker(confirmationKey({ key, marker: prior })) === '1',
    ),
  };
}

/** Only call after Profile admits the login, unlock, switch or restore. The marker itself grants no access. */
export function bindEmployeeSessionView(
  key: string | undefined,
  restore?: {
    readonly prior: string | null | undefined;
    readonly alreadyClosed?: boolean;
  },
): EmployeeSessionView | undefined {
  if (!key) return undefined;
  const current = currentEmployeeSessionMarker(key);
  if (current === undefined) return undefined;
  if (restore && current !== restore.prior) {
    // A different session was admitted or retired while Profile was restoring this one.
    throw new Error('Your browser session changed. Sign in again.');
  }
  if (restore && current && uuid.test(current)) {
    const view = { key, marker: current };
    if (currentEmployeeSessionView(view)) return view;
    if (!restore.alreadyClosed)
      throw new Error('Your browser session changed. Sign in again.');
    // Profile admitted a new proof after the old session had already closed.
  }
  try {
    const marker = crypto.randomUUID();
    window.localStorage.setItem(key, marker);
    if (current && uuid.test(current))
      window.localStorage.removeItem(confirmationKey({ key, marker: current }));
    return { key, marker };
  } catch {
    return undefined;
  }
}

/** Publish only after Profile acknowledges explicit logout. An older response cannot change a newer admission. */
export function confirmEmployeeViewLogout(view: EmployeeSessionView | undefined): void {
  if (!view || currentEmployeeSessionMarker(view.key) !== view.marker) return;
  try {
    // A late acknowledgement writes only its own marker, even if another tab is signing in concurrently.
    window.localStorage.setItem(confirmationKey(view), '1');
  } catch {
    // The initiating tab still completes its owner-confirmed sign-out.
  }
}

/** Prevent a stale tab from sending Profile a logout command for a newer, separately admitted browser session. */
export function employeeViewWasReplaced(
  view: EmployeeSessionView | undefined,
): boolean {
  if (!view) return false;
  const current = currentEmployeeSessionMarker(view.key);
  return Boolean(current && uuid.test(current) && current !== view.marker);
}

/** The caller owns any pending UI admission and must discard it if its scope changed during workspace bootstrap. */
export function currentEmployeeSessionView(
  view: EmployeeSessionView | undefined,
): boolean {
  if (!view) return true;
  const current = currentEmployeeSessionMarker(view.key);
  return (
    current === undefined ||
    (current === view.marker &&
      currentEmployeeSessionMarker(confirmationKey(view)) !== '1')
  );
}

/** Recheck the original marker after a notification or when a suspended tab becomes visible. */
export function subscribeEmployeeViewRetirement(
  view: EmployeeSessionView,
  hasProfileProof: () => boolean,
  retire: () => void,
): () => void {
  const check = () => {
    const current = currentEmployeeSessionMarker(view.key);
    if (!current) return;
    if (current !== view.marker && uuid.test(current)) {
      retire();
    } else if (
      current === view.marker &&
      currentEmployeeSessionMarker(confirmationKey(view)) === '1' &&
      !hasProfileProof()
    ) {
      retire();
    }
  };
  const changed = (event: StorageEvent) => {
    if (
      (event.key === view.key || event.key === confirmationKey(view)) &&
      event.storageArea === window.localStorage
    )
      check();
  };
  const visible = () => {
    if (document.visibilityState === 'visible') check();
  };
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', visible);
  check();
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', check);
    document.removeEventListener('visibilitychange', visible);
  };
}
