/** Exercise the private reviewer controls through the same employee transport as other operations. */
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TestimonialReview } from '../../src/operations/customerEngagement/TestimonialReview';
import type { AxisAuthenticatedBootstrap } from '../../src/bootstrap/publicBootstrap';

const configuration = {
  accessToken: 'session',
  enterpriseCode: 'A',
  timeoutMs: 5000,
  bootstrap: {
    moduleConnections: {
      engagementApi: [{ endpoint: 'https://example.invalid/engagement', state: 'UP' }],
    },
  } as unknown as AxisAuthenticatedBootstrap,
};
const code = 'testimonial-' + 'f'.repeat(64);
const initial = {
  candidateCode: code,
  originalText: 'Original',
  materialRelationship: '',
  enterpriseCode: 'A',
  version: 0,
  status: 'CANDIDATE',
};
const version = {
  ...initial,
  version: 1,
  editorialText: 'New wording',
  locale: 'en',
  attribution: 'Guest',
  region: 'AE',
  channel: 'WEB',
  status: 'CUSTOMER_CONFIRMED',
  decision: 'GRANTED',
  versionCode: 'quote-1',
  expiresAt: '2099-01-01T00:00:00.000Z',
  mediaAllowed: false,
  likenessAllowed: false,
  digest: 'digest',
};
function response(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200 });
}
async function open(view: string, result: unknown) {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      response([{ candidateCode: code, capturedAt: '2026-12-16T09:00:00Z' }]),
    )
    .mockResolvedValueOnce(response(result));
  vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup();
  render(<TestimonialReview configuration={configuration} locale="en" view={view} />);
  await user.click(screen.getByRole('button', { name: 'Load submissions' }));
  await user.click(await screen.findByRole('button', { name: /Open submission/ }));
  return { user, fetcher };
}
afterEach(() => vi.unstubAllGlobals());
it('requires a scoped moderator proposal without rewriting the source', async () => {
  const { fetcher, user } = await open('testimonial-editorial', initial);
  const quote = await screen.findByLabelText(/Proposed quote/);
  await user.clear(quote);
  await user.type(quote, 'New wording');
  await user.type(screen.getByLabelText(/Public credit/), 'Guest');
  await user.type(screen.getByLabelText(/Channel/), 'WEB');
  await user.type(screen.getByLabelText(/Region/), 'AE');
  const local = '2099-01-01T12:00';
  fireEvent.change(screen.getByLabelText(/Expires at/), { target: { value: local } });
  fetcher.mockResolvedValueOnce(
    response({
      ...version,
      status: 'PENDING_CUSTOMER_CONFIRMATION',
      decision: undefined,
      expiresAt: new Date(local).toISOString(),
    }),
  );
  await user.click(screen.getByRole('button', { name: 'Propose a new edition' }));
  expect(await screen.findByText(/ready for the participant/)).toBeVisible();
  const [, options] = fetcher.mock.calls[2]!;
  expect(options?.headers).toHaveProperty('X-Correlation-Id');
  expect(JSON.parse(options?.body as string)).toEqual({
    editorialText: 'New wording',
    previousVersion: 0,
    locale: 'en',
    attribution: 'Guest',
    channel: 'WEB',
    region: 'AE',
    expiresAt: new Date(local).toISOString(),
  });
  expect(screen.queryByText(/Approve this/)).toBeNull();
});
it('uses the confirmed edition identifier alone with its reviewed digest', async () => {
  const { fetcher, user } = await open('testimonial-approval', version);
  fetcher.mockResolvedValueOnce(
    response({ ...version, status: 'APPROVED', projectionCode: 'preview-1' }),
  );
  await user.click(await screen.findByRole('button', { name: /Approve this edition/ }));
  expect(await screen.findByText(/Preview confirmed/)).toBeVisible();
  expect(JSON.parse(fetcher.mock.calls[2]?.[1]?.body as string)).toEqual({
    versionCode: 'quote-1',
    digest: 'digest',
  });
});
it('holds a withdrawn decision', async () => {
  await open('testimonial-approval', { ...version, decision: 'WITHDRAWN' });
  expect(await screen.findByText('Permission withdrawn.')).toBeVisible();
  expect(screen.queryByText(/Approve this/)).toBeNull();
});
it('rejects a mismatched original before displaying it', async () => {
  await open('testimonial-editorial', { ...initial, enterpriseCode: 'B' });
  expect(await screen.findByText(/could not be loaded/)).toBeVisible();
  expect(screen.queryByText('Original')).toBeNull();
});
