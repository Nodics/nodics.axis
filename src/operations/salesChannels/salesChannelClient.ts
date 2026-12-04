import {
  selectModuleConnection,
  type AxisAuthenticatedBootstrap,
  type AxisRuntimeOwnerSelector,
} from '../../bootstrap/publicBootstrap';
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../shared/operationalOwnerClient';

const channelTypes = ['WEB', 'MOBILE', 'MARKETPLACE', 'POS'] as const;
type LegacyChannelType = (typeof channelTypes)[number];
type ChannelStatus = 'ACTIVE' | 'INACTIVE';

const presentationKeys = [
  'title',
  'description',
  'empty',
  'storesLabel',
  'allStoresLabel',
  'applicationsLabel',
  'manualChannelLabel',
  'applicationUnavailable',
  'channelNameLabel',
  'channelCodeLabel',
  'channelsLabel',
  'addChannel',
  'editChannel',
  'assignChannel',
  'assignChannelConfirmation',
  'enableChannel',
  'disableChannel',
  'cancel',
  'save',
  'enableConfirmation',
  'disableConfirmation',
  'readOnly',
  'active',
  'inactive',
  'checkoutDefaultLabel',
  'checkoutDefaultConflict',
] as const;

export type SalesChannelPresentation = Readonly<
  Record<(typeof presentationKeys)[number], string>
> & { readonly channelTypes: Readonly<Record<LegacyChannelType, string>> };

export interface SalesChannelApplication {
  readonly code: string;
  readonly displayName: string;
  readonly available: boolean;
}

interface BusinessChannel {
  readonly applicationCode: string;
  readonly channelCode: string;
}

export interface SalesChannelCandidate extends BusinessChannel {
  readonly displayName: string;
  readonly channelType?: LegacyChannelType;
  readonly canBeCheckoutDefault: boolean;
}

export interface SalesChannelStore {
  readonly code: string;
  readonly name: string;
}

export interface SalesChannel extends SalesChannelStore {
  readonly storeCode: string;
  readonly applicationCode?: string;
  readonly channelCode?: string;
  readonly channelType?: LegacyChannelType;
  readonly status: ChannelStatus;
  readonly revision: number;
  readonly canBeCheckoutDefault: boolean;
  readonly defaultForCheckout?: boolean;
}

export interface SalesChannelsWorkspace {
  readonly canManage: boolean;
  readonly stores: readonly SalesChannelStore[];
  readonly channels: readonly SalesChannel[];
  readonly applications: readonly SalesChannelApplication[];
  readonly candidates: readonly SalesChannelCandidate[];
  readonly presentation: SalesChannelPresentation;
}

interface CreateChannel extends BusinessChannel {
  readonly name: string;
  readonly storeCode: string;
  readonly defaultForCheckout?: boolean;
}

interface ChangeChannel {
  readonly name?: string;
  readonly status?: ChannelStatus;
  readonly defaultForCheckout?: boolean;
}

export type SalesChannelCommand =
  | { readonly create: CreateChannel }
  | {
      readonly original: SalesChannel;
      readonly changes: ChangeChannel | BusinessChannel;
    };

/** Limits this administrative journey to the authorized Operational Store owner. */
export function selectSalesChannelOwner(
  bootstrap: AxisAuthenticatedBootstrap,
  selector: AxisRuntimeOwnerSelector | undefined,
) {
  return selector?.publicationRole === 'OPERATIONAL'
    ? selectModuleConnection(bootstrap, 'store', selector)
    : undefined;
}

function invalid(): never {
  throw new Error('The sales channel response could not be confirmed.');
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function text(value: unknown, maximum: number): string {
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > maximum ||
    Array.from(value).some((character) => {
      const point = character.charCodeAt(0);
      return point <= 31 || point === 127;
    })
  )
    invalid();
  return value;
}

function code(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value))
    invalid();
  return value;
}

function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') invalid();
  return value;
}

/** Pairs application and semantic channel identities without assuming their vocabulary. */
export function salesChannelOptionKey(applicationCode: string, channelCode: string) {
  return JSON.stringify([applicationCode, channelCode]);
}

function store(value: unknown): SalesChannelStore {
  const item = record(value);
  return { code: code(item.code), name: text(item.name, 256) };
}

function legacyType(value: unknown): LegacyChannelType | undefined {
  if (value === undefined) return undefined;
  const type = channelTypes.find((entry) => entry === value);
  if (!type) invalid();
  return type;
}

function channel(value: unknown): SalesChannel {
  const item = record(value);
  const { status, revision } = item;
  const applicationCode =
    item.applicationCode === undefined ? undefined : code(item.applicationCode);
  const channelCode =
    item.channelCode === undefined ? undefined : code(item.channelCode);
  const channelType = legacyType(item.channelType);
  const defaultForCheckout =
    item.defaultForCheckout === undefined
      ? undefined
      : boolean(item.defaultForCheckout);
  const canBeCheckoutDefault = boolean(item.canBeCheckoutDefault);
  if (
    (status !== 'ACTIVE' && status !== 'INACTIVE') ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    (canBeCheckoutDefault && (channelCode ?? channelType) !== 'WEB')
  )
    invalid();
  return {
    code: code(item.code),
    name: text(item.name, 120),
    storeCode: code(item.storeCode),
    status,
    revision,
    canBeCheckoutDefault,
    ...(applicationCode === undefined ? {} : { applicationCode }),
    ...(channelCode === undefined ? {} : { channelCode }),
    ...(channelType === undefined ? {} : { channelType }),
    ...(defaultForCheckout === undefined ? {} : { defaultForCheckout }),
  };
}

function boundedUnique<T>(
  value: unknown,
  parse: (value: unknown) => T,
  key: (value: T) => string,
  maximum = 1000,
): T[] {
  if (!Array.isArray(value) || value.length > maximum) invalid();
  const rows = value.map(parse);
  if (new Set(rows.map(key)).size !== rows.length) invalid();
  return rows;
}

/** Parses the complete scoped owner response before exposing its records or any actions. */
export function parseSalesChannelsWorkspace(value: unknown): SalesChannelsWorkspace {
  const item = record(value);
  const labels = record(item.presentation);
  const types = record(labels.channelTypes);
  const presentation = {
    ...Object.fromEntries(presentationKeys.map((key) => [key, text(labels[key], 500)])),
    channelTypes: Object.fromEntries(
      channelTypes.map((key) => [key, text(types[key], 120)]),
    ),
  } as SalesChannelPresentation;
  const stores = boundedUnique(item.stores, store, (row) => row.code);
  const applications = boundedUnique(
    item.applications,
    (value) => {
      const row = record(value);
      return {
        code: code(row.code),
        displayName: text(row.displayName, 120),
        available: boolean(row.available),
      };
    },
    (row) => row.code,
    2000,
  );
  const storeCodes = new Set(stores.map((entry) => entry.code));
  const applicationCodes = new Map(
    applications.map((entry) => [entry.code, entry.available]),
  );
  const channels = boundedUnique(item.channels, channel, (row) => row.code);
  if (
    channels.some(
      (row) =>
        !storeCodes.has(row.storeCode) ||
        (row.applicationCode !== undefined &&
          !applicationCodes.has(row.applicationCode)),
    )
  )
    invalid();
  const candidates = boundedUnique(
    item.candidates,
    (value) => {
      const row = record(value);
      const applicationCode = code(row.applicationCode);
      const channelCode = code(row.channelCode);
      const channelType = legacyType(row.channelType);
      const canBeCheckoutDefault = boolean(row.canBeCheckoutDefault);
      if (
        applicationCodes.get(applicationCode) !== true ||
        (canBeCheckoutDefault && channelCode !== 'WEB')
      )
        invalid();
      return {
        applicationCode,
        channelCode,
        canBeCheckoutDefault,
        ...(channelType === undefined ? {} : { channelType }),
        displayName: text(row.displayName, 120),
      };
    },
    (row) => salesChannelOptionKey(row.applicationCode, row.channelCode),
  );
  return {
    canManage: boolean(item.canManage),
    presentation,
    stores,
    channels,
    applications,
    candidates,
  };
}

/** Reads only the acting Enterprise's supported Sales Channels from Store. */
export async function loadSalesChannels(
  config: OperationalOwnerConfiguration,
  signal: AbortSignal,
): Promise<SalesChannelsWorkspace> {
  if (!selectSalesChannelOwner(config.bootstrap, config.ownerSelector)) invalid();
  return parseSalesChannelsWorkspace(
    await invokeOperationalOwner(config, 'store', '/sales-channels', undefined, 'GET', {
      signal,
    }),
  );
}

/** Lists the active application and channel pairs not already assigned in this Store. */
export function availableSalesChannelCandidates(
  workspace: SalesChannelsWorkspace,
  storeCode: string | undefined,
) {
  const saved = new Set(
    workspace.channels.flatMap((row) =>
      row.storeCode === storeCode && row.applicationCode && row.channelCode
        ? [salesChannelOptionKey(row.applicationCode, row.channelCode)]
        : [],
    ),
  );
  return workspace.candidates.filter(
    (candidate) =>
      !saved.has(
        salesChannelOptionKey(candidate.applicationCode, candidate.channelCode),
      ),
  );
}

/** Offers one-time assignment of a legacy row, preserving its channel type and default eligibility. */
export function legacySalesChannelCandidates(
  workspace: SalesChannelsWorkspace,
  row: SalesChannel,
) {
  if (
    !workspace.canManage ||
    !row.channelType ||
    row.applicationCode !== undefined ||
    row.channelCode !== undefined
  )
    return [];
  return availableSalesChannelCandidates(workspace, row.storeCode).filter(
    (candidate) =>
      candidate.channelType === row.channelType &&
      (row.defaultForCheckout !== true || candidate.canBeCheckoutDefault),
  );
}

/** Detects a retained default even when the channel is paused. */
export function hasAnotherCheckoutDefault(
  workspace: SalesChannelsWorkspace,
  storeCode: string | undefined,
  code?: string,
) {
  return workspace.channels.some(
    (row) =>
      row.storeCode === storeCode &&
      row.code !== code &&
      row.defaultForCheckout === true,
  );
}

/** Submits one explicit owner command and verifies its sole persisted acknowledgement. */
export async function saveSalesChannel(
  config: OperationalOwnerConfiguration,
  workspace: SalesChannelsWorkspace,
  command: SalesChannelCommand,
): Promise<SalesChannel> {
  if (
    !workspace.canManage ||
    !selectSalesChannelOwner(config.bootstrap, config.ownerSelector)
  )
    invalid();
  const path = '/sales-channels';
  if ('create' in command) {
    const { name, storeCode, applicationCode, channelCode, defaultForCheckout } =
      command.create;
    const candidate = workspace.candidates.find(
      (row) =>
        row.applicationCode === applicationCode && row.channelCode === channelCode,
    );
    if (
      !candidate ||
      !workspace.stores.some((row) => row.code === storeCode) ||
      workspace.channels.some(
        (row) =>
          row.storeCode === storeCode &&
          row.applicationCode === applicationCode &&
          row.channelCode === channelCode,
      ) ||
      (defaultForCheckout &&
        (!candidate.canBeCheckoutDefault ||
          hasAnotherCheckoutDefault(workspace, storeCode)))
    )
      invalid();
    const saved = channel(
      await invokeOperationalOwner(config, 'store', path, {
        name: text(name, 120),
        storeCode,
        applicationCode,
        channelCode,
        ...(defaultForCheckout === undefined ? {} : { defaultForCheckout }),
      }),
    );
    if (
      saved.name !== name ||
      saved.storeCode !== storeCode ||
      saved.applicationCode !== applicationCode ||
      saved.channelCode !== channelCode ||
      saved.status !== 'ACTIVE' ||
      saved.defaultForCheckout !== defaultForCheckout
    )
      invalid();
    return saved;
  }
  const row = workspace.channels.find((entry) => entry.code === command.original.code);
  if (!row || row.revision !== command.original.revision) invalid();
  const { changes } = command;
  const assignment = 'applicationCode' in changes ? changes : undefined;
  const edits: ChangeChannel = 'applicationCode' in changes ? {} : changes;
  const name = edits.name === undefined ? row.name : text(edits.name, 120);
  const status = edits.status ?? row.status;
  const defaultForCheckout = edits.defaultForCheckout ?? row.defaultForCheckout;
  if (
    assignment &&
    !legacySalesChannelCandidates(workspace, row).some(
      (candidate) =>
        candidate.applicationCode === assignment.applicationCode &&
        candidate.channelCode === assignment.channelCode,
    )
  )
    invalid();
  if (
    (status !== 'ACTIVE' && status !== 'INACTIVE') ||
    (!assignment &&
      name === row.name &&
      status === row.status &&
      defaultForCheckout === row.defaultForCheckout) ||
    (edits.defaultForCheckout === true &&
      (!row.canBeCheckoutDefault ||
        hasAnotherCheckoutDefault(workspace, row.storeCode, row.code)))
  )
    invalid();
  const saved = channel(
    await invokeOperationalOwner(
      config,
      'store',
      path + '/' + encodeURIComponent(row.code),
      {
        expectedRevision: row.revision,
        ...changes,
      },
      'PATCH',
    ),
  );
  if (
    saved.code !== row.code ||
    saved.revision !== row.revision + 1 ||
    saved.name !== name ||
    saved.storeCode !== row.storeCode ||
    saved.status !== status ||
    saved.applicationCode !== (assignment?.applicationCode ?? row.applicationCode) ||
    saved.channelCode !== (assignment?.channelCode ?? row.channelCode) ||
    saved.defaultForCheckout !== defaultForCheckout ||
    saved.channelType !== row.channelType
  )
    invalid();
  return saved;
}
