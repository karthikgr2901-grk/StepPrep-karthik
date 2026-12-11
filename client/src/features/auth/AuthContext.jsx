import { createContext, useCallback, useContext, useEffect, useReducer } from 'react';
import { authApi } from '../../api/authApi';

const AuthContext = createContext(null);

const initialState = {
  user: null,
  loading: true,
};

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_USER':
      return { user: action.payload, loading: false };
    case 'CLEAR_USER':
      return { user: null, loading: false };
    default:
      return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const syncAppearance = useCallback((user) => {
    if (!user) return;
    if (user.theme) {
      document.documentElement.setAttribute('data-theme', user.theme);
      localStorage.setItem('stepprep_theme', user.theme);
    }
    if (user.density) {
      document.documentElement.setAttribute('data-density', user.density);
      localStorage.setItem('stepprep_density', user.density);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await authApi.me();
      syncAppearance(data.user);
      dispatch({ type: 'SET_USER', payload: data.user });
      return data.user;
    } catch {
      dispatch({ type: 'CLEAR_USER' });
      return null;
    }
  }, [syncAppearance]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      syncAppearance(data.user);
      dispatch({ type: 'SET_USER', payload: data.user });
      return data.user;
    },
    [syncAppearance]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);
      syncAppearance(data.user);
      dispatch({ type: 'SET_USER', payload: data.user });
      return data.user;
    },
    [syncAppearance]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      dispatch({ type: 'CLEAR_USER' });
    }
  }, []);

  const updateProfile = useCallback(
    async (payload) => {
      const data = await authApi.updateProfile(payload);
      syncAppearance(data.user);
      dispatch({ type: 'SET_USER', payload: data.user });
      return data.user;
    },
    [syncAppearance]
  );

  const clearAuth = useCallback(() => {
    dispatch({ type: 'CLEAR_USER' });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        loading: state.loading,
        login,
        register,
        logout,
        refreshUser,
        updateProfile,
        clearAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
