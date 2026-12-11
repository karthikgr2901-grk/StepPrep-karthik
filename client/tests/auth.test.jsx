import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../src/components';
import { AuthProvider } from '../src/features/auth/AuthContext';
import { ProtectedRoute } from '../src/features/auth/ProtectedRoute';
import LoginPage from '../src/pages/LoginPage';
import { authApi } from '../src/api/authApi';

vi.mock('../src/api/authApi', () => ({
  authApi: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateProfile: vi.fn(),
  },
}));

describe('Auth UI and ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows inline validation errors on invalid login submission', async () => {
    authApi.me.mockRejectedValue(new Error('Unauthorized'));
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const submitBtn = await screen.findByRole('button', { name: 'Log in' });
    await user.click(submitBtn);

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('redirects unauthenticated users from protected routes to /login', async () => {
    authApi.me.mockRejectedValue(new Error('Unauthorized'));

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route element={<ProtectedRoute />}>
                <Route path="/app" element={<div>Private Dashboard</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Screen')).toBeInTheDocument();
    });
  });
});
