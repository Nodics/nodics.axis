/** @file Typed Axis transport for the scoped Knowledge definition owner. */
import { assistantRecord } from './assistantContractParsers';
import {
  createAssistantTransport,
  type AssistantTransportConfiguration,
} from './assistantTransport';

const publications = ['OPERATIONAL', 'STAGED', 'ONLINE'] as const;
const states = ['DRAFT', 'BUILDING', 'READY', 'UNCONFIRMED', 'RETIRED'] as const;
const labels = [
  'title',
  'introduction',
  'empty',
  'emptyGuide',
  'create',
  'detail',
  'name',
  'nameHelp',
  'identityStep',
  'sourceStep',
  'reviewStep',
  'sourceGuide',
  'reviewGuide',
  'reviewPaused',
  'reviewEmpty',
  'changesWaiting',
  'noInformation',
  'tryCopilot',
  'sourceRequired',
  'searchAreas',
  'checkAreas',
  'areasUnavailable',
  'noMatchingAreas',
  'noAreas',
  'area',
  'liveArea',
  'stagedArea',
  'publishedArea',
  'fields',
  'allFields',
  'selected',
  'remove',
  'unavailableSource',
  'unavailableDetails',
  'sourceCount',
  'detailCount',
  'save',
  'approve',
  'restore',
  'restoreGuide',
  'retire',
  'retireGuide',
  'activate',
  'deactivate',
  'activateGuide',
  'deactivateGuide',
  'edit',
  'reviewSaved',
  'draftState',
  'buildingState',
  'readyState',
  'pausedState',
  'attentionState',
  'retiredState',
  'preparing',
  'ready',
  'paused',
  'attention',
  'saved',
  'confirm',
  'cancel',
  'close',
  'reload',
  'leave',
  'leaveGuide',
  'previous',
  'next',
  'back',
  'continue',
  'migration',
  'adopt',
  'migrationCount',
  'migrationComplete',
  'migrationEmpty',
  'noModels',
  'candidateUnavailable',
  'unconfirmed',
] as const;

// Older owners can still supply the existing business-area and recovery labels.
const discoveryFallbacks: Partial<
  Record<(typeof labels)[number], (typeof labels)[number]>
> = {
  restore: 'reviewSaved',
  restoreGuide: 'reviewGuide',
  searchAreas: 'area',
  checkAreas: 'reload',
  areasUnavailable: 'candidateUnavailable',
  noMatchingAreas: 'noModels',
};

export interface KnowledgeModule {
  readonly moduleName: string;
  readonly publication: (typeof publications)[number];
  readonly label: string;
}

export interface KnowledgeModel {
  readonly schemaName: string;
  readonly label: string;
  readonly fields: ReadonlyArray<{
    readonly name: string;
    readonly label: string;
    readonly type: string;
  }>;
}

export interface KnowledgeSelection extends Omit<KnowledgeModule, 'label'> {
  readonly schemaName: string;
  readonly fields: readonly string[];
}

export interface KnowledgeDraft {
  readonly name: string;
  readonly sources: readonly KnowledgeSelection[];
}

export interface KnowledgeBase {
  readonly code: string;
  readonly revision: number;
  readonly draft: KnowledgeDraft;
  readonly state: (typeof states)[number];
  readonly enabled: boolean;
  readonly previousApprovedRevision?: number;
  readonly approvedRevision: number | null;
  readonly approvedSourceCount: number;
  readonly hasDraftChanges: boolean;
}

export type KnowledgeBaseCopy = Readonly<Record<(typeof labels)[number], string>>;
type Migration = {
  readonly state: 'EMPTY' | 'AVAILABLE' | 'MIGRATED';
  readonly count: number;
  readonly digest: string;
};

function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 250)
    throw new Error('Invalid Knowledge Base label');
  return value;
}

function bounded(value: unknown, maximum: number): readonly unknown[] {
  if (!Array.isArray(value) || value.length > maximum)
    throw new Error('Invalid Knowledge Base response');
  return value;
}

function enumeration<T extends string>(values: readonly T[], value: unknown): T {
  if (!values.includes(value as T)) throw new Error('Invalid Knowledge Base state');
  return value as T;
}

function moduleSelection(value: unknown): Omit<KnowledgeModule, 'label'> {
  const input = assistantRecord(value, 'Knowledge module');
  return {
    moduleName: label(input.moduleName),
    publication: enumeration(publications, input.publication),
  };
}

function base(value: unknown): KnowledgeBase {
  const input = assistantRecord(value, 'Knowledge base');
  const draft = assistantRecord(input.draft, 'Knowledge draft');
  const code = label(input.code);
  if (
    !/^ckb-[a-f0-9-]{36}$/.test(code) ||
    !Number.isSafeInteger(input.revision) ||
    Number(input.revision) < 1 ||
    typeof input.enabled !== 'boolean' ||
    typeof input.hasDraftChanges !== 'boolean' ||
    !Number.isSafeInteger(input.approvedSourceCount) ||
    Number(input.approvedSourceCount) < 0 ||
    Number(input.approvedSourceCount) > 20 ||
    (input.previousApprovedRevision !== undefined &&
      (!Number.isSafeInteger(input.previousApprovedRevision) ||
        Number(input.previousApprovedRevision) < 1 ||
        input.state !== 'READY' ||
        input.hasDraftChanges ||
        Number(input.previousApprovedRevision) >= Number(input.approvedRevision))) ||
    (input.approvedRevision !== null &&
      (!Number.isSafeInteger(input.approvedRevision) ||
        Number(input.approvedRevision) > Number(input.revision)))
  )
    throw new Error('Invalid Knowledge Base revision');
  return {
    code,
    revision: Number(input.revision),
    state: enumeration(states, input.state),
    enabled: input.enabled,
    approvedSourceCount: Number(input.approvedSourceCount),
    hasDraftChanges: input.hasDraftChanges,
    ...(input.previousApprovedRevision !== undefined
      ? { previousApprovedRevision: Number(input.previousApprovedRevision) }
      : {}),
    approvedRevision:
      input.approvedRevision === null ? null : Number(input.approvedRevision),
    draft: {
      name: label(draft.name),
      sources: bounded(draft.sources, 20).map((selection) => {
        const source = assistantRecord(selection, 'Knowledge source');
        return {
          ...moduleSelection(source),
          schemaName: label(source.schemaName),
          fields: bounded(source.fields, 32).map(label),
        };
      }),
    },
  };
}

function migration(value: unknown): Migration {
  const input = assistantRecord(value, 'Knowledge source migration');
  const digest = label(input.digest);
  if (
    !/^[a-f0-9]{64}$/.test(digest) ||
    !Number.isSafeInteger(input.count) ||
    Number(input.count) < 0 ||
    Number(input.count) > 1000
  )
    throw new Error('Invalid source migration receipt');
  return {
    state: enumeration(['EMPTY', 'AVAILABLE', 'MIGRATED'], input.state),
    count: Number(input.count),
    digest,
  };
}

/** Binds the API to the authenticated module connection and validates persisted revisions. */
export function createKnowledgeBaseClient(
  configuration: AssistantTransportConfiguration,
) {
  const client = createAssistantTransport(configuration);
  const path = '/knowledge/bases';
  async function write(suffix: string, body: Record<string, unknown>, code?: string) {
    const record = base(await client.request(path + suffix, { method: 'POST', body }));
    if (code && record.code !== code)
      throw new Error('Knowledge Base identity changed');
    return record;
  }
  return {
    async list(page: number, signal: AbortSignal) {
      const input = assistantRecord(
        await client.request(path, { query: { page }, signal }),
        'Knowledge bases',
      );
      const copy = assistantRecord(input.presentation, 'Knowledge presentation');
      if (
        input.page !== page ||
        typeof input.mayHaveMore !== 'boolean' ||
        typeof input.canManage !== 'boolean' ||
        typeof input.canMigrate !== 'boolean'
      )
        throw new Error('Invalid Knowledge Base page');
      return {
        items: bounded(input.items, 25).map(base),
        modules: bounded(input.modules, 2000).map((item) => ({
          ...moduleSelection(item),
          label: label(assistantRecord(item, 'Business area').label),
        })),
        copy: Object.fromEntries(
          labels.map((key) => {
            const fallback = discoveryFallbacks[key];
            return [key, label(copy[key] ?? (fallback ? copy[fallback] : undefined))];
          }),
        ) as KnowledgeBaseCopy,
        mayHaveMore: input.mayHaveMore,
        canManage: input.canManage,
        canMigrate: input.canMigrate,
      };
    },
    /** Reads an exact base even when its position in the list has changed. */
    async get(code: string) {
      const input = assistantRecord(
        await client.request(path, { query: { code } }),
        'Knowledge base',
      );
      const items = bounded(input.items, 1).map(base);
      if (items.length !== 1 || items[0]!.code !== code)
        throw new Error('Knowledge base could not be loaded');
      return items[0]!;
    },
    async candidates(
      selection: Omit<KnowledgeModule, 'label'>,
      signal: AbortSignal,
    ): Promise<readonly KnowledgeModel[]> {
      const rows = await client.request(path + '/candidates', {
        query: { moduleName: selection.moduleName, publication: selection.publication },
        signal,
      });
      return bounded(rows, 1000).map((value) => {
        const row = assistantRecord(value, 'Knowledge model');
        return {
          schemaName: label(row.schemaName),
          label: label(row.label),
          fields: bounded(row.fields, 32).map((entry) => {
            const field = assistantRecord(entry, 'Knowledge field');
            return {
              name: label(field.name),
              label: label(field.label),
              type: label(field.type),
            };
          }),
        };
      });
    },
    save(draft: KnowledgeDraft, existing?: KnowledgeBase) {
      return write(
        '/draft',
        {
          draft,
          ...(existing ? { code: existing.code, revision: existing.revision } : {}),
        },
        existing?.code,
      );
    },
    /** Copies only the owner's reviewed predecessor into a draft. Approval stays separate. */
    async restore(existing: KnowledgeBase) {
      if (!existing.previousApprovedRevision) throw new Error('No previous selection');
      const result = await write(
        '/draft',
        {
          code: existing.code,
          revision: existing.revision,
          restoreApprovedRevision: existing.previousApprovedRevision,
        },
        existing.code,
      );
      if (
        !result.hasDraftChanges ||
        result.revision !== existing.revision + 1 ||
        result.approvedRevision !== existing.approvedRevision ||
        result.enabled !== existing.enabled ||
        result.state !== 'READY'
      )
        throw new Error('Unconfirmed draft');
      return result;
    },
    approve(existing: KnowledgeBase) {
      return write(
        '/approve',
        { code: existing.code, revision: existing.revision, confirmed: true },
        existing.code,
      );
    },
    async setEnabled(existing: KnowledgeBase, enabled: boolean) {
      const record = await write(
        '/activation',
        { code: existing.code, revision: existing.revision, enabled, confirmed: true },
        existing.code,
      );
      if (record.enabled !== enabled)
        throw new Error('Knowledge Base activation changed');
      return record;
    },
    retire(existing: KnowledgeBase) {
      return write(
        '/retire',
        { code: existing.code, revision: existing.revision, confirmed: true },
        existing.code,
      );
    },
    async reviewMigration() {
      return migration(await client.request(path + '/migration'));
    },
    async adoptMigration(digest: string) {
      return migration(
        await client.request(path + '/migration', {
          method: 'POST',
          body: { digest, confirmed: true },
        }),
      );
    },
  };
}

export type KnowledgeBaseClient = ReturnType<typeof createKnowledgeBaseClient>;
