import {
  parseRuntimeConfigurationSchemas,
  parseRuntimeConfigurationEffective,
} from './runtimeConfigurationContracts';
import type { AxisAuthenticatedBootstrap } from '../../../bootstrap/publicBootstrap';
import { invokeOperationalOwner as invoke } from '../../shared/operationalOwnerClient';
import type { OperationalOwnerConfiguration } from '../../shared/operationalOwnerClient';

export interface RuntimeConfigurationClientConfiguration {
  readonly bootstrap: AxisAuthenticatedBootstrap;
  readonly accessToken: string;
  readonly enterpriseCode: string;
  readonly timeoutMs: number;
  readonly ownerSelector?: OperationalOwnerConfiguration['ownerSelector'];
}

/** Content-free prerequisite supplied by the selected runtime's nSystem owner. */
export interface RuntimeConfigurationSecretPersistence {
  readonly required: boolean;
  readonly ready: boolean;
  readonly reason: string;
}

export interface RuntimeConfigurationFieldSchema {
  readonly code: string;
  readonly label?: string;
  readonly description?: string;
  readonly type?: string;
  readonly required?: boolean;
  readonly sensitive?: boolean;
  readonly restartRequired?: boolean;
  readonly pattern?: string;
  readonly options?: readonly string[];
}

export interface RuntimeConfigurationSchemaSummary {
  readonly secretPersistence?: RuntimeConfigurationSecretPersistence | undefined;
  readonly code: string;
  readonly ownerModule?: string;
  readonly label?: string;
  readonly description?: string;
  readonly category?: string;
  readonly capabilityGroup?: string;
  readonly updatePermission?: string;
  readonly viewPermission?: string;
  readonly refreshBehavior?: string;
  readonly fields: readonly RuntimeConfigurationFieldSchema[];
}

export interface RuntimeConfigurationEffectiveValue {
  readonly configured: boolean;
  readonly value?: string | number | boolean;
  readonly sensitive?: boolean;
  readonly restartRequired?: boolean;
}

export interface RuntimeConfigurationEffective {
  readonly secretPersistence?: RuntimeConfigurationSecretPersistence | undefined;
  readonly code: string;
  readonly ownerModule?: string;
  readonly status: 'CONFIGURED' | 'UNCONFIGURED' | (string & {});
  readonly missingRequired: readonly string[];
  readonly values: Readonly<Record<string, RuntimeConfigurationEffectiveValue>>;
}

export interface RuntimeConfigurationValidation {
  readonly valid: boolean;
  readonly errors?: readonly string[];
}

export interface RuntimeConfigurationSavedRecord {
  readonly code: string;
  readonly ownerModule?: string;
  readonly schemaCode?: string;
  readonly status?: string;
  readonly revision?: string;
  readonly updatedAt?: string;
  readonly fields?: Readonly<
    Record<
      string,
      {
        readonly value?: string;
        readonly configured?: boolean;
        readonly sensitive?: boolean;
        readonly restartRequired?: boolean;
      }
    >
  >;
}

const owner = 'system';
const schemaPath = (schemaCode: string) =>
  '/config/runtime/schema/' + encodeURIComponent(schemaCode);

/** List the setting definitions available for governed runtime changes. */
export async function loadRuntimeConfigurationSchemas(
  configuration: RuntimeConfigurationClientConfiguration,
) {
  const result = await invoke<unknown>(configuration, owner, '/config/runtime/schema');
  return parseRuntimeConfigurationSchemas(result);
}

/** Read effective settings for the selected runtime scope. */
export async function loadRuntimeConfigurationEffective(
  configuration: RuntimeConfigurationClientConfiguration,
  schemaCode: string,
) {
  const result = await invoke<unknown>(
    configuration,
    owner,
    schemaPath(schemaCode) + '/effective',
  );
  return parseRuntimeConfigurationEffective(result, schemaCode);
}

/** Check proposed changes without applying them. */
export function validateRuntimeConfigurationUpdate(
  configuration: RuntimeConfigurationClientConfiguration,
  schemaCode: string,
  values: Record<string, unknown>,
) {
  return invoke<RuntimeConfigurationValidation>(
    configuration,
    owner,
    schemaPath(schemaCode) + '/validate',
    { values },
  );
}

/** Submit the proposed configuration change to the runtime owner. */
export function saveRuntimeConfigurationUpdate(
  configuration: RuntimeConfigurationClientConfiguration,
  schemaCode: string,
  values: Record<string, unknown>,
) {
  return invoke<RuntimeConfigurationSavedRecord>(
    configuration,
    owner,
    schemaPath(schemaCode),
    { values },
  );
}
