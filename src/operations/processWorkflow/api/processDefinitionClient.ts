import { observeEmployeeSessionResponse } from '../../../auth/employeeSessionEvents';
import type { AxisModuleConnection } from '../../../bootstrap/publicBootstrap';

export interface ProcessDefinitionClientConfiguration {
  readonly accessToken: string;
  readonly enterpriseCode: string;
  readonly sessionGeneration?: number | undefined;
  readonly timeoutMs: number;
}

export interface ProcessGraphNode {
  readonly code: string;
  readonly type: string;
  readonly name?: string | undefined;
  readonly timer?: Record<string, unknown> | undefined;
  readonly subProcessDefinitionCode?: string | undefined;
  readonly action?:
    | {
        readonly moduleName: string;
        readonly operation: string;
      }
    | undefined;
}

export interface ProcessGraphTransition {
  readonly code: string;
  readonly source: string;
  readonly target: string;
  readonly name?: string | undefined;
  readonly default?: boolean | undefined;
  readonly condition?: Record<string, unknown> | undefined;
}

export interface ProcessGraph {
  readonly nodes: readonly ProcessGraphNode[];
  readonly transitions: readonly ProcessGraphTransition[];
}

export interface ProcessValidationResult {
  readonly valid: boolean;
  readonly nodeCount: number;
  readonly transitionCount: number;
  readonly issues: readonly { readonly code: string; readonly message: string }[];
}

export interface ProcessDefinition {
  readonly code: string;
  readonly name: string;
  readonly description: string | undefined;
  readonly category: string | undefined;
  readonly status: string;
  readonly currentVersion: number;
  readonly draftRevision: number;
  readonly graph: ProcessGraph | undefined;
  readonly validation: ProcessValidationResult | undefined;
}

export interface ProcessDefinitionVersion {
  readonly code: string;
  readonly definitionCode: string;
  readonly version: number;
  readonly status: string;
  readonly checksum: string;
  readonly publishedBy: string | undefined;
  readonly publishedAt: string | undefined;
}

export interface ProcessRuntimeInstance {
  readonly continuation?: Readonly<{
    code: string;
    type: 'TIMER' | 'SUB_PROCESS';
    ready: boolean;
    dueAt?: string;
  }>;
  readonly code: string;
  readonly definitionCode: string | undefined;
  readonly version: number;
  readonly status: string;
  readonly currentNode: string | undefined;
  readonly incidentCode: string | undefined;
  readonly failureCode: string | undefined;
  readonly compensationStatus: string | undefined;
}

export interface ProcessIncident {
  readonly code: string;
  readonly instanceCode: string;
  readonly nodeCode: string;
  readonly status: string;
  readonly errorCode: string;
  readonly attempt: number;
  readonly maximumAttempts: number;
  readonly requeueCount: number;
  readonly nextRetryAt: string | undefined;
  readonly compensationAvailable: boolean;
}

/** Inert Process-owned approval presentation; never a browser reviewer grant. */
export interface ProcessTaskDecisionContract {
  readonly contractVersion: 1;
  readonly kind: 'APPROVAL';
  readonly approveLabel: string;
  readonly rejectLabel: string;
  readonly reasonLabel: string;
  readonly rejectionReasonRequired: true;
  readonly maximumReasonLength: number;
}

export interface ProcessHumanTask {
  readonly rulesReviewContext?:
    | Readonly<{
        contractVersion: 1;
        owner: 'rulesApi';
        ruleSetCode: string;
        draftRevision: number;
      }>
    | undefined;
  readonly reviewerEligibility?:
    | Readonly<{
        eligible: boolean;
        reasonCode:
          | 'ELIGIBLE'
          | 'REVIEWER_NOT_AUTHORISED'
          | 'INSTANCE_NOT_ACTIONABLE'
          | 'TASK_NOT_ACTIONABLE';
        message: string;
      }>
    | undefined;
  readonly reviewContext?:
    | Readonly<{
        contractVersion: 1;
        owner: string;
        publicationCode: string;
        rootType: string;
        rootCode: string;
        siteCode?: never;
        sourceVersion: string;
        requestedBy?: string;
      }>
    | Readonly<{
        contractVersion: 2;
        owner: 'cms';
        publicationCode: string;
        siteCode: string;
        rootType?: never;
        rootCode?: never;
        sourceVersion: string;
        requestedBy?: string;
      }>
    | undefined;
  readonly decisionContract?: ProcessTaskDecisionContract | undefined;
  readonly recordedDecision?:
    | Readonly<{ approved: boolean; reason?: string }>
    | undefined;
  readonly code: string;
  readonly name?: string | undefined;
  readonly instanceCode: string | undefined;
  readonly nodeCode: string | undefined;
  readonly assignee: string | undefined;
  readonly status: string;
  readonly dueAt: string | undefined;
}

export interface ProcessAuditEvent {
  readonly eventType: string;
  readonly outcome: string;
  readonly definitionCode: string | undefined;
  readonly instanceCode: string | undefined;
}

export interface ProcessTrigger {
  readonly code: string;
  readonly name?: string;
  readonly definitionCode: string | undefined;
  readonly triggerType: string;
  readonly cronJobCode: string | undefined;
  readonly status: string;
  readonly version?: number;
  readonly schedule: Record<string, unknown> | undefined;
}

export interface ProcessInstanceDetail {
  readonly instance: ProcessRuntimeInstance;
  readonly tasks: readonly ProcessHumanTask[];
  readonly auditEvents: readonly ProcessAuditEvent[];
}

export interface ProcessOperationsSummary {
  readonly taskPagination?: ProcessTaskPagination;
  readonly incidentsAccessDenied?: true;
  readonly instances: readonly ProcessRuntimeInstance[];
  readonly tasks: readonly ProcessHumanTask[];
  readonly auditEvents: readonly ProcessAuditEvent[];
  readonly triggers: readonly ProcessTrigger[];
  readonly incidents: readonly ProcessIncident[];
}

/** Workflow-owned bounds and matching count for one task page. */
export interface ProcessTaskPagination {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
}

export interface ProcessTaskPage {
  readonly tasks: readonly ProcessHumanTask[];
  readonly pagination: ProcessTaskPagination;
}

export interface CreateProcessDefinitionInput {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly graph: ProcessGraph;
}

export interface UpdateProcessDraftInput {
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly graph?: ProcessGraph;
}

export interface CreateProcessTriggerInput {
  readonly code: string;
  readonly definitionCode: string;
  readonly version: number;
  readonly triggerType: string;
  readonly cronJobCode: string;
  readonly status: string;
  readonly schedule: Record<string, unknown>;
}

export interface UpdateProcessTriggerInput {
  readonly status?: string;
  readonly version?: number;
  readonly cronJobCode?: string;
  readonly schedule?: Record<string, unknown>;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} is invalid`);
  }
  return value as Record<string, unknown>;
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function text(value: unknown, fallback: string): string {
  return optionalText(value) ?? fallback;
}

function numberValue(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function envelopeData(value: unknown): unknown {
  const envelope = record(value, 'Process response');
  if ('result' in envelope) return envelope.result;
  if ('data' in envelope) return envelope.data;
  return envelope;
}

function listPayload(value: unknown): readonly unknown[] {
  const data = envelopeData(value);
  if (Array.isArray(data)) return data;
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const result = (data as Record<string, unknown>).result;
    const nestedData = (data as Record<string, unknown>).data;
    if (Array.isArray(result)) return result;
    if (Array.isArray(nestedData)) return nestedData;
  }
  return Object.freeze([]);
}

function parseValidation(value: unknown): ProcessValidationResult | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined;
  const data = value as Record<string, unknown>;
  return Object.freeze({
    valid: data.valid === true,
    nodeCount: numberValue(data.nodeCount, 0),
    transitionCount: numberValue(data.transitionCount, 0),
    issues: Array.isArray(data.issues)
      ? Object.freeze(
          data.issues.map((issue) => {
            const issueRecord = record(issue, 'Process validation issue');
            return Object.freeze({
              code: text(issueRecord.code, 'ISSUE'),
              message: text(issueRecord.message, 'Validation issue'),
            });
          }),
        )
      : Object.freeze([]),
  });
}

/** Accepts a complete owner reference. An older malformed node stays visible for draft repair. */
function parseActionReference(value: unknown): ProcessGraphNode['action'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const reference = value as Record<string, unknown>;
  const identifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
  if (
    typeof reference.moduleName !== 'string' ||
    !identifier.test(reference.moduleName) ||
    typeof reference.operation !== 'string' ||
    !identifier.test(reference.operation)
  )
    return undefined;
  return { moduleName: reference.moduleName, operation: reference.operation };
}

function parseGraph(value: unknown): ProcessGraph | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined;
  const data = value as Record<string, unknown>;
  return Object.freeze({
    ...data,
    nodes: Array.isArray(data.nodes)
      ? Object.freeze(
          data.nodes.map((node) => {
            const nodeRecord = record(node, 'Process graph node');
            const action = parseActionReference(nodeRecord.action);
            return Object.freeze({
              ...nodeRecord,
              code: text(nodeRecord.code, 'node'),
              type: text(nodeRecord.type, 'ACTION'),
              name: optionalText(nodeRecord.name),
              timer:
                typeof nodeRecord.timer === 'object' &&
                nodeRecord.timer !== null &&
                !Array.isArray(nodeRecord.timer)
                  ? Object.freeze(nodeRecord.timer as Record<string, unknown>)
                  : undefined,
              subProcessDefinitionCode: optionalText(
                nodeRecord.subProcessDefinitionCode,
              ),
              action: action
                ? { ...record(nodeRecord.action, 'Workflow action'), ...action }
                : undefined,
            });
          }),
        )
      : Object.freeze([]),
    transitions: Array.isArray(data.transitions)
      ? Object.freeze(
          data.transitions.map((transition) => {
            const transitionRecord = record(transition, 'Process graph transition');
            return Object.freeze({
              ...transitionRecord,
              code: text(transitionRecord.code, 'transition'),
              source: text(transitionRecord.source, ''),
              target: text(transitionRecord.target, ''),
              name: optionalText(transitionRecord.name),
              ...(transitionRecord.default === undefined
                ? {}
                : { default: transitionRecord.default === true }),
              condition:
                typeof transitionRecord.condition === 'object' &&
                transitionRecord.condition !== null &&
                !Array.isArray(transitionRecord.condition)
                  ? Object.freeze(transitionRecord.condition as Record<string, unknown>)
                  : undefined,
            });
          }),
        )
      : Object.freeze([]),
  });
}

function parseDefinition(value: unknown): ProcessDefinition {
  const data = record(value, 'Process definition');
  return Object.freeze({
    code: text(data.code, 'unknown'),
    name: text(data.name, text(data.code, 'Untitled process')),
    description: optionalText(data.description),
    category: optionalText(data.category),
    status: text(data.status, 'UNKNOWN'),
    currentVersion: numberValue(data.currentVersion, 0),
    draftRevision: numberValue(data.draftRevision, 0),
    graph: parseGraph(data.graph),
    validation: parseValidation(data.validation),
  });
}

function parseDefinitionVersion(value: unknown): ProcessDefinitionVersion {
  const data = record(value, 'Process definition version');
  return Object.freeze({
    code: text(data.code, 'unknown-version'),
    definitionCode: text(data.definitionCode, 'unknown-definition'),
    version: numberValue(data.version, 0),
    status: text(data.status, 'UNKNOWN'),
    checksum: text(data.checksum, ''),
    publishedBy: optionalText(data.publishedBy),
    publishedAt: optionalText(data.publishedAt),
  });
}

function parseRuntimeInstance(value: unknown): ProcessRuntimeInstance {
  const data = record(value, 'Process runtime instance');
  const wait = data.continuation as ProcessRuntimeInstance['continuation'];
  const eligible =
    data.status === 'WAITING' &&
    wait &&
    typeof wait.code === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,191}$/.test(wait.code) &&
    typeof wait.ready === 'boolean' &&
    (wait.type === 'SUB_PROCESS' ||
      (wait.type === 'TIMER' &&
        typeof wait.dueAt === 'string' &&
        Number.isFinite(Date.parse(wait.dueAt))));
  return Object.freeze({
    ...(eligible
      ? {
          continuation: Object.freeze({
            code: wait.code,
            type: wait.type,
            ready: wait.ready,
            ...(wait.dueAt ? { dueAt: wait.dueAt } : {}),
          }),
        }
      : {}),
    code: text(data.code, 'unknown-instance'),
    definitionCode: optionalText(data.definitionCode),
    version: numberValue(data.version, 0),
    status: text(data.status, 'UNKNOWN'),
    currentNode: optionalText(data.currentNode),
    incidentCode: optionalText(data.incidentCode),
    failureCode: optionalText(data.failureCode),
    compensationStatus: optionalText(data.compensationStatus),
  });
}

function parseIncident(value: unknown): ProcessIncident {
  const data = record(value, 'Process recovery incident');
  const compensation = data.compensationAdapter;
  return Object.freeze({
    code: text(data.code, 'unknown-incident'),
    instanceCode: text(data.instanceCode, 'unknown-instance'),
    nodeCode: text(data.nodeCode, 'unknown-node'),
    status: text(data.status, 'UNKNOWN'),
    errorCode: text(data.errorCode, 'ERR_PROCESS_UNKNOWN'),
    attempt: numberValue(data.attempt, 0),
    requeueCount: numberValue(data.requeueCount, 0),
    maximumAttempts: numberValue(data.maximumAttempts, 0),
    nextRetryAt: optionalText(data.nextRetryAt),
    compensationAvailable:
      typeof compensation === 'object' &&
      compensation !== null &&
      Object.keys(compensation).length > 0,
  });
}

function parseHumanTask(value: unknown): ProcessHumanTask {
  const data = record(value, 'Process human task');
  let reviewerEligibility: ProcessHumanTask['reviewerEligibility'];
  if (data.reviewerEligibility !== undefined) {
    const eligibility = record(
      data.reviewerEligibility,
      'Process reviewer eligibility',
    );
    if (
      Object.keys(eligibility).sort().join() !== 'eligible,message,reasonCode' ||
      typeof eligibility.eligible !== 'boolean' ||
      typeof eligibility.reasonCode !== 'string' ||
      ![
        'ELIGIBLE',
        'REVIEWER_NOT_AUTHORISED',
        'INSTANCE_NOT_ACTIONABLE',
        'TASK_NOT_ACTIONABLE',
      ].includes(eligibility.reasonCode) ||
      eligibility.eligible !== (eligibility.reasonCode === 'ELIGIBLE') ||
      typeof eligibility.message !== 'string' ||
      !eligibility.message.trim() ||
      eligibility.message.length > 512 ||
      Array.from(eligibility.message).some(
        (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    )
      throw new Error('Process reviewer eligibility is invalid');
    reviewerEligibility = Object.freeze({
      eligible: eligibility.eligible,
      reasonCode: eligibility.reasonCode as NonNullable<
        ProcessHumanTask['reviewerEligibility']
      >['reasonCode'],
      message: eligibility.message,
    });
  }
  let rulesReviewContext: ProcessHumanTask['rulesReviewContext'];
  if (data.rulesReviewContext !== undefined) {
    const context = record(data.rulesReviewContext, 'Process Rules review context');
    if (
      Object.keys(context).sort().join() !==
        'contractVersion,draftRevision,owner,ruleSetCode' ||
      context.contractVersion !== 1 ||
      context.owner !== 'rulesApi' ||
      typeof context.ruleSetCode !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(context.ruleSetCode) ||
      !Number.isSafeInteger(context.draftRevision) ||
      Number(context.draftRevision) < 1
    )
      throw new Error('Process Rules review context is invalid');
    rulesReviewContext = Object.freeze({
      contractVersion: 1,
      owner: 'rulesApi',
      ruleSetCode: context.ruleSetCode,
      draftRevision: Number(context.draftRevision),
    });
  }
  let reviewContext: ProcessHumanTask['reviewContext'];
  if (data.reviewContext !== undefined) {
    const context = record(data.reviewContext, 'Process publication review context');
    const cmsReference = context.contractVersion === 2 && context.owner === 'cms';
    if (
      (!cmsReference && context.contractVersion !== 1) ||
      Object.keys(context)
        .filter((key) => key !== 'requestedBy')
        .sort()
        .join() !==
        (cmsReference
          ? 'contractVersion,owner,publicationCode,siteCode,sourceVersion'
          : 'contractVersion,owner,publicationCode,rootCode,rootType,sourceVersion') ||
      (context.requestedBy !== undefined &&
        (context.owner !== 'cms' ||
          typeof context.requestedBy !== 'string' ||
          context.requestedBy.length === 0 ||
          context.requestedBy.length > 128 ||
          context.requestedBy.trim() !== context.requestedBy ||
          Array.from(context.requestedBy).some(
            (character) =>
              character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
          ))) ||
      [
        'owner',
        'publicationCode',
        'sourceVersion',
        ...(cmsReference ? ['siteCode'] : ['rootType', 'rootCode']),
      ].some(
        (key) =>
          typeof context[key] !== 'string' ||
          !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(context[key]),
      )
    )
      throw new Error('Process publication review context is invalid');
    const reference = {
      publicationCode: context.publicationCode as string,
      sourceVersion: context.sourceVersion as string,
      ...(typeof context.requestedBy === 'string'
        ? { requestedBy: context.requestedBy }
        : {}),
    };
    reviewContext = cmsReference
      ? Object.freeze({
          ...reference,
          contractVersion: 2,
          owner: 'cms',
          siteCode: context.siteCode as string,
        })
      : Object.freeze({
          ...reference,
          contractVersion: 1,
          owner: context.owner as string,
          rootType: context.rootType as string,
          rootCode: context.rootCode as string,
        });
  }
  let decisionContract: ProcessTaskDecisionContract | undefined;
  if (data.decisionContract !== undefined) {
    const contract = record(data.decisionContract, 'Process task decision contract');
    if (
      contract.contractVersion !== 1 ||
      contract.kind !== 'APPROVAL' ||
      contract.rejectionReasonRequired !== true ||
      typeof contract.maximumReasonLength !== 'number' ||
      !Number.isSafeInteger(contract.maximumReasonLength) ||
      contract.maximumReasonLength < 1 ||
      contract.maximumReasonLength > 1000 ||
      Object.keys(contract).some(
        (key) =>
          ![
            'contractVersion',
            'kind',
            'approveLabel',
            'rejectLabel',
            'reasonLabel',
            'rejectionReasonRequired',
            'maximumReasonLength',
          ].includes(key),
      )
    )
      throw new Error('Process task decision contract is invalid');
    const label = (key: string) => {
      const value = contract[key];
      if (typeof value !== 'string' || !value.trim() || value.length > 200)
        throw new Error('Process task decision label is invalid');
      return value;
    };
    decisionContract = Object.freeze({
      contractVersion: 1,
      kind: 'APPROVAL',
      approveLabel: label('approveLabel'),
      rejectLabel: label('rejectLabel'),
      reasonLabel: label('reasonLabel'),
      rejectionReasonRequired: true,
      maximumReasonLength: contract.maximumReasonLength,
    });
  }
  let recordedDecision: ProcessHumanTask['recordedDecision'];
  const decision = data.decision;
  if (
    data.status === 'COMPLETED' &&
    decisionContract &&
    decision &&
    typeof decision === 'object' &&
    !Array.isArray(decision)
  ) {
    const result = decision as Record<string, unknown>;
    const reason = typeof result.reason === 'string' ? result.reason.trim() : undefined;
    if (
      typeof result.approved === 'boolean' &&
      (result.reason === undefined ||
        (reason !== undefined &&
          reason.length <= decisionContract.maximumReasonLength)) &&
      (result.approved || Boolean(reason))
    )
      recordedDecision = Object.freeze({
        approved: result.approved,
        ...(reason ? { reason } : {}),
      });
  }
  return Object.freeze({
    reviewerEligibility,
    reviewContext,
    rulesReviewContext,
    decisionContract,
    recordedDecision,
    code: text(data.code, 'unknown-task'),
    name:
      typeof data.name === 'string' &&
      data.name.trim().length <= 256 &&
      !Array.from(data.name).some(
        (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
        ? optionalText(data.name)
        : undefined,
    instanceCode: optionalText(data.instanceCode),
    nodeCode: optionalText(data.nodeCode),
    assignee: optionalText(data.assignee),
    status: text(data.status, 'UNKNOWN'),
    dueAt: optionalText(data.dueAt),
  });
}

function parseAuditEvent(value: unknown): ProcessAuditEvent {
  const data = record(value, 'Process audit event');
  return Object.freeze({
    eventType: text(data.eventType, 'unknown.event'),
    outcome: text(data.outcome, 'unknown'),
    definitionCode: optionalText(data.definitionCode),
    instanceCode: optionalText(data.instanceCode),
  });
}

function parseTrigger(value: unknown): ProcessTrigger {
  const data = record(value, 'Process trigger');
  const name = optionalText(data.name);
  if (
    data.version !== undefined &&
    (!Number.isSafeInteger(data.version) || Number(data.version) < 1)
  )
    throw new Error('Process trigger published version is invalid');
  return Object.freeze({
    code: text(data.code, 'unknown-trigger'),
    ...(name ? { name } : {}),
    definitionCode: optionalText(data.definitionCode),
    triggerType: text(data.triggerType, 'UNKNOWN'),
    cronJobCode: optionalText(data.cronJobCode),
    status: text(data.status, 'UNKNOWN'),
    ...(data.version !== undefined ? { version: data.version as number } : {}),
    schedule:
      typeof data.schedule === 'object' &&
      data.schedule !== null &&
      !Array.isArray(data.schedule)
        ? Object.freeze(data.schedule as Record<string, unknown>)
        : undefined,
  });
}

function parseInstanceDetail(value: unknown): ProcessInstanceDetail {
  const data = record(envelopeData(value), 'Process instance detail');
  return Object.freeze({
    instance: parseRuntimeInstance(data.instance),
    tasks: Object.freeze(
      Array.isArray(data.tasks) ? data.tasks.map(parseHumanTask) : [],
    ),
    auditEvents: Object.freeze(
      Array.isArray(data.auditEvents) ? data.auditEvents.map(parseAuditEvent) : [],
    ),
  });
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const value: unknown = await response.json();
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const envelope = value as Record<string, unknown>;
      if (
        response.status === 422 &&
        envelope.code === 'ERR_PROCESS_00004' &&
        Array.isArray(envelope.errors)
      ) {
        const findings = new Set<string>();
        for (const issue of envelope.errors.slice(0, 10) as unknown[]) {
          if (typeof issue !== 'object' || issue === null || Array.isArray(issue))
            continue;
          const detail = issue as Record<string, unknown>;
          if (
            (detail.responseCode === '422' || detail.responseCode === 422) &&
            typeof detail.message === 'string' &&
            detail.message.trim() &&
            detail.message.length <= 250
          ) {
            findings.add(detail.message.trim());
          }
        }
        if (findings.size) return [...findings].join(' ');
      }
      const message = envelope.message;
      if (typeof message === 'string' && message.trim() && message.length <= 500) {
        return message;
      }
    }
  } catch {
    // Preserve bounded fallback.
  }
  return `Process request returned HTTP ${String(response.status)}`;
}

export class ProcessHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ProcessHttpError';
  }
}

/** Shared feature transport for typed, static Process APIs. Never supply a path from a record or command response. Commands remain single-attempt; caller cancellation is for scoped inspection reads. */
export async function request(
  connection: AxisModuleConnection,
  path: string,
  configuration: ProcessDefinitionClientConfiguration,
  options: RequestInit = {},
  fetchImplementation: typeof fetch = fetch,
): Promise<unknown> {
  const endpoint = new URL(connection.endpoint);
  if (!['http:', 'https:'].includes(endpoint.protocol)) {
    throw new Error('Process endpoint is invalid');
  }
  if (options.signal?.aborted)
    throw new DOMException('Process inspection was canceled', 'AbortError');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  options.signal?.addEventListener('abort', cancel, { once: true });
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    configuration.timeoutMs,
  );
  try {
    const response = await fetchImplementation(
      new URL(`${endpoint.toString().replace(/\/$/, '')}/v0${path}`),
      {
        ...options,
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${configuration.accessToken}`,
          'content-type': 'application/json',
          'x-enterprise-code': configuration.enterpriseCode,
          ...options.headers,
        },
      },
    );
    observeEmployeeSessionResponse(
      response,
      configuration.accessToken,
      configuration.sessionGeneration,
    );
    if (!response.ok)
      throw new ProcessHttpError(response.status, await errorMessage(response));
    return response.status === 204 ? undefined : await response.json();
  } catch (error: unknown) {
    if (options.signal?.aborted)
      throw new DOMException('Process inspection was canceled', 'AbortError');
    if (controller.signal.aborted) throw new Error('Process request timed out');
    if (error instanceof TypeError)
      throw new Error(
        'The Process service could not be reached. Refresh its current evidence before trying again.',
      );
    throw error instanceof Error ? error : new Error('Process request failed');
  } finally {
    globalThis.clearTimeout(timeout);
    options.signal?.removeEventListener('abort', cancel);
  }
}

/** Build an example process graph for the supplied operation. */
export function createSampleGraph(operation = 'review'): ProcessGraph {
  return Object.freeze({
    nodes: Object.freeze([
      Object.freeze({ code: 'start', type: 'START', name: 'Start' }),
      Object.freeze({
        code: operation,
        type: 'TASK',
        name: 'Business review',
      }),
      Object.freeze({ code: 'end', type: 'END', name: 'End' }),
    ]),
    transitions: Object.freeze([
      Object.freeze({ code: 'start_to_review', source: 'start', target: operation }),
      Object.freeze({ code: 'review_to_end', source: operation, target: 'end' }),
    ]),
  });
}

/** List process definitions visible on the receiver. */
export async function loadProcessDefinitions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
): Promise<readonly ProcessDefinition[]> {
  return Object.freeze(
    listPayload(await request(connection, '/definitions', configuration)).map(
      parseDefinition,
    ),
  );
}

/** Reads deployment-declared Workflow references through the authenticated draft-author view. */
export async function loadProcessDesignerActions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  signal: AbortSignal,
): Promise<readonly NonNullable<ProcessGraphNode['action']>[]> {
  const envelope = record(
    await request(connection, '/definitions?view=designerActions', configuration, {
      signal,
    }),
    'Workflow actions',
  );
  if (
    envelope.code !== 'SUC_PROCESS_00000' ||
    envelope.error ||
    envelope.acknowledged === false ||
    envelope.success === false ||
    ('data' in envelope && 'result' in envelope) ||
    (envelope.errors !== undefined &&
      (!Array.isArray(envelope.errors) || envelope.errors.length))
  )
    throw new Error('Workflow actions are unavailable');
  const data = record(envelopeData(envelope), 'Workflow actions');
  if (!Array.isArray(data.actions)) throw new Error('Workflow actions are unavailable');
  const seen = new Set<string>();
  return data.actions.map((value: unknown) => {
    const row = record(value, 'Workflow action');
    if (Object.keys(row).length !== 2) throw new Error('Workflow action is invalid');
    const reference = parseActionReference(row);
    if (!reference) throw new Error('Workflow action is invalid');
    const key = JSON.stringify([reference.moduleName, reference.operation]);
    if (seen.has(key)) throw new Error('Workflow action is duplicated');
    seen.add(key);
    return reference;
  });
}

/** Read saved versions of a selected process definition. */
export async function loadProcessDefinitionVersions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<readonly ProcessDefinitionVersion[]> {
  return Object.freeze(
    listPayload(
      await request(
        connection,
        `/definitions/${encodeURIComponent(definitionCode)}/versions`,
        configuration,
      ),
    ).map(parseDefinitionVersion),
  );
}

/** Reads exact immutable choices for a schedule; incomplete or contradictory owner evidence cannot supply a pin. */
export async function loadPublishedProcessScheduleVersions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<readonly ProcessDefinitionVersion[]> {
  const envelope = record(
    await request(
      connection,
      `/definitions/${encodeURIComponent(definitionCode)}/versions`,
      configuration,
    ),
    'Published workflow versions',
  );
  const rows = envelopeData(envelope);
  if (
    typeof envelope.code !== 'string' ||
    !envelope.code.startsWith('SUC_') ||
    envelope.error ||
    envelope.success === false ||
    envelope.acknowledged === false ||
    (envelope.errors !== undefined &&
      (!Array.isArray(envelope.errors) || envelope.errors.length)) ||
    !Array.isArray(rows)
  )
    throw new Error('Published workflow versions are unavailable');
  const parsed = rows.map((value: unknown) => {
    const row = record(value, 'Published workflow version');
    if (
      row.definitionCode !== definitionCode ||
      !Number.isSafeInteger(row.version) ||
      Number(row.version) < 1 ||
      typeof row.code !== 'string' ||
      !row.code.trim() ||
      row.error ||
      row.success === false ||
      row.acknowledged === false
    )
      throw new Error(
        'Published workflow version does not match the selected workflow',
      );
    return parseDefinitionVersion(row);
  });
  if (
    new Set(parsed.map((row) => row.version)).size !== parsed.length ||
    new Set(parsed.map((row) => row.code)).size !== parsed.length
  )
    throw new Error('Published workflow versions are ambiguous');
  return Object.freeze(parsed.filter((row) => row.status === 'PUBLISHED'));
}

/** Submit a new process definition for authoring. */
export async function createProcessDefinition(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  input: CreateProcessDefinitionInput,
): Promise<ProcessDefinition> {
  return parseDefinition(
    envelopeData(
      await request(connection, '/definitions', configuration, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    ),
  );
}

/** Ask Process to check a draft before publication. */
export async function validateProcessDraft(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<ProcessValidationResult> {
  return parseValidation(
    envelopeData(
      await request(
        connection,
        `/definitions/${encodeURIComponent(definitionCode)}/draft/validate`,
        configuration,
        { method: 'POST' },
      ),
    ),
  ) as ProcessValidationResult;
}

/** Persist edits to the selected process draft. */
export async function updateProcessDraft(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
  input: UpdateProcessDraftInput,
): Promise<unknown> {
  if (
    input.graph?.nodes.some(
      (node) => node.type === 'ACTION' && !parseActionReference(node.action),
    )
  )
    throw new Error('Replace the incomplete workflow action before saving this draft.');
  return envelopeData(
    await request(
      connection,
      `/definitions/${encodeURIComponent(definitionCode)}/draft`,
      configuration,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),
  );
}

/** Request publication of the selected process draft. */
export async function publishProcessDraft(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/definitions/${encodeURIComponent(definitionCode)}/draft/publish`,
      configuration,
      { method: 'POST' },
    ),
  );
}

/** Start an instance using the chosen process definition. */
export async function startProcessInstance(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
  instanceCode?: string,
): Promise<ProcessRuntimeInstance> {
  const data = record(
    envelopeData(
      await request(connection, '/instances', configuration, {
        method: 'POST',
        body: JSON.stringify({
          definitionCode,
          ...(instanceCode ? { instanceCode } : {}),
          context: { source: 'axis', intent: 'business-user-start' },
        }),
      }),
    ),
    'Process start acknowledgement',
  );
  const instance = parseRuntimeInstance(data.instance);
  if (
    !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(instance.code) ||
    instance.code === 'unknown-instance' ||
    instance.definitionCode !== definitionCode ||
    (instanceCode !== undefined && instance.code !== instanceCode) ||
    !Number.isSafeInteger(instance.version) ||
    instance.version < 1 ||
    instance.status === 'UNKNOWN'
  ) {
    throw new Error(
      'Process start acknowledgement is incompatible. Inspect Process evidence before starting again.',
    );
  }
  return instance;
}

/** Prepare an editable successor to the selected process version. */
export async function prepareNextProcessDraft(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/definitions/${encodeURIComponent(definitionCode)}/draft/prepare`,
      configuration,
      { method: 'POST' },
    ),
  );
}

/** Claim the selected task as the current employee. */
export async function claimProcessTask(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  taskCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/tasks/${encodeURIComponent(taskCode)}/claim`,
      configuration,
      { method: 'POST' },
    ),
  );
}

/** Request assignment of the selected task to a participant. */
export async function assignProcessTask(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  taskCode: string,
  assignee: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/tasks/${encodeURIComponent(taskCode)}/assign`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({ assignee }),
      },
    ),
  );
}

/** Submit the task outcome for continuation by Process. */
export async function completeProcessTask(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  taskCode: string,
  decision: Readonly<Record<string, unknown>> = {
    outcome: 'completed-from-axis',
  },
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/tasks/${encodeURIComponent(taskCode)}/complete`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      },
    ),
  );
}

/** Retrieve tasks in the selected process scope. */
export async function loadProcessTasks(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  instanceCode: string,
): Promise<readonly ProcessHumanTask[]> {
  const value = await request(
    connection,
    `/tasks?limit=25&instanceCode=${encodeURIComponent(instanceCode)}`,
    configuration,
  );
  return Object.freeze(listPayload(value).map(parseHumanTask));
}

/** Request cancellation of the specified task. */
export async function cancelProcessTask(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  taskCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/tasks/${encodeURIComponent(taskCode)}/cancel`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled from Axis task inbox' }),
      },
    ),
  );
}

/** Request cancellation of the specified process instance. */
export async function cancelProcessInstance(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  instanceCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/instances/${encodeURIComponent(instanceCode)}/cancel`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled from Axis operations view' }),
      },
    ),
  );
}

export type RequeueAdmission = {
  readonly enabled: boolean;
  readonly maximumRequeues: number;
} & (
  | { readonly mayManage: true; readonly revision: number }
  | { readonly mayManage: false }
);

/** Reads or conditionally changes availability on the authenticated Process receiver. */
export async function processRequeueAdmission(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  command?: { enabled: boolean; expectedRevision: number; reason: string },
): Promise<RequeueAdmission> {
  const value = record(
    envelopeData(
      await request(
        connection,
        '/operations/requeue-admission',
        configuration,
        command ? { method: 'POST', body: JSON.stringify(command) } : {},
      ),
    ),
    'Recovery availability',
  );
  const { enabled, mayManage, maximumRequeues, revision } = value;
  if (
    typeof enabled !== 'boolean' ||
    typeof mayManage !== 'boolean' ||
    typeof maximumRequeues !== 'number' ||
    !Number.isSafeInteger(maximumRequeues) ||
    maximumRequeues < 1 ||
    maximumRequeues > 10
  )
    throw new Error('Recovery availability could not be confirmed.');
  if (!mayManage) {
    if (command || Object.hasOwn(value, 'revision'))
      throw new Error('Recovery availability could not be confirmed.');
    return { enabled, mayManage, maximumRequeues };
  }
  if (
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (command &&
      (enabled !== command.enabled || revision !== command.expectedRevision + 1))
  )
    throw new Error('Recovery availability could not be confirmed.');
  return { enabled, mayManage, maximumRequeues, revision };
}

/** Ask Process to retry the selected instance. */
export async function retryProcessInstance(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  instanceCode: string,
  expectedAttempt: number,
  requeue?: { incidentCode: string; expectedRequeueCount: number; reason: string },
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/instances/${encodeURIComponent(instanceCode)}/retry`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({
          expectedAttempt,
          ...(requeue && { ...requeue, requeueDeadLetter: true }),
        }),
      },
    ),
  );
}

/** Request compensation for work performed by the selected instance. */
export async function compensateProcessInstance(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  instanceCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/instances/${encodeURIComponent(instanceCode)}/compensate`,
      configuration,
      { method: 'POST', body: JSON.stringify({ payload: { source: 'axis' } }) },
    ),
  );
}

/** Read instance state and execution details from Process. */
export async function loadProcessInstanceDetail(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  instanceCode: string,
): Promise<ProcessInstanceDetail> {
  const detail = parseInstanceDetail(
    await request(
      connection,
      `/instances/${encodeURIComponent(instanceCode)}/detail`,
      configuration,
    ),
  );
  if (detail.instance.code !== instanceCode)
    throw new Error('Process instance detail identity is invalid');
  return detail;
}

/** Create a trigger associated with the selected definition. */
export async function createProcessTrigger(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  input: CreateProcessTriggerInput,
): Promise<unknown> {
  return envelopeData(
    await request(connection, '/triggers', configuration, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  );
}

/** Persist edits to an existing process trigger. */
export async function updateProcessTrigger(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  triggerCode: string,
  input: UpdateProcessTriggerInput,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/triggers/${encodeURIComponent(triggerCode)}`,
      configuration,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),
  );
}

/** Pins an explicitly selected immutable version through the existing Process CAS command. No activation or execution is implied. */
export async function pinProcessTriggerVersion(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  triggerCode: string,
  version: number,
): Promise<void> {
  if (!Number.isSafeInteger(version) || version < 1)
    throw new Error('Select a published workflow version');
  const envelope = record(
    await request(
      connection,
      `/triggers/${encodeURIComponent(triggerCode)}`,
      configuration,
      {
        method: 'PATCH',
        body: JSON.stringify({ version }),
      },
    ),
    'Process trigger version response',
  );
  const saved = record(
    envelopeData(envelope),
    'Process trigger version acknowledgement',
  );
  if (
    typeof envelope.code !== 'string' ||
    !envelope.code.startsWith('SUC_') ||
    envelope.success === false ||
    envelope.acknowledged === false ||
    envelope.error ||
    (envelope.errors !== undefined &&
      (!Array.isArray(envelope.errors) || envelope.errors.length)) ||
    saved.success === false ||
    saved.acknowledged === false ||
    saved.error ||
    (saved.errors !== undefined &&
      (!Array.isArray(saved.errors) || saved.errors.length)) ||
    saved.code !== triggerCode ||
    saved.version !== version
  )
    throw new Error(
      'Workflow version update is unconfirmed. Inspect the relationship without repeating the command.',
    );
}

/** Archive the selected trigger through its owner. */
export async function archiveProcessTrigger(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  triggerCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/triggers/${encodeURIComponent(triggerCode)}/archive`,
      configuration,
      { method: 'POST' },
    ),
  );
}

/** Ask Process to execute the specified trigger. */
export async function executeProcessTrigger(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  triggerCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/triggers/${encodeURIComponent(triggerCode)}/execute`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({
          correlationId: `axis-${Date.now().toString(36)}`,
          context: { source: 'axis-trigger-console' },
        }),
      },
    ),
  );
}

/** Request deletion or archival according to the definition’s lifecycle. */
export async function deleteOrArchiveProcessDefinition(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  definitionCode: string,
): Promise<unknown> {
  return envelopeData(
    await request(
      connection,
      `/definitions/${encodeURIComponent(definitionCode)}`,
      configuration,
      { method: 'DELETE' },
    ),
  );
}

/** Read the operation counts and current state supplied by Process. */
export async function loadProcessOperationsSummary(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  taskPage = 1,
): Promise<ProcessOperationsSummary> {
  const incidentAccessDenied = Symbol('incident access denied');
  const [instances, taskQueue, auditEvents, triggers, incidents] = await Promise.all([
    request(connection, '/instances?limit=25', configuration),
    loadProcessTaskPage(connection, configuration, {
      page: taskPage,
      queue: 'actionable',
    }),
    request(connection, '/audit-events?limit=25', configuration),
    request(connection, '/triggers?limit=25', configuration),
    request(connection, '/incidents?limit=25', configuration).catch(
      (error: unknown) => {
        if (error instanceof ProcessHttpError && error.status === 403)
          return incidentAccessDenied;
        throw error;
      },
    ),
  ]);
  return Object.freeze({
    instances: Object.freeze(listPayload(instances).map(parseRuntimeInstance)),
    tasks: taskQueue.tasks,
    taskPagination: taskQueue.pagination,
    auditEvents: Object.freeze(listPayload(auditEvents).map(parseAuditEvent)),
    triggers: Object.freeze(listPayload(triggers).map(parseTrigger)),
    incidents: Object.freeze(
      incidents === incidentAccessDenied
        ? []
        : listPayload(incidents).map(parseIncident),
    ),
    ...(incidents === incidentAccessDenied
      ? { incidentsAccessDenied: true as const }
      : {}),
  });
}

/** Reads one owner page. No client page-size or actionable-status policy is supplied. */
export async function loadProcessTaskPage(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  filters: Readonly<{
    page: number;
    queue?: 'actionable';
    status?: string;
    assignee?: string;
    instanceCode?: string;
  }>,
): Promise<ProcessTaskPage> {
  const query = new URLSearchParams({ page: String(filters.page) });
  for (const key of ['queue', 'status', 'assignee', 'instanceCode'] as const) {
    if (filters[key] !== undefined) query.set(key, filters[key]);
  }
  const value = record(
    await request(connection, `/tasks?${query.toString()}`, configuration),
    'Process task page',
  );
  const pagination = record(value.pagination, 'Process task pagination');
  const { page, pageSize, total, hasNext, hasPrevious } = pagination;
  if (
    typeof page !== 'number' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page !== filters.page ||
    typeof pageSize !== 'number' ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !Number.isSafeInteger(page * pageSize) ||
    typeof hasNext !== 'boolean' ||
    hasNext !== total > page * pageSize ||
    typeof hasPrevious !== 'boolean' ||
    hasPrevious !== page > 1 ||
    !Array.isArray(value.data) ||
    value.data.length > pageSize ||
    value.data.length > total
  ) {
    throw new Error('Process task pagination is invalid');
  }
  return Object.freeze({
    tasks: Object.freeze(value.data.map(parseHumanTask)),
    pagination: Object.freeze({ page, pageSize, total, hasNext, hasPrevious }),
  });
}

/** Lists the receiver's active Enterprises for an authorized Workflow administrator. */
export async function processDelegationOptions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
): Promise<string[]> {
  const { enterprises } = record(
    envelopeData(
      await request(connection, '/operations/delegations', configuration, {}),
    ),
    'Workflow access',
  );
  if (
    !Array.isArray(enterprises) ||
    !enterprises.every(
      (value): value is string => typeof value === 'string' && value.length > 0,
    )
  )
    throw new Error('Enterprise choices could not be confirmed.');
  return enterprises;
}

/** Accept only the current versions confirmed by Workflow for this signed definition page. */
export async function processServiceStartOptions(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  candidates: readonly { code: string; version: number }[],
): Promise<{ code: string; version: number }[]> {
  const { starts } = record(
    envelopeData(
      await request(connection, '/operations/delegations/inspect', configuration, {
        method: 'POST',
        body: JSON.stringify({ scope: 'ownedStarts', candidates }),
      }),
    ),
    'Workflow access',
  );
  if (!Array.isArray(starts)) throw new Error('Service starts could not be confirmed.');
  const requested = new Map(candidates.map((item) => [item.code, item.version]));
  return starts.map((item) => {
    const { code, version } = record(item, 'Workflow access');
    if (
      typeof code !== 'string' ||
      typeof version !== 'number' ||
      requested.get(code) !== version ||
      !requested.delete(code)
    )
      throw new Error('Service starts could not be confirmed.');
    return { code, version };
  });
}

export type WorkflowTarget =
  | { scope: 'ownedStarts'; code: string; version: number }
  | { scope: 'remoteActionEnterprises'; code: string };

/** Changes only the previously inspected receiver, owner target and revision. */
export async function processDelegation(
  connection: AxisModuleConnection,
  configuration: ProcessDefinitionClientConfiguration,
  target: WorkflowTarget,
  change?: {
    expectedCode: string;
    expectedRevision: number;
    enabled: boolean;
    reason: string;
  },
) {
  const value = record(
    envelopeData(
      await request(
        connection,
        '/operations/delegations/' + (change ? 'change' : 'inspect'),
        configuration,
        { method: 'POST', body: JSON.stringify({ ...target, ...change }) },
      ),
    ),
    'Workflow access',
  );
  const { revision, enabled, expectedCode } = value;
  if (
    value.scope !== target.scope ||
    value.code !== target.code ||
    (target.scope === 'ownedStarts' && value.version !== target.version) ||
    typeof expectedCode !== 'string' ||
    !expectedCode ||
    typeof enabled !== 'boolean' ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (change &&
      (enabled !== change.enabled ||
        expectedCode !== change.expectedCode ||
        revision !== change.expectedRevision + 1))
  )
    throw new Error('Workflow access could not be confirmed.');
  return {
    enabled,
    revision,
    expectedCode,
    canChange: value.canChange === true,
    participation:
      target.scope === 'remoteActionEnterprises' && value.participation === true,
  };
}
