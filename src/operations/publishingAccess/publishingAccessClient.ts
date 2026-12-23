/** @owner publish · One signed command per observed receiver and Enterprise decision. */
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../shared/operationalOwnerClient';

const path = '/enterprise-delegations';
function code(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}$/.test(value);
}
/** The server limits choices by Profile placement and existing receiver decisions. */
export async function listEnterprises(
  config: OperationalOwnerConfiguration,
  signal: AbortSignal,
) {
  const rows = await invokeOperationalOwner<unknown>(
    config,
    'publish',
    path,
    undefined,
    'GET',
    { signal },
  );
  if (!Array.isArray(rows) || !rows.every(code) || new Set(rows).size !== rows.length)
    throw new Error('Enterprise choices could not be verified.');
  return rows;
}

export interface Delegation {
  canChange: boolean;
  enterpriseCode: string;
  enabled: boolean;
  revision: number;
  expectedCode: string;
}

/** Reject acknowledgements, different subjects and stale revisions. Never retry a change automatically. */
export async function accessDecision(
  config: OperationalOwnerConfiguration,
  enterprise: string,
  change?: { current: Delegation; reason: string },
  signal?: AbortSignal,
): Promise<Delegation> {
  if (
    !code(enterprise) ||
    (change &&
      (!change.current.canChange || change.current.enterpriseCode !== enterprise))
  )
    throw new Error('Check the selected Enterprise.');
  const body = change
    ? {
        expectedCode: change.current.expectedCode,
        expectedRevision: change.current.revision,
        enabled: !change.current.enabled,
        reason: change.reason,
      }
    : undefined;
  const result = await invokeOperationalOwner<Partial<Delegation>>(
    config,
    'publish',
    path + '/' + encodeURIComponent(enterprise),
    body,
    change ? 'POST' : 'GET',
    { signal },
  );
  const { enterpriseCode, expectedCode, enabled, revision } = result;
  if (
    enterpriseCode !== enterprise ||
    typeof expectedCode !== 'string' ||
    !/^operation-[a-f0-9]{64}$/.test(expectedCode) ||
    typeof enabled !== 'boolean' ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (body &&
      (expectedCode !== body.expectedCode ||
        enabled !== body.enabled ||
        revision !== body.expectedRevision + 1))
  )
    throw new Error('Publishing access could not be confirmed.');
  return {
    enterpriseCode,
    enabled,
    revision,
    expectedCode,
    canChange: result.canChange === true,
  };
}
