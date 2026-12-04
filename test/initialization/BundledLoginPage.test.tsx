import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { AxisLocalizationBoundary } from '../../src/localization/AxisLocalizationContext';
import { BundledLockPage } from '../../src/initialization/BundledLockPage';
import { BundledLoginPage } from '../../src/initialization/BundledLoginPage';

it('keeps an unavailable managed lock page on the same employee and disables both recovery actions in flight', async () => {
  const unlock = vi.fn(),
    signOut = vi.fn(),
    user = userEvent.setup();
  const page = (pending: boolean) => (
    <BundledLockPage
      pending={pending}
      message="Your session is locked."
      onUnlock={unlock}
      onSignOut={signOut}
    />
  );
  const view = render(page(false));
  expect(
    screen.getByRole('heading', { name: 'Your workspace is locked' }),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
  expect(screen.queryByLabelText(/Enterprise|Login ID/u)).toBeNull();
  await user.type(screen.getByLabelText(/^Password/u), 'fixture-password');
  await user.click(screen.getByRole('button', { name: 'Unlock' }));
  expect(unlock).toHaveBeenCalledExactlyOnceWith('fixture-password');
  expect(screen.getByLabelText(/^Password/u)).toHaveValue('');
  view.rerender(page(true));
  expect(screen.getByLabelText(/^Password/u)).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
  view.rerender(page(false));
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(signOut).toHaveBeenCalledOnce();
});

it('provides accessible login controls when CMS presentation is unavailable', async () => {
  const login = vi.fn();
  const user = userEvent.setup();
  render(
    <BundledLoginPage
      error="Identity service is temporarily unavailable."
      onLogin={login}
    />,
  );
  expect(screen.getByRole('main')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('temporarily unavailable');
  const password = screen.getByLabelText(/^Password/u);
  expect(password).toHaveAttribute('type', 'password');
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  await user.type(screen.getByLabelText(/^Login ID/u), 'operator');
  await user.type(password, 'test-input');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(login).toHaveBeenCalledWith('operator', 'test-input');
});

it('uses independently published sign-in labels and identifies fixed English copy in RTL', () => {
  const prefix = 'common.authentication.axisemployeeloginformcomponent.';
  const entries: Record<string, string> = {
    [`${prefix}submitlabel.source`]: 'Sign in',
    [`${prefix}submitlabel`]: 'تسجيل الدخول',
    [`${prefix}passwordlabel.source`]: 'A different source',
    [`${prefix}passwordlabel`]: 'unrelated password label',
    'axis.context.enterprise-code': 'رمز المؤسسة',
  };
  const page = () => (
    <AxisLocalizationBoundary
      value={{
        locale: 'ar',
        direction: 'rtl',
        supportedLocales: ['en', 'ar'],
        stale: false,
        setLocale: vi.fn(),
        format: (key, fallback) => entries[key] ?? fallback,
        formatError: (_error, fallback) => fallback,
      }}
    >
      <BundledLoginPage onLogin={vi.fn()} />
    </AxisLocalizationBoundary>
  );
  const view = render(page());
  expect(screen.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'تسجيل الدخول' })).toBeDisabled();
  expect(screen.getByLabelText(/^رمز المؤسسة/u)).toBeVisible();
  expect(screen.getByLabelText(/^Password/u)).toBeVisible();
  expect(screen.getByText('Login ID', { selector: 'label span' })).toHaveAttribute(
    'lang',
    'en',
  );
  expect(
    screen.getByText('Sign in with your employee account to continue.'),
  ).toHaveAttribute('lang', 'en');
  expect(screen.queryByText('unrelated password label')).toBeNull();
  fireEvent.change(screen.getByLabelText(/^Login ID/u), {
    target: { value: 'employee' },
  });
  entries['common.authentication.first-run.introduction'] = 'Published introduction';
  entries['common.authentication.first-run.login-id'] = 'Published identifier';
  view.rerender(page());
  expect(screen.getByText('Published introduction')).toBeVisible();
  expect(screen.getByLabelText(/^Published identifier/u)).toHaveValue('employee');
});

it.each([
  'Failed to fetch',
  'NetworkError when attempting to fetch resource.',
  'Load failed',
  'Network request failed',
])(
  'presents %s safely without resubmitting credentials or clearing entered fields',
  async (error) => {
    const login = vi.fn();
    const user = userEvent.setup();
    const view = render(<BundledLoginPage onLogin={login} />);
    const loginId = screen.getByLabelText(/^Login ID/u);
    const password = screen.getByLabelText(/^Password/u);
    await user.type(loginId, 'operator');
    await user.type(password, 'test-input');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(login).toHaveBeenCalledTimes(1);
    view.rerender(<BundledLoginPage error={error} onLogin={login} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sign-in is temporarily unavailable.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(error);
    expect(loginId).toHaveValue('operator');
    expect(password).toHaveValue('test-input');
    expect(login).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(login).toHaveBeenCalledTimes(2);
    expect(login).toHaveBeenLastCalledWith('operator', 'test-input');
  },
);

it('retains a safe authentication denial without presenting it as a network outage', () => {
  render(<BundledLoginPage error="Sign-in was not accepted." onLogin={vi.fn()} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Sign-in was not accepted.');
  expect(screen.getByRole('alert')).not.toHaveTextContent('temporarily unavailable');
});

it('shows pending state and refuses click, Enter and direct submit without automatic retry', async () => {
  const login = vi.fn();
  const user = userEvent.setup();
  const view = render(<BundledLoginPage onLogin={login} />);
  await user.type(screen.getByLabelText(/^Login ID/u), 'operator');
  await user.type(screen.getByLabelText(/^Password/u), 'test-input');
  view.rerender(<BundledLoginPage onLogin={login} pending />);
  const button = screen.getByRole('button', { name: 'Sign in' });
  const form = button.closest('form');
  expect(button).toBeDisabled();
  expect(form).toHaveAttribute('aria-busy', 'true');
  expect(button.querySelector('.MuiCircularProgress-root')).not.toBeNull();
  fireEvent.click(button);
  await user.type(screen.getByLabelText(/^Password/u), '{Enter}');
  fireEvent.submit(form!);
  expect(login).not.toHaveBeenCalled();
  view.rerender(<BundledLoginPage onLogin={login} />);
  expect(form).toHaveAttribute('aria-busy', 'false');
  expect(login).not.toHaveBeenCalled();
  await user.click(button);
  expect(login).toHaveBeenCalledExactlyOnceWith('operator', 'test-input');
});

it('keeps the admitted invitation entry available in the bundled sign-in fallback', () => {
  const login = vi.fn();
  const view = render(
    <MemoryRouter>
      <BundledLoginPage
        onLogin={login}
        registrationEntry={{ label: 'Finish your invitation' }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByText('Sign in with your employee account to continue.'),
  ).toBeVisible();
  expect(screen.getByRole('link', { name: 'Finish your invitation' })).toHaveAttribute(
    'href',
    '/enterprise-access/register',
  );
  expect(login).not.toHaveBeenCalled();
  view.rerender(
    <MemoryRouter>
      <BundledLoginPage
        onLogin={login}
        pending
        registrationEntry={{ label: 'Finish your invitation' }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.queryByRole('link', { name: 'Finish your invitation' }),
  ).not.toBeInTheDocument();
});
