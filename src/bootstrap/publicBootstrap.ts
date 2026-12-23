import { isOwnerResponse } from '../runtime/ownerResponse';
import type { DocumentationGuideKind } from './documentationGuides';
import { parseApplicationSetupPlan } from '../operations/setupAccelerators/api/applicationSetupPlan';
import {
  parseApplicationReadinessScheduling,
  type ApplicationReadinessScheduling,
} from '../operations/setupAccelerators/api/applicationStatusQueue';
import {
  parseBusinessAccessContract,
  parseBusinessAccessEditorContract,
  type BusinessAccessContract,
  type BusinessAccessEditorContract,
} from '../operations/enterprise/api/businessAccessContract';
import {
  parseEnterpriseSetupDescriptor,
  type EnterpriseSetupDescriptor,
} from '../operations/enterprise/api/enterpriseSetupDescriptor';
import {
  parseApplicationVisual,
  type ApplicationVisual,
} from '../operations/setupAccelerators/api/applicationVisual';

export interface AxisPublicBootstrap {
  readonly invitedEmployeeRegistrationAvailable?: boolean;
  readonly contractVersion: number;
  readonly clientContractVersion: number;
  readonly endpoints: {
    readonly profile: string;
    readonly cms: string;
    readonly localization?: string | undefined;
  };
  readonly uiComposition: {
    readonly site: string;
    readonly catalog: string;
    readonly defaultPublicPage: string;
    readonly defaultAuthenticatedPage: string;
    readonly locale: string;
    readonly supportedLocales: readonly string[];
    readonly fallbackLocales: readonly string[];
    readonly channel: string;
    readonly fallbackMode: 'STATIC_RECOVERY_SHELL';
  };
}

export interface AxisEmployeePolicy {
  readonly contractVersion: number;
  readonly screenLockEnabled: boolean;
  readonly idleTimeoutSeconds: number;
  readonly recentNavigationLimit: number;
  readonly revision: number;
  readonly source: 'DEFAULT' | 'PERSISTED';
  readonly sessionRecoveryPresentation?: {
    readonly lockedMessage: string;
    readonly expiredMessage: string;
  };
}

export type AxisModuleAvailability = 'UP' | 'DEGRADED' | 'UNAVAILABLE' | 'UNKNOWN';
export type AxisNavigationFeatureState = 'ACTIVE' | 'PREVIEW' | 'DISABLED' | 'HIDDEN';

export interface AxisNavigationGroup {
  readonly id: string;
  readonly label: string;
  readonly labelKey?: string | undefined;
  readonly order: number;
}

export interface AxisNavigationBadgeProvider {
  readonly moduleName: string;
  readonly operationId: string;
}

export interface AxisWorkbenchTarget {
  readonly moduleName: string;
  readonly schemaName: string;
  readonly mode?: 'create' | undefined;
  readonly governanceService?: string | undefined;
  readonly authoringModelRoute?: string | undefined;
  readonly validationRoute?: string | undefined;
  readonly renderProjectionRoute?: string | undefined;
  readonly searchRoute?: string | undefined;
  readonly publicationHandoffRoute?: string | undefined;
  readonly migrationPlanRoute?: string | undefined;
}

export interface AxisWorkbenchPresentationQuickFilter {
  readonly id: string;
  readonly label: string;
  readonly field: string;
  readonly value?: string | undefined;
  readonly values?: readonly string[] | undefined;
  readonly order: number;
}

export interface AxisWorkbenchPresentationRecoveryAction {
  readonly id: string;
  readonly label: string;
  readonly ownerModule: string;
  readonly strategy: string;
  readonly handlerAction: string;
  readonly summary?: string | undefined;
  readonly order: number;
}

export interface AxisWorkbenchSchemaDiscovery {
  readonly path: string;
  readonly apiVersion: string;
}

/** Discovery selects an inert same-module GET path, never authority or headers. */
export function parseWorkbenchSchemaDiscovery(
  value: unknown,
): AxisWorkbenchSchemaDiscovery {
  const discovery = record(value, 'Workbench schema discovery');
  if (
    Object.keys(discovery).sort().join(',') !== 'apiVersion,path' ||
    typeof discovery.path !== 'string' ||
    discovery.path.length > 256 ||
    !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(discovery.path) ||
    typeof discovery.apiVersion !== 'string' ||
    !/^v[0-9]{1,3}$/.test(discovery.apiVersion)
  ) {
    throw new Error('Workbench schema discovery is invalid');
  }
  return Object.freeze({ path: discovery.path, apiVersion: discovery.apiVersion });
}

/** Inert owner facts from authenticated navigation; never endpoint or actor authority. */
export interface AxisRuntimeOwnerSelector {
  readonly runtimeRoleCode?: string;
  readonly publicationRole?: string;
}

export interface AxisWorkbenchPresentation {
  readonly ownerSelector?: AxisRuntimeOwnerSelector | undefined;
  readonly schemaDiscovery?: AxisWorkbenchSchemaDiscovery | undefined;
  readonly defaultColumns?: readonly string[] | undefined;
  readonly hiddenFields?: readonly string[] | undefined;
  readonly editableFields?: readonly string[] | undefined;
  readonly readonlyFields?: readonly string[] | undefined;
  readonly forbiddenFields?: readonly string[] | undefined;
  readonly quickFilters?: readonly AxisWorkbenchPresentationQuickFilter[] | undefined;
  readonly fixedFilters?: readonly AxisWorkbenchPresentationQuickFilter[] | undefined;
  readonly recoveryActions?:
    | readonly AxisWorkbenchPresentationRecoveryAction[]
    | undefined;
}

export interface AxisNavigationDetailPanelRelation {
  readonly sourceField: string;
  readonly targetField: string;
  readonly cardinality?: 'ONE' | 'MANY' | undefined;
}

export interface AxisNavigationDetailPanel {
  readonly id: string;
  readonly label: string;
  readonly summary?: string | undefined;
  readonly order: number;
  readonly target: AxisWorkbenchTarget;
  readonly relation?: AxisNavigationDetailPanelRelation | undefined;
}

export interface AxisNavigationLifecycleAction {
  /** Logical receivers admitted by the owner for this employee. */
  readonly eligibleServers?: readonly string[] | undefined;
  readonly id: string;
  readonly label: string;
  readonly intent:
    | 'CREATE'
    | 'UPDATE'
    | 'APPROVE'
    | 'REJECT'
    | 'RETRY'
    | 'CANCEL'
    | 'SUBMIT'
    | 'EXECUTE'
    | 'PUBLISH'
    | 'REPAIR'
    | 'RECONCILE'
    | 'EXPORT'
    | 'VALIDATE'
    | 'TEST'
    | 'ACTIVATE'
    | 'ROTATE_CONNECTOR'
    | 'READ'
    | 'WRITE'
    | 'VERIFY'
    | 'ARCHIVE'
    | 'OTHER';
  readonly permission?: string | undefined;
  readonly ownerModule?: string | undefined;
  readonly handlerAction?: string | undefined;
  readonly summary?: string | undefined;
  readonly operationRoute?: string | undefined;
  readonly httpMethod?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  readonly inputFields?: readonly AxisNavigationLifecycleActionInputField[] | undefined;
  readonly targetStatuses?: readonly string[] | undefined;
  readonly featureState?: AxisNavigationFeatureState | undefined;
  readonly order: number;
}

export interface AxisNavigationLifecycleActionInputField {
  readonly name: string;
  readonly label: string;
  readonly type: 'TEXT' | 'MULTILINE' | 'SELECT' | 'JSON' | 'HIDDEN';
  readonly required: boolean;
  readonly options?: readonly string[] | undefined;
  readonly valueFromRecord?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly maximumLength: number;
}

export type AxisBackendWorkspaceFieldType =
  | 'BUSINESS_ACCESS'
  | 'TEXT'
  | 'EMAIL'
  | 'PASSWORD'
  | 'MULTILINE'
  | 'SELECT'
  | 'MULTISELECT'
  | 'CHECKBOX'
  | 'HIDDEN'
  | 'IDEMPOTENCY';

export interface AxisBackendWorkspaceOption {
  readonly value: string;
  readonly label: string;
}

export interface AxisBackendWorkspaceField {
  readonly businessAccess?: BusinessAccessContract | undefined;
  readonly defaultFromParameter?: string | undefined;
  readonly name: string;
  readonly label: string;
  readonly type: AxisBackendWorkspaceFieldType;
  readonly required: boolean;
  readonly maximumLength?: number | undefined;
  readonly minimumLength?: number | undefined;
  readonly defaultValue?: string | boolean | readonly string[] | undefined;
  readonly bindToPath?: boolean | undefined;
  readonly options?: readonly AxisBackendWorkspaceOption[] | undefined;
}

export interface AxisBackendWorkspaceColumn {
  readonly field: string;
  readonly label: string;
}

export interface AxisBackendWorkspaceEndpoint {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly resultPath?: string | undefined;
  readonly bodyShape?: 'FIELDS' | 'MODEL' | undefined;
  readonly idempotencyField?: string | undefined;
}

export interface AxisBackendWorkspaceSection {
  readonly resultNavigation?:
    | Readonly<{
        label: string;
        route: string;
        parameters: Readonly<Record<string, string>>;
      }>
    | undefined;
  readonly resultSummary?:
    | readonly Readonly<{ field: string; label: string }>[]
    | undefined;
  readonly rowNavigation?:
    | Readonly<{
        label: string;
        route: string;
        parameters: Readonly<Record<string, string>>;
      }>
    | undefined;
  readonly readSource?:
    | Readonly<{
        endpoint: AxisBackendWorkspaceEndpoint;
        parameter: string;
        fields: Readonly<Record<string, string>>;
        commandId: string;
        unavailableMessage: string;
        unavailableMessagePath?: string | undefined;
      }>
    | undefined;
  readonly id: string;
  readonly type: 'listing' | 'form';
  readonly title: string;
  readonly submitLabel?: string | undefined;
  readonly successMessage?: string | undefined;
  readonly public?: boolean | undefined;
  readonly endpoint: AxisBackendWorkspaceEndpoint;
  readonly columns?: readonly AxisBackendWorkspaceColumn[] | undefined;
  readonly filters?: readonly AxisBackendWorkspaceField[] | undefined;
  readonly fields?: readonly AxisBackendWorkspaceField[] | undefined;
}

export interface AxisBackendWorkspaceTab {
  readonly id: string;
  readonly label: string;
  readonly icon?: string | undefined;
  readonly sections: readonly AxisBackendWorkspaceSection[];
}

export interface AxisBackendWorkspace {
  readonly businessAccess?: BusinessAccessEditorContract | undefined;
  readonly setupContinuation?: EnterpriseSetupDescriptor | undefined;
  readonly ownerSelector?: AxisRuntimeOwnerSelector | undefined;
  readonly workspaceCode?: string | undefined;
  readonly viewCode?: string | undefined;
  readonly contractVersion: number;
  readonly title: string;
  readonly description?: string | undefined;
  readonly renderer: string;
  readonly defaultTab?: string | undefined;
  readonly tabs: readonly AxisBackendWorkspaceTab[];
}

export interface AxisNavigationHelp {
  readonly summary: string;
  readonly documentationRoute?: string | undefined;
  readonly documentationFragment?: string | undefined;
}

export interface AxisNavigationSourceTrace {
  readonly sourceType: string;
  readonly ownerModule: string;
  readonly stableIdentity: string;
  readonly overrideApplied: boolean;
  readonly editable: boolean;
  readonly lifecycleState: string;
}

export interface AxisNavigationRouteOwner {
  readonly ownerType: string;
  readonly ownerModule: string;
}

export interface AxisNavigationItem {
  /** Logical receivers admitted by the owner for this employee. */
  readonly eligibleServers?: readonly string[] | undefined;
  readonly id: string;
  readonly label: string;
  readonly route: string;
  readonly order: number;
  readonly moduleName: string;
  readonly category: string;
  readonly icon: string;
  readonly availability: AxisModuleAvailability;
  readonly labelKey?: string | undefined;
  readonly parentId?: string | undefined;
  readonly parentModuleName?: string | undefined;
  readonly group?: AxisNavigationGroup | undefined;
  readonly perspectives?: readonly string[] | undefined;
  readonly contexts?: readonly string[] | undefined;
  readonly featureState?: AxisNavigationFeatureState | undefined;
  readonly requiredPermissions?: readonly string[] | undefined;
  readonly badgeProvider?: AxisNavigationBadgeProvider | undefined;
  readonly workbenchTarget?: AxisWorkbenchTarget | undefined;
  readonly workbenchPresentation?: AxisWorkbenchPresentation | undefined;
  readonly detailPanels?: readonly AxisNavigationDetailPanel[] | undefined;
  readonly lifecycleActions?: readonly AxisNavigationLifecycleAction[] | undefined;
  readonly help?: AxisNavigationHelp | undefined;
  readonly backendWorkspace?: AxisBackendWorkspace | undefined;
  readonly sourceTrace?: AxisNavigationSourceTrace | undefined;
  readonly routeOwner?: AxisNavigationRouteOwner | undefined;
}

export interface AxisEffectiveNavigationComposition {
  readonly contractVersion: number;
  readonly version: number;
  readonly checksum: string;
  readonly lifecycleState: string;
  readonly source: string;
  readonly fallbackActive: boolean;
  readonly fallbackReason?: string | undefined;
  readonly authoring?: Readonly<Record<string, unknown>> | undefined;
  readonly navigation: readonly AxisNavigationItem[];
  readonly warnings: readonly Readonly<Record<string, unknown>>[];
  readonly generatedAt: string;
}

export interface AxisModuleCatalogEntry {
  readonly moduleName: string;
  readonly displayName?: string | undefined;
  readonly parentModule?: string | undefined;
  readonly canonicalIdentity?: string | undefined;
  readonly moduleKind?: string | undefined;
}

export interface AxisModuleConnection {
  readonly moduleName: string;
  readonly instanceId: string;
  readonly endpoint: string;
  readonly environment: string;
  readonly server?: string | undefined;
  readonly runtimeRole?:
    | Readonly<{
        readonly code: string;
        readonly publication: string;
      }>
    | undefined;
  readonly state: AxisModuleAvailability;
}

export interface AxisDocumentationCoverage {
  readonly score: number;
  readonly status: 'STRONG' | 'PARTIAL' | 'NEEDS_WORK' | 'REFERENCE';
  readonly signals: readonly string[];
  readonly gaps: readonly string[];
}

export interface AxisDocumentationDashboardMetadata {
  readonly summary?: string | undefined;
  readonly kind?: string | undefined;
  readonly icon?: string | undefined;
  readonly audiences: readonly string[];
  readonly coverage?: AxisDocumentationCoverage | undefined;
}

export interface AxisStartupValidationFinding {
  readonly code: string;
  readonly severity: 'ERROR' | 'WARNING' | 'INFO';
  readonly owner: string;
  readonly ownerType: string;
  readonly propertyPath?: string | undefined;
  readonly message: string;
  readonly action: string;
  readonly dismissible: boolean;
  readonly auditRequired: boolean;
  readonly acknowledgement?:
    | Readonly<{
        readonly acknowledged: boolean;
        readonly acknowledgedAt: string;
        readonly acknowledgedBy: string;
        readonly reasonCode?: string | undefined;
      }>
    | undefined;
  readonly repair?:
    | Readonly<{
        readonly available: boolean;
        readonly operation: string;
        readonly actionCode: string;
        readonly eligibility: 'AUTOMATIC' | 'MANUAL' | 'NOT_AVAILABLE';
        readonly label: string;
        readonly idempotent: boolean;
        readonly requiresConfirmation: boolean;
        readonly unavailableReason?: string | undefined;
      }>
    | undefined;
}

export interface AxisStartupBootstrapCheck {
  readonly code: string;
  readonly state: 'READY' | 'MISSING' | 'NEEDS_ATTENTION';
  readonly owner: string;
  readonly ownerType: string;
  readonly propertyPath?: string | undefined;
  readonly message: string;
  readonly action: string;
  readonly auditRequired: boolean;
}

export interface AxisStartupBootstrapChecks {
  readonly total: number;
  readonly ready: number;
  readonly missing: number;
  readonly needsAttention: number;
  readonly checks: readonly AxisStartupBootstrapCheck[];
}

export interface AxisStartupValidationReport {
  readonly state: 'READY' | 'NEEDS_ATTENTION' | 'NOT_READY';
  readonly checkedAt: string;
  readonly source: string;
  readonly summary: Readonly<{
    readonly total: number;
    readonly errors: number;
    readonly warnings: number;
    readonly info: number;
    readonly dismissible: number;
    readonly acknowledged: number;
  }>;
  readonly bootstrapChecks: AxisStartupBootstrapChecks;
  readonly findings: readonly AxisStartupValidationFinding[];
}

export interface AxisOperationalReadinessBlocker {
  readonly blockerCode: string;
  readonly code: string;
  readonly severity: string;
  readonly ownerType: string;
  readonly source: string;
  readonly action: string;
  readonly message: string;
  readonly disabledReason: string;
  readonly repair: Readonly<Record<string, unknown>>;
  readonly suggestedAction: string;
  readonly businessImpact?: string | undefined;
  readonly recoveryHint?: string | undefined;
}

export interface AxisOperationalReadinessSection {
  readonly key: string;
  readonly title: string;
  readonly businessStatus: string;
  readonly ownerModule: string;
  readonly source: string;
  readonly route: string;
  readonly summary: Readonly<Record<string, unknown>>;
  readonly blockers: readonly AxisOperationalReadinessBlocker[];
  readonly nextAction: string;
}

export interface AxisOperationalReadinessReport {
  readonly contractVersion: number;
  readonly state: 'READY' | 'NEEDS_ATTENTION' | 'NOT_READY';
  readonly checkedAt: string;
  readonly source: string;
  readonly summary: Readonly<Record<string, unknown>>;
  readonly sections: readonly AxisOperationalReadinessSection[];
}

export interface AxisAuthenticatedBootstrap {
  readonly applicationReadinessScheduling?: ApplicationReadinessScheduling | undefined;
  readonly axisInitializationAdmission?:
    | 'READY'
    | 'NOT_READY'
    | 'UNAVAILABLE'
    | undefined;
  readonly axisPolicy: AxisEmployeePolicy;
  readonly navigation: readonly AxisNavigationItem[];
  readonly effectiveNavigationComposition?:
    | AxisEffectiveNavigationComposition
    | undefined;
  readonly moduleCatalog: Readonly<Record<string, AxisModuleCatalogEntry>>;
  readonly environments: readonly string[];
  readonly moduleConnections: Readonly<Record<string, readonly AxisModuleConnection[]>>;
  readonly applicationInitializationProfiles?:
    | readonly AxisApplicationInitializationProfile[]
    | undefined;
  readonly documentationSources: readonly AxisDocumentationSource[];
  readonly startupValidation?: AxisStartupValidationReport | undefined;
  readonly operationalReadiness?: AxisOperationalReadinessReport | undefined;
  readonly operationalReadinessObservation?:
    | Readonly<{
        contractVersion: 1;
        mode: 'ON_DEMAND';
        presentation?: AxisReadinessPresentation | undefined;
      }>
    | undefined;
  readonly tenantCode: string;
}

export interface AxisReadinessPresentation {
  readonly openLabel: string;
  readonly title: string;
  readonly description: string;
  readonly refreshLabel: string;
  readonly closeLabel: string;
  readonly loadingMessage: string;
  readonly errorMessage: string;
  readonly checkedAtLabel: string;
  readonly receiptLabel: string;
  readonly buildLabel: string;
  readonly stateLabel: string;
  readonly nextActionLabel: string;
  readonly historicalMessage: string;
}

export interface AxisApplicationInitializationProfile {
  readonly visual?: ApplicationVisual | undefined;
  readonly setupPlan?:
    | import('../operations/setupAccelerators/api/applicationSetupPlan').ApplicationSetupPlan
    | undefined;
  readonly code: string;
  readonly title: string;
  readonly kind: string;
  readonly category: string;
  readonly summary: string;
  readonly order: number;
  readonly type: string;
  readonly owner: string;
  readonly applicationCode: string;
  readonly siteCode: string;
  readonly baselineCode: string;
  readonly contentPackCode?: string | undefined;
  readonly requiredServers: readonly string[];
  readonly dataPackages: readonly Readonly<{
    readonly code: string;
    readonly kind: string;
    readonly required: boolean;
    readonly trigger: string;
  }>[];
  readonly activationPolicy: Readonly<{
    readonly approvalRequiredForOnline: boolean;
    readonly requiredDataTrigger: string;
    readonly sampleDataTrigger: string;
  }>;
}

interface DocumentationChannelReference {
  readonly sourceId: string;
  readonly channelId: string;
  readonly channelLabel: string;
}

interface AxisDocumentationGuideMetadata {
  readonly channelReferences?: readonly DocumentationChannelReference[];
  readonly guide?: DocumentationGuideKind;
  readonly articleRoutes?: readonly string[];
  readonly projectId?: string;
  readonly projectLabel?: string;
  readonly channelId?: string;
  readonly channelLabel?: string;
}

export type AxisDocumentationSource = AxisDocumentationGuideMetadata &
  (
    | {
        readonly id: string;
        readonly label: string;
        readonly type: 'CMS';
        readonly route: string;
        readonly order: number;
        readonly ownerModule: string;
        readonly connectionModule: string;
        readonly site: string;
        readonly catalog: string;
        readonly defaultPage: string;
        readonly packCode: string;
        readonly initializationProfile?: string | undefined;
        readonly labelKey?: string | undefined;
        readonly dashboard: AxisDocumentationDashboardMetadata;
      }
    | {
        readonly id: string;
        readonly label: string;
        readonly type: 'OPENAPI';
        readonly route: string;
        readonly order: number;
        readonly ownerModule: string;
        readonly connectionModule: string;
        readonly openApiPath: string;
        readonly swaggerPath: string;
        readonly labelKey?: string | undefined;
        readonly dashboard: AxisDocumentationDashboardMetadata;
      }
  );

/** Matches only declared runtime roles; a missing role never supplies a fallback. */
export function moduleConnectionMatchesOwner(
  connection: AxisModuleConnection,
  selector: AxisRuntimeOwnerSelector,
): boolean {
  return (
    (!selector.runtimeRoleCode ||
      connection.runtimeRole?.code === selector.runtimeRoleCode) &&
    (!selector.publicationRole ||
      connection.runtimeRole?.publication === selector.publicationRole)
  );
}

/** Resolve a module connection from the authenticated receivers and optional selector. */
export function selectModuleConnection(
  bootstrap: AxisAuthenticatedBootstrap,
  moduleName: string,
  selector?: Readonly<{
    instanceId?: string;
    server?: string;
    environment?: string;
    publicationRole?: string;
    runtimeRoleCode?: string;
  }>,
): AxisModuleConnection | undefined {
  const connections = (bootstrap.moduleConnections[moduleName] ?? []).filter(
    (connection) =>
      (!selector?.instanceId || connection.instanceId === selector.instanceId) &&
      (!selector?.server || connection.server === selector.server) &&
      (!selector?.environment || connection.environment === selector.environment) &&
      (!selector?.publicationRole ||
        connection.runtimeRole?.publication === selector.publicationRole) &&
      (!selector?.runtimeRoleCode ||
        connection.runtimeRole?.code === selector.runtimeRoleCode),
  );
  const active = connections.filter(
    (connection) => connection.state === 'UP' || connection.state === 'DEGRADED',
  );
  return active.length === 1 ? active[0] : undefined;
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

function baseUrl(value: unknown, name: string): string {
  const parsed = new URL(text(value, name));
  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error(`${name} must be a safe HTTP endpoint`);
  }
  return parsed.toString().replace(/\/$/, '');
}

function nonNegativeInteger(value: unknown, name: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }
  return Number(value);
}

function stringList(value: unknown, name: string): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== 'string' || item.trim() === '')
  ) {
    throw new Error(`${name} must be a list of non-empty strings`);
  }
  return Object.freeze([...new Set(value as string[])]);
}

function object(value: unknown, name: string): Readonly<Record<string, unknown>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name} must be an object`);
  }
  return value as Readonly<Record<string, unknown>>;
}

function array(value: unknown, name: string): readonly unknown[] {
  if (!Array.isArray(value)) throw new Error(`${name} must be an array`);
  return value;
}

function relativeRoute(value: unknown, name: string): string {
  const route = text(value, name);
  if (!route.startsWith('/') || route.startsWith('//') || route.includes('://')) {
    throw new Error(`${name} must be an application-relative route`);
  }
  return route;
}

function documentationRoute(value: unknown, name: string): string {
  const route = relativeRoute(value, name);
  if (route !== '/docs' && !route.startsWith('/docs/')) {
    throw new Error(`${name} must target Axis documentation`);
  }
  return route;
}

function availabilityState(value: unknown): AxisModuleAvailability {
  return ['UP', 'DEGRADED', 'UNAVAILABLE', 'UNKNOWN'].includes(String(value))
    ? (value as AxisModuleAvailability)
    : 'UNKNOWN';
}

function startupValidationSeverity(
  value: unknown,
  name: string,
): AxisStartupValidationFinding['severity'] {
  if (value === 'ERROR' || value === 'WARNING' || value === 'INFO') return value;
  throw new Error(`${name} severity is unsupported`);
}

function startupValidationState(
  value: unknown,
  name: string,
): AxisStartupValidationReport['state'] {
  if (value === 'READY' || value === 'NEEDS_ATTENTION' || value === 'NOT_READY') {
    return value;
  }
  throw new Error(`${name} state is unsupported`);
}

function startupBootstrapCheckState(
  value: unknown,
  name: string,
): AxisStartupBootstrapCheck['state'] {
  if (value === 'READY' || value === 'MISSING' || value === 'NEEDS_ATTENTION') {
    return value;
  }
  throw new Error(`${name} state is unsupported`);
}

function startupRepairEligibility(
  value: unknown,
  name: string,
): NonNullable<AxisStartupValidationFinding['repair']>['eligibility'] {
  if (value === 'AUTOMATIC' || value === 'MANUAL' || value === 'NOT_AVAILABLE') {
    return value;
  }
  throw new Error(`${name} eligibility is unsupported`);
}

function optionalText(value: unknown, name: string): string | undefined {
  return value === undefined ? undefined : text(value, name);
}

function optionalBoolean(value: unknown, name: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw new Error(`${name} must be a boolean`);
  return value;
}

function backendWorkspaceOption(
  value: unknown,
  name: string,
): AxisBackendWorkspaceOption {
  const source = record(value, name);
  if (typeof source.value !== 'string' || source.value.length > 128) {
    throw new Error(`${name} value must be a bounded string`);
  }
  return Object.freeze({
    value: source.value,
    label: text(source.label, `${name} label`),
  });
}

function backendWorkspaceField(
  value: unknown,
  name: string,
): AxisBackendWorkspaceField {
  const source = record(value, name);
  const type = text(source.type, `${name} type`);
  if (
    ![
      'TEXT',
      'BUSINESS_ACCESS',
      'EMAIL',
      'PASSWORD',
      'MULTILINE',
      'SELECT',
      'MULTISELECT',
      'CHECKBOX',
      'HIDDEN',
      'IDEMPOTENCY',
    ].includes(type)
  ) {
    throw new Error(`${name} type is unsupported`);
  }
  const maximumLength =
    source.maximumLength === undefined
      ? undefined
      : nonNegativeInteger(source.maximumLength, `${name} maximum length`);
  const minimumLength =
    source.minimumLength === undefined
      ? undefined
      : nonNegativeInteger(source.minimumLength, `${name} minimum length`);
  if (
    minimumLength !== undefined &&
    (!['TEXT', 'EMAIL', 'PASSWORD', 'MULTILINE'].includes(type) ||
      minimumLength < 1 ||
      minimumLength > 4000 ||
      (maximumLength !== undefined && minimumLength > maximumLength))
  ) {
    throw new Error(`${name} minimum length is invalid`);
  }
  const defaultFromParameter =
    source.defaultFromParameter === undefined
      ? undefined
      : text(source.defaultFromParameter, `${name} context parameter`);
  if (
    defaultFromParameter !== undefined &&
    (type !== 'TEXT' || !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(defaultFromParameter))
  ) {
    throw new Error(`${name} context parameter is invalid`);
  }
  const parsed = {
    businessAccess:
      type === 'BUSINESS_ACCESS'
        ? parseBusinessAccessContract(source.businessAccess)
        : undefined,
    name: text(source.name, `${name} name`),
    label: text(source.label, `${name} label`),
    type: type as AxisBackendWorkspaceFieldType,
    required: source.required === true,
    maximumLength,
    minimumLength,
    defaultValue:
      typeof source.defaultValue === 'string' ||
      typeof source.defaultValue === 'boolean' ||
      (Array.isArray(source.defaultValue) &&
        source.defaultValue.every((item) => typeof item === 'string'))
        ? source.defaultValue
        : undefined,
    bindToPath: optionalBoolean(source.bindToPath, `${name} bindToPath`),
    defaultFromParameter,
    options:
      source.options === undefined
        ? undefined
        : Object.freeze(
            array(source.options, `${name} options`).map((option, index) =>
              backendWorkspaceOption(option, `${name} option ${String(index)}`),
            ),
          ),
  } satisfies AxisBackendWorkspaceField;
  return Object.freeze(parsed);
}

function backendWorkspaceEndpoint(
  value: unknown,
  name: string,
): AxisBackendWorkspaceEndpoint {
  const source = record(value, name);
  const method = text(source.method, `${name} method`);
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    throw new Error(`${name} method is unsupported`);
  }
  if (
    source.bodyShape !== undefined &&
    source.bodyShape !== 'FIELDS' &&
    source.bodyShape !== 'MODEL'
  ) {
    throw new Error(`${name} body shape is unsupported`);
  }
  const idempotencyField = optionalText(
    source.idempotencyField,
    `${name} idempotency field`,
  );
  if (
    idempotencyField !== undefined &&
    !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(idempotencyField)
  ) {
    throw new Error(`${name} idempotency field is invalid`);
  }
  if (source.bodyShape === 'MODEL' && (method === 'GET' || !idempotencyField)) {
    throw new Error(`${name} model command needs an idempotency field`);
  }
  return Object.freeze({
    bodyShape: source.bodyShape,
    idempotencyField,
    method: method as AxisBackendWorkspaceEndpoint['method'],
    path: relativeRoute(source.path, `${name} path`),
    resultPath: optionalText(source.resultPath, `${name} result path`),
  });
}

function backendWorkspaceSection(
  value: unknown,
  name: string,
): AxisBackendWorkspaceSection {
  const source = record(value, name);
  const type = text(source.type, `${name} type`);
  if (!['listing', 'form'].includes(type)) {
    throw new Error(`${name} type is unsupported`);
  }
  const mapping = (value: unknown, label: string) => {
    const parsed = record(value, label);
    if (!Object.keys(parsed).length || Object.keys(parsed).length > 8)
      throw new Error(`${label} is invalid`);
    return Object.freeze(
      Object.fromEntries(
        Object.entries(parsed).map(([key, value]) => {
          if (
            !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key) ||
            typeof value !== 'string' ||
            !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value)
          )
            throw new Error(`${label} is invalid`);
          return [key, value];
        }),
      ),
    );
  };
  let resultNavigation: AxisBackendWorkspaceSection['resultNavigation'];
  if (source.resultNavigation !== undefined) {
    if (type !== 'form') throw new Error('Result navigation requires a form');
    const action = record(source.resultNavigation, 'Workspace result navigation');
    const route = relativeRoute(action.route, 'Workspace result route');
    const label = text(action.label, 'Result navigation label');
    if (
      Object.keys(action).some(
        (key) => !['label', 'route', 'parameters'].includes(key),
      ) ||
      route.length > 512 ||
      !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(route) ||
      label.length > 128
    )
      throw new Error('Workspace result navigation is invalid');
    resultNavigation = Object.freeze({
      label,
      route,
      parameters: mapping(action.parameters, 'Result navigation parameters'),
    });
  }
  let resultSummary: AxisBackendWorkspaceSection['resultSummary'];
  if (source.resultSummary !== undefined) {
    if (
      type !== 'form' ||
      !Array.isArray(source.resultSummary) ||
      !source.resultSummary.length ||
      source.resultSummary.length > 8
    )
      throw new Error('Workspace result summary is invalid');
    const names = new Set<string>();
    resultSummary = Object.freeze(
      source.resultSummary.map((item: unknown) => {
        const column = record(item, 'Result summary field');
        const field = text(column.field, 'Result field'),
          label = text(column.label, 'Result label');
        if (
          Object.keys(column).some((key) => !['field', 'label'].includes(key)) ||
          !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(field) ||
          names.has(field) ||
          label.length > 128
        )
          throw new Error('Workspace result summary is invalid');
        names.add(field);
        return Object.freeze({ field, label });
      }),
    );
  }
  let rowNavigation: AxisBackendWorkspaceSection['rowNavigation'];
  if (source.rowNavigation !== undefined) {
    if (type !== 'listing') throw new Error('Row navigation requires a listing');
    const action = record(source.rowNavigation, 'Workspace row navigation');
    if (
      Object.keys(action).some((key) => !['label', 'route', 'parameters'].includes(key))
    )
      throw new Error('Workspace row navigation is invalid');
    const route = relativeRoute(action.route, 'Workspace row route');
    if (route.length > 512 || !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(route))
      throw new Error('Workspace row route is invalid');
    const parameters = mapping(action.parameters, 'Row navigation parameters');
    if (
      Object.values(parameters).some(
        (field) =>
          !Array.isArray(source.columns) ||
          !source.columns.some(
            (column: unknown) =>
              typeof column === 'object' &&
              column !== null &&
              (column as Record<string, unknown>).field === field,
          ),
      )
    )
      throw new Error('Row navigation requires declared columns');
    const label = text(action.label, 'Row navigation label');
    if (label.length > 128) throw new Error('Row navigation label is invalid');
    rowNavigation = Object.freeze({
      label,
      route,
      parameters,
    });
  }
  let readSource: AxisBackendWorkspaceSection['readSource'];
  if (source.readSource !== undefined) {
    if (type !== 'form' || source.public === true)
      throw new Error('Read source requires a private form');
    const read = record(source.readSource, 'Workspace read source');
    if (
      Object.keys(read).some(
        (key) =>
          ![
            'endpoint',
            'parameter',
            'fields',
            'commandId',
            'unavailableMessage',
            'unavailableMessagePath',
          ].includes(key),
      )
    )
      throw new Error('Workspace read source is invalid');
    const readEndpoint = record(read.endpoint, 'Workspace read endpoint');
    if (
      Object.keys(readEndpoint).some(
        (key) => !['method', 'path', 'resultPath'].includes(key),
      )
    )
      throw new Error('Read endpoint is invalid');
    const endpoint = backendWorkspaceEndpoint(read.endpoint, 'Workspace read source');
    const parameter = text(read.parameter, 'Read source parameter');
    if (
      endpoint.method !== 'GET' ||
      !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(parameter) ||
      !endpoint.path.includes(`{${parameter}}`)
    )
      throw new Error('Workspace read source must be a parameterized GET');
    const segments = endpoint.path.split('/').slice(1);
    if (
      endpoint.path.length > 512 ||
      segments.filter((segment) => segment === `{${parameter}}`).length !== 1 ||
      segments.some(
        (segment) => segment !== `{${parameter}}` && !/^[A-Za-z0-9_-]+$/.test(segment),
      ) ||
      (endpoint.resultPath !== undefined &&
        (endpoint.resultPath.length > 256 ||
          !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/.test(
            endpoint.resultPath,
          )))
    )
      throw new Error('Read endpoint is invalid');
    const write = backendWorkspaceEndpoint(source.endpoint, 'Workspace write endpoint');
    const prefix = /^\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/v[0-9]+\//;
    if (
      write.method !== 'POST' ||
      (write.bodyShape !== undefined && write.bodyShape !== 'FIELDS') ||
      !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(write.path) ||
      !endpoint.path.match(prefix) ||
      endpoint.path.match(prefix)?.[0] !== write.path.match(prefix)?.[0]
    )
      throw new Error('Read source must share its fixed POST owner');
    const mappedFields = mapping(read.fields, 'Read source fields');
    if (
      !Object.hasOwn(mappedFields, parameter) ||
      Object.keys(mappedFields).some(
        (name) =>
          !Array.isArray(source.fields) ||
          source.fields.filter(
            (field: unknown) =>
              typeof field === 'object' &&
              field !== null &&
              (field as Record<string, unknown>).name === name &&
              (field as Record<string, unknown>).type === 'TEXT' &&
              (field as Record<string, unknown>).required === true &&
              (field as Record<string, unknown>).bindToPath !== true,
          ).length !== 1,
      )
    )
      throw new Error('Read source requires unique required TEXT fields');
    const commandId = text(read.commandId, 'Read source command');
    const unavailableMessage = text(
      read.unavailableMessage,
      'Read source unavailable message',
    );
    const unavailableMessagePath = optionalText(
      read.unavailableMessagePath,
      'Read source unavailable message path',
    );
    if (
      unavailableMessagePath !== undefined &&
      (unavailableMessagePath.length > 256 ||
        !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/.test(
          unavailableMessagePath,
        ) ||
        unavailableMessagePath
          .split('.')
          .some((part) => ['constructor', 'prototype', '__proto__'].includes(part)))
    )
      throw new Error('Read source presentation is invalid');
    if (
      !/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(commandId) ||
      unavailableMessage.length > 512
    )
      throw new Error('Read source presentation is invalid');
    readSource = Object.freeze({
      endpoint,
      parameter,
      fields: mappedFields,
      commandId,
      unavailableMessage,
      unavailableMessagePath,
    });
  }
  return Object.freeze({
    rowNavigation,
    readSource,
    ...(resultNavigation ? { resultNavigation } : {}),
    ...(resultSummary ? { resultSummary } : {}),
    id: text(source.id, `${name} id`),
    type: type as AxisBackendWorkspaceSection['type'],
    title: text(source.title, `${name} title`),
    submitLabel: optionalText(source.submitLabel, `${name} submit label`),
    successMessage: optionalText(source.successMessage, `${name} success message`),
    public: optionalBoolean(source.public, `${name} public`),
    endpoint: backendWorkspaceEndpoint(source.endpoint, `${name} endpoint`),
    columns:
      source.columns === undefined
        ? undefined
        : Object.freeze(
            array(source.columns, `${name} columns`).map((column, index) => {
              const parsed = record(column, `${name} column ${String(index)}`);
              return Object.freeze({
                field: text(parsed.field, `${name} column field ${String(index)}`),
                label: text(parsed.label, `${name} column label ${String(index)}`),
              });
            }),
          ),
    filters:
      source.filters === undefined
        ? undefined
        : Object.freeze(
            array(source.filters, `${name} filters`).map((field, index) =>
              backendWorkspaceField(field, `${name} filter ${String(index)}`),
            ),
          ),
    fields:
      source.fields === undefined
        ? undefined
        : Object.freeze(
            array(source.fields, `${name} fields`).map((field, index) =>
              backendWorkspaceField(field, `${name} field ${String(index)}`),
            ),
          ),
  });
}

/** Inert owner-role constraints; unavailable matches never fall back to another runtime. */
function workspaceOwnerSelector(value: unknown): AxisBackendWorkspace['ownerSelector'] {
  if (value === undefined) return undefined;
  const source = record(value, 'Workspace owner selector');
  if (
    !Object.keys(source).length ||
    Object.keys(source).some(
      (key) => !['runtimeRoleCode', 'publicationRole'].includes(key),
    )
  )
    throw new Error('Workspace owner selector is invalid');
  const parsed: { runtimeRoleCode?: string; publicationRole?: string } = {};
  for (const key of ['runtimeRoleCode', 'publicationRole'] as const) {
    if (source[key] === undefined) continue;
    const code = text(source[key], 'Workspace owner role');
    if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(code))
      throw new Error('Workspace owner role is invalid');
    if (
      key === 'publicationRole' &&
      !['STAGED', 'ONLINE', 'OPERATIONAL'].includes(code)
    )
      throw new Error('Workspace publication role is invalid');
    parsed[key] = code;
  }
  if (!Object.keys(parsed).length) throw new Error('Workspace owner selector is empty');
  return Object.freeze(parsed);
}

/** Validate the backend workspace definition before rendering its controls. */
export function parseBackendWorkspace(
  value: unknown,
  name = 'Backend workspace',
): AxisBackendWorkspace {
  const source = record(value, name);
  const ownerSelector = workspaceOwnerSelector(source.ownerSelector);
  if (source.renderer === 'axis.workspace.native') {
    if (
      source.contractVersion !== 1 ||
      Object.keys(source).some(
        (key) =>
          ![
            'contractVersion',
            'title',
            'description',
            'renderer',
            'workspaceCode',
            'viewCode',
            'ownerSelector',
          ].includes(key),
      )
    )
      throw new Error(`${name} native workspace is invalid.`);
    const workspaceCode = text(source.workspaceCode, `${name} workspace code`);
    const viewCode = text(source.viewCode, `${name} view code`);
    if (
      [workspaceCode, viewCode].some(
        (code) =>
          code.length > 128 || !/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/i.test(code),
      )
    )
      throw new Error(`${name} native workspace key is invalid.`);
    return Object.freeze({
      contractVersion: 1,
      renderer: source.renderer,
      workspaceCode,
      ownerSelector,
      viewCode,
      title: text(source.title, `${name} title`),
      description: optionalText(source.description, `${name} description`),
      tabs: Object.freeze([]),
    });
  }
  return Object.freeze({
    contractVersion: nonNegativeInteger(source.contractVersion, `${name} version`),
    title: text(source.title, `${name} title`),
    description: optionalText(source.description, `${name} description`),
    renderer: text(source.renderer, `${name} renderer`),
    defaultTab: optionalText(source.defaultTab, `${name} default tab`),
    ownerSelector,
    businessAccess:
      source.businessAccess === undefined
        ? undefined
        : parseBusinessAccessEditorContract(source.businessAccess),
    setupContinuation:
      source.setupContinuation === undefined
        ? undefined
        : parseEnterpriseSetupDescriptor(source.setupContinuation),
    tabs: Object.freeze(
      array(source.tabs, `${name} tabs`).map((tab, index) => {
        const parsed = record(tab, `${name} tab ${String(index)}`);
        return Object.freeze({
          id: text(parsed.id, `${name} tab id ${String(index)}`),
          label: text(parsed.label, `${name} tab label ${String(index)}`),
          icon: optionalText(parsed.icon, `${name} tab icon ${String(index)}`),
          sections: Object.freeze(
            array(parsed.sections, `${name} tab sections ${String(index)}`).map(
              (section, sectionIndex) =>
                backendWorkspaceSection(
                  section,
                  `${name} tab ${String(index)} section ${String(sectionIndex)}`,
                ),
            ),
          ),
        });
      }),
    ),
  });
}

function optionalBackendWorkspace(
  value: unknown,
  name: string,
): AxisBackendWorkspace | undefined {
  return value === undefined ? undefined : parseBackendWorkspace(value, name);
}

function safeModuleName(value: unknown, name: string): string {
  const parsed = text(value, name);
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(parsed)) {
    throw new Error(`${name} is unsafe`);
  }
  return parsed;
}

function navigationFeatureState(value: unknown): AxisNavigationFeatureState {
  if (value === undefined) return 'ACTIVE';
  if (
    typeof value !== 'string' ||
    !['ACTIVE', 'PREVIEW', 'DISABLED', 'HIDDEN'].includes(value)
  ) {
    throw new Error('BackOffice navigation feature state is unsupported');
  }
  return value as AxisNavigationFeatureState;
}

/** Resolve the display text for a backend navigation entry. */
export function navigationDisplayLabel(label: string): string {
  return label
    .replace(/\bAnd\b/g, '&')
    .replace(/\band\b/g, '&')
    .replace(/\s*&\s*/g, ' & ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNavigationGroup(
  value: unknown,
  moduleName: string,
): AxisNavigationGroup | undefined {
  if (value === undefined) return undefined;
  const group = record(value, `${moduleName} navigation group`);
  return Object.freeze({
    id: text(group.id, `${moduleName} navigation group id`),
    label: navigationDisplayLabel(
      text(group.label, `${moduleName} navigation group label`),
    ),
    labelKey: optionalText(group.labelKey, `${moduleName} navigation group label key`),
    order: Number.isInteger(group.order) ? Number(group.order) : 0,
  });
}

function parseBadgeProvider(
  value: unknown,
  moduleName: string,
): AxisNavigationBadgeProvider | undefined {
  if (value === undefined) return undefined;
  const provider = record(value, `${moduleName} navigation badge provider`);
  return Object.freeze({
    moduleName: text(
      provider.moduleName,
      `${moduleName} navigation badge provider module`,
    ),
    operationId: text(
      provider.operationId,
      `${moduleName} navigation badge provider operation`,
    ),
  });
}

function parseWorkbenchTarget(
  value: unknown,
  moduleName: string,
): AxisWorkbenchTarget | undefined {
  if (value === undefined) return undefined;
  const target = record(value, `${moduleName} navigation workbench target`);
  const schemaName = text(
    target.schemaName,
    `${moduleName} navigation workbench target schema`,
  );
  if (!/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(schemaName)) {
    throw new Error(`${moduleName} navigation workbench target schema is unsafe`);
  }
  const mode = optionalText(
    target.mode,
    `${moduleName} navigation workbench target mode`,
  );
  if (mode !== undefined && mode !== 'create') {
    throw new Error(`${moduleName} navigation workbench target mode is unsupported`);
  }
  const governanceService = optionalText(
    target.governanceService,
    `${moduleName} navigation documentation governance service`,
  );
  if (
    governanceService !== undefined &&
    !/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(governanceService)
  ) {
    throw new Error(
      `${moduleName} navigation documentation governance service is unsafe`,
    );
  }
  const authoringModelRoute =
    target.authoringModelRoute === undefined
      ? undefined
      : relativeRoute(
          target.authoringModelRoute,
          `${moduleName} navigation documentation authoring model route`,
        );
  const validationRoute =
    target.validationRoute === undefined
      ? undefined
      : relativeRoute(
          target.validationRoute,
          `${moduleName} navigation documentation validation route`,
        );
  const renderProjectionRoute =
    target.renderProjectionRoute === undefined
      ? undefined
      : relativeRoute(
          target.renderProjectionRoute,
          `${moduleName} navigation documentation render projection route`,
        );
  const searchRoute =
    target.searchRoute === undefined
      ? undefined
      : relativeRoute(
          target.searchRoute,
          `${moduleName} navigation documentation search route`,
        );
  const publicationHandoffRoute =
    target.publicationHandoffRoute === undefined
      ? undefined
      : relativeRoute(
          target.publicationHandoffRoute,
          `${moduleName} navigation documentation publication handoff route`,
        );
  const migrationPlanRoute =
    target.migrationPlanRoute === undefined
      ? undefined
      : relativeRoute(
          target.migrationPlanRoute,
          `${moduleName} navigation documentation migration plan route`,
        );
  return Object.freeze({
    moduleName: text(
      target.moduleName,
      `${moduleName} navigation workbench target module`,
    ),
    schemaName,
    ...(mode === undefined ? {} : { mode }),
    ...(governanceService === undefined ? {} : { governanceService }),
    ...(authoringModelRoute === undefined ? {} : { authoringModelRoute }),
    ...(validationRoute === undefined ? {} : { validationRoute }),
    ...(renderProjectionRoute === undefined ? {} : { renderProjectionRoute }),
    ...(searchRoute === undefined ? {} : { searchRoute }),
    ...(publicationHandoffRoute === undefined ? {} : { publicationHandoffRoute }),
    ...(migrationPlanRoute === undefined ? {} : { migrationPlanRoute }),
  });
}

function parseNavigationDetailPanelRelation(
  value: unknown,
  moduleName: string,
): AxisNavigationDetailPanelRelation | undefined {
  if (value === undefined) return undefined;
  const relation = record(value, `${moduleName} navigation detail panel relation`);
  const cardinality = optionalText(
    relation.cardinality,
    `${moduleName} navigation detail panel relation cardinality`,
  );
  if (cardinality !== undefined && cardinality !== 'ONE' && cardinality !== 'MANY') {
    throw new Error(
      `${moduleName} navigation detail panel relation cardinality is unsupported`,
    );
  }
  return Object.freeze({
    sourceField: text(
      relation.sourceField,
      `${moduleName} navigation detail panel relation source field`,
    ),
    targetField: text(
      relation.targetField,
      `${moduleName} navigation detail panel relation target field`,
    ),
    ...(cardinality === undefined ? {} : { cardinality }),
  });
}

function parseNavigationDetailPanels(
  value: unknown,
  moduleName: string,
): readonly AxisNavigationDetailPanel[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 16) {
    throw new Error(`${moduleName} navigation detail panels must be a bounded list`);
  }
  const ids = new Set<string>();
  return Object.freeze(
    value
      .map((rawPanel, index) => {
        const panel = record(rawPanel, `${moduleName} navigation detail panel`);
        const id = text(panel.id, `${moduleName} navigation detail panel id`);
        if (ids.has(id)) {
          throw new Error(`${moduleName} navigation detail panels contain duplicates`);
        }
        ids.add(id);
        const summary = optionalText(
          panel.summary,
          `${moduleName} navigation detail panel summary`,
        );
        if (summary !== undefined && summary.length > 320) {
          throw new Error(`${moduleName} navigation detail panel summary is too long`);
        }
        return Object.freeze({
          id,
          label: text(panel.label, `${moduleName} navigation detail panel label`),
          ...(summary === undefined ? {} : { summary }),
          order: Number.isInteger(panel.order) ? Number(panel.order) : index,
          target: parseWorkbenchTarget(
            panel.target,
            `${moduleName} navigation detail panel`,
          ) as AxisWorkbenchTarget,
          relation: parseNavigationDetailPanelRelation(panel.relation, moduleName),
        });
      })
      .sort(
        (left, right) =>
          left.order - right.order || left.label.localeCompare(right.label),
      ),
  );
}

function parseNavigationHelp(
  value: unknown,
  moduleName: string,
): AxisNavigationHelp | undefined {
  if (value === undefined) return undefined;
  const help = record(value, `${moduleName} navigation help`);
  const summary = text(help.summary, `${moduleName} navigation help summary`);
  if (summary.length > 320) {
    throw new Error(`${moduleName} navigation help summary is too long`);
  }
  const fragment = optionalText(
    help.documentationFragment,
    `${moduleName} navigation help documentation fragment`,
  );
  if (fragment !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(fragment)) {
    throw new Error(`${moduleName} navigation help documentation fragment is unsafe`);
  }
  return Object.freeze({
    summary,
    documentationRoute:
      help.documentationRoute === undefined
        ? undefined
        : documentationRoute(
            help.documentationRoute,
            `${moduleName} navigation help documentation route`,
          ),
    documentationFragment: fragment,
  });
}

function parseNavigationLifecycleActions(
  value: unknown,
  moduleName: string,
): readonly AxisNavigationLifecycleAction[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 12) {
    throw new Error(
      `${moduleName} navigation lifecycle actions must be a bounded list`,
    );
  }
  const seen = new Set<string>();
  return Object.freeze(
    value
      .map((rawAction, index) => {
        const action = record(rawAction, `${moduleName} navigation lifecycle action`);
        const id = text(action.id, `${moduleName} navigation lifecycle action id`);
        if (seen.has(id)) {
          throw new Error(
            `${moduleName} navigation lifecycle actions contain duplicates`,
          );
        }
        seen.add(id);
        const intent = text(
          action.intent,
          `${moduleName} navigation lifecycle action intent`,
        );
        const supportedIntents = [
          'CREATE',
          'UPDATE',
          'APPROVE',
          'REJECT',
          'RETRY',
          'CANCEL',
          'SUBMIT',
          'EXECUTE',
          'PUBLISH',
          'REPAIR',
          'RECONCILE',
          'EXPORT',
          'VALIDATE',
          'TEST',
          'ACTIVATE',
          'ROTATE_CONNECTOR',
          'READ',
          'WRITE',
          'VERIFY',
          'ARCHIVE',
          'OTHER',
        ];
        if (!supportedIntents.includes(intent)) {
          throw new Error(
            `${moduleName} navigation lifecycle action intent is unsupported`,
          );
        }
        const summary = optionalText(
          action.summary,
          `${moduleName} navigation lifecycle action summary`,
        );
        if (summary !== undefined && summary.length > 240) {
          throw new Error(
            `${moduleName} navigation lifecycle action summary is too long`,
          );
        }
        const httpMethod =
          action.httpMethod === undefined
            ? undefined
            : text(
                action.httpMethod,
                `${moduleName} navigation lifecycle action HTTP method`,
              ).toUpperCase();
        if (
          httpMethod !== undefined &&
          !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(httpMethod)
        ) {
          throw new Error(
            `${moduleName} navigation lifecycle action HTTP method is unsupported`,
          );
        }
        return Object.freeze({
          id,
          label: text(action.label, `${moduleName} navigation lifecycle action label`),
          intent: intent as AxisNavigationLifecycleAction['intent'],
          eligibleServers:
            action.eligibleServers === undefined
              ? undefined
              : stringList(action.eligibleServers, 'Eligible servers'),
          permission: optionalText(
            action.permission,
            `${moduleName} navigation lifecycle action permission`,
          ),
          ownerModule:
            action.ownerModule === undefined
              ? undefined
              : safeModuleName(
                  action.ownerModule,
                  `${moduleName} navigation lifecycle action owner module`,
                ),
          handlerAction: optionalText(
            action.handlerAction,
            `${moduleName} navigation lifecycle action handler`,
          ),
          summary,
          operationRoute:
            action.operationRoute === undefined
              ? undefined
              : relativeRoute(
                  action.operationRoute,
                  `${moduleName} navigation lifecycle action operation route`,
                ),
          httpMethod:
            httpMethod === undefined
              ? undefined
              : (httpMethod as AxisNavigationLifecycleAction['httpMethod']),
          inputFields:
            action.inputFields === undefined
              ? undefined
              : array(
                  action.inputFields,
                  `${moduleName} navigation lifecycle action input fields`,
                ).map((candidate, fieldIndex) => {
                  const field = object(
                    candidate,
                    `${moduleName} navigation lifecycle action input field`,
                  );
                  const fieldType = text(
                    field.type,
                    `${moduleName} navigation lifecycle action input field type`,
                  );
                  if (
                    !['TEXT', 'MULTILINE', 'SELECT', 'JSON', 'HIDDEN'].includes(
                      fieldType,
                    )
                  ) {
                    throw new Error(
                      `${moduleName} navigation lifecycle action input field type is unsupported`,
                    );
                  }
                  const options =
                    field.options === undefined
                      ? undefined
                      : stringList(
                          field.options,
                          `${moduleName} navigation lifecycle action input options`,
                        );
                  if (fieldType === 'SELECT' && (!options || options.length === 0)) {
                    throw new Error(
                      `${moduleName} navigation lifecycle SELECT input requires options`,
                    );
                  }
                  const fieldName = text(
                    field.name,
                    `${moduleName} navigation lifecycle action input name`,
                  );
                  if (!/^[A-Za-z][A-Za-z0-9._-]{0,127}$/.test(fieldName)) {
                    throw new Error(
                      `${moduleName} navigation lifecycle action input name is unsafe`,
                    );
                  }
                  const maximumLength = Number.isInteger(field.maximumLength)
                    ? Number(field.maximumLength)
                    : fieldType === 'MULTILINE' || fieldType === 'JSON'
                      ? 2000
                      : 256;
                  if (maximumLength < 1 || maximumLength > 4000) {
                    throw new Error(
                      `${moduleName} navigation lifecycle action input maximum length is invalid`,
                    );
                  }
                  return Object.freeze({
                    name: fieldName,
                    label: text(
                      field.label,
                      `${moduleName} navigation lifecycle action input label`,
                    ),
                    type: fieldType as AxisNavigationLifecycleActionInputField['type'],
                    required: field.required === true,
                    options,
                    valueFromRecord: optionalText(
                      field.valueFromRecord,
                      `${moduleName} navigation lifecycle action input record field`,
                    ),
                    defaultValue: optionalText(
                      field.defaultValue,
                      `${moduleName} navigation lifecycle action input default`,
                    ),
                    maximumLength,
                    order: fieldIndex,
                  });
                }),
          targetStatuses:
            action.targetStatuses === undefined
              ? undefined
              : stringList(
                  action.targetStatuses,
                  `${moduleName} navigation lifecycle action target statuses`,
                ),
          featureState: navigationFeatureState(action.featureState),
          order: Number.isInteger(action.order) ? Number(action.order) : index,
        });
      })
      .sort((left, right) => left.order - right.order),
  );
}

function parseWorkbenchPresentation(
  value: unknown,
  moduleName: string,
): AxisWorkbenchPresentation | undefined {
  if (value === undefined) return undefined;
  const presentation = record(value, `${moduleName} workbench presentation`);
  const ownerSelector = workspaceOwnerSelector(presentation.ownerSelector);
  const schemaDiscovery =
    presentation.schemaDiscovery === undefined
      ? undefined
      : parseWorkbenchSchemaDiscovery(presentation.schemaDiscovery);
  const defaultColumns =
    presentation.defaultColumns === undefined
      ? undefined
      : stringList(
          presentation.defaultColumns,
          `${moduleName} workbench presentation default columns`,
        );
  const hiddenFields =
    presentation.hiddenFields === undefined
      ? undefined
      : stringList(
          presentation.hiddenFields,
          `${moduleName} workbench presentation hidden fields`,
        );
  const editableFields =
    presentation.editableFields === undefined
      ? undefined
      : stringList(
          presentation.editableFields,
          `${moduleName} workbench presentation editable fields`,
        );
  const readonlyFields =
    presentation.readonlyFields === undefined
      ? undefined
      : stringList(
          presentation.readonlyFields,
          `${moduleName} workbench presentation readonly fields`,
        );
  const forbiddenFields =
    presentation.forbiddenFields === undefined
      ? undefined
      : stringList(
          presentation.forbiddenFields,
          `${moduleName} workbench presentation forbidden fields`,
        );
  const quickFilters =
    presentation.quickFilters === undefined
      ? undefined
      : parseWorkbenchPresentationQuickFilters(presentation.quickFilters, moduleName);
  const fixedFilters =
    presentation.fixedFilters === undefined
      ? undefined
      : parseWorkbenchPresentationQuickFilters(presentation.fixedFilters, moduleName);
  const recoveryActions =
    presentation.recoveryActions === undefined
      ? undefined
      : parseWorkbenchPresentationRecoveryActions(
          presentation.recoveryActions,
          moduleName,
        );
  return Object.freeze({
    ...(schemaDiscovery === undefined ? {} : { schemaDiscovery }),
    ...(ownerSelector === undefined ? {} : { ownerSelector }),
    ...(defaultColumns === undefined ? {} : { defaultColumns }),
    ...(hiddenFields === undefined ? {} : { hiddenFields }),
    ...(editableFields === undefined ? {} : { editableFields }),
    ...(readonlyFields === undefined ? {} : { readonlyFields }),
    ...(forbiddenFields === undefined ? {} : { forbiddenFields }),
    ...(quickFilters === undefined ? {} : { quickFilters }),
    ...(fixedFilters === undefined ? {} : { fixedFilters }),
    ...(recoveryActions === undefined ? {} : { recoveryActions }),
  });
}

function parseWorkbenchPresentationQuickFilters(
  value: unknown,
  moduleName: string,
): readonly AxisWorkbenchPresentationQuickFilter[] {
  if (!Array.isArray(value) || value.length > 24) {
    throw new Error(`${moduleName} workbench quick filters must be a bounded list`);
  }
  const ids = new Set<string>();
  return Object.freeze(
    value
      .map((candidate, index) => {
        const filter = record(candidate, `${moduleName} workbench quick filter`);
        const id = text(filter.id, `${moduleName} workbench quick filter id`);
        if (ids.has(id)) {
          throw new Error(`${moduleName} workbench quick filters contain duplicates`);
        }
        ids.add(id);
        const value = optionalText(
          filter.value,
          `${moduleName} workbench quick filter value`,
        );
        const values =
          filter.values === undefined
            ? undefined
            : stringList(filter.values, `${moduleName} workbench quick filter values`);
        if (value === undefined && (values === undefined || values.length === 0)) {
          throw new Error(`${moduleName} workbench quick filter value is required`);
        }
        return Object.freeze({
          id,
          label: text(filter.label, `${moduleName} workbench quick filter label`),
          field: text(filter.field, `${moduleName} workbench quick filter field`),
          ...(value === undefined ? {} : { value }),
          ...(values === undefined ? {} : { values }),
          order: Number.isInteger(filter.order) ? Number(filter.order) : index,
        });
      })
      .sort(
        (left, right) =>
          left.order - right.order || left.label.localeCompare(right.label),
      ),
  );
}

function parseWorkbenchPresentationRecoveryActions(
  value: unknown,
  moduleName: string,
): readonly AxisWorkbenchPresentationRecoveryAction[] {
  if (!Array.isArray(value) || value.length > 24) {
    throw new Error(`${moduleName} workbench recovery actions must be a bounded list`);
  }
  const ids = new Set<string>();
  return Object.freeze(
    value
      .map((candidate, index) => {
        const action = record(candidate, `${moduleName} workbench recovery action`);
        const id = text(action.id, `${moduleName} workbench recovery action id`);
        if (ids.has(id)) {
          throw new Error(
            `${moduleName} workbench recovery actions contain duplicates`,
          );
        }
        ids.add(id);
        const summary = optionalText(
          action.summary,
          `${moduleName} workbench recovery action summary`,
        );
        if (summary !== undefined && summary.length > 320) {
          throw new Error(
            `${moduleName} workbench recovery action summary is too long`,
          );
        }
        return Object.freeze({
          id,
          label: text(action.label, `${moduleName} workbench recovery action label`),
          ownerModule: text(
            action.ownerModule,
            `${moduleName} workbench recovery action owner module`,
          ),
          strategy: text(
            action.strategy,
            `${moduleName} workbench recovery action strategy`,
          ),
          handlerAction: text(
            action.handlerAction,
            `${moduleName} workbench recovery action handler`,
          ),
          ...(summary === undefined ? {} : { summary }),
          order: Number.isInteger(action.order) ? Number(action.order) : index,
        });
      })
      .sort(
        (left, right) =>
          left.order - right.order || left.label.localeCompare(right.label),
      ),
  );
}

function parseNavigation(
  catalogueValue: unknown,
  availabilityValue: unknown,
): readonly AxisNavigationItem[] {
  const catalogue = record(catalogueValue, 'BackOffice module catalogue');
  const availability = record(availabilityValue, 'BackOffice module availability');
  const navigation: AxisNavigationItem[] = [];

  Object.entries(catalogue).forEach(([moduleName, rawMetadata]) => {
    const metadata = record(rawMetadata, `BackOffice catalogue entry ${moduleName}`);
    if (metadata.enabled === false) return;
    const compatibility = record(metadata.compatibility, `${moduleName} compatibility`);
    if (compatibility.status === 'INCOMPATIBLE') return;
    if (metadata.requiredPermissions !== undefined) {
      stringList(metadata.requiredPermissions, `${moduleName} required permissions`);
    }
    if (!Array.isArray(metadata.navigation)) return;
    const moduleAvailability =
      availability[moduleName] === undefined
        ? 'UNKNOWN'
        : availabilityState(
            record(availability[moduleName], `${moduleName} availability`).state,
          );

    metadata.navigation.forEach((rawItem, index) => {
      const item = record(rawItem, `${moduleName} navigation item`);
      if (item.requiredPermissions !== undefined) {
        stringList(item.requiredPermissions, `${moduleName} navigation permissions`);
      }
      navigation.push(
        Object.freeze({
          id: text(item.id, `${moduleName} navigation id`),
          label: navigationDisplayLabel(
            text(item.label, `${moduleName} navigation label`),
          ),
          route: relativeRoute(item.route, `${moduleName} navigation route`),
          order: Number.isInteger(item.order) ? Number(item.order) : index,
          moduleName,
          category:
            typeof metadata.category === 'string' && metadata.category !== ''
              ? metadata.category
              : 'other',
          icon:
            typeof item.icon === 'string' && item.icon !== ''
              ? item.icon
              : typeof metadata.icon === 'string' && metadata.icon !== ''
                ? metadata.icon
                : 'module',
          availability: moduleAvailability,
          labelKey: optionalText(item.labelKey, `${moduleName} navigation label key`),
          parentId: optionalText(item.parentId, `${moduleName} navigation parent id`),
          parentModuleName:
            item.parentModuleName === undefined
              ? undefined
              : safeModuleName(
                  item.parentModuleName,
                  `${moduleName} navigation parent module name`,
                ),
          group: parseNavigationGroup(item.group, moduleName),
          perspectives:
            item.perspectives === undefined
              ? Object.freeze(['operations'])
              : stringList(item.perspectives, `${moduleName} navigation perspectives`),
          contexts:
            item.contexts === undefined
              ? Object.freeze([])
              : stringList(item.contexts, `${moduleName} navigation contexts`),
          featureState: navigationFeatureState(item.featureState),
          eligibleServers:
            item.eligibleServers === undefined
              ? undefined
              : stringList(item.eligibleServers, 'Eligible servers'),
          requiredPermissions:
            item.requiredPermissions === undefined
              ? undefined
              : stringList(
                  item.requiredPermissions,
                  `${moduleName} navigation permissions`,
                ),
          badgeProvider: parseBadgeProvider(item.badgeProvider, moduleName),
          workbenchTarget: parseWorkbenchTarget(item.workbenchTarget, moduleName),
          workbenchPresentation: parseWorkbenchPresentation(
            item.workbenchPresentation,
            moduleName,
          ),
          detailPanels: parseNavigationDetailPanels(item.detailPanels, moduleName),
          lifecycleActions: parseNavigationLifecycleActions(
            item.lifecycleActions,
            moduleName,
          ),
          help: parseNavigationHelp(item.help, moduleName),
          backendWorkspace: optionalBackendWorkspace(
            item.backendWorkspace,
            `${moduleName} navigation backend workspace`,
          ),
        }),
      );
    });
  });

  const byModule = new Map<string, AxisNavigationItem[]>();
  navigation.forEach((item) => {
    byModule.set(item.moduleName, [...(byModule.get(item.moduleName) ?? []), item]);
  });
  byModule.forEach((items, moduleName) => {
    const byId = new Map(items.map((item) => [item.id, item]));
    if (byId.size !== items.length) {
      throw new Error(`${moduleName} navigation contains duplicate ids`);
    }
  });
  const byNavigationKey = new Map(
    navigation.map((item) => [`${item.moduleName}:${item.id}`, item]),
  );
  navigation.forEach((item) => {
    if (item.parentModuleName && !item.parentId) {
      throw new Error(`${item.moduleName} navigation parent module requires parent id`);
    }
    const visited = new Set([`${item.moduleName}:${item.id}`]);
    let parentId = item.parentId;
    let parentModuleName = item.parentModuleName ?? item.moduleName;
    while (parentId) {
      const parentKey = `${parentModuleName}:${parentId}`;
      const parent = byNavigationKey.get(parentKey);
      if (!parent) {
        throw new Error(`${item.moduleName} navigation contains an orphan item`);
      }
      if (visited.has(parentKey)) {
        throw new Error(`${item.moduleName} navigation contains a cycle`);
      }
      visited.add(parentKey);
      parentId = parent.parentId;
      parentModuleName = parent.parentModuleName ?? parent.moduleName;
    }
  });

  return Object.freeze(
    navigation.sort(
      (left, right) =>
        left.order - right.order || left.label.localeCompare(right.label),
    ),
  );
}

function parseNavigationSourceTrace(
  value: unknown,
  moduleName: string,
): AxisNavigationSourceTrace | undefined {
  if (value === undefined) return undefined;
  const trace = record(value, `${moduleName} navigation source trace`);
  return Object.freeze({
    sourceType: text(trace.sourceType, `${moduleName} navigation source type`),
    ownerModule: safeModuleName(
      trace.ownerModule,
      `${moduleName} navigation source owner module`,
    ),
    stableIdentity: text(
      trace.stableIdentity,
      `${moduleName} navigation source stable identity`,
    ),
    overrideApplied: trace.overrideApplied === true,
    editable: trace.editable === true,
    lifecycleState: text(
      trace.lifecycleState,
      `${moduleName} navigation source lifecycle state`,
    ),
  });
}

function parseNavigationRouteOwner(
  value: unknown,
  moduleName: string,
): AxisNavigationRouteOwner | undefined {
  if (value === undefined) return undefined;
  const owner = record(value, `${moduleName} navigation route owner`);
  return Object.freeze({
    ownerType: text(owner.ownerType, `${moduleName} navigation route owner type`),
    ownerModule: safeModuleName(
      owner.ownerModule,
      `${moduleName} navigation route owner module`,
    ),
  });
}

function parseEffectiveNavigationComposition(
  value: unknown,
): AxisEffectiveNavigationComposition | undefined {
  if (value === undefined) return undefined;
  const composition = record(value, 'BackOffice effective navigation composition');
  const navigationValue = composition.navigation;
  if (!Array.isArray(navigationValue)) {
    throw new Error(
      'BackOffice effective navigation composition must contain navigation',
    );
  }
  const navigation = navigationValue.map((rawItem, index) => {
    const item = record(rawItem, 'BackOffice effective navigation item');
    const moduleName = safeModuleName(
      item.moduleName,
      'BackOffice effective navigation module name',
    );
    return Object.freeze({
      id: text(item.id, `${moduleName} effective navigation id`),
      label: navigationDisplayLabel(
        text(item.label, `${moduleName} effective navigation label`),
      ),
      route: relativeRoute(item.route, `${moduleName} effective navigation route`),
      order: Number.isInteger(item.order) ? Number(item.order) : index,
      moduleName,
      category:
        typeof item.category === 'string' && item.category !== ''
          ? item.category
          : 'other',
      icon: typeof item.icon === 'string' && item.icon !== '' ? item.icon : 'module',
      availability: availabilityState(item.availability),
      labelKey: optionalText(
        item.labelKey,
        `${moduleName} effective navigation label key`,
      ),
      parentId: optionalText(
        item.parentId,
        `${moduleName} effective navigation parent id`,
      ),
      parentModuleName:
        item.parentModuleName === undefined
          ? undefined
          : safeModuleName(
              item.parentModuleName,
              `${moduleName} effective navigation parent module name`,
            ),
      group: parseNavigationGroup(item.group, moduleName),
      perspectives:
        item.perspectives === undefined
          ? Object.freeze(['operations'])
          : stringList(
              item.perspectives,
              `${moduleName} effective navigation perspectives`,
            ),
      contexts:
        item.contexts === undefined
          ? Object.freeze([])
          : stringList(item.contexts, `${moduleName} effective navigation contexts`),
      featureState: navigationFeatureState(item.featureState),
      eligibleServers:
        item.eligibleServers === undefined
          ? undefined
          : stringList(item.eligibleServers, 'Eligible servers'),
      requiredPermissions:
        item.requiredPermissions === undefined
          ? undefined
          : stringList(
              item.requiredPermissions,
              `${moduleName} navigation permissions`,
            ),
      badgeProvider: parseBadgeProvider(item.badgeProvider, moduleName),
      workbenchTarget: parseWorkbenchTarget(item.workbenchTarget, moduleName),
      workbenchPresentation: parseWorkbenchPresentation(
        item.workbenchPresentation,
        moduleName,
      ),
      detailPanels: parseNavigationDetailPanels(item.detailPanels, moduleName),
      lifecycleActions: parseNavigationLifecycleActions(
        item.lifecycleActions,
        moduleName,
      ),
      help: parseNavigationHelp(item.help, moduleName),
      backendWorkspace: optionalBackendWorkspace(
        item.backendWorkspace,
        `${moduleName} effective navigation backend workspace`,
      ),
      sourceTrace: parseNavigationSourceTrace(item.sourceTrace, moduleName),
      routeOwner: parseNavigationRouteOwner(item.routeOwner, moduleName),
    } satisfies AxisNavigationItem);
  });
  const warnings = Array.isArray(composition.warnings)
    ? composition.warnings
        .filter(
          (warning): warning is Record<string, unknown> =>
            typeof warning === 'object' && warning !== null && !Array.isArray(warning),
        )
        .map((warning) => Object.freeze({ ...warning }))
    : [];
  return Object.freeze({
    contractVersion: Number.isInteger(composition.contractVersion)
      ? Number(composition.contractVersion)
      : 0,
    version: Number.isInteger(composition.version) ? Number(composition.version) : 0,
    checksum: text(composition.checksum, 'BackOffice effective navigation checksum'),
    lifecycleState: text(
      composition.lifecycleState,
      'BackOffice effective navigation lifecycle state',
    ),
    source: text(composition.source, 'BackOffice effective navigation source'),
    fallbackActive: composition.fallbackActive === true,
    fallbackReason: optionalText(
      composition.fallbackReason,
      'BackOffice effective navigation fallback reason',
    ),
    authoring:
      typeof composition.authoring === 'object' &&
      composition.authoring !== null &&
      !Array.isArray(composition.authoring)
        ? Object.freeze({ ...(composition.authoring as Record<string, unknown>) })
        : undefined,
    navigation: Object.freeze(navigation),
    warnings: Object.freeze(warnings),
    generatedAt: text(
      composition.generatedAt,
      'BackOffice effective navigation generated time',
    ),
  });
}

function parseModuleContext(modulesValue: unknown): {
  readonly environments: readonly string[];
  readonly connections: Readonly<Record<string, readonly AxisModuleConnection[]>>;
  readonly catalog: Readonly<Record<string, AxisModuleCatalogEntry>>;
} {
  const modules = record(modulesValue, 'BackOffice authorized modules');
  const environments: string[] = [];
  const connections: Record<string, readonly AxisModuleConnection[]> = {};
  const catalog: Record<string, AxisModuleCatalogEntry> = {};
  Object.entries(modules).forEach(([moduleName, instances]) => {
    if (!Array.isArray(instances)) {
      throw new Error('BackOffice module instances must be a list');
    }
    const moduleConnections: AxisModuleConnection[] = [];
    instances.forEach((instance) => {
      const lease = record(instance, 'BackOffice module lease');
      if (!catalog[moduleName]) {
        catalog[moduleName] = Object.freeze({
          moduleName,
          displayName: optionalText(lease.displayName, `${moduleName} display name`),
          parentModule: optionalText(lease.parentModule, `${moduleName} parent module`),
          canonicalIdentity: optionalText(
            lease.canonicalIdentity,
            `${moduleName} canonical identity`,
          ),
          moduleKind: optionalText(lease.moduleKind, `${moduleName} kind`),
        });
      }
      const environment =
        typeof lease.environment === 'string' && lease.environment !== ''
          ? lease.environment
          : undefined;
      if (environment) environments.push(environment);
      if (
        lease.clientCallable === true &&
        lease.endpoint !== undefined &&
        environment
      ) {
        const server = optionalText(lease.server, `${moduleName} server`);
        const runtimeRoleValue =
          lease.runtimeRole === undefined
            ? undefined
            : record(lease.runtimeRole, `${moduleName} runtime role`);
        const runtimeRole = runtimeRoleValue
          ? Object.freeze({
              code: text(runtimeRoleValue.code, `${moduleName} runtime role code`),
              publication: text(
                runtimeRoleValue.publication,
                `${moduleName} publication role`,
              ),
            })
          : undefined;
        moduleConnections.push(
          Object.freeze({
            moduleName,
            instanceId: text(lease.instanceId, `${moduleName} instanceId`),
            endpoint: baseUrl(lease.endpoint, `${moduleName} endpoint`),
            environment,
            ...(server === undefined ? {} : { server }),
            ...(runtimeRole === undefined ? {} : { runtimeRole }),
            state: availabilityState(lease.state),
          }),
        );
      }
    });
    if (moduleConnections.length > 0) {
      connections[moduleName] = Object.freeze(
        moduleConnections.sort((left, right) =>
          left.instanceId.localeCompare(right.instanceId),
        ),
      );
    }
  });
  return Object.freeze({
    environments: Object.freeze([...new Set(environments)].sort()),
    connections: Object.freeze({ ...connections }),
    catalog: Object.freeze({ ...catalog }),
  });
}

/** Older registries omit guide ownership entirely. Explicit ownership must be complete. */
function parseDocumentationGuide(
  source: Record<string, unknown>,
  id: string,
): AxisDocumentationGuideMetadata {
  const { guide, projectId, projectLabel, channelId, channelLabel } = source;
  if (guide === 'project') {
    return {
      guide,
      ...(source.channelReferences === undefined
        ? {}
        : {
            channelReferences: Object.freeze(
              array(
                source.channelReferences,
                `${id} documentation channel references`,
              ).map((candidate) => {
                const name = `${id} documentation channel reference`;
                const reference = record(candidate, name);
                return Object.freeze({
                  sourceId: text(reference.sourceId, `${name} source id`),
                  channelId: text(reference.channelId, `${name} channel id`),
                  channelLabel: text(reference.channelLabel, `${name} channel label`),
                });
              }),
            ),
          }),
      projectId: text(projectId, `${id} documentation project id`),
      projectLabel: text(projectLabel, `${id} documentation project label`),
      ...(channelId === undefined && channelLabel === undefined
        ? {}
        : {
            channelId: text(channelId, `${id} documentation channel id`),
            channelLabel: text(channelLabel, `${id} documentation channel label`),
          }),
    };
  }
  if (
    [projectId, projectLabel, channelId, channelLabel, source.channelReferences].some(
      (value) => value !== undefined,
    )
  ) {
    throw new Error(`${id} documentation project metadata requires a project guide`);
  }
  if (guide === undefined) return {};
  if (guide === 'framework' || guide === 'axis') return { guide };
  throw new Error(`${id} documentation guide is unsupported`);
}

function parseDocumentationSources(value: unknown): readonly AxisDocumentationSource[] {
  if (!Array.isArray(value)) {
    throw new Error('BackOffice documentation sources must be a list');
  }
  const ids = new Set<string>();
  const sources = value.map((candidate, index): AxisDocumentationSource => {
    const source = record(candidate, 'BackOffice documentation source');
    const id = text(source.id, 'documentation source id');
    if (ids.has(id))
      throw new Error('BackOffice documentation sources contain duplicate ids');
    ids.add(id);
    const common = {
      id,
      ...parseDocumentationGuide(source, id),
      ...(source.articleRoutes === undefined
        ? {}
        : {
            articleRoutes: Object.freeze(
              stringList(
                source.articleRoutes,
                `${id} documentation article routes`,
              ).map((route) => {
                if (!/^\/docs(?:\/[A-Za-z0-9_-]+)+$/.test(route)) {
                  throw new Error(
                    `${id} documentation article routes must target canonical /docs paths`,
                  );
                }
                return route;
              }),
            ),
          }),
      label: text(source.label, `${id} documentation label`),
      route: relativeRoute(source.route, `${id} documentation route`),
      order: Number.isInteger(source.order) ? Number(source.order) : index,
      ownerModule: text(source.ownerModule, `${id} documentation owner`),
      connectionModule: text(
        source.connectionModule,
        `${id} documentation connection module`,
      ),
      labelKey: optionalText(source.labelKey, `${id} documentation label key`),
      dashboard: parseDocumentationDashboard(source.dashboard, `${id} documentation`),
    };
    if (source.type === 'CMS') {
      return Object.freeze({
        ...common,
        type: 'CMS',
        site: text(source.site, `${id} documentation Site`),
        catalog: text(source.catalog, `${id} documentation catalog`),
        defaultPage: relativeRoute(source.defaultPage, `${id} default page`),
        packCode: text(source.packCode, `${id} content-pack code`),
        ...(source.initializationProfile === undefined
          ? {}
          : {
              initializationProfile: text(
                source.initializationProfile,
                `${id} initialization profile`,
              ),
            }),
      });
    }
    if (source.type === 'OPENAPI') {
      return Object.freeze({
        ...common,
        type: 'OPENAPI',
        openApiPath: relativeRoute(source.openApiPath, `${id} OpenAPI path`),
        swaggerPath: relativeRoute(source.swaggerPath, `${id} Swagger path`),
      });
    }
    throw new Error(`${id} documentation source type is unsupported`);
  });
  return Object.freeze(
    sources.sort(
      (left, right) =>
        left.order - right.order || left.label.localeCompare(right.label),
    ),
  );
}

function parseDocumentationDashboard(
  value: unknown,
  name: string,
): AxisDocumentationDashboardMetadata {
  if (value === undefined) {
    return Object.freeze({ audiences: Object.freeze([]) });
  }
  const dashboard = record(value, `${name} dashboard`);
  return Object.freeze({
    summary: optionalText(dashboard.summary, `${name} dashboard summary`),
    kind: optionalText(dashboard.kind, `${name} dashboard kind`),
    icon: optionalText(dashboard.icon, `${name} dashboard icon`),
    audiences:
      dashboard.audiences === undefined
        ? Object.freeze([])
        : stringList(dashboard.audiences, `${name} dashboard audiences`),
    coverage:
      dashboard.coverage === undefined
        ? undefined
        : parseDocumentationCoverage(dashboard.coverage, `${name} dashboard coverage`),
  });
}

function parseDocumentationCoverage(
  value: unknown,
  name: string,
): AxisDocumentationCoverage {
  const coverage = record(value, name);
  const score = nonNegativeInteger(coverage.score, `${name} score`);
  if (score > 100) {
    throw new Error(`${name} score must be between 0 and 100`);
  }
  if (
    typeof coverage.status !== 'string' ||
    !['STRONG', 'PARTIAL', 'NEEDS_WORK', 'REFERENCE'].includes(coverage.status)
  ) {
    throw new Error(`${name} status is unsupported`);
  }
  return Object.freeze({
    score,
    status: coverage.status as AxisDocumentationCoverage['status'],
    signals:
      coverage.signals === undefined
        ? Object.freeze([])
        : stringList(coverage.signals, `${name} signals`),
    gaps:
      coverage.gaps === undefined
        ? Object.freeze([])
        : stringList(coverage.gaps, `${name} gaps`),
  });
}

/** Decode the employee session rules returned at bootstrap. */
export function parseEmployeePolicy(value: unknown): AxisEmployeePolicy {
  const policy = record(value, 'BackOffice Axis employee policy');
  const presentation =
    policy.sessionRecoveryPresentation === undefined
      ? undefined
      : record(
          policy.sessionRecoveryPresentation,
          'Axis session recovery presentation',
        );
  if (
    presentation &&
    (Object.keys(presentation).sort().join(',') !== 'expiredMessage,lockedMessage' ||
      !['lockedMessage', 'expiredMessage'].every(
        (key) =>
          typeof presentation[key] === 'string' &&
          presentation[key].trim().length > 0 &&
          presentation[key].length <= 1024,
      ))
  )
    throw new Error('Axis session recovery presentation is incompatible');
  if (
    policy.contractVersion !== 0 ||
    typeof policy.screenLockEnabled !== 'boolean' ||
    !Number.isInteger(policy.idleTimeoutSeconds) ||
    Number(policy.idleTimeoutSeconds) < 60 ||
    Number(policy.idleTimeoutSeconds) > 86_400 ||
    !Number.isInteger(policy.recentNavigationLimit) ||
    Number(policy.recentNavigationLimit) < 1 ||
    Number(policy.recentNavigationLimit) > 24 ||
    !['DEFAULT', 'PERSISTED'].includes(String(policy.source))
  ) {
    throw new Error('BackOffice Axis employee policy is incompatible');
  }
  return Object.freeze({
    contractVersion: 0,
    screenLockEnabled: policy.screenLockEnabled,
    idleTimeoutSeconds: Number(policy.idleTimeoutSeconds),
    recentNavigationLimit: Number(policy.recentNavigationLimit),
    revision: nonNegativeInteger(policy.revision, 'Axis policy revision'),
    source: policy.source as 'DEFAULT' | 'PERSISTED',
    ...(presentation
      ? {
          sessionRecoveryPresentation: Object.freeze({
            lockedMessage: presentation.lockedMessage as string,
            expiredMessage: presentation.expiredMessage as string,
          }),
        }
      : {}),
  });
}

/** Optional public observation; only the Profile owner may advertise registration availability. */
function publicInvitedRegistrationAvailable(value: unknown): boolean {
  if (value === undefined) return false;
  const availability = record(value, 'public feature availability');
  if (availability.profile === undefined) return false;
  const profile = record(availability.profile, 'Profile public features');
  const features = record(profile.features, 'Profile public feature observations');
  if (
    profile.contractVersion !== 1 ||
    Object.keys(profile).length !== 2 ||
    Object.keys(features).length > 32 ||
    Object.entries(features).some(
      ([key, enabled]) =>
        !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(key) || typeof enabled !== 'boolean',
    )
  )
    throw new Error('Profile public feature observations are incompatible');
  return features.invitedEmployeeRegistration === true;
}

/** Validate public startup metadata before using it on the login screen. */
export function parsePublicBootstrap(
  value: unknown,
  expectedVersion: number,
): AxisPublicBootstrap {
  const envelope = record(value, 'BackOffice public bootstrap response');
  if (!isOwnerResponse(envelope))
    throw new Error('BackOffice public bootstrap could not be confirmed');
  const data = record(envelope.data, 'BackOffice public bootstrap data');
  if (
    data.contractVersion !== expectedVersion ||
    data.clientContractVersion !== expectedVersion
  ) {
    throw new Error('BackOffice public bootstrap contract is incompatible');
  }
  const endpoints = record(data.endpoints, 'public bootstrap endpoints');
  const composition = record(data.uiComposition, 'public bootstrap composition');
  if (composition.fallbackMode !== 'STATIC_RECOVERY_SHELL') {
    throw new Error('BackOffice public bootstrap fallback mode is unsupported');
  }
  return Object.freeze({
    contractVersion: expectedVersion,
    clientContractVersion: expectedVersion,
    ...(publicInvitedRegistrationAvailable(data.featureAvailability)
      ? { invitedEmployeeRegistrationAvailable: true }
      : {}),
    endpoints: Object.freeze({
      profile: baseUrl(endpoints.profile, 'profile endpoint'),
      cms: baseUrl(endpoints.cms, 'cms endpoint'),
      ...(endpoints.localization !== undefined
        ? { localization: baseUrl(endpoints.localization, 'localization endpoint') }
        : {}),
    }),
    uiComposition: Object.freeze({
      site: text(composition.site, 'composition site'),
      catalog: text(composition.catalog, 'composition catalog'),
      defaultPublicPage: relativeRoute(
        composition.defaultPublicPage,
        'default public page',
      ),
      defaultAuthenticatedPage: relativeRoute(
        composition.defaultAuthenticatedPage,
        'default authenticated page',
      ),
      locale: text(composition.locale, 'composition locale'),
      supportedLocales:
        composition.supportedLocales === undefined
          ? Object.freeze([text(composition.locale, 'composition locale')])
          : stringList(composition.supportedLocales, 'composition supported locales'),
      fallbackLocales:
        composition.fallbackLocales === undefined
          ? Object.freeze([])
          : stringList(composition.fallbackLocales, 'composition fallback locales'),
      channel: text(composition.channel, 'composition channel'),
      fallbackMode: 'STATIC_RECOVERY_SHELL',
    }),
  });
}

/** Transient public discovery outage; never used for authentication or writes. */
export class PublicBootstrapUnavailableError extends Error {}

/** Transient authenticated GET outage only; credential denial and malformed contracts remain permanent. */
export class AuthenticatedBootstrapUnavailableError extends Error {
  readonly retryAfterMs: number;
  constructor(message: string, retryAfter: string | null = null, now = Date.now()) {
    super(message);
    const delay =
      retryAfter && /^\d+$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : retryAfter
          ? Date.parse(retryAfter) - now
          : 0;
    this.retryAfterMs = Number.isFinite(delay)
      ? Math.min(300_000, Math.max(0, delay))
      : 30_000;
  }
}

/** Fetch and validate public bootstrap settings before authentication. */
export async function loadPublicBootstrap(
  backofficeBaseUrl: string,
  clientContractVersion: number,
  timeoutMs: number,
  fetchImplementation: typeof fetch = fetch,
): Promise<AxisPublicBootstrap> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL('/nodics/backoffice/v0/bootstrap/public', backofficeBaseUrl);
    const response = await fetchImplementation(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-nodics-client-contract-version': String(clientContractVersion),
      },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
    }).catch(() => {
      throw new PublicBootstrapUnavailableError(
        'Axis could not connect to the server.',
      );
    });
    if (!response.ok) {
      const Failure = [408, 429, 502, 503, 504].includes(response.status)
        ? PublicBootstrapUnavailableError
        : Error;
      throw new Failure(
        `BackOffice public bootstrap returned HTTP ${String(response.status)}`,
      );
    }
    return parsePublicBootstrap(await response.json(), clientContractVersion);
  } catch (error: unknown) {
    if (controller.signal.aborted) {
      throw new PublicBootstrapUnavailableError(
        'BackOffice public bootstrap timed out',
      );
    }
    throw error instanceof Error
      ? error
      : new Error('BackOffice public bootstrap failed');
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function parseApplicationInitializationProfiles(
  value: unknown,
): readonly AxisApplicationInitializationProfile[] {
  if (value === undefined) return Object.freeze([]);
  if (!Array.isArray(value)) {
    throw new Error('BackOffice application initialization profiles must be a list');
  }
  return Object.freeze(
    value.map((candidate) => {
      const profile = record(
        candidate,
        'BackOffice application initialization profile',
      );
      const activationPolicy = record(
        profile.activationPolicy ?? {},
        'BackOffice application initialization activation policy',
      );
      const dataPackages = Array.isArray(profile.dataPackages)
        ? profile.dataPackages.map((candidatePackage) => {
            const dataPackage = record(
              candidatePackage,
              'BackOffice application initialization data package',
            );
            return Object.freeze({
              code: text(
                dataPackage.code,
                'application initialization data package code',
              ),
              kind: text(
                dataPackage.kind,
                'application initialization data package kind',
              ),
              required:
                typeof dataPackage.required === 'boolean' ? dataPackage.required : true,
              trigger: text(
                dataPackage.trigger,
                'application initialization data package trigger',
              ),
            });
          })
        : [];
      return Object.freeze({
        code: text(profile.code, 'application initialization profile code'),
        setupPlan: parseApplicationSetupPlan(profile.setupPlan),
        visual: parseApplicationVisual(profile.visual),
        title: text(profile.title, 'application initialization profile title'),
        kind: text(profile.kind, 'application initialization profile kind'),
        category: text(profile.category, 'application initialization profile category'),
        summary: typeof profile.summary === 'string' ? profile.summary : '',
        order: nonNegativeInteger(
          profile.order ?? 1000,
          'application initialization profile order',
        ),
        type: text(profile.type, 'application initialization profile type'),
        owner: text(profile.owner, 'application initialization profile owner'),
        applicationCode: text(
          profile.applicationCode,
          'application initialization application code',
        ),
        siteCode: text(profile.siteCode, 'application initialization site code'),
        baselineCode: text(
          profile.baselineCode,
          'application initialization baseline code',
        ),
        ...(profile.contentPackCode === undefined
          ? {}
          : {
              contentPackCode: text(
                profile.contentPackCode,
                'application initialization content pack code',
              ),
            }),
        requiredServers: Object.freeze(
          Array.isArray(profile.requiredServers)
            ? profile.requiredServers.map((server) =>
                text(server, 'application initialization required server'),
              )
            : [],
        ),
        dataPackages: Object.freeze(dataPackages),
        activationPolicy: Object.freeze({
          approvalRequiredForOnline:
            typeof activationPolicy.approvalRequiredForOnline === 'boolean'
              ? activationPolicy.approvalRequiredForOnline
              : true,
          requiredDataTrigger:
            typeof activationPolicy.requiredDataTrigger === 'string'
              ? activationPolicy.requiredDataTrigger
              : 'ACTIVATION',
          sampleDataTrigger:
            typeof activationPolicy.sampleDataTrigger === 'string'
              ? activationPolicy.sampleDataTrigger
              : 'USER',
        }),
      });
    }),
  );
}

function parseStartupValidationReport(value: unknown): AxisStartupValidationReport {
  const source = record(value, 'startup validation');
  const summary = record(source.summary, 'startup validation summary');
  const rawBootstrapChecks =
    source.bootstrapChecks === undefined
      ? {
          total: 0,
          ready: 0,
          missing: 0,
          needsAttention: 0,
          checks: [],
        }
      : source.bootstrapChecks;
  const bootstrapChecks = record(
    rawBootstrapChecks,
    'startup validation bootstrap checks',
  );
  return Object.freeze({
    state: startupValidationState(source.state, 'startup validation'),
    checkedAt: text(source.checkedAt, 'startup validation checked at'),
    source: text(source.source, 'startup validation source'),
    summary: Object.freeze({
      total: nonNegativeInteger(summary.total, 'startup validation total'),
      errors: nonNegativeInteger(summary.errors, 'startup validation errors'),
      warnings: nonNegativeInteger(summary.warnings, 'startup validation warnings'),
      info: nonNegativeInteger(summary.info, 'startup validation info'),
      dismissible: nonNegativeInteger(
        summary.dismissible,
        'startup validation dismissible',
      ),
      acknowledged: nonNegativeInteger(
        summary.acknowledged ?? 0,
        'startup validation acknowledged',
      ),
    }),
    bootstrapChecks: Object.freeze({
      total: nonNegativeInteger(
        bootstrapChecks.total,
        'startup validation bootstrap total',
      ),
      ready: nonNegativeInteger(
        bootstrapChecks.ready,
        'startup validation bootstrap ready',
      ),
      missing: nonNegativeInteger(
        bootstrapChecks.missing,
        'startup validation bootstrap missing',
      ),
      needsAttention: nonNegativeInteger(
        bootstrapChecks.needsAttention,
        'startup validation bootstrap needs attention',
      ),
      checks: Object.freeze(
        array(bootstrapChecks.checks, 'startup validation bootstrap checks').map(
          (check, index) => {
            const parsed = record(
              check,
              `startup validation bootstrap check ${String(index)}`,
            );
            return Object.freeze({
              code: text(parsed.code, 'startup validation bootstrap check code'),
              state: startupBootstrapCheckState(
                parsed.state,
                'startup validation bootstrap check',
              ),
              owner: text(parsed.owner, 'startup validation bootstrap check owner'),
              ownerType: text(
                parsed.ownerType,
                'startup validation bootstrap check owner type',
              ),
              propertyPath: optionalText(
                parsed.propertyPath,
                'startup validation bootstrap check property path',
              ),
              message: text(
                parsed.message,
                'startup validation bootstrap check message',
              ),
              action: text(parsed.action, 'startup validation bootstrap check action'),
              auditRequired:
                typeof parsed.auditRequired === 'boolean'
                  ? parsed.auditRequired
                  : false,
            });
          },
        ),
      ),
    }),
    findings: Object.freeze(
      array(source.findings, 'startup validation findings').map((finding, index) => {
        const parsed = record(finding, `startup validation finding ${String(index)}`);
        const repair =
          parsed.repair === undefined
            ? undefined
            : record(
                parsed.repair,
                `startup validation finding ${String(index)} repair`,
              );
        const acknowledgement =
          parsed.acknowledgement === undefined
            ? undefined
            : record(
                parsed.acknowledgement,
                `startup validation finding ${String(index)} acknowledgement`,
              );
        return Object.freeze({
          code: text(parsed.code, 'startup validation finding code'),
          severity: startupValidationSeverity(
            parsed.severity,
            'startup validation finding',
          ),
          owner: text(parsed.owner, 'startup validation finding owner'),
          ownerType: text(parsed.ownerType, 'startup validation finding owner type'),
          propertyPath: optionalText(
            parsed.propertyPath,
            'startup validation finding property path',
          ),
          message: text(parsed.message, 'startup validation finding message'),
          action: text(parsed.action, 'startup validation finding action'),
          dismissible:
            typeof parsed.dismissible === 'boolean' ? parsed.dismissible : false,
          auditRequired:
            typeof parsed.auditRequired === 'boolean' ? parsed.auditRequired : false,
          ...(acknowledgement
            ? {
                acknowledgement: Object.freeze({
                  acknowledged:
                    typeof acknowledgement.acknowledged === 'boolean'
                      ? acknowledgement.acknowledged
                      : false,
                  acknowledgedAt: text(
                    acknowledgement.acknowledgedAt,
                    'startup validation finding acknowledgement timestamp',
                  ),
                  acknowledgedBy: text(
                    acknowledgement.acknowledgedBy,
                    'startup validation finding acknowledgement principal',
                  ),
                  reasonCode: optionalText(
                    acknowledgement.reasonCode,
                    'startup validation finding acknowledgement reason code',
                  ),
                }),
              }
            : {}),
          ...(repair
            ? {
                repair: Object.freeze({
                  available:
                    typeof repair.available === 'boolean' ? repair.available : false,
                  operation: text(
                    repair.operation,
                    'startup validation finding repair operation',
                  ),
                  actionCode: text(
                    repair.actionCode,
                    'startup validation finding repair action code',
                  ),
                  eligibility: startupRepairEligibility(
                    repair.eligibility,
                    'startup validation finding repair',
                  ),
                  label: text(repair.label, 'startup validation finding repair label'),
                  idempotent:
                    typeof repair.idempotent === 'boolean' ? repair.idempotent : false,
                  requiresConfirmation:
                    typeof repair.requiresConfirmation === 'boolean'
                      ? repair.requiresConfirmation
                      : true,
                  unavailableReason: optionalText(
                    repair.unavailableReason,
                    'startup validation finding repair unavailable reason',
                  ),
                }),
              }
            : {}),
        });
      }),
    ),
  });
}

function parseOperationalReadinessReport(
  value: unknown,
): AxisOperationalReadinessReport | undefined {
  if (value === undefined || value === null) return undefined;
  const source = record(value, 'operational readiness');
  const summary = record(source.summary, 'operational readiness summary');
  return Object.freeze({
    contractVersion: nonNegativeInteger(
      source.contractVersion,
      'operational readiness contract version',
    ),
    state: startupValidationState(source.state, 'operational readiness'),
    checkedAt: text(source.checkedAt, 'operational readiness checked at'),
    source: text(source.source, 'operational readiness source'),
    summary: Object.freeze({ ...summary }),
    sections: Object.freeze(
      array(source.sections, 'operational readiness sections').map((section, index) => {
        const parsed = record(
          section,
          `operational readiness section ${String(index)}`,
        );
        return Object.freeze({
          key: text(parsed.key, 'operational readiness section key'),
          title: text(parsed.title, 'operational readiness section title'),
          businessStatus: text(
            parsed.businessStatus,
            'operational readiness section business status',
          ),
          ownerModule: text(
            parsed.ownerModule,
            'operational readiness section owner module',
          ),
          source: text(parsed.source, 'operational readiness section source'),
          route: text(parsed.route, 'operational readiness section route'),
          summary: Object.freeze({
            ...record(parsed.summary, 'operational readiness section summary'),
          }),
          blockers: Object.freeze(
            array(parsed.blockers, 'operational readiness section blockers').map(
              (blocker, blockerIndex) => {
                const parsedBlocker = record(
                  blocker,
                  `operational readiness blocker ${String(blockerIndex)}`,
                );
                return Object.freeze({
                  blockerCode: text(
                    parsedBlocker.blockerCode,
                    'operational readiness blocker code',
                  ),
                  code: text(parsedBlocker.code, 'operational readiness code'),
                  severity: text(
                    parsedBlocker.severity,
                    'operational readiness blocker severity',
                  ),
                  ownerType: text(
                    parsedBlocker.ownerType,
                    'operational readiness blocker owner type',
                  ),
                  source: text(
                    parsedBlocker.source,
                    'operational readiness blocker source',
                  ),
                  action: text(
                    parsedBlocker.action,
                    'operational readiness blocker action',
                  ),
                  message: text(
                    parsedBlocker.message,
                    'operational readiness blocker message',
                  ),
                  disabledReason: text(
                    parsedBlocker.disabledReason,
                    'operational readiness blocker disabled reason',
                  ),
                  repair: Object.freeze({
                    ...record(
                      parsedBlocker.repair,
                      'operational readiness blocker repair',
                    ),
                  }),
                  suggestedAction: text(
                    parsedBlocker.suggestedAction,
                    'operational readiness blocker suggested action',
                  ),
                  businessImpact: optionalText(
                    parsedBlocker.businessImpact,
                    'operational readiness blocker business impact',
                  ),
                  recoveryHint: optionalText(
                    parsedBlocker.recoveryHint,
                    'operational readiness blocker recovery hint',
                  ),
                });
              },
            ),
          ),
          nextAction: text(
            parsed.nextAction,
            'operational readiness section next action',
          ),
        });
      }),
    ),
  });
}

/** Normal admission reads retain fresh owner gates but request the optional diagnostic sweep separately. */
export function loadAuthenticatedBootstrap(
  backofficeBaseUrl: string,
  clientContractVersion: number,
  accessToken: string,
  timeoutMs: number,
  fetchImplementation: typeof fetch = fetch,
): Promise<AxisAuthenticatedBootstrap> {
  return loadBootstrapProjection(
    backofficeBaseUrl,
    clientContractVersion,
    accessToken,
    timeoutMs,
    false,
    fetchImplementation,
  );
}

/** Observes the complete existing owner report, bound to the currently admitted tenant and BackOffice source. No retries, commands or retained authority. */
export async function loadOperationalReadiness(
  backofficeBaseUrl: string,
  clientContractVersion: number,
  accessToken: string,
  timeoutMs: number,
  expected: AxisAuthenticatedBootstrap,
  signal?: AbortSignal,
  fetchImplementation: typeof fetch = fetch,
): Promise<AxisOperationalReadinessReport> {
  const current = await loadBootstrapProjection(
    backofficeBaseUrl,
    clientContractVersion,
    accessToken,
    timeoutMs,
    true,
    fetchImplementation,
    signal,
  );
  const identity = (bootstrap: AxisAuthenticatedBootstrap) => {
    const connection = selectModuleConnection(bootstrap, 'backoffice');
    return connection
      ? JSON.stringify([
          connection.moduleName,
          connection.instanceId,
          connection.endpoint,
          connection.environment,
          connection.server,
          connection.runtimeRole?.code,
          connection.runtimeRole?.publication,
          connection.state,
        ])
      : undefined;
  };
  if (signal?.aborted)
    throw new DOMException('Readiness observation was cancelled.', 'AbortError');
  if (
    current.tenantCode !== expected.tenantCode ||
    !identity(expected) ||
    identity(current) !== identity(expected)
  )
    throw new Error(
      'BackOffice readiness source changed. Refresh the authenticated catalogue.',
    );
  if (!current.operationalReadiness)
    throw new Error('BackOffice operational readiness is unavailable.');
  const report = current.operationalReadiness;
  // Older diagnostic reports have no receipt. Never present their source as proof of persistence.
  if (report.summary.latestSnapshot !== undefined) {
    const receipt = record(
      report.summary.latestSnapshot,
      'operational readiness receipt',
    );
    if (
      receipt.durable === false &&
      receipt.state === 'UNAVAILABLE' &&
      report.state === 'NOT_READY' &&
      report.sections.some(
        (section) =>
          section.key === 'readinessEvidence' &&
          section.blockers.some(
            (blocker) => blocker.code === 'READINESS_EVIDENCE_UNAVAILABLE',
          ),
      )
    )
      return report;
    const build = record(receipt.buildIdentity, 'operational readiness build');
    const owner = selectModuleConnection(current, 'backoffice');
    if (
      receipt.durable !== true ||
      receipt.state !== report.state ||
      receipt.checkedAt !== report.checkedAt ||
      !Number.isFinite(Date.parse(report.checkedAt)) ||
      receipt.blockerCount !==
        report.sections.reduce((sum, item) => sum + item.blockers.length, 0) ||
      typeof receipt.evidenceCode !== 'string' ||
      !/^readinessSnapshot:[a-f0-9-]{36}$/u.test(receipt.evidenceCode) ||
      typeof build.inputDigest !== 'string' ||
      !/^[a-f0-9]{64}$/u.test(build.inputDigest) ||
      build.environment !== owner?.environment ||
      (owner?.server && build.server !== owner.server)
    )
      throw new Error(
        'The readiness receipt does not match the current BackOffice report.',
      );
  }
  return report;
}

/** Parses the inert observation capability; it is never a readiness result or an admission grant. */
function parseOperationalReadinessObservation(
  value: unknown,
): AxisAuthenticatedBootstrap['operationalReadinessObservation'] {
  if (value === undefined) return undefined;
  const source = record(value, 'operational readiness observation');
  if (
    source.contractVersion !== 1 ||
    source.mode !== 'ON_DEMAND' ||
    Object.keys(source).some(
      (key) => !['contractVersion', 'mode', 'presentation'].includes(key),
    )
  )
    throw new Error('BackOffice operational readiness observation is invalid');
  let presentation: AxisReadinessPresentation | undefined;
  if (source.presentation !== undefined) {
    const copy = record(source.presentation, 'readiness presentation');
    const keys = [
      'openLabel',
      'title',
      'description',
      'refreshLabel',
      'closeLabel',
      'loadingMessage',
      'errorMessage',
      'checkedAtLabel',
      'receiptLabel',
      'buildLabel',
      'stateLabel',
      'nextActionLabel',
      'historicalMessage',
    ] as const;
    if (
      Object.keys(copy).some((key) => !keys.includes(key as (typeof keys)[number])) ||
      keys.some(
        (key) =>
          typeof copy[key] !== 'string' || !copy[key].trim() || copy[key].length > 1024,
      )
    )
      throw new Error('BackOffice operational readiness presentation is invalid');
    presentation = Object.freeze(
      Object.fromEntries(keys.map((key) => [key, copy[key]])),
    ) as unknown as AxisReadinessPresentation;
  }
  return Object.freeze({
    contractVersion: 1,
    mode: 'ON_DEMAND',
    ...(presentation ? { presentation } : {}),
  });
}

async function loadBootstrapProjection(
  backofficeBaseUrl: string,
  clientContractVersion: number,
  accessToken: string,
  timeoutMs: number,
  includeOperationalReadiness: boolean,
  fetchImplementation: typeof fetch,
  signal?: AbortSignal,
): Promise<AxisAuthenticatedBootstrap> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const url = new URL('/nodics/backoffice/v0/bootstrap', backofficeBaseUrl);
  url.searchParams.set('projection', 'axis-client-v1');
  url.searchParams.set(
    'includeOperationalReadiness',
    String(includeOperationalReadiness),
  );
  try {
    const response = await fetchImplementation(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'x-nodics-client-contract-version': String(clientContractVersion),
      },
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
    }).catch(() => {
      throw new AuthenticatedBootstrapUnavailableError(
        'BackOffice availability is temporarily unavailable.',
      );
    });
    if (!response.ok) {
      if ([408, 429, 502, 503, 504].includes(response.status))
        throw new AuthenticatedBootstrapUnavailableError(
          'BackOffice availability is temporarily unavailable.',
          response.headers.get('Retry-After') ??
            (response.status === 429 ? '30' : null),
        );
      throw new Error(
        response.status === 403
          ? 'This employee is not authorized to use Nodics Axis.'
          : `BackOffice employee bootstrap returned HTTP ${String(response.status)}`,
      );
    }
    const envelope = record(
      await response.json(),
      'BackOffice employee bootstrap response',
    );
    if (!isOwnerResponse(envelope))
      throw new Error('BackOffice employee bootstrap could not be confirmed');
    const data = record(envelope.data, 'BackOffice employee bootstrap data');
    if (data.projection !== undefined && data.projection !== 'axis-client-v1')
      throw new Error('BackOffice bootstrap projection is unsupported');
    const observation = parseOperationalReadinessObservation(
      data.operationalReadinessObservation,
    );
    if (observation && data.operationalReadiness != null)
      throw new Error('BackOffice operational readiness projection is inconsistent');
    const admission = data.axisInitializationAdmission;
    if (
      admission !== undefined &&
      (typeof admission !== 'string' ||
        !['READY', 'NOT_READY', 'UNAVAILABLE'].includes(admission))
    )
      throw new Error('BackOffice Axis initialization admission is invalid');
    const moduleContext = parseModuleContext(data.modules);
    const effectiveNavigationComposition = parseEffectiveNavigationComposition(
      data.effectiveNavigationComposition,
    );
    return Object.freeze({
      axisPolicy: parseEmployeePolicy(data.axisPolicy),
      axisInitializationAdmission:
        admission as AxisAuthenticatedBootstrap['axisInitializationAdmission'],
      navigation:
        effectiveNavigationComposition?.navigation ??
        parseNavigation(data.catalogue, data.availability),
      effectiveNavigationComposition,
      moduleCatalog: moduleContext.catalog,
      environments: moduleContext.environments,
      moduleConnections: moduleContext.connections,
      applicationInitializationProfiles: parseApplicationInitializationProfiles(
        data.applicationInitializationProfiles,
      ),
      applicationReadinessScheduling: parseApplicationReadinessScheduling(
        data.applicationReadinessScheduling,
      ),
      documentationSources: parseDocumentationSources(data.documentationSources),
      startupValidation: parseStartupValidationReport(data.startupValidation),
      operationalReadiness: parseOperationalReadinessReport(data.operationalReadiness),
      operationalReadinessObservation: observation,
      tenantCode: text(data.tenantCode, 'BackOffice employee tenant code'),
    });
  } finally {
    globalThis.clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
