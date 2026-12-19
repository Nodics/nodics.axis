/** @file Exercises Knowledge Base setup, review, and everyday controls from the employee's perspective. */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { KnowledgeBasesPanel } from '../../src/assistant/KnowledgeBasesPanel';
import { KnowledgeSourceAdoptionPanel } from '../../src/assistant/KnowledgeSourceAdoptionPanel';
import { createKnowledgeBaseClient } from '../../src/assistant/api/knowledgeBaseClient';

afterEach(() => vi.unstubAllGlobals());

const copy = {
  title: 'Knowledge bases',
  introduction:
    'Choose information your colleagues can ask Copilot about. Review the details before making a knowledge base available.',
  empty: 'Your organisation has no knowledge bases yet.',
  emptyGuide:
    'Create your first knowledge base and choose the business information it should cover.',
  create: 'New knowledge base',
  detail: 'Knowledge base details',
  name: 'Knowledge base name',
  nameHelp: 'Use a name colleagues will recognise, such as Store guidance.',
  identityStep: 'Name the knowledge base',
  sourceStep: 'Choose information',
  reviewStep: 'Review and approve',
  sourceGuide:
    'Choose a business area, then select the records and details Copilot can use.',
  reviewGuide:
    'Check the selected information. Approval prepares this knowledge base for Copilot.',
  reviewPaused:
    'This knowledge base is paused. You can make it available when you are ready.',
  reviewEmpty:
    'Approval removes the information Copilot currently uses from this knowledge base.',
  changesWaiting: 'Changes waiting for approval',
  noInformation: 'No information selected',
  tryCopilot: 'Try asking Copilot',
  sourceRequired: 'Choose at least one set of records and the details to include.',
  searchAreas: 'Find a business area by name',
  checkAreas: 'Check available sources in the next {count} areas',
  areasUnavailable:
    'Some areas could not be verified ({count}). You can retry or use the verified choices.',
  noMatchingAreas: 'No eligible sources match this name in the areas checked.',
  noAreas:
    'There are no business areas available for setup. Ask your Copilot administrator for access.',
  area: 'Business area',
  liveArea: 'Business records',
  stagedArea: 'Review records',
  publishedArea: 'Published records',
  fields: 'Details to include',
  allFields: 'Select all available details',
  selected: 'Information selected',
  remove: 'Remove',
  unavailableSource: 'Previously selected information',
  unavailableDetails:
    'Some saved details are unavailable. Check access or update your selection before approval.',
  sourceCount: 'Sources included ({count})',
  detailCount: 'Details selected ({count})',
  save: 'Save for later',
  approve: 'Approve and prepare',
  restore: 'Review previous selection',
  restoreGuide: 'Copy the previous selection into a draft?',
  retire: 'Retire knowledge base',
  retireGuide: 'Retiring permanently takes this knowledge base out of use.',
  activate: 'Make available',
  deactivate: 'Pause knowledge base',
  activateGuide: 'Copilot can use this knowledge base once it is ready.',
  deactivateGuide:
    'Copilot will stop using this knowledge base. You can make it available again.',
  edit: 'Edit knowledge base',
  reviewSaved: 'Continue setup',
  draftState: 'Draft',
  buildingState: 'Preparing',
  readyState: 'Available to Copilot',
  pausedState: 'Paused',
  attentionState: 'Needs attention',
  retiredState: 'Retired',
  preparing:
    'Copilot is preparing the information. You can check its status in this list.',
  ready: 'Copilot can use this information when answering questions.',
  paused:
    'This knowledge base is paused. Make it available when you are ready for Copilot to use it.',
  attention:
    'Preparation could not be confirmed. Check the latest status before taking another action.',
  saved: 'Draft saved. You can continue setup whenever you are ready.',
  confirm: 'Confirm',
  cancel: 'Cancel',
  close: 'Back to knowledge bases',
  reload: 'Check latest status',
  leave: 'Leave this setup?',
  leaveGuide: 'Your unsaved changes will be discarded.',
  previous: 'Previous',
  next: 'Next',
  back: 'Back',
  continue: 'Continue',
  migration: 'Review existing sources',
  adopt: 'Bring existing sources into Knowledge bases',
  migrationCount: 'Existing sources ready for review ({count})',
  migrationComplete: 'The existing sources are now managed in Knowledge bases.',
  migrationEmpty: 'There are no existing sources to bring over.',
  noModels: 'No records from this business area are available for this knowledge base.',
  candidateUnavailable:
    'Information from this business area could not be loaded. Try another area or check again.',
  unconfirmed:
    'We could not confirm your last action. Check the latest status before trying again.',
};

function setup({ loseApprovalResponse = false, previous = false } = {}) {
  const selection = { moduleName: 'locationType', publication: 'OPERATIONAL' };
  const code = 'ckb-12345678-1234-1234-1234-123456789012';
  const draft = {
    name: 'Location reference',
    sources: [
      { ...selection, schemaName: 'locationType', fields: ['categoryCode'] },
      { ...selection, schemaName: 'referenceCode', fields: ['code', 'label'] },
    ],
  };
  const commands: unknown[] = [];
  const digest = 'a'.repeat(64);
  let current: Record<string, unknown> | undefined = previous
    ? {
        code,
        draft,
        revision: 5,
        approvedRevision: 4,
        previousApprovedRevision: 2,
        state: 'READY',
        enabled: false,
        approvedSourceCount: 2,
        hasDraftChanges: false,
      }
    : undefined;
  const fetch = vi.fn(async (url: URL, options: RequestInit) => {
    const request = url.pathname;
    const readCommand = async (): Promise<Record<string, unknown>> => {
      const value: unknown = await new Request(url, options).json();
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Expected a JSON object for a Knowledge command');
      return value as Record<string, unknown>;
    };
    let data: unknown;
    if (request.endsWith('/candidates')) {
      expect(url.searchParams.get('moduleName')).toBe(selection.moduleName);
      data = [
        {
          schemaName: 'locationType',
          label: 'Location type',
          fields: [
            { name: 'code', label: 'Location code', type: 'string' },
            { name: 'categoryCode', label: 'Category code', type: 'string' },
          ],
        },
        {
          schemaName: 'referenceCode',
          label: 'Reference code',
          fields: [
            { name: 'code', label: 'Code', type: 'string' },
            { name: 'label', label: 'Label', type: 'string' },
          ],
        },
      ];
    } else if (request.endsWith('/draft')) {
      const body = await readCommand();
      commands.push(body);
      current = body.restoreApprovedRevision
        ? {
            ...current,
            revision: 6,
            draft: { ...draft, sources: draft.sources.slice(0, 1) },
            previousApprovedRevision: undefined,
            hasDraftChanges: true,
          }
        : {
            code,
            draft: body.draft,
            revision: 1,
            approvedRevision: null,
            state: 'DRAFT',
            enabled: false,
            approvedSourceCount: 0,
            hasDraftChanges: false,
          };
      data = current;
    } else if (request.endsWith('/approve')) {
      commands.push(await readCommand());
      const persisted = current?.draft as typeof draft;
      current = {
        code,
        draft: persisted,
        revision: 2,
        approvedRevision: 2,
        state: 'READY',
        enabled: true,
        approvedSourceCount: persisted.sources.length,
        hasDraftChanges: false,
      };
      if (loseApprovalResponse) return new Response(null, { status: 503 });
      data = current;
    } else if (request.endsWith('/activation')) {
      const body = await readCommand();
      commands.push(body);
      if (typeof body.revision !== 'number' || typeof body.enabled !== 'boolean')
        throw new Error('Invalid Knowledge activation request');
      current = { ...current, revision: body.revision + 1, enabled: body.enabled };
      data = current;
    } else if (request.endsWith('/migration')) {
      if (options.method === 'POST') commands.push(await readCommand());
      data = {
        state: options.method === 'POST' ? 'MIGRATED' : 'AVAILABLE',
        count: 2,
        digest,
      };
    } else {
      data = {
        page: 1,
        items: current ? [current] : [],
        modules: [{ ...selection, label: 'Locations' }],
        presentation: copy,
        mayHaveMore: false,
        canManage: true,
        canMigrate: true,
      };
    }
    return new Response(JSON.stringify({ code: 'SUC_SYS_00000', data }), {
      status: 200,
    });
  });
  vi.stubGlobal('fetch', fetch);
  const client = createKnowledgeBaseClient({
    accessToken: 'test-credential',
    enterpriseCode: 'enterprise',
    moduleBaseUrl: 'https://axis.example.test/copilot',
    timeoutMs: 2000,
  });
  return { client, commands, code, draft, digest };
}

it('guides setup through approval, reuse in Copilot, and pausing and restoring the base', async () => {
  const { client, commands, code, draft } = setup();
  const view = render(
    <MemoryRouter>
      <KnowledgeBasesPanel client={client} conversationRoute="/assistant?new=1" />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.create }));
  await user.type(screen.getByRole('textbox', { name: copy.name }), draft.name);
  await user.click(screen.getByRole('button', { name: copy.continue }));
  expect(await screen.findByRole('combobox', { name: copy.area })).toHaveTextContent(
    'Locations',
  );
  await user.click(await screen.findByRole('checkbox', { name: 'Category code' }));
  const reference = await screen.findByRole('group', { name: 'Reference code' });
  await user.click(within(reference).getByRole('checkbox', { name: copy.allFields }));
  await user.click(screen.getByRole('button', { name: copy.continue }));
  expect(screen.getByText(copy.reviewGuide)).toBeVisible();
  expect(screen.getByText('Category code')).toBeVisible();
  expect(view.container).not.toHaveTextContent(/locationType|OPERATIONAL|categoryCode/);
  expect(commands).toEqual([]);

  await user.click(screen.getByRole('button', { name: copy.approve }));
  const conversation = await screen.findByRole('link', { name: copy.tryCopilot });
  expect(conversation).toHaveAttribute('href', '/assistant?new=1');
  expect(commands).toEqual([{ draft }, { code, revision: 1, confirmed: true }]);

  await user.click(screen.getByRole('button', { name: copy.deactivate }));
  const pause = await screen.findByRole('dialog');
  expect(within(pause).getByText(copy.deactivateGuide)).toBeVisible();
  await user.click(within(pause).getByRole('button', { name: copy.confirm }));
  expect(await screen.findByText(copy.pausedState)).toBeVisible();
  expect(screen.queryByRole('link', { name: copy.tryCopilot })).toBeNull();
  await user.click(await screen.findByRole('button', { name: copy.activate }));
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: copy.confirm,
    }),
  );
  await screen.findByRole('link', { name: copy.tryCopilot });
  expect(commands).toEqual([
    { draft },
    { code, revision: 1, confirmed: true },
    { code, revision: 2, confirmed: true, enabled: false },
    { code, revision: 3, confirmed: true, enabled: true },
  ]);
});

it('shows a plain-language source adoption review and sends the unchanged review digest', async () => {
  const { client, commands, digest } = setup();
  const onAdopted = vi.fn();
  render(<KnowledgeSourceAdoptionPanel client={client} onAdopted={onAdopted} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.migration }));
  const review = await screen.findByRole('dialog');
  expect(review).toHaveTextContent('Existing sources ready for review (2)');
  expect(review).not.toHaveTextContent(digest);
  expect(commands).toEqual([]);
  await user.click(within(review).getByRole('button', { name: copy.confirm }));
  expect(await screen.findByText(copy.migrationComplete)).toBeVisible();
  expect(commands).toEqual([{ digest, confirmed: true }]);
  expect(onAdopted).toHaveBeenCalledTimes(1);
});

it('saves a partial draft and lets the administrator continue it later', async () => {
  const { client, commands, draft } = setup();
  render(<KnowledgeBasesPanel client={client} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.create }));
  await user.type(screen.getByRole('textbox', { name: copy.name }), draft.name);
  await user.click(screen.getByRole('button', { name: copy.save }));
  expect(await screen.findByText(copy.saved)).toBeVisible();
  await user.click(screen.getByRole('button', { name: copy.reviewSaved }));
  expect(screen.getByRole('textbox', { name: copy.name })).toHaveValue(draft.name);
  expect(commands).toEqual([{ draft: { name: draft.name, sources: [] } }]);
});

it('checks an unconfirmed preparation using the saved base before offering the next action', async () => {
  const { client, commands, draft } = setup({ loseApprovalResponse: true });
  render(
    <MemoryRouter>
      <KnowledgeBasesPanel client={client} conversationRoute="/assistant?new=1" />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.create }));
  await user.type(screen.getByRole('textbox', { name: copy.name }), draft.name);
  await user.click(screen.getByRole('button', { name: copy.continue }));
  await user.click(await screen.findByRole('checkbox', { name: 'Category code' }));
  await user.click(screen.getByRole('button', { name: copy.continue }));
  await user.click(screen.getByRole('button', { name: copy.approve }));
  expect(await screen.findByText(copy.unconfirmed)).toBeVisible();
  await user.click(screen.getByRole('button', { name: copy.reload }));
  expect(await screen.findByRole('link', { name: copy.tryCopilot })).toBeVisible();
  expect(commands).toHaveLength(2);
});

it('shows only verified source areas, bounds owner reads, and recovers a failed area independently', async () => {
  const { client, commands, draft } = setup();
  const originalList = client.list.bind(client);
  const names = [
    'Submitted',
    'Settled',
    'Returns',
    'Invoices',
    'Refreshments',
    'Purchase orders',
  ];
  vi.spyOn(client, 'list').mockImplementation(async (page, signal) => ({
    ...(await originalList(page, signal)),
    modules: names.map((label, index) => ({
      label,
      moduleName: 'domain' + index,
      publication: 'OPERATIONAL' as const,
    })),
  }));
  type Rows = Awaited<ReturnType<typeof client.candidates>>;
  const fields: Rows = [
    {
      schemaName: 'order',
      label: 'Orders',
      fields: [{ name: 'code', label: 'Code', type: 'string' }],
    },
  ];
  const pending = new Map<string, (result: Rows | Error) => void>();
  const calls = vi.spyOn(client, 'candidates').mockImplementation(
    (area) =>
      new Promise((resolve, reject) => {
        pending.set(area.moduleName, (result) =>
          result instanceof Error ? reject(result) : resolve(result),
        );
      }),
  );
  const finish = async (module: string, result: Rows | Error) => {
    await waitFor(() => expect(pending.has(module)).toBe(true));
    await act(() => {
      const done = pending.get(module)!;
      pending.delete(module);
      done(result);
      return Promise.resolve();
    });
  };
  render(<KnowledgeBasesPanel client={client} />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: copy.create }));
  await user.type(screen.getByRole('textbox', { name: copy.name }), draft.name);
  expect(calls).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: copy.continue }));
  expect(calls).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('combobox', { name: copy.area })).toBeNull();
  await finish('domain0', []);
  await finish('domain1', fields);
  await finish('domain2', Error('unavailable'));
  await finish('domain3', [
    { schemaName: 'zero', fields: [], label: 'Missing fields' },
  ]);
  expect(calls).toHaveBeenCalledTimes(4);
  const select = await screen.findByRole('combobox', { name: copy.area });
  expect(select).toHaveTextContent('Settled');
  await user.click(select);
  const options = await screen.findAllByRole('option');
  expect(options).toHaveLength(1);
  await user.click(options[0]!);
  expect(screen.getByText(copy.areasUnavailable.replace('{count}', '1'))).toBeVisible();
  await user.click(
    within(screen.getByRole('alert')).getByRole('button', { name: copy.reload }),
  );
  await finish('domain2', fields);
  expect(calls).toHaveBeenCalledTimes(5);
  const search = screen.getByRole('textbox', { name: copy.searchAreas });
  await user.type(search, 'Purchase');
  expect(calls).toHaveBeenCalledTimes(5);
  expect(screen.queryByRole('combobox', { name: copy.area })).toBeNull();
  await user.click(
    screen.getByRole('button', { name: copy.checkAreas.replace('{count}', '1') }),
  );
  await finish('domain5', []);
  expect(await screen.findByText(copy.noMatchingAreas)).toBeVisible();
  expect(calls.mock.calls.map(([row]) => row.moduleName)).toEqual([
    'domain0',
    'domain1',
    'domain2',
    'domain3',
    'domain2',
    'domain5',
  ]);
  expect(commands).toEqual([]);
});

it('aborts source discovery and discards pending owner replies when the authenticated workspace retires', async () => {
  const first = setup().client;
  const signalRead = vi
    .spyOn(first, 'candidates')
    .mockImplementation(() => new Promise(() => {}));
  const user = userEvent.setup();
  const view = render(<KnowledgeBasesPanel client={first} />);
  await user.click(await screen.findByRole('button', { name: copy.create }));
  await user.type(screen.getByRole('textbox', { name: copy.name }), 'Scoped draft');
  await user.click(screen.getByRole('button', { name: copy.continue }));
  expect(signalRead.mock.calls[0]![1].aborted).toBe(false);
  view.unmount();
  expect(signalRead.mock.calls[0]![1].aborted).toBe(true);
});

it('copies only the prior revision into a paused draft and leaves approval separate', async () => {
  const { client, commands, code, draft } = setup({ previous: true });
  render(<KnowledgeBasesPanel client={client} />);
  const user = userEvent.setup();
  await user.click(await screen.findByText(draft.name));
  await user.click(await screen.findByRole('button', { name: copy.restore }));
  expect(screen.getByText(copy.restoreGuide)).toBeVisible();
  expect(commands).toEqual([]);
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: copy.confirm }),
  );
  expect(await screen.findByText(copy.saved)).toBeVisible();
  expect(await screen.findByRole('button', { name: copy.reviewSaved })).toBeVisible();
  expect(screen.queryByRole('button', { name: copy.restore })).toBeNull();
  expect(commands).toEqual([{ code, revision: 5, restoreApprovedRevision: 2 }]);
});
