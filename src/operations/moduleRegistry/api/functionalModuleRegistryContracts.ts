export type FunctionalModuleRegistrationState =
  | 'AVAILABLE'
  | 'REGISTERED'
  | 'DEREGISTERED';

export type FunctionalModuleRuntimeState =
  | 'ACTIVE'
  | 'OFFLINE'
  | 'DEGRADED'
  | 'INCOMPATIBLE';

/** Backend permission eligibility only; runtime readiness and command authorization remain owner checks. */
export type FunctionalModuleAllowedAction =
  | 'register'
  | 'activate'
  | 'rollback'
  | 'deactivate'
  | 'deregister'
  | 'installSampleData';
export interface FunctionalModuleRegistration {
  readonly allowedActions?: readonly FunctionalModuleAllowedAction[] | undefined;
  readonly project: string;
  readonly functionalModule: string;
  readonly displayName: string;
  readonly registeredVersion?: string | undefined;
  readonly moduleIndex?: string | undefined;
  readonly registrationState: FunctionalModuleRegistrationState;
  readonly enabled: boolean;
  readonly required: boolean;
  readonly runtimeState: FunctionalModuleRuntimeState;
  readonly technicalModules: readonly string[];
  readonly observedServers: readonly string[];
  readonly runtimeObservations: readonly FunctionalModuleRuntimeObservation[];
  readonly catalogueRevision: number;
  readonly registeredAt?: string | undefined;
  readonly lastObservedAt?: string | undefined;
  readonly activationData?: FunctionalModuleActivationData | undefined;
}

export interface FunctionalModuleRuntimeObservation {
  readonly observedServer: string;
  readonly environment?: string | undefined;
  readonly server?: string | undefined;
  readonly node?: string | undefined;
  readonly lastObservedAt?: string | undefined;
  readonly reasonCode?: string | undefined;
  readonly recoveryAction?: string | undefined;
}

export interface FunctionalModuleActivationPackage {
  readonly code: string;
  readonly classification: string;
  readonly owner: string;
  readonly required: boolean;
  readonly trigger: string;
  readonly targetModule: string;
  readonly targetServer: string;
  readonly targetDatabase: string;
  readonly operation: string;
  readonly dataType: string;
}

export interface FunctionalModuleActivationReceipt extends FunctionalModuleActivationPackage {
  readonly receiptKey: string;
  readonly status: string;
  readonly idempotent: boolean;
  readonly message: string;
  readonly executionMode?: string | undefined;
  readonly releaseStatus?: string | undefined;
  readonly importRunId?: string | undefined;
  readonly lastAttemptAt?: string | undefined;
  readonly revision?: number | undefined;
}

export interface FunctionalModuleActivationData {
  readonly action: string;
  readonly dryRun: boolean;
  readonly executionMode: string;
  readonly readiness: string;
  readonly preflight: Readonly<{
    readonly runtimeActive: boolean;
    readonly registered: boolean;
    readonly protectedModule: boolean;
    readonly dependencies: readonly string[];
    readonly dependencyStates: readonly FunctionalModuleDependencyState[];
    readonly missingDependencies: readonly string[];
    readonly blockedReasons: readonly string[];
  }>;
  readonly packages: readonly FunctionalModuleActivationPackage[];
  readonly receipts: readonly FunctionalModuleActivationReceipt[];
  readonly nextActions: readonly string[];
}

export interface FunctionalModuleDependencyState {
  readonly reason?: string | undefined;
  readonly resolution?: string | undefined;
  readonly functionalModule: string;
  readonly displayName: string;
  readonly registrationState: string;
  readonly enabled: boolean;
  readonly runtimeState: string;
  readonly satisfied: boolean;
}

export interface FunctionalModuleSelectionItem {
  readonly functionalModule: string;
  readonly expectedRevision: number;
  readonly selected: boolean;
}

export type FunctionalModuleSelectionAction =
  | 'registerActivate'
  | 'activate'
  | 'deactivate'
  | 'unchanged';

export type FunctionalModuleSelectionStatus = 'APPLIED' | 'UNCHANGED';

export interface FunctionalModuleSelectionApplyItem {
  readonly functionalModule: string;
  readonly selected: boolean;
  readonly action: FunctionalModuleSelectionAction;
  readonly status: FunctionalModuleSelectionStatus;
  readonly module: FunctionalModuleRegistration;
}

export interface FunctionalModuleSelectionApplyResult {
  readonly project: string;
  readonly applied: number;
  readonly items: readonly FunctionalModuleSelectionApplyItem[];
}

function record(value: unknown, name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${name} must be an object`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value;
}

function optionalText(value: unknown, name: string): string | undefined {
  return value === undefined || value === null ? undefined : text(value, name);
}

function boolean(value: unknown, name: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${name} must be a boolean`);
  return value;
}

function positiveInteger(value: unknown, name: string): number {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return Number(value);
}

function stringList(value: unknown, name: string): readonly string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`${name} must be a string list`);
  }
  return Object.freeze([...new Set(value as string[])]);
}

function optionalStringList(value: unknown, name: string): readonly string[] {
  return value === undefined || value === null
    ? Object.freeze([])
    : stringList(value, name);
}

function optionalString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseActivationPackage(
  value: unknown,
  name: string,
): FunctionalModuleActivationPackage {
  const item = record(value, name);
  return Object.freeze({
    code: text(item.code, `${name} code`),
    classification: optionalString(item.classification),
    owner: optionalString(item.owner),
    required:
      typeof item.required === 'boolean'
        ? item.required
        : boolean(item.required, `${name} required flag`),
    trigger: optionalString(item.trigger),
    targetModule: optionalString(item.targetModule),
    targetServer: optionalString(item.targetServer),
    targetDatabase: optionalString(item.targetDatabase),
    operation: optionalString(item.operation),
    dataType: optionalString(item.dataType),
  });
}

function parseActivationReceipt(
  value: unknown,
  name: string,
): FunctionalModuleActivationReceipt {
  const item = record(value, name);
  return Object.freeze({
    ...parseActivationPackage(value, name),
    receiptKey: text(item.receiptKey, `${name} receipt key`),
    status: text(item.status, `${name} status`),
    idempotent:
      typeof item.idempotent === 'boolean'
        ? item.idempotent
        : boolean(item.idempotent, `${name} idempotent flag`),
    message: optionalString(item.message),
    executionMode:
      item.executionMode === undefined ? undefined : optionalString(item.executionMode),
    releaseStatus:
      item.releaseStatus === undefined ? undefined : optionalString(item.releaseStatus),
    importRunId:
      item.importRunId === undefined ? undefined : optionalString(item.importRunId),
    lastAttemptAt:
      item.lastAttemptAt === undefined ? undefined : optionalString(item.lastAttemptAt),
    revision: item.revision === undefined ? undefined : Number(item.revision),
  });
}

function parseDependencyState(
  value: unknown,
  name: string,
): FunctionalModuleDependencyState {
  const item = record(value, name);
  return Object.freeze({
    reason: optionalString(item.reason),
    resolution: optionalString(item.resolution),
    functionalModule: text(item.functionalModule, `${name} functional module`),
    displayName: text(item.displayName, `${name} display name`),
    registrationState: text(item.registrationState, `${name} registration state`),
    enabled: boolean(item.enabled, `${name} enabled flag`),
    runtimeState: text(item.runtimeState, `${name} runtime state`),
    satisfied: boolean(item.satisfied, `${name} satisfied flag`),
  });
}

function parseRuntimeObservation(
  value: unknown,
  name: string,
): FunctionalModuleRuntimeObservation {
  const item = record(value, name);
  return Object.freeze({
    observedServer: text(item.observedServer, `${name} observed server`),
    environment: optionalText(item.environment, `${name} environment`),
    server: optionalText(item.server, `${name} server`),
    node: optionalText(item.node, `${name} node`),
    lastObservedAt: optionalText(item.lastObservedAt, `${name} last observed at`),
    reasonCode: optionalText(item.reasonCode, `${name} reason code`),
    recoveryAction: optionalText(item.recoveryAction, `${name} recovery action`),
  });
}

function parseActivationData(value: unknown): FunctionalModuleActivationData {
  const item = record(value, 'Functional-module activation data');
  const preflight = record(item.preflight, 'Functional-module activation preflight');
  return Object.freeze({
    action: text(item.action, 'Activation action'),
    dryRun: boolean(item.dryRun, 'Activation dry-run flag'),
    executionMode: text(item.executionMode, 'Activation execution mode'),
    readiness: text(item.readiness, 'Activation readiness'),
    preflight: Object.freeze({
      runtimeActive: boolean(preflight.runtimeActive, 'Activation runtime active'),
      registered: boolean(preflight.registered, 'Activation registered flag'),
      protectedModule: boolean(
        preflight.protectedModule,
        'Activation protected-module flag',
      ),
      dependencies: optionalStringList(
        preflight.dependencies,
        'Activation dependencies',
      ),
      dependencyStates: Object.freeze(
        Array.isArray(preflight.dependencyStates)
          ? preflight.dependencyStates.map((dependency, index) =>
              parseDependencyState(
                dependency,
                `Activation dependency ${String(index)}`,
              ),
            )
          : [],
      ),
      missingDependencies: optionalStringList(
        preflight.missingDependencies,
        'Activation missing dependencies',
      ),
      blockedReasons: optionalStringList(
        preflight.blockedReasons,
        'Activation blocked reasons',
      ),
    }),
    packages: Object.freeze(
      Array.isArray(item.packages)
        ? item.packages.map((pack, index) =>
            parseActivationPackage(pack, `Activation package ${String(index)}`),
          )
        : [],
    ),
    receipts: Object.freeze(
      Array.isArray(item.receipts)
        ? item.receipts.map((receipt, index) =>
            parseActivationReceipt(receipt, `Activation receipt ${String(index)}`),
          )
        : [],
    ),
    nextActions: stringList(item.nextActions, 'Activation next actions'),
  });
}

function registrationState(value: unknown): FunctionalModuleRegistrationState {
  if (!['AVAILABLE', 'REGISTERED', 'DEREGISTERED'].includes(String(value))) {
    throw new Error('Functional-module registration state is unsupported');
  }
  return value as FunctionalModuleRegistrationState;
}

function runtimeState(value: unknown): FunctionalModuleRuntimeState {
  if (!['ACTIVE', 'OFFLINE', 'DEGRADED', 'INCOMPATIBLE'].includes(String(value))) {
    throw new Error('Functional-module runtime state is unsupported');
  }
  return value as FunctionalModuleRuntimeState;
}

/** Missing authority metadata is read-only; unknown or repeated actions reject the owner response. */
function parseAllowedActions(value: unknown): readonly FunctionalModuleAllowedAction[] {
  if (value === undefined) return Object.freeze([]);
  const allowed = [
    'register',
    'activate',
    'rollback',
    'deactivate',
    'deregister',
    'installSampleData',
  ];
  if (
    !Array.isArray(value) ||
    value.some((action) => typeof action !== 'string' || !allowed.includes(action)) ||
    new Set(value).size !== value.length
  )
    throw new Error('Module Registry action eligibility is invalid');
  return Object.freeze(value as FunctionalModuleAllowedAction[]);
}

/** Validate a registration record before displaying its lifecycle state. */
export function parseFunctionalModuleRegistration(
  value: unknown,
  name = 'Functional-module registration',
): FunctionalModuleRegistration {
  const item = record(value, name);
  const functionalModule = text(item.functionalModule, `${name} module identity`);
  return Object.freeze({
    allowedActions: parseAllowedActions(item.allowedActions),
    project: text(item.project, `${functionalModule} project`),
    functionalModule,
    displayName: text(item.displayName, `${functionalModule} display name`),
    registeredVersion: optionalText(
      item.registeredVersion,
      `${functionalModule} version`,
    ),
    moduleIndex: optionalText(item.moduleIndex, `${functionalModule} module index`),
    registrationState: registrationState(item.registrationState),
    enabled: boolean(item.enabled, `${functionalModule} enabled flag`),
    required: boolean(item.required, `${functionalModule} required flag`),
    runtimeState: runtimeState(item.runtimeState),
    technicalModules: stringList(
      item.technicalModules,
      `${functionalModule} technical modules`,
    ),
    observedServers: stringList(
      item.observedServers,
      `${functionalModule} observed servers`,
    ),
    runtimeObservations: Object.freeze(
      Array.isArray(item.runtimeObservations)
        ? item.runtimeObservations.map((observation, index) =>
            parseRuntimeObservation(
              observation,
              `${functionalModule} runtime observation ${String(index)}`,
            ),
          )
        : optionalStringList(
            item.observedServers,
            `${functionalModule} observed servers`,
          ).map((observedServer) => Object.freeze({ observedServer })),
    ),
    catalogueRevision: positiveInteger(
      item.catalogueRevision,
      `${functionalModule} catalogue revision`,
    ),
    registeredAt: optionalText(item.registeredAt, `${functionalModule} registered at`),
    lastObservedAt: optionalText(
      item.lastObservedAt,
      `${functionalModule} last observed at`,
    ),
    activationData:
      item.activationData === undefined
        ? undefined
        : parseActivationData(item.activationData),
  });
}

/** Decode functional module choices from the catalogue response. */
export function parseFunctionalModuleCatalogue(
  value: unknown,
): readonly FunctionalModuleRegistration[] {
  const data = record(value, 'Functional-module catalogue');
  if (!Array.isArray(data.items)) {
    throw new Error('Functional-module catalogue items must be a list');
  }
  return Object.freeze(
    data.items.map((item, index) =>
      parseFunctionalModuleRegistration(
        item,
        `Functional-module item ${String(index)}`,
      ),
    ),
  );
}

function selectionAction(value: unknown): FunctionalModuleSelectionAction {
  if (
    !['registerActivate', 'activate', 'deactivate', 'unchanged'].includes(String(value))
  ) {
    throw new Error('Functional-module selection action is unsupported');
  }
  return value as FunctionalModuleSelectionAction;
}

function selectionStatus(value: unknown): FunctionalModuleSelectionStatus {
  if (!['APPLIED', 'UNCHANGED'].includes(String(value))) {
    throw new Error('Functional-module selection status is unsupported');
  }
  return value as FunctionalModuleSelectionStatus;
}

/** Validate the owner response to a change in module selection. */
export function parseFunctionalModuleSelectionApplyResult(
  value: unknown,
): FunctionalModuleSelectionApplyResult {
  const data = record(value, 'Functional-module selection result');
  if (!Array.isArray(data.items)) {
    throw new Error('Functional-module selection result items must be a list');
  }
  return Object.freeze({
    project: text(data.project, 'Functional-module selection project'),
    applied: Number(data.applied ?? 0),
    items: Object.freeze(
      data.items.map((item, index) => {
        const recordItem = record(
          item,
          `Functional-module selection item ${String(index)}`,
        );
        const functionalModule = text(
          recordItem.functionalModule,
          `Functional-module selection item ${String(index)} identity`,
        );
        return Object.freeze({
          functionalModule,
          selected: boolean(
            recordItem.selected,
            `Functional-module selection item ${String(index)} selected flag`,
          ),
          action: selectionAction(recordItem.action),
          status: selectionStatus(recordItem.status),
          module: parseFunctionalModuleRegistration(
            recordItem.module,
            `Functional-module selection item ${functionalModule} module`,
          ),
        });
      }),
    ),
  });
}
