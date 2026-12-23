import { envelopeData } from '../../app/backendWorkspaceClient';
import {
  parseWorkbenchSchemaDiscovery,
  type AxisWorkbenchSchemaDiscovery,
  type AxisModuleConnection,
} from '../../bootstrap/publicBootstrap';
import { workbenchCommandKey } from '../record/workbenchCommand';
import type { AxisNavigationLifecycleAction } from '../../bootstrap/publicBootstrap';
import {
  parseWorkbenchRecordPage,
  parseWorkbenchApiOperations,
  type WorkbenchApiOperations,
  parseWorkbenchDeleteImpact,
  parseWorkbenchSchema,
  type WorkbenchDeleteImpact,
  parseWorkbenchSchemaList,
  type WorkbenchRecord,
  type WorkbenchRecordPage,
  type WorkbenchRecordQuery,
  type WorkbenchSchema,
} from './workbenchContracts';

export interface WorkbenchClientConfiguration {
  readonly accessToken: string;
  readonly enterpriseCode: string;
  readonly timeoutMs: number;
  /** Local owner adapter only; never populated from executable backend metadata. */
  readonly ownerFetch?: typeof fetch;
}

export class WorkbenchRequestError extends Error {
  readonly code: string | undefined;
  readonly status: number;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'WorkbenchRequestError';
    this.status = status;
    this.code = code;
  }
}

async function responseError(response: Response): Promise<WorkbenchRequestError> {
  let code: string | undefined;
  let message = `Workbench request returned HTTP ${String(response.status)}`;
  try {
    const value: unknown = await response.json();
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const body = value as Record<string, unknown>;
      if (typeof body.code === 'string') code = body.code;
      if (
        typeof body.message === 'string' &&
        body.message.trim().length > 0 &&
        body.message.length <= 500
      ) {
        message = body.message;
      }
    }
  } catch {
    // Keep the bounded HTTP fallback when the backend did not return JSON.
  }
  return new WorkbenchRequestError(response.status, message, code);
}

/** A generated response must carry one acknowledged result, even for removal. */
function envelopeResult(value: unknown, expectedCode?: string): unknown {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    (!('result' in value) && !('data' in value)) ||
    (expectedCode && (!('code' in value) || value.code !== expectedCode))
  )
    throw new Error('Workbench returned an invalid response envelope');
  return envelopeData(value);
}

/** The generated remove owner reports one affected count for the unique identities. */
function confirmRemoval(value: unknown, expected: number) {
  const uncertain = () =>
    new Error(
      'Deletion could not be confirmed. Inspect the selected records before trying again.',
    );
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw uncertain();
  const receipt = value as Record<string, unknown>;
  if (
    receipt.acknowledged === false ||
    receipt.failed === true ||
    receipt.success === false ||
    receipt.error ||
    receipt.writeConcernError ||
    (receipt.ok !== undefined && receipt.ok !== 1) ||
    ['errors', 'writeErrors', 'writeConcernErrors'].some((key) => {
      const issues = receipt[key];
      return issues !== undefined && (!Array.isArray(issues) || issues.length > 0);
    }) ||
    (receipt.deletedCount ?? receipt.n) !== expected ||
    ('deletedCount' in receipt && receipt.deletedCount !== expected) ||
    ('n' in receipt && receipt.n !== expected)
  )
    throw uncertain();
}

function safeSegment(value: string, name: string): string {
  if (!/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(value)) {
    throw new Error(`${name} is invalid`);
  }
  return encodeURIComponent(value);
}

function normalizeDateValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T00:00:00.000Z`).toISOString();
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function normalizeGeneratedCrudModel(
  schema: Pick<WorkbenchSchema, 'fields' | 'concurrency'>,
  model: Readonly<Record<string, unknown>>,
  operation: 'create' | 'update' = 'create',
): Readonly<Record<string, unknown>> {
  const dateFields = new Set(
    schema.fields
      .filter((field) => field.type.toLowerCase() === 'date')
      .map((field) => field.name),
  );
  const managedField = schema.concurrency?.managed
    ? schema.concurrency.field
    : undefined;
  const updateProtected = new Set(
    operation === 'update'
      ? schema.fields
          .filter((field) => field.readOnlyOnUpdate)
          .map((field) => field.name)
      : [],
  );
  if (dateFields.size === 0 && !managedField && updateProtected.size === 0)
    return model;
  const normalized = Object.fromEntries(
    Object.entries(model)
      .filter(([key]) => key !== managedField && !updateProtected.has(key))
      .map(([key, value]) => [
        key,
        dateFields.has(key) ? normalizeDateValue(value) : value,
      ]),
  );
  return Object.freeze(normalized);
}

/**
 * Accept one persisted model from the owner's supported mutation envelopes.
 * Counts and acknowledgements cannot replace the selected record or its revision.
 * An invalid success response is not retried: the write may already have applied.
 */
function mutationRecord(schema: WorkbenchSchema, result: unknown): WorkbenchRecord {
  const invalid = () =>
    new Error(
      'Write response did not return one usable persisted record; reload before retrying',
    );
  const identityField =
    schema.fields.find((field) => field.primary)?.name ?? schema.displayProperty;
  const hasIdentity = (value: Record<string, unknown>) => {
    const identity = value[identityField];
    return (
      (typeof identity === 'string' && identity.trim().length > 0) ||
      (typeof identity === 'number' && Number.isFinite(identity)) ||
      typeof identity === 'boolean'
    );
  };
  let record: unknown = result;
  if (Array.isArray(result)) {
    if (result.length !== 1) throw invalid();
    record = result[0];
  } else if (typeof result === 'object' && result !== null) {
    const wrapper = result as Record<string, unknown>;
    if (!hasIdentity(wrapper) && 'models' in wrapper) {
      if (
        !Array.isArray(wrapper.models) ||
        wrapper.models.length !== 1 ||
        wrapper.acknowledged === false ||
        wrapper.failed === true ||
        wrapper.success === false ||
        wrapper.error ||
        (wrapper.matchedCount !== undefined && wrapper.matchedCount !== 1)
      )
        throw invalid();
      record = wrapper.models[0];
    }
  }
  if (typeof record !== 'object' || record === null || Array.isArray(record))
    throw invalid();
  const persisted = record as Record<string, unknown>;
  if (!hasIdentity(persisted)) throw invalid();
  if (schema.concurrency?.managed) {
    const revision = persisted[schema.concurrency.field];
    if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)
      throw invalid();
  }
  return Object.freeze({ ...persisted });
}

async function request(
  connection: AxisModuleConnection,
  path: string,
  configuration: WorkbenchClientConfiguration,
  options: RequestInit = {},
  fetchImplementation: typeof fetch = fetch,
  expectedCode?: string,
  apiVersion = 'v0',
): Promise<unknown> {
  const endpoint = new URL(connection.endpoint);
  if (!['http:', 'https:'].includes(endpoint.protocol)) {
    throw new Error('Workbench module endpoint is invalid');
  }
  const controller = new AbortController();
  const upstreamSignal = options.signal;
  const abortFromUpstream = () => controller.abort();
  if (upstreamSignal?.aborted) {
    controller.abort();
  } else {
    upstreamSignal?.addEventListener('abort', abortFromUpstream, { once: true });
  }
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    configuration.timeoutMs,
  );
  try {
    const callerHeaders = new Headers(options.headers);
    const response = await (configuration.ownerFetch ?? fetchImplementation)(
      new URL(`${endpoint.toString().replace(/\/$/, '')}/${apiVersion}${path}`),
      {
        ...options,
        headers: new Headers({
          Accept: 'application/json',
          Authorization: `Bearer ${configuration.accessToken}`,
          'x-enterprise-code': configuration.enterpriseCode,
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...Object.fromEntries(callerHeaders.entries()),
        }),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      },
    );
    if (!response.ok) {
      throw await responseError(response);
    }
    return envelopeResult(await response.json(), expectedCode);
  } catch (error: unknown) {
    if (upstreamSignal?.aborted) throw new Error('Workbench request cancelled');
    if (controller.signal.aborted) throw new Error('Workbench request timed out');
    throw error instanceof Error ? error : new Error('Workbench request failed');
  } finally {
    globalThis.clearTimeout(timeout);
    upstreamSignal?.removeEventListener('abort', abortFromUpstream);
  }
}

export interface WorkbenchSchemaDiscoveryResult {
  readonly schemas: readonly WorkbenchSchema[];
  readonly unavailableSources: readonly string[];
}

/** Preserves partial discovery coverage without returning private response errors. */
export async function discoverWorkbenchSchemas(
  connections: readonly AxisModuleConnection[],
  configuration: WorkbenchClientConfiguration,
  fetchImplementation: typeof fetch = fetch,
  ownerDiscovery?: Readonly<{
    moduleName: string;
    descriptor: AxisWorkbenchSchemaDiscovery;
  }>,
): Promise<WorkbenchSchemaDiscoveryResult> {
  const discovery = ownerDiscovery
    ? parseWorkbenchSchemaDiscovery(ownerDiscovery.descriptor)
    : undefined;
  const selectedConnections = ownerDiscovery
    ? connections.filter(
        (connection) => connection.moduleName === ownerDiscovery.moduleName,
      )
    : connections;
  if (ownerDiscovery && selectedConnections.length === 0) {
    throw new Error('Owner schema discovery connection is unavailable');
  }
  const results = await Promise.allSettled(
    selectedConnections.map(async (connection) => {
      const schemas = parseWorkbenchSchemaList(
        await request(
          connection,
          discovery?.path ?? '/schemas',
          configuration,
          {},
          fetchImplementation,
          undefined,
          discovery?.apiVersion ?? 'v0',
        ),
      );
      if (
        ownerDiscovery &&
        schemas.some((schema) => schema.moduleName !== ownerDiscovery.moduleName)
      ) {
        throw new Error('Owner schema discovery returned a foreign module');
      }
      return schemas.map((schema) =>
        Object.freeze({
          ...schema,
          connectionModuleName: connection.moduleName,
          connectionInstanceId: connection.instanceId,
          connectionServer: connection.server,
          connectionEnvironment: connection.environment,
        }),
      );
    }),
  );
  const schemas = results.flatMap((result) =>
    result.status === 'fulfilled' ? [...result.value] : [],
  );
  if (schemas.length === 0 && results.some((result) => result.status === 'rejected')) {
    throw new Error('Authorized schema discovery is currently unavailable');
  }
  const uniqueSchemas = new Map<string, WorkbenchSchema>();
  schemas.forEach((schema) => {
    const key = [
      schema.moduleName,
      schema.schemaName,
      schema.connectionModuleName ?? schema.moduleName,
      schema.connectionInstanceId ?? '',
      schema.connectionServer ?? '',
      schema.connectionEnvironment ?? '',
    ].join(':');
    const existing = uniqueSchemas.get(key);
    const schemaIsOwnerConnection = schema.connectionModuleName === schema.moduleName;
    const existingIsOwnerConnection =
      existing?.connectionModuleName === existing?.moduleName;
    if (
      !existing ||
      (schemaIsOwnerConnection && !existingIsOwnerConnection) ||
      (schema.connectionServer?.includes('Staged') === true &&
        existing.connectionServer?.includes('Staged') !== true &&
        schemaIsOwnerConnection === existingIsOwnerConnection)
    ) {
      uniqueSchemas.set(key, schema);
    }
  });
  return Object.freeze({
    unavailableSources: Object.freeze(
      selectedConnections.flatMap((connection, index) => {
        const result = results[index];
        if (result?.status !== 'rejected') return [];
        // Generic discovery includes non-schema modules and unreadable runtimes.
        // Confirmed exclusions are different from lost or invalid metadata.
        if (
          result.reason instanceof WorkbenchRequestError &&
          [403, 404, 405].includes(result.reason.status)
        )
          return [];
        return [
          `${connection.moduleName} / ${connection.server ?? connection.instanceId} / ${connection.environment}`,
        ];
      }),
    ),
    schemas: Object.freeze(
      [...uniqueSchemas.values()].sort(
        (left, right) =>
          left.label.localeCompare(right.label) ||
          left.moduleName.localeCompare(right.moduleName),
      ),
    ),
  });
}

/** Existing record consumers retain the canonical schema-array contract. */
export async function loadWorkbenchSchemas(
  ...args: Parameters<typeof discoverWorkbenchSchemas>
): Promise<readonly WorkbenchSchema[]> {
  return (await discoverWorkbenchSchemas(...args)).schemas;
}

/** Use an advertised route exactly once; compatibility fallback applies only to absent metadata. */
function generatedRequest(
  connection: AxisModuleConnection,
  schema: Pick<WorkbenchSchema, 'apiOperations' | 'recordApi'>,
  operation: keyof WorkbenchApiOperations,
  defaultPath: string,
  configuration: WorkbenchClientConfiguration,
  options: RequestInit,
  fetchImplementation: typeof fetch,
): Promise<unknown> {
  if (operation !== 'capabilities' && schema.recordApi?.available === false)
    throw new Error(schema.recordApi.message);
  const route =
    schema.apiOperations === undefined
      ? undefined
      : parseWorkbenchApiOperations(schema.apiOperations)[operation];
  if (route?.active === false) throw new Error('Schema API operation is unavailable');
  return request(
    connection,
    route?.path ?? defaultPath,
    configuration,
    { ...options, ...(route ? { method: route.method } : {}) },
    fetchImplementation,
    operation === 'delete'
      ? 'SUC_DEL_00000'
      : operation === 'bulk'
        ? 'SUC_DBS_00000'
        : undefined,
    route?.apiVersion ?? 'v0',
  ).catch((error: unknown) => {
    if (
      ['create', 'update', 'delete', 'bulk'].includes(operation) &&
      (!(error instanceof WorkbenchRequestError) || error.status >= 500)
    ) {
      const recovery =
        'The write outcome could not be confirmed. Keep your inputs and inspect the saved records before submitting again.';
      if (error instanceof WorkbenchRequestError)
        throw new WorkbenchRequestError(
          error.status,
          `${error.message} ${recovery}`,
          error.code,
        );
      throw new Error(recovery, { cause: error });
    }
    if (!(error instanceof WorkbenchRequestError))
      throw new Error(
        'The requested data could not be loaded. Try again to reconnect.',
        { cause: error },
      );
    throw error;
  });
}

/** Discover generated record capabilities for the chosen connection. */
export async function loadGeneratedSchemaCapabilities(
  connection: AxisModuleConnection,
  schema: Pick<WorkbenchSchema, 'schemaName' | 'apiOperations'>,
  configuration: WorkbenchClientConfiguration,
  fetchImplementation: typeof fetch = fetch,
): Promise<WorkbenchSchema> {
  const schemaName = safeSegment(schema.schemaName, 'Workbench schema name');
  const capabilitiesResult = await generatedRequest(
    connection,
    schema,
    'capabilities',
    `/schemas/${schemaName}`,
    configuration,
    {},
    fetchImplementation,
  );
  const capabilities = parseWorkbenchSchema(capabilitiesResult);
  return Object.freeze({
    ...capabilities,
    connectionModuleName: connection.moduleName,
    connectionInstanceId: connection.instanceId,
    connectionServer: connection.server,
    connectionEnvironment: connection.environment,
  });
}

/** Read records matching the selected schema query. */
export async function loadWorkbenchRecords(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  configuration: WorkbenchClientConfiguration,
  query: WorkbenchRecordQuery,
  fetchImplementation: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<WorkbenchRecordPage> {
  const schemaName = safeSegment(schema.schemaName, 'Workbench schema name');
  return parseWorkbenchRecordPage(
    await generatedRequest(
      connection,
      schema,
      'search',
      `/${schemaName}/safe-search`,
      configuration,
      {
        method: 'POST',
        body: JSON.stringify({ query }),
        ...(signal ? { signal } : {}),
      },
      fetchImplementation,
    ),
  );
}

/** Submit a new record to the selected schema owner. */
export async function createWorkbenchRecord(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  model: Readonly<Record<string, unknown>>,
  configuration: WorkbenchClientConfiguration,
  fetchImplementation: typeof fetch = fetch,
): Promise<WorkbenchRecord> {
  if (schema.form?.createOperation && schema.operations.includes('create')) {
    const result = await executeWorkbenchAggregate(
      connection,
      schema,
      schema.form.createOperation,
      { model },
      configuration,
      workbenchCommandKey(model),
      fetchImplementation,
    );
    if (!result || typeof result !== 'object' || Array.isArray(result))
      throw new Error('Business setup did not return a record');
    return Object.freeze({ ...(result as Record<string, unknown>) });
  }
  if (
    schema.mutationMode !== 'GENERATED_CRUD' ||
    !schema.operations.includes('create')
  ) {
    throw new Error('This schema does not allow generated record creation');
  }
  const normalizedModel = normalizeGeneratedCrudModel(schema, model);
  const result = await generatedRequest(
    connection,
    schema,
    'create',
    `/${safeSegment(schema.schemaName, 'Workbench schema name')}`,
    configuration,
    {
      method: 'PUT',
      body: JSON.stringify(normalizedModel),
      headers: { 'Idempotency-Key': workbenchCommandKey(model) },
    },
    fetchImplementation,
  );
  return mutationRecord(schema, result);
}

/** Send changes for an existing record to its owner. */
export async function updateWorkbenchRecord(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  original: WorkbenchRecord,
  model: Readonly<Record<string, unknown>>,
  configuration: WorkbenchClientConfiguration,
  fetchImplementation: typeof fetch = fetch,
): Promise<WorkbenchRecord> {
  if (
    schema.mutationMode !== 'GENERATED_CRUD' ||
    !schema.operations.includes('update')
  ) {
    throw new Error('This schema does not allow generated record updates');
  }
  const identity = recordIdentity(schema, original);
  const normalizedModel = normalizeGeneratedCrudModel(schema, model, 'update');
  const result = await generatedRequest(
    connection,
    schema,
    'update',
    `/${safeSegment(schema.schemaName, 'Workbench schema name')}`,
    configuration,
    {
      method: 'PATCH',
      headers: { 'Idempotency-Key': workbenchCommandKey(model) },
      body: JSON.stringify({
        query: identity,
        model: normalizedModel,
        options: { recursive: false, returnModified: true },
      }),
    },
    fetchImplementation,
  );
  const saved = mutationRecord(schema, result);
  const key =
    schema.fields.find((field) => field.primary)?.name ?? schema.displayProperty;
  if (saved[key] !== (normalizedModel[key] ?? identity[key]))
    throw new Error(
      'The persisted record does not match this update. Inspect the original record before retrying.',
    );
  return saved;
}

/** Request deletion of a selected record through the schema owner. */
export async function deleteWorkbenchRecord(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  original: WorkbenchRecord,
  configuration: WorkbenchClientConfiguration,
  idempotencyKey: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  if (
    schema.mutationMode !== 'GENERATED_CRUD' ||
    !schema.operations.includes('delete')
  ) {
    throw new Error('This schema does not allow generated record deletion');
  }
  const result = await generatedRequest(
    connection,
    schema,
    'delete',
    `/${safeSegment(schema.schemaName, 'Workbench schema name')}`,
    configuration,
    {
      method: 'DELETE',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ query: recordIdentity(schema, original) }),
    },
    fetchImplementation,
  );
  confirmRemoval(result, 1);
}

function recordIdentity(
  schema: WorkbenchSchema,
  original: WorkbenchRecord,
): Readonly<Record<string, string | number | boolean>> {
  const identityField =
    schema.fields.find((field) => field.primary)?.name ?? schema.displayProperty;
  const identity = original[identityField];
  if (
    !(typeof identity === 'string' && identity.trim()) &&
    !(typeof identity === 'number' && Number.isFinite(identity)) &&
    typeof identity !== 'boolean'
  ) {
    throw new Error('This record does not expose a safe identity');
  }
  const result: Record<string, string | number | boolean> = {
    [identityField]: identity,
  };
  if (schema.concurrency?.mode === 'COMPARE_AND_SET') {
    const revision =
      original[schema.concurrency.field] ??
      (schema.concurrency.managed ? 0 : undefined);
    if (typeof revision !== 'string' && typeof revision !== 'number') {
      throw new Error('This record does not expose its concurrency revision');
    }
    result[schema.concurrency.field] = revision;
  }
  return Object.freeze(result);
}

/** Retrieve relationship impact before confirming a deletion. */
export async function previewWorkbenchDeleteImpact(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  original: WorkbenchRecord,
  configuration: WorkbenchClientConfiguration,
  fetchImplementation: typeof fetch = fetch,
): Promise<WorkbenchDeleteImpact> {
  const schemaName = safeSegment(schema.schemaName, 'Workbench schema name');
  const body = JSON.stringify({ identity: recordIdentity(schema, original) });
  return parseWorkbenchDeleteImpact(
    await generatedRequest(
      connection,
      schema,
      'deleteImpact',
      `/${schemaName}/delete-impact`,
      configuration,
      { method: 'POST', body },
      fetchImplementation,
    ),
  );
}

/** Submit the selected record identifiers for bulk deletion. */
export async function bulkDeleteWorkbenchRecords(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  records: readonly WorkbenchRecord[],
  configuration: WorkbenchClientConfiguration,
  idempotencyKey: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  if (
    !schema.bulkCapabilities?.operations.includes('DELETE') ||
    records.length === 0 ||
    records.length > schema.bulkCapabilities.maximumItems
  ) {
    throw new Error('Bulk delete is not available for this selection');
  }
  const identities = records.map((record) => recordIdentity(schema, record));
  const distinct = new Set(identities.map((identity) => JSON.stringify(identity)));
  const result = await generatedRequest(
    connection,
    schema,
    'bulk',
    `/${safeSegment(schema.schemaName, 'Workbench schema name')}/bulk`,
    configuration,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        operation: 'DELETE',
        identities,
      }),
    },
    fetchImplementation,
  );
  confirmRemoval(envelopeResult(result, 'SUC_DEL_00000'), distinct.size);
}

/** Request an available lifecycle transition for a record. */
export async function executeWorkbenchLifecycleAction(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  action: AxisNavigationLifecycleAction,
  record: WorkbenchRecord,
  configuration: WorkbenchClientConfiguration,
  idempotencyKey: string,
  input: Readonly<Record<string, string>> = {},
  fetchImplementation: typeof fetch = fetch,
): Promise<unknown> {
  if (!action.operationRoute) {
    throw new Error('Lifecycle action does not declare a backend operation route');
  }
  const operationRoute = action.operationRoute.replace(
    /:([A-Za-z][A-Za-z0-9._-]*)/g,
    (_match, name: string) => {
      const value = input[name] ?? record[name];
      if (typeof value !== 'string' && typeof value !== 'number') {
        throw new Error(`Lifecycle action route value ${name} is unavailable`);
      }
      return encodeURIComponent(String(value));
    },
  );
  const payloadInput = Object.fromEntries(
    Object.entries(input).map(([name, value]) => {
      const descriptor = action.inputFields?.find((field) => field.name === name);
      if (descriptor?.type !== 'JSON') return [name, value];
      try {
        return [name, JSON.parse(value) as unknown];
      } catch {
        throw new Error(`Lifecycle action input ${name} must be valid JSON`);
      }
    }),
  );
  const method = action.httpMethod ?? 'POST';
  const body =
    method === 'GET'
      ? undefined
      : JSON.stringify({
          actionId: action.id,
          identity: recordIdentity(schema, record),
          model: record,
          idempotencyKey,
          ...payloadInput,
        });
  return request(
    connection,
    operationRoute,
    configuration,
    {
      method,
      headers: { 'Idempotency-Key': idempotencyKey },
      ...(body === undefined ? {} : { body }),
    },
    fetchImplementation,
  );
}

/** Run the selected aggregation against the current record scope. */
export async function executeWorkbenchAggregate(
  connection: AxisModuleConnection,
  schema: WorkbenchSchema,
  operation: string,
  payload: Readonly<Record<string, unknown>>,
  configuration: WorkbenchClientConfiguration,
  idempotencyKey: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<unknown> {
  const operationDefinition = schema.aggregateOperations?.find(
    (candidate) => candidate.name === operation,
  );
  if (!operationDefinition?.api) throw new Error('Owning business API is unavailable');
  const route = parseWorkbenchApiOperations({ bulk: operationDefinition.api }).bulk;
  if (!route || !route.active) throw new Error('Owning business API is unavailable');
  return request(
    connection,
    route.path,
    configuration,
    {
      method: route.method,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    },
    fetchImplementation,
    undefined,
    route.apiVersion,
  );
}
