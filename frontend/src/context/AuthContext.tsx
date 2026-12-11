import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';
import api, { setTokens, setCsrfToken, refreshSession } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { useThemeStore } from '../store/themeStore';
import { getApiErrorMessage, isMfaRequiredError } from '../lib/apiError';

interface User {
  id: string;
  name: string;
  email: string;
  currency: string;
  mfaEnabled?: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  deleteAccount: (password: string) => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const setCurrency = useThemeStore((state) => state.setCurrency);

  const isAuthenticated = !!user;

  useEffect(() => {
    const initAuth = async () => {
      try {
        // Restaura a sessão após recarregar a página usando o cookie
        // HttpOnly de refresh; se não houver sessão, apenas segue deslogado.
        await refreshSession();
        const response = await api.get('/auth/profile');
        setUser(response.data.data);
        setCurrency(response.data.data.currency as 'BRL' | 'USD' | 'EUR');
      } catch (err) {
        if (err instanceof AxiosError && err.response?.status === 401) {
          setTokens(null);
          setUser(null);
        }
      } finally {
        setIsLoading(false);
      }
    };
    initAuth();
  }, [setCurrency]);

  const login = async (email: string, password: string, totpCode?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.post('/auth/login', {
        email,
        password,
        ...(totpCode ? { totpCode } : {}),
      });
      
      const responseData = response.data as { data?: { tokens?: { accessToken?: string }; accessToken?: string; csrfToken?: string; user?: User }; csrfToken?: string };
      const data = responseData?.data;

      const tokens = data?.tokens;
      const accessToken = tokens?.accessToken || data?.accessToken;
      const csrfToken = data?.csrfToken || responseData?.csrfToken;
      const user = data?.user;

      if (!accessToken || !user) {
        throw new Error("Erro ao extrair tokens de autenticação do servidor.");
      }

      setTokens(accessToken);
      setCsrfToken(csrfToken || null);
      setUser(user);
      setCurrency(user.currency as 'BRL' | 'USD' | 'EUR');

      navigate('/dashboard');
    } catch (err) {
      const message = isMfaRequiredError(err)
        ? 'Informe o código do aplicativo autenticador para concluir o login.'
        : getApiErrorMessage(err, err instanceof Error ? err.message : 'Erro ao fazer login');
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (name: string, email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.post('/auth/register', { name, email, password, acceptedTerms: true });
      
      const responseData = response.data as { data?: { tokens?: { accessToken?: string }; accessToken?: string; csrfToken?: string; user?: User }; csrfToken?: string };
      const data = responseData?.data;

      const tokens = data?.tokens;
      const accessToken = tokens?.accessToken || data?.accessToken;
      const csrfToken = data?.csrfToken || responseData?.csrfToken;
      const user = data?.user;
      if (!accessToken || !user) throw new Error('Erro ao extrair tokens de autenticação do servidor.');

      setTokens(accessToken);
      setCsrfToken(csrfToken || null);
      setUser(user);
      setCurrency(user.currency as 'BRL' | 'USD' | 'EUR');
      navigate('/dashboard');
    } catch (err) {
      const message = err instanceof AxiosError
        ? (err.response?.data?.error || err.response?.data?.details?.[0]?.message || 'Erro ao registrar usuário')
        : (err instanceof Error ? err.message : 'Erro ao registrar usuário');
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { withCredentials: true });
    } catch {
      // Silenciando erro de logout
    } finally {
      setTokens(null);
      setCsrfToken(null);
      setUser(null);
      setError(null);
      navigate('/login');
    }
  }, [navigate]);

  const deleteAccount = useCallback(async (password: string) => {
    // Erros são propagados: a interface só mostra sucesso se a conta
    // tiver sido realmente excluída no servidor.
    // Reautenticação: o backend exige a senha atual no corpo.
    await api.delete('/auth/me', { data: { password } });
    setTokens(null);
    setCsrfToken(null);
    setUser(null);
    setError(null);
    navigate('/login');
  }, [navigate]);

  const updateUser = useCallback((updated: User) => {
    setUser(updated);
    setCurrency(updated.currency as 'BRL' | 'USD' | 'EUR');
  }, [setCurrency]);

  const value = { user, isAuthenticated, isLoading, error, login, register, logout, deleteAccount, updateUser };

  if (isLoading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-rich-black">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-gold-accent" />
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return context;
};
