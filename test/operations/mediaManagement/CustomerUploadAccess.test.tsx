/** @owner media · Staged selection, independent commands and ambiguous outcomes. */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { createAxisQueryClient } from '../../../src/app/axisQueryClient';
import { CustomerUploadAccess } from '../../../src/operations/mediaManagement/components/CustomerUploadAccess';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function view(copies = 1) {
  const source = {
    moduleName: 'media',
    instanceId: 'staged',
    endpoint: 'https://source.test/media',
    state: 'UP' as const,
    environment: 'demo',
    runtimeRole: { code: 'AUTHOR', publication: 'STAGED' },
  };
  const bootstrap = {
    axisPolicy: {
      contractVersion: 1,
      screenLockEnabled: false,
      idleTimeoutSeconds: 300,
      recentNavigationLimit: 5,
      revision: 1,
      source: 'DEFAULT' as const,
    },
    navigation: [],
    moduleCatalog: {},
    environments: ['demo'],
    documentationSources: [],
    tenantCode: 'one',
    moduleConnections: {
      media: [
        {
          ...source,
          endpoint: 'https://delivery.test/media',
          runtimeRole: { code: 'DELIVERY', publication: 'ONLINE' },
        },
        ...Array.from({ length: copies }, () => source),
      ],
    },
  };
  render(
    <QueryClientProvider client={createAxisQueryClient()}>
      <CustomerUploadAccess
        bootstrap={bootstrap}
        accessToken="operator"
        enterpriseCode="shop"
        timeoutMs={1000}
      />
    </QueryClientProvider>,
  );
}
it.each([0, 2])('offers no command for %i Staged sources', (copies) => {
  view(copies);
  expect(screen.queryByRole('button')).toBeNull();
});
it.each([false, undefined])(
  'offers only inspection without confirmed change access (%s)',
  async (canChange) => {
    const user = userEvent.setup();
    const request = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              scopeCode: 'customerUpload',
              enterpriseCode: 'shop',
              expectedCode: 'operation-' + 'b'.repeat(64),
              enabled: true,
              revision: 2,
              canChange,
            },
          }),
        ),
      ),
    );
    vi.stubGlobal('fetch', request);
    view();
    await user.click(screen.getByText('Check direct customer uploads'));
    await screen.findByText('Allowed');
    expect(screen.queryByText('Block direct customer uploads')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it('sends only the observed decision and requires fresh inspection after a lost response', async () => {
  const user = userEvent.setup();
  const expectedCode = 'operation-' + 'a'.repeat(64);
  const writes: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: URL, init: RequestInit) => {
      expect(url.origin).toBe('https://source.test');
      expect(new Headers(init.headers).get('x-enterprise-code')).toBe('shop');
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer operator');
      const scopeCode = url.pathname.split('/').pop();
      if (init.method === 'POST') {
        expect(scopeCode).toBe('customerUpload');
        if (typeof init.body !== 'string') throw Error('Expected a JSON command');
        writes.push(JSON.parse(init.body));
        if (writes.length > 1) throw Error('Response lost');
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: {
              scopeCode,
              enterpriseCode: 'shop',
              expectedCode,
              canChange: true,
              enabled: writes.length === 1,
              revision: writes.length,
            },
          }),
        ),
      );
    }),
  );
  view();
  await user.click(screen.getByText('Check direct customer uploads'));
  await screen.findByText('Blocked');
  expect(screen.queryByText('Allow service uploads on behalf of customers')).toBeNull();
  const allow = screen.getByText('Allow direct customer uploads');
  expect(allow.hasAttribute('disabled')).toBe(true);
  expect(writes).toHaveLength(0);
  await user.type(screen.getByLabelText(/Reason for changing direct/), 'Open');
  await user.click(allow);
  await screen.findByText('Allowed');
  expect(writes).toEqual([
    { expectedRevision: 0, expectedCode, enabled: true, reason: 'Open' },
  ]);
  await user.type(screen.getByLabelText(/Reason for changing direct/), 'Pause');
  await user.click(screen.getByText('Block direct customer uploads'));
  await screen.findByRole('alert');
  expect(screen.queryByText('Block direct customer uploads')).toBeNull();
  expect(writes).toHaveLength(2);
  await user.click(screen.getByText('Check service uploads on behalf of customers'));
  await screen.findByText('Allow service uploads on behalf of customers');
});
