/** Signed nPublish commands for reviewing the exact Store and publication selections on one receiver. */
import {
  invokeOperationalOwner,
  type OperationalOwnerConfiguration,
} from '../shared/operationalOwnerClient';

type Config = OperationalOwnerConfiguration;
export type RolloutOwner = {
  ownerModule: string;
  displayName: string;
  rootCodesRequired: boolean;
};
export type StoreOption = { code: string; name: string; enterpriseCode: string };
export type StoreSelection = {
  storeCode: string;
  enterpriseCode: string;
  status: 'ACTIVE' | 'REVOKED';
  rootCodes: string[];
  composition?: { name: string; member: string };
};
export type Rollout = {
  ownerModule: string;
  tenant: string;
  status: 'DRAFT' | 'ACTIVE';
  revision: number;
  stores: StoreSelection[];
};

function invalid(): never {
  throw new Error('The Store rollout response could not be confirmed.');
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
/** Reject unsupported characters and oversized rollout identifiers. */
export function validCode(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,191}$/.test(v);
}
function code(v: unknown): string {
  return validCode(v) ? v : invalid();
}
function name(v: unknown): string {
  return typeof v === 'string' && v.trim() && v.length <= 512 ? v : invalid();
}
function unique(items: string[]) {
  if (new Set(items).size !== items.length) invalid();
}
const base = '/delivery-policies';
function route(owner: RolloutOwner) {
  return base + '/' + encodeURIComponent(code(owner.ownerModule));
}
/** Load the publication owners available for rollout management. */
export async function listOwners(
  c: Config,
  signal?: AbortSignal,
): Promise<RolloutOwner[]> {
  const result = await invokeOperationalOwner<unknown>(
    c,
    'publish',
    base,
    undefined,
    'GET',
    { signal },
  );
  if (!Array.isArray(result)) invalid();
  const items = result.map((raw) => {
    const item = object(raw);
    if (typeof item.rootCodesRequired !== 'boolean') invalid();
    return {
      ownerModule: code(item.ownerModule),
      displayName:
        item.displayName === undefined
          ? code(item.ownerModule)
          : name(item.displayName),
      rootCodesRequired: item.rootCodesRequired,
    };
  });
  unique(items.map((item) => item.ownerModule));
  return items;
}
/** List the Stores available to the selected rollout owner. */
export async function listStores(
  c: Config,
  owner: RolloutOwner,
  pageNumber: number,
  signal?: AbortSignal,
) {
  const result = object(
    await invokeOperationalOwner<unknown>(
      c,
      'publish',
      route(owner) + '/stores?pageNumber=' + pageNumber,
      undefined,
      'GET',
      { signal },
    ),
  );
  if (
    !Array.isArray(result.stores) ||
    result.pageNumber !== pageNumber ||
    typeof result.hasMore !== 'boolean'
  )
    invalid();
  const stores = result.stores.map((raw) => {
    const item = object(raw);
    return {
      code: code(item.code),
      name: name(item.name),
      enterpriseCode: code(item.enterpriseCode),
    };
  });
  unique(stores.map((s) => s.code));
  return { stores, hasMore: result.hasMore };
}
function storeSelection(raw: unknown, owner: RolloutOwner): StoreSelection {
  const row = object(raw);
  if (
    Object.keys(row).some(
      (k) =>
        !['storeCode', 'enterpriseCode', 'status', 'rootCodes', 'composition'].includes(
          k,
        ),
    ) ||
    (row.status !== 'ACTIVE' && row.status !== 'REVOKED') ||
    !Array.isArray(row.rootCodes) ||
    row.rootCodes.length > 1000 ||
    Boolean(row.rootCodes.length) !== owner.rootCodesRequired
  )
    invalid();
  const roots = row.rootCodes.map(code);
  unique(roots);
  const composition =
    row.composition === undefined ? undefined : object(row.composition);
  if (composition && Object.keys(composition).sort().join(',') !== 'member,name')
    invalid();
  return {
    storeCode: code(row.storeCode),
    enterpriseCode: code(row.enterpriseCode),
    status: row.status,
    rootCodes: roots,
    ...(composition
      ? {
          composition: {
            name: code(composition.name),
            member: code(composition.member),
          },
        }
      : {}),
  };
}
function policy(raw: unknown, c: Config, owner: RolloutOwner): Rollout {
  const p = object(raw);
  if (
    p.tenant !== c.bootstrap.tenantCode ||
    p.ownerModule !== owner.ownerModule ||
    p.code !== 'publicationDeliveryPolicy:' + owner.ownerModule ||
    typeof p.revision !== 'number' ||
    !Number.isSafeInteger(p.revision) ||
    p.revision < 0 ||
    (p.status !== 'DRAFT' && p.status !== 'ACTIVE') ||
    (p.status === 'ACTIVE' && p.revision === 0) ||
    !Array.isArray(p.stores) ||
    p.stores.length > 100
  )
    invalid();
  const stores = p.stores.map((row) => storeSelection(row, owner));
  unique(stores.map((s) => s.storeCode));
  return {
    tenant: code(p.tenant),
    ownerModule: owner.ownerModule,
    status: p.status,
    revision: p.revision,
    stores,
  };
}
/** Retrieve the current rollout decision for the selected Store. */
export async function readRollout(
  c: Config,
  owner: RolloutOwner,
  signal?: AbortSignal,
) {
  const raw = await invokeOperationalOwner<unknown>(
    c,
    'publish',
    route(owner),
    undefined,
    'GET',
    { signal },
  );
  return raw === null ? null : policy(raw, c, owner);
}
/** Submit the requested rollout change to the publication owner. */
export async function saveRollout(
  c: Config,
  owner: RolloutOwner,
  previous: Rollout | null,
  stores: StoreSelection[],
) {
  const editingDraft =
    !previous ||
    (previous.status === 'DRAFT' &&
      JSON.stringify(previous.stores) !== JSON.stringify(stores));
  const body = editingDraft
    ? { ...(previous ? { expectedRevision: previous.revision } : {}), stores }
    : {
        confirmed: true,
        expectedRevision: previous.revision,
        ...(previous.status === 'ACTIVE' ? { stores } : {}),
      };
  const raw = await invokeOperationalOwner<unknown>(
    c,
    'publish',
    route(owner) + (editingDraft ? '/draft' : '/confirm'),
    body,
    'POST',
  );
  const saved = policy(raw, c, owner);
  if (
    saved.status !== (editingDraft ? 'DRAFT' : 'ACTIVE') ||
    saved.revision !== (previous ? previous.revision + 1 : 0) ||
    JSON.stringify(saved.stores) !==
      JSON.stringify(stores.map((s) => storeSelection(s, owner)))
  )
    invalid();
  return saved;
}
