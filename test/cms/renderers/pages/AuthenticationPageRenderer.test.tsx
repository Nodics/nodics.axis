import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AxisLocalizationBoundary } from '../../../../src/localization/AxisLocalizationContext';
import type { CmsPageContract } from '../../../../src/cms/cmsContract';
import { AuthenticationPageRenderer } from '../../../../src/cms/renderers/pages/AuthenticationPageRenderer';

const page: CmsPageContract = {
  code: 'axisLoginPage',
  name: 'Axis login',
  typeCode: 'axisAuthenticationPageType',
  template: 'axisAuthenticationPageTemplate',
  renderer: 'axis.page.authentication',
  rendererContractVersion: 1,
  rendererChannels: ['web', 'mobile-webview'],
  rendererDeprecated: false,
  templateContract: {
    code: 'axisAuthenticationPageTemplate',
    renderer: 'axis.template.authentication',
    contractVersion: 0,
  },
  components: [
    {
      code: 'axisAuthenticationShowcaseComponent',
      typeCode: 'axisAuthenticationShowcaseComponentType',
      renderer: 'axis.component.authentication-showcase',
      rendererContractVersion: 1,
      rendererChannels: ['web', 'mobile-webview'],
      rendererDeprecated: false,
      properties: {
        eyebrow: 'Nodics enterprise operations',
        title: 'One governed workspace',
        message: 'Use active modules only.',
        highlights: ['Employee-only access'],
        logoAsset: 'axis-brand-mark',
        backgroundAsset: '/brand/custom-login-background.jpg',
      },
      slot: 'showcase',
      index: 5,
      components: [],
    },
    {
      code: 'axisBrandComponent',
      typeCode: 'axisBrandComponentType',
      renderer: 'axis.component.brand',
      rendererContractVersion: 1,
      rendererChannels: ['web', 'mobile-webview'],
      rendererDeprecated: false,
      properties: {
        productName: 'Nodics Axis',
        tagline: 'Business operations, connected.',
        logoAsset: '/brand/custom-logo.svg',
        displayMode: 'authentication',
      },
      slot: 'brand',
      index: 10,
      components: [],
    },
  ],
};

describe('AuthenticationPageRenderer', () => {
  it('accepts backend-owned authentication brand and background asset properties', async () => {
    render(
      <Suspense fallback={<div>Loading login</div>}>
        <AuthenticationPageRenderer page={page} />
      </Suspense>,
    );

    expect(await screen.findByText('One governed workspace')).toBeVisible();
    const customBrandLogo = screen
      .getAllByRole('img', { name: 'Nodics Axis' })
      .find((element) => element.getAttribute('src') === '/brand/custom-logo.svg');
    expect(customBrandLogo).toBeDefined();
  });

  it.each([
    { label: undefined, source: undefined, expected: 'رمز المؤسسة' },
    { label: undefined, source: 'Enterprise code', expected: 'Component translation' },
    { label: undefined, source: 'Custom identifier', expected: 'رمز المؤسسة' },
    { label: 'Enterprise code', source: undefined, expected: 'Enterprise code' },
    {
      label: 'Custom identifier',
      source: 'Enterprise code',
      expected: 'Custom identifier',
    },
    {
      label: 'Custom identifier',
      source: 'Custom identifier',
      expected: 'Component translation',
    },
  ])(
    'resolves Enterprise field "$label" against component source "$source"',
    async ({ label, source, expected }) => {
      const key =
        'common.authentication.axisemployeeloginformcomponent.enterpriselabel';
      const entries: Record<string, string> = {
        'axis.context.enterprise-code': 'رمز المؤسسة',
        [key]: 'Component translation',
      };
      if (source) entries[`${key}.source`] = source;
      render(
        <AxisLocalizationBoundary
          value={{
            locale: 'ar',
            direction: 'rtl',
            supportedLocales: ['en', 'ar'],
            stale: false,
            setLocale: vi.fn(),
            format: (name, fallback) => entries[name] ?? fallback,
            formatError: (_error, fallback) => fallback,
          }}
        >
          <Suspense fallback={<div>Loading login</div>}>
            <AuthenticationPageRenderer
              page={{
                ...page,
                components: [
                  {
                    code: 'axisEmployeeLoginFormComponent',
                    typeCode: 'axisEmployeeLoginFormComponentType',
                    renderer: 'axis.component.employee-login-form',
                    rendererContractVersion: 1,
                    rendererChannels: ['web'],
                    rendererDeprecated: false,
                    slot: 'authentication',
                    index: 0,
                    components: [],
                    properties: {
                      ...(label === undefined ? {} : { enterpriseLabel: label }),
                      usernameLabel: 'Login ID',
                      usernamePlaceholder: 'Your login ID',
                      passwordLabel: 'Password',
                      passwordPlaceholder: 'Your password',
                      submitLabel: 'Sign in',
                    },
                  },
                ],
              }}
            />
          </Suspense>
        </AxisLocalizationBoundary>,
      );
      expect(await screen.findByRole('textbox', { name: expected })).toHaveAttribute(
        'name',
        'enterpriseCode',
      );
    },
  );

  it('rejects executable or remote authentication background assets from CMS data', () => {
    expect(() =>
      render(
        <Suspense fallback={<div>Loading login</div>}>
          <AuthenticationPageRenderer
            page={{
              ...page,
              components: page.components.map((component) =>
                component.slot === 'showcase'
                  ? {
                      ...component,
                      properties: {
                        ...component.properties,
                        backgroundAsset: 'https://evil.example/login.jpg',
                      },
                    }
                  : component,
              ),
            }}
          />
        </Suspense>,
      ),
    ).toThrow('axisAuthenticationShowcaseComponent.backgroundAsset');
  });
});
