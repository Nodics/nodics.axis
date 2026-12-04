import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { SalesChannelsRoutePage } from '../../src/operations/salesChannels/SalesChannelsRoutePage';
import type {
  SalesChannel,
  SalesChannelsWorkspace,
} from '../../src/operations/salesChannels/salesChannelClient';
import { runtime } from '../enterprise/registrationFixtures';

const bootstrap: AxisAuthenticatedBootstrap = {
  axisPolicy: {
    contractVersion: 1,
    screenLockEnabled: false,
    idleTimeoutSeconds: 300,
    recentNavigationLimit: 5,
    revision: 1,
    source: 'DEFAULT',
  },
  navigation: [],
  moduleCatalog: {},
  environments: ['fixture'],
  moduleConnections: {
    store: [
      {
        moduleName: 'store',
        instanceId: 'staged',
        endpoint: 'https://staged.example.test/nodics/store',
        environment: 'fixture',
        state: 'UP',
        runtimeRole: { code: 'COMMERCE_STAGED', publication: 'STAGED' },
      },
      {
        moduleName: 'store',
        instanceId: 'operational',
        endpoint: 'https://commerce.example.test/nodics/store',
        environment: 'fixture',
        state: 'UP',
        runtimeRole: { code: 'COMMERCE', publication: 'OPERATIONAL' },
      },
    ],
  },
  documentationSources: [],
  tenantCode: 'fixture',
};

const navigation: AxisNavigationItem = {
  id: 'fixture-sales-channels',
  label: 'Sales channels',
  route: '/commerce/sales-channels',
  moduleName: 'store',
  order: 1,
  category: 'commerce',
  icon: 'commerce',
  availability: 'UP',
  featureState: 'ACTIVE',
  backendWorkspace: {
    title: 'Sales channels',
    contractVersion: 1,
    renderer: 'axis.workspace.native',
    workspaceCode: 'store.salesChannels',
    viewCode: 'administration',
    ownerSelector: { publicationRole: 'OPERATIONAL' },
    tabs: [],
  },
};

const work: SalesChannelsWorkspace = {
  canManage: true,
  stores: [{ code: 'market', name: 'Main Store' }],
  applications: [
    { code: 'harvest-business', displayName: 'Harvest Market', available: true },
    { code: 'central-business', displayName: 'Central Market', available: true },
    { code: 'old-business', displayName: 'Old Market', available: false },
  ],
  candidates: [
    {
      applicationCode: 'harvest-business',
      channelCode: 'WEB',
      displayName: 'Website',
      canBeCheckoutDefault: true,
    },
    {
      applicationCode: 'central-business',
      channelCode: 'WEB',
      displayName: 'Website',
      canBeCheckoutDefault: true,
    },
    {
      applicationCode: 'central-business',
      channelCode: 'TELEGRAM',
      displayName: 'Telegram',
      canBeCheckoutDefault: false,
    },
  ],
  channels: [
    {
      code: 'existing:channel',
      name: 'Current shop',
      storeCode: 'market',
      applicationCode: 'harvest-business',
      channelCode: 'WEB',
      status: 'ACTIVE',
      revision: 4,
      canBeCheckoutDefault: true,
    },
  ],
  presentation: {
    title: 'Sales channels',
    description: 'Manage how customers shop at your stores.',
    empty: 'No sales channels yet.',
    storesLabel: 'Store',
    allStoresLabel: 'All stores',
    applicationsLabel: 'Application',
    manualChannelLabel: 'Leave blank for a channel without an application.',
    channelNameLabel: 'Channel name',
    channelCodeLabel: 'Channel',
    checkoutDefaultLabel: 'Use for web checkout',
    checkoutDefaultConflict:
      'Another channel is already selected for web checkout at this store.',
    applicationUnavailable: 'Application unavailable',
    channelsLabel: 'Your channels',
    addChannel: 'Add channel',
    editChannel: 'Edit channel',
    assignChannel: 'Assign application and channel',
    assignChannelConfirmation: 'This keeps the current store and channel settings.',
    enableChannel: 'Enable channel',
    disableChannel: 'Disable channel',
    cancel: 'Cancel',
    save: 'Save',
    enableConfirmation: 'Customers can start using this channel.',
    disableConfirmation: 'Customers can no longer start here.',
    readOnly: 'You can view sales channels.',
    active: 'Enabled',
    inactive: 'Disabled',
    channelTypes: {
      WEB: 'Web shop',
      MOBILE: 'Mobile',
      MARKETPLACE: 'Marketplace',
      POS: 'Point of sale',
    },
  },
};

const url = 'https://commerce.example.test/nodics/store/v0/sales-channels';
const response = (result: unknown) =>
  Promise.resolve(Response.json({ code: 'SUC_STORE', result }));

function requestUrl(target: RequestInfo | URL) {
  return typeof target === 'string'
    ? target
    : target instanceof URL
      ? target.href
      : target.url;
}

function requestBody(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== 'string') throw new Error('Expected a JSON request');
  return JSON.parse(init.body) as unknown;
}

function setup(transport: typeof fetch, entry = navigation, directory = bootstrap) {
  const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(transport);
  const client = createAxisQueryClient();
  const page = (generation = 1, enterpriseCode = runtime.enterpriseCode) => (
    <QueryClientProvider client={client}>
      <SalesChannelsRoutePage
        accessToken={`test-session-${generation}`}
        sessionGeneration={generation}
        bootstrap={directory}
        runtime={{ ...runtime, enterpriseCode }}
        navigation={entry}
      />
    </QueryClientProvider>
  );
  return { fetcher, page, ...render(page()) };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('uses discovered application candidates and creates in the exact acting Store scope', async () => {
  let state = work;
  const { fetcher } = setup((target, init) => {
    expect(requestUrl(target)).toBe(url);
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer test-session-1');
    expect(headers.get('x-enterprise-code')).toBe(runtime.enterpriseCode);
    if (init?.method === 'GET') return response(state);
    expect(init?.method).toBe('POST');
    const details = {
      name: 'Central Market Telegram',
      storeCode: 'market',
      applicationCode: 'central-business',
      channelCode: 'TELEGRAM',
    };
    expect(requestBody(init)).toEqual(details);
    const saved: SalesChannel = {
      ...details,
      code: 'owner-generated',
      revision: 1,
      status: 'ACTIVE',
      canBeCheckoutDefault: false,
    };
    state = { ...state, channels: [...state.channels, saved] };
    return response(saved);
  });
  const user = userEvent.setup();
  await screen.findByText('Current shop');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Main Store')).toBeVisible();
  expect(screen.getByText('Harvest Market')).toBeVisible();
  expect(screen.getByText('Website')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Add channel' }));
  const dialog = screen.getByRole('dialog');
  const channelPicker = within(dialog).getByRole('combobox', { name: 'Channel' });
  expect(channelPicker).toBeDisabled();
  await user.click(within(dialog).getByRole('combobox', { name: 'Application' }));
  expect(screen.queryByRole('option', { name: 'Old Market' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Central Market' }));
  await user.click(channelPicker);
  await user.click(await screen.findByRole('option', { name: 'Telegram' }));
  expect(within(dialog).getByRole('textbox', { name: 'Channel name' })).toHaveValue(
    'Central Market Telegram',
  );
  expect(
    within(dialog).queryByRole('checkbox', { name: 'Use for web checkout' }),
  ).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByRole('heading', { name: 'Central Market Telegram' }),
  ).toBeVisible();
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'POST',
    'GET',
  ]);
});

it('requires explicit status confirmation and exact acknowledged prior revision', async () => {
  let state = work;
  const original = work.channels[0]!;
  const { fetcher } = setup((target, init) => {
    if (init?.method === 'GET') return response(state);
    expect(requestUrl(target)).toBe(url + '/existing%3Achannel');
    expect(init?.method).toBe('PATCH');
    expect(requestBody(init)).toEqual({
      expectedRevision: 4,
      status: 'INACTIVE',
    });
    const saved = { ...original, status: 'INACTIVE' as const, revision: 5 };
    state = { ...state, channels: [saved] };
    return response(saved);
  });
  const user = userEvent.setup();
  const disable = await screen.findByRole('button', {
    name: 'Disable channel Current shop',
  });
  await user.click(disable);
  expect(screen.getByText('Customers can no longer start here.')).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await user.click(disable);
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Disable channel' }),
  );
  expect(
    await screen.findByRole('button', { name: 'Enable channel Current shop' }),
  ).toBeVisible();
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'PATCH',
    'GET',
  ]);
});

it('holds an invalid write acknowledgement and inspects again without replay', async () => {
  const { fetcher } = setup((_target, init) =>
    init?.method === 'GET'
      ? response(work)
      : response({ ...work.channels[0], revision: 7 }),
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Edit channel Current shop' }),
  );
  const dialog = screen.getByRole('dialog');
  const name = within(dialog).getByRole('textbox', { name: 'Channel name' });
  await user.clear(name);
  await user.type(name, 'New shop name');
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  expect(
    await within(dialog).findByText(
      'The change could not be confirmed. Refresh before trying again.',
    ),
  ).toBeVisible();
  expect(
    within(dialog).queryByRole('button', { name: 'Save' }),
  ).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'Refresh' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(await screen.findByText('Current shop')).toBeVisible();
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'PATCH',
    'GET',
  ]);
});

it('browses read-only channels without surfacing management actions', async () => {
  const { fetcher } = setup(() => response({ ...work, canManage: false }));
  expect(await screen.findByText('You can view sales channels.')).toBeVisible();
  expect(screen.getByText('Current shop')).toBeVisible();
  expect(
    screen.queryByRole('button', { name: /add channel|edit channel|disable channel/i }),
  ).not.toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it.each(['unavailable', 'preview', 'other publisher'] as const)(
  'sends no request to an %s workspace',
  (scenario) => {
    const entry = {
      ...navigation,
      ...(scenario === 'preview' ? { featureState: 'PREVIEW' as const } : {}),
      ...(scenario === 'other publisher' ? { moduleName: 'product' } : {}),
    };
    const directory =
      scenario === 'unavailable'
        ? {
            ...bootstrap,
            moduleConnections: {
              store: bootstrap.moduleConnections.store?.slice(0, 1) ?? [],
            },
          }
        : bootstrap;
    const { fetcher } = setup(() => response(work), entry, directory);
    expect(screen.getByText('This workspace is currently unavailable.')).toBeVisible();
    expect(fetcher).not.toHaveBeenCalled();
  },
);

it('retires draft and data when the current Enterprise session changes', async () => {
  const { page, rerender, fetcher } = setup((_target, init) => {
    if (new Headers(init?.headers).get('x-enterprise-code') === runtime.enterpriseCode)
      return response(work);
    return response({
      ...work,
      stores: [],
      candidates: [],
      channels: [],
      canManage: false,
    });
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Edit channel Current shop' }),
  );
  expect(screen.getByRole('dialog')).toBeVisible();
  rerender(page(2, 'other-signed-enterprise'));
  expect(await screen.findByText('No sales channels yet.')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('Current shop')).not.toBeInTheDocument();
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'GET',
  ]);
});

it('refuses a channel whose Store is outside the owner response', async () => {
  setup(() => response({ ...work, stores: [] }));
  expect(
    await screen.findByText('This workspace is currently unavailable.'),
  ).toBeVisible();
  expect(screen.queryByText('Current shop')).not.toBeInTheDocument();
});

it('lets a manager clear a paused default and then explicitly choose the next Store website', async () => {
  const first = {
    ...work.channels[0]!,
    applicationCode: 'old-business',
    status: 'INACTIVE' as const,
    revision: 0,
    canBeCheckoutDefault: false,
    defaultForCheckout: true,
  };
  const second: SalesChannel = {
    code: 'replacement-web',
    name: 'Replacement website',
    storeCode: 'market',
    applicationCode: 'central-business',
    channelCode: 'WEB',
    status: 'ACTIVE',
    revision: 2,
    canBeCheckoutDefault: true,
  };
  let state = { ...work, channels: [first, second] as SalesChannel[] };
  const requests: unknown[] = [];
  const { fetcher } = setup((target, init) => {
    if (init?.method === 'GET') return response(state);
    expect(init?.method).toBe('PATCH');
    const clearing = requests.length === 0;
    expect(requestUrl(target)).toBe(
      url + (clearing ? '/existing%3Achannel' : '/replacement-web'),
    );
    requests.push(requestBody(init));
    const row = clearing ? first : second;
    const saved = { ...row, defaultForCheckout: !clearing, revision: row.revision + 1 };
    state = {
      ...state,
      channels: state.channels.map((entry) =>
        entry.code === row.code ? saved : entry,
      ),
    };
    return response(saved);
  });
  const user = userEvent.setup();
  const replacementName = 'Edit channel Replacement website';
  expect(await screen.findByText('Application unavailable')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Enable channel Current shop' }),
  ).toBeDisabled();
  await user.click(screen.getByRole('button', { name: replacementName }));
  let dialog = screen.getByRole('dialog');
  expect(
    within(dialog).getByRole('checkbox', { name: 'Use for web checkout' }),
  ).toBeDisabled();
  expect(
    within(dialog).getByText(
      'Another channel is already selected for web checkout at this store.',
    ),
  ).toBeVisible();
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await user.click(screen.getByRole('button', { name: 'Edit channel Current shop' }));
  dialog = screen.getByRole('dialog');
  const previous = within(dialog).getByRole('checkbox', {
    name: 'Use for web checkout',
  });
  expect(previous).toBeChecked();
  expect(previous).toBeEnabled();
  await user.click(previous);
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(() =>
    expect(screen.getByRole('button', { name: replacementName })).toBeEnabled(),
  );
  await user.click(screen.getByRole('button', { name: replacementName }));
  dialog = screen.getByRole('dialog');
  const replacement = within(dialog).getByRole('checkbox', {
    name: 'Use for web checkout',
  });
  expect(replacement).toBeEnabled();
  expect(replacement).not.toBeChecked();
  await user.click(replacement);
  await user.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(requests).toEqual([
    { expectedRevision: 0, defaultForCheckout: false },
    { expectedRevision: 2, defaultForCheckout: true },
  ]);
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'PATCH',
    'GET',
    'PATCH',
    'GET',
  ]);
});

it('assigns an eligible legacy channel in place after explicit confirmation', async () => {
  const legacy: SalesChannel = {
    code: 'original-website',
    name: 'Original website',
    storeCode: 'market',
    channelType: 'WEB',
    status: 'INACTIVE',
    revision: 0,
    defaultForCheckout: true,
    canBeCheckoutDefault: true,
  };
  const applications = [
    ...work.applications,
    { code: 'verified-partner', displayName: 'Verified Partner', available: true },
  ];
  const candidates = [
    ...work.candidates.map((candidate) => ({
      ...candidate,
      channelType:
        candidate.channelCode === 'WEB' ? ('WEB' as const) : ('MOBILE' as const),
    })),
    {
      applicationCode: 'verified-partner',
      channelCode: 'WEB',
      displayName: 'Partner website',
      channelType: 'WEB' as const,
      canBeCheckoutDefault: false,
    },
  ];
  let state = {
    ...work,
    applications,
    candidates,
    channels: [...work.channels, legacy],
  };
  const { fetcher } = setup((target, init) => {
    if (init?.method === 'GET') return response(state);
    expect(init?.method).toBe('PATCH');
    expect(requestUrl(target)).toBe(url + '/original-website');
    const assignment = { applicationCode: 'central-business', channelCode: 'WEB' };
    expect(requestBody(init)).toEqual({ expectedRevision: 0, ...assignment });
    const saved = { ...legacy, ...assignment, revision: 1 };
    state = { ...state, channels: [...work.channels, saved] };
    return response(saved);
  });
  const user = userEvent.setup();
  const assign = await screen.findByRole('button', {
    name: 'Assign application and channel Original website',
  });
  await user.click(assign);
  const dialog = screen.getByRole('dialog');
  expect(
    within(dialog).getByText('This keeps the current store and channel settings.'),
  ).toBeVisible();
  expect(
    within(dialog).queryByRole('checkbox', { name: 'Use for web checkout' }),
  ).not.toBeInTheDocument();
  expect(
    within(dialog).queryByRole('combobox', { name: 'Store' }),
  ).not.toBeInTheDocument();
  const apply = within(dialog).getByRole('button', {
    name: 'Assign application and channel',
  });
  expect(apply).toBeDisabled();
  await user.click(within(dialog).getByRole('combobox', { name: 'Application' }));
  expect(
    screen.queryByRole('option', { name: 'Harvest Market' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('option', { name: 'Verified Partner' }),
  ).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Central Market' }));
  await user.click(within(dialog).getByRole('combobox', { name: 'Channel' }));
  expect(screen.queryByRole('option', { name: 'Telegram' })).not.toBeInTheDocument();
  await user.click(await screen.findByRole('option', { name: 'Website' }));
  expect(fetcher).toHaveBeenCalledTimes(1);
  await user.click(apply);
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const updatedRow = screen
    .getAllByRole('listitem')
    .find((row) => within(row).queryByText('Original website'));
  if (!updatedRow) throw new Error('Expected the original channel row');
  expect(within(updatedRow).getByText('Central Market')).toBeVisible();
  expect(within(updatedRow).getByText('Main Store')).toBeVisible();
  expect(within(updatedRow).getByText('Use for web checkout')).toBeVisible();
  expect(
    within(updatedRow).getByRole('button', { name: 'Enable channel Original website' }),
  ).toBeVisible();
  expect(
    within(updatedRow).queryByRole('button', {
      name: /assign application and channel/i,
    }),
  ).not.toBeInTheDocument();
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual([
    'GET',
    'PATCH',
    'GET',
  ]);
});

it('keeps an incomplete edit until the employee expressly discards it', async () => {
  const { fetcher } = setup(() => response(work));
  const user = userEvent.setup();
  const trigger = await screen.findByRole('button', {
    name: 'Edit channel Current shop',
  });
  await user.click(trigger);
  const input = within(screen.getByRole('dialog')).getByRole('textbox', {
    name: /Channel name/i,
  });
  await user.clear(input);
  await user.keyboard('{Escape}');
  const confirm = await screen.findByRole('dialog', {
    name: 'Discard unsaved changes?',
  });
  await user.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
  const draft = screen.getByRole('dialog', { name: 'Edit channel' });
  expect(within(draft).getByRole('textbox', { name: /Channel name/i })).toHaveValue('');
  await user.click(within(draft).getByRole('button', { name: 'Cancel' }));
  await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(fetcher.mock.calls.map(([, options]) => options?.method)).toEqual(['GET']);
});
