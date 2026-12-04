import { catalogue } from './fixtures';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  loadRuleDefinitions,
  loadRuleVersions,
  loadPropertyCatalogue,
  loadScoreBandSets,
  saveScoreBandDraft,
  saveRuleDraft,
  simulateRuleDraft,
} from '../../src/operations/rulesManagement/api/rulesClient';

vi.mock('../../src/bootstrap/publicBootstrap', () => ({
  selectModuleConnection: (_bootstrap: unknown, moduleName: string) =>
    moduleName === 'rulesApi'
      ? { endpoint: 'https://rules.example/nodics/rulesApi' }
      : undefined,
}));

const configuration = {
  accessToken: 'employee-token',
  enterpriseCode: 'default',
  timeoutMs: 1000,
  bootstrap: {} as never,
};

afterEach(() => vi.unstubAllGlobals());

function respond(value: unknown) {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ data: value }), { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('Rules owner client', () => {
  it('loads definitions only through the discovered Rules API owner', async () => {
    const fetch = respond([{ code: 'EWASTE_REWARD', status: 'PUBLISHED' }]);
    await expect(loadRuleDefinitions(configuration)).resolves.toHaveLength(1);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/definitions',
    );
    expect(fetch.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
      }),
    );
  });

  it('uses the lifecycle PATCH operation once without a fallback transport', async () => {
    const fetch = respond({ code: 'EWASTE_REWARD', status: 'DRAFT' });
    await saveRuleDraft(configuration, 'EWASTE_REWARD', { groups: [] });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/definitions/EWASTE_REWARD/draft',
    );
    expect(fetch.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ definition: { groups: [] } }),
      }),
    );
  });

  it('sends simulation input without publishing or evaluating in the browser', async () => {
    const fetch = respond({ finalScore: 80, scoreBandCode: 'HIGH' });
    await expect(
      simulateRuleDraft(configuration, 'EWASTE_REWARD', { weight: 2 }),
    ).resolves.toEqual({ finalScore: 80, scoreBandCode: 'HIGH' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0])).toContain('/draft/simulate');
  });

  it('loads versions and property catalogues through Rules API owner endpoints', async () => {
    const fetch = respond([{ version: 2 }]);
    await expect(loadRuleVersions(configuration, 'EWASTE_REWARD')).resolves.toEqual([
      { version: 2 },
    ]);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/definitions/EWASTE_REWARD/versions',
    );

    const catalogueFetch = respond({
      catalogue: { ...catalogue, authoring: undefined },
      authoring: catalogue.authoring,
    });
    await expect(
      loadPropertyCatalogue(configuration, 'eWaste.reward'),
    ).resolves.toEqual(catalogue);
    expect(String(catalogueFetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/property-catalogues/eWaste.reward',
    );
  });

  it('accepts each declared owner bound including zero and refuses sparse or malformed limits', async () => {
    const base = catalogue.authoring!.limits;
    const load = (limits: unknown) => {
      respond({
        catalogue: { ...catalogue, authoring: undefined },
        authoring: { ...catalogue.authoring, limits },
      });
      return loadPropertyCatalogue(configuration, 'eWaste.reward');
    };
    const selected = {
      ...base,
      maximumRuleGroupsPerSet: 0,
      maximumConditionsPerGroup: 10001,
    };
    await expect(load(selected)).resolves.toMatchObject({
      authoring: { limits: selected },
    });
    for (const name of Object.keys(base)) {
      for (const value of [undefined, null, false, -1, 1.5, '7']) {
        await expect(load({ ...base, [name]: value })).rejects.toThrow(/incompatible/);
      }
    }
  });

  it('loads and updates score-band drafts only through the band-set owner API', async () => {
    const fetch = respond([{ code: 'EWASTE_BANDS' }]);
    await expect(loadScoreBandSets(configuration)).resolves.toEqual([
      { code: 'EWASTE_BANDS' },
    ]);
    expect(String(fetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/band-sets',
    );

    const saveFetch = respond({ code: 'EWASTE_BANDS', status: 'DRAFT' });
    await saveScoreBandDraft(configuration, 'EWASTE_BANDS', {
      bands: [{ code: 'HIGH', minScore: 80, maxScore: null, outcome: {} }],
      gapBehavior: 'REJECT',
    });
    expect(saveFetch).toHaveBeenCalledTimes(1);
    expect(String(saveFetch.mock.calls[0]?.[0])).toBe(
      'https://rules.example/nodics/rulesApi/v0/band-sets/EWASTE_BANDS/draft',
    );
    expect(saveFetch.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        method: 'PATCH',
      }),
    );
  });
});
