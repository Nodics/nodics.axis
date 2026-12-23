export type RecoveryKind =
  | 'session'
  | 'configuration'
  | 'profile'
  | 'backoffice'
  | 'cms'
  | 'contract'
  | 'module'
  | 'unauthorized'
  | 'offline'
  | 'unexpected';

export interface RecoveryState {
  readonly reconnecting?: boolean;
  readonly kind: RecoveryKind;
  readonly detail?: string;
  readonly correlationId?: string;
  readonly retryable: boolean;
}

interface RecoveryContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly action: string;
}

export interface RecoveryDetailContent {
  readonly message: string;
  readonly technicalDetail?: string;
}

const recoveryContent: Record<RecoveryKind, RecoveryContent> = {
  session: {
    eyebrow: 'Session recovery',
    title: 'Your workspace could not be restored',
    description:
      'Axis could not load your authorized workspace. Retry when the service is available; Profile will validate your session again.',
    action: 'Retry session',
  },
  configuration: {
    eyebrow: 'Workspace setup',
    title: 'Your workspace could not open',
    description:
      'Axis could not load the settings it needs to open your workspace. Try again in a moment. If the problem continues, contact your administrator.',
    action: 'Try again',
  },
  profile: {
    eyebrow: 'Identity service',
    title: 'Profile is unavailable',
    description:
      'Axis cannot authenticate people or validate their session while the Profile authority is unavailable.',
    action: 'Retry Profile',
  },
  backoffice: {
    eyebrow: 'Workspace connection',
    title: 'Your workspace is temporarily unavailable',
    description:
      'Axis could not load your workspace. Check your connection and try again. If this continues, contact your administrator.',
    action: 'Try again',
  },
  cms: {
    eyebrow: 'Workspace recovery',
    title: 'Your Axis workspace is unavailable',
    description:
      'Axis could not load the content needed to display your workspace. Try again to reconnect. If this continues, contact your administrator.',
    action: 'Try again',
  },
  contract: {
    eyebrow: 'Compatibility',
    title: 'This contract is not compatible',
    description:
      'The backend contract cannot be consumed safely by this Axis build. Upgrade or restore a supported contract.',
    action: 'Check again',
  },
  module: {
    eyebrow: 'Module capability',
    title: 'The requested module is unavailable',
    description:
      'Other authorized workspaces remain usable. This module can be retried when its observed service recovers.',
    action: 'Retry module',
  },
  unauthorized: {
    eyebrow: 'Access control',
    title: 'You do not have access',
    description:
      'The target module denied this operation. Axis cannot override backend permissions or tenant policy.',
    action: 'Return to workspace',
  },
  offline: {
    eyebrow: 'Network connection',
    title: 'Axis is offline',
    description:
      'Reconnect before continuing. Administrative data and mutations are not cached for offline execution.',
    action: 'Check connection',
  },
  unexpected: {
    eyebrow: 'Application recovery',
    title: 'This workspace could not be displayed',
    description:
      'Axis isolated an unexpected presentation failure. Other backend capabilities were not changed.',
    action: 'Retry workspace',
  },
};

/** Choose the recovery instructions for the current authentication state. */
export function getRecoveryContent(kind: RecoveryKind): RecoveryContent {
  return recoveryContent[kind];
}

function isNetworkFetchFailure(detail: string): boolean {
  const normalized = detail.trim().toLowerCase();
  return (
    normalized === 'failed to fetch' ||
    normalized.includes('networkerror') ||
    normalized.includes('load failed') ||
    normalized.includes('network request failed')
  );
}

/** Authentication forms share transport recovery without changing owner decisions or retrying credentials. */
function getAuthenticationErrorMessage(
  detail: string | undefined,
  action: 'Sign-in' | 'Unlock',
): string | undefined {
  if (!detail) return undefined;
  if (
    [
      'signal is aborted without reason',
      'this operation was aborted',
      'the operation was aborted.',
      'the user aborted a request.',
      'the operation was aborted due to timeout',
      'signal timed out',
    ].includes(detail.trim().toLowerCase())
  )
    return `${action} took too long or was interrupted. Please try again.`;
  return isNetworkFetchFailure(detail)
    ? `${action} is temporarily unavailable. Check your connection and try again when the service is available.`
    : detail;
}

/** Translate a failed employee sign-in into a message safe to show on the form. */
export function getSignInErrorMessage(detail?: string): string | undefined {
  return getAuthenticationErrorMessage(detail, 'Sign-in');
}

/** Explain a failed screen unlock without exposing the credential. */
export function getUnlockErrorMessage(detail?: string): string | undefined {
  return getAuthenticationErrorMessage(detail, 'Unlock');
}

function networkRecoveryMessage(kind: RecoveryKind): string {
  if (kind === 'backoffice') {
    return 'Axis could not reach your workspace. Check your connection or wait a moment and try again.';
  }
  if (kind === 'cms') {
    return 'Axis could not reach CMS content delivery. The backend may still be starting, or CMS may be temporarily unavailable.';
  }
  if (kind === 'profile') {
    return 'Axis could not reach Profile. Employee authentication may be temporarily unavailable while the backend starts.';
  }
  if (kind === 'configuration') {
    return 'Axis could not load its runtime configuration. Confirm the frontend configuration file is available and retry.';
  }
  if (kind === 'offline') {
    return 'Axis cannot reach the backend from this browser session. Check the network connection and retry.';
  }
  return 'Axis could not reach the required backend service. The service may still be starting, or the network may be temporarily unavailable.';
}

/** Resolve the detailed guidance shown for the selected recovery step. */
export function getRecoveryDetailContent(
  kind: RecoveryKind,
  detail?: string,
): RecoveryDetailContent | undefined {
  if (!detail) return undefined;
  if (isNetworkFetchFailure(detail)) {
    return {
      message: networkRecoveryMessage(kind),
      technicalDetail: detail,
    };
  }
  return { message: detail };
}
