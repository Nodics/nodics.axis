/** @owner auth · Tests receiver selection, withdrawal and uncertain outcomes with stubbed transport. */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../src/app/axisQueryClient';
import type {
  AxisAuthenticatedBootstrap,
  AxisNavigationItem,
} from '../../src/bootstrap/publicBootstrap';
import { DelegationsRoutePage } from '../../src/operations/delegations/DelegationsRoutePage';
import { runtime } from '../enterprise/registrationFixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function workspace(ambiguous = false, owner = 'pricing') {
  const name = owner === 'commsSchema' ? 'commsApi' : owner;
  const view = 'administration';
  const publication = 'OPERATIONAL';
  const selected = {
    moduleName: name,
    instanceId: 'selected',
    endpoint: 'https://chosen.test/' + name,
    state: 'UP' as const,
    environment: 'demo',
    runtimeRole: { code: 'OWNER', publication },
  };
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
    environments: ['demo'],
    documentationSources: [],
    tenantCode: 'one',
    moduleConnections: {
      [name]: [
        {
          ...selected,
          endpoint: 'https://other.test',
          runtimeRole: { code: ambiguous ? 'OWNER' : 'PEER', publication },
        },
        selected,
      ],
    },
  };
  const navigation: AxisNavigationItem = {
    id: 'access',
    label: 'Business access',
    route: '/commerce/access',
    moduleName: owner,
    order: 1,
    category: 'commerce',
    icon: 'commerce',
    availability: 'UP',
    featureState: 'ACTIVE',
    backendWorkspace: {
      title: 'Business access',
      contractVersion: 1,
      renderer: 'axis.workspace.native',
      workspaceCode: owner + '.delegations',
      viewCode: view,
      ownerSelector: { runtimeRoleCode: 'OWNER', publicationRole: publication },
      tabs: [],
    },
  };
  render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <DelegationsRoutePage
        accessToken="operator"
        sessionGeneration={3}
        bootstrap={bootstrap}
        runtime={runtime}
        navigation={navigation}
      />
    </QueryClientProvider>,
  );
}
it('requires one registered receiver', () => {
  workspace(true);
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('unavailable');
});

it.each([true, false])(
  'reviews a resolved Store and handles confirmed response %s',
  async (confirmed) => {
    const user = userEvent.setup();
    const action = 'automaticBundleListing-0';
    const label = 'Inspect bundle prices';
    const preview = 'a'.repeat(64);
    const entry = { storeCode: 'store', priceBookCode: 'book', phase: 'inspect' };
    let revision = 0;
    const requests: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: URL, init: RequestInit) => {
        expect(url.origin).toBe('https://chosen.test');
        expect(url.pathname).toBe('/pricing/v0/administration/delegations');
        expect(init.method).toBe('POST');
        expect(new Headers(init.headers).get('Authorization')).toBe('Bearer operator');
        if (typeof init.body !== 'string') throw Error('Expected JSON');
        const body = JSON.parse(init.body) as Record<string, unknown>;
        requests.push(body);
        const send = (data: unknown) =>
          Promise.resolve(new Response(JSON.stringify({ data })));
        if (body.list)
          return send({ actions: [{ id: action, label, field: 'Store' }] });
        if (body.preview) {
          revision++;
          if (!confirmed) return Promise.reject(new Error('Lost response'));
        } else if (body.withdraw || body.add)
          return send({ preview, selected: [entry] });
        return send({
          revision,
          grants: revision === 1 ? [{ id: 'unit', entry }] : [],
        });
      }),
    );
    workspace();
    const field = await screen.findByRole('combobox');
    await waitFor(() => expect(field.getAttribute('aria-disabled')).not.toBe('true'));
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: label }));
    await user.type(await screen.findByLabelText('Store'), 'store');
    await user.click(screen.getByText('Review new access'));
    for (const proposal of [
      { action, add: true, target: 'store' },
      { action, withdraw: 'unit' },
    ]) {
      if ('withdraw' in proposal)
        await user.click(await screen.findByText('Review withdrawal'));
      const reason = await screen.findByLabelText('Reason for change');
      expect(requests.at(-1)).toEqual(proposal);
      expect(screen.getAllByText('store · book · inspect').length).toBeGreaterThan(0);
      expect(screen.getByText('Confirm change').hasAttribute('disabled')).toBe(true);
      await user.type(reason, 'Reviewed');
      await user.click(screen.getByText('Confirm change'));
      await waitFor(() =>
        expect(requests.at(-1)).toEqual({ ...proposal, preview, reason: 'Reviewed' }),
      );
      if (!confirmed) {
        await screen.findByText(/could not be confirmed/);
        expect(screen.queryByText('Confirm change')).toBeNull();
        expect(revision).toBe(1);
        return;
      }
      await screen.findByText('Access updated.');
    }
    expect(revision).toBe(2);
    expect(screen.getByText('No access granted.')).toBeTruthy();
  },
);

it.each(['copilotKnowledge', 'workflow', 'commsSchema'])(
  'previews the exact owner selection on %s',
  async (owner) => {
    const user = userEvent.setup();
    const knowledge = owner === 'copilotKnowledge';
    const target = knowledge
      ? 'reference'
      : owner === 'workflow'
        ? 'refresh:receiver'
        : 'profile';
    const requests: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: URL, init: RequestInit) => {
        expect(url.pathname).toBe(
          '/' +
            (owner === 'commsSchema' ? 'commsApi' : owner) +
            '/v0/administration/delegations',
        );
        if (typeof init.body !== 'string') throw Error('Expected JSON');
        const body = JSON.parse(init.body) as Record<string, unknown>;
        requests.push(body);
        const data = body.list
          ? {
              actions: [
                {
                  id: 'one',
                  label: 'Allow',
                  field: 'Target',
                  ...(knowledge ? { versioned: true } : { options: [target] }),
                },
              ],
            }
          : body.add
            ? { preview: 'a'.repeat(64), selected: [target] }
            : { revision: 0, grants: [] };
        return Promise.resolve(new Response(JSON.stringify({ data })));
      }),
    );
    workspace(false, owner);
    const field = await screen.findByRole('combobox');
    await waitFor(() => expect(field.getAttribute('aria-disabled')).not.toBe('true'));
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: 'Allow' }));
    if (knowledge) {
      await user.type(await screen.findByLabelText('Target'), target);
      expect(screen.getByText('Review new access').hasAttribute('disabled')).toBe(true);
      await user.type(screen.getByLabelText('Workflow version'), '2');
    } else {
      await user.click(await screen.findByRole('combobox', { name: 'Target' }));
      await user.click(await screen.findByRole('option', { name: target }));
    }
    await user.click(await screen.findByText('Review new access'));
    await screen.findByLabelText('Reason for change');
    expect(requests.at(-1)).toEqual({
      action: 'one',
      add: true,
      target,
      ...(knowledge ? { version: 2 } : {}),
    });
  },
);
