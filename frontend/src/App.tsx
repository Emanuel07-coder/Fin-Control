import React, { useState, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useThemeStore } from './store/themeStore';
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Categories = lazy(() => import('./pages/Categories'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Accounts = lazy(() => import('./pages/Accounts'));
const ImportStatement = lazy(() => import('./pages/ImportStatement'));
const Settings = lazy(() => import('./pages/Settings'));
const TermsOfUse = lazy(() => import('./pages/TermsOfUse'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const Help = lazy(() => import('./pages/Help'));
import CookieBanner from './components/CookieBanner';
import api from './services/api';
import { Loader2, LayoutDashboard, Receipt, Tag, Wallet, Menu, X, LogOut, Mail, Settings as SettingsIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// ============================================
// Protected Route Component
// ============================================
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-rich-black">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
        >
          <Loader2 className="h-8 w-8 text-gold-accent" />
        </motion.div>
      </div>
    );
  }

  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
};

// ============================================
// Layout with Sidebar & Mobile Navigation
// ============================================
const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { currency } = useThemeStore();
  const location = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [sendingVerification, setSendingVerification] = useState(false);

  const resendVerification = async () => {
    setSendingVerification(true);
    try {
      await api.post('/auth/resend-verification', {});
      setVerificationSent(true);
    } catch {
      // Mantém o banner; o usuário pode tentar de novo.
    } finally {
      setSendingVerification(false);
    }
  };

  const navItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { path: '/transactions', icon: Receipt, label: 'Transações' },
    { path: '/categories', icon: Tag, label: 'Categorias' },
    { path: '/budgets', icon: Wallet, label: 'Orçamentos' },
    { path: '/accounts', icon: Wallet, label: 'Contas' },
    { path: '/import', icon: Receipt, label: 'Importar Extrato' },
    { path: '/settings', icon: SettingsIcon, label: 'Configurações' },
  ];

  const userCurrency = user?.currency || currency || 'BRL';

  return (
    <div className="flex flex-col md:flex-row h-dvh w-full overflow-hidden bg-rich-black">
      {/* Top Bar Mobile (com botão Hambúrguer) */}
      <header className="md:hidden flex w-full shrink-0 items-center justify-between p-4 bg-near-black border-b border-charcoal-lighter z-40">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-gold-accent to-gold-dark flex items-center justify-center font-bold text-rich-black text-sm">
            F
          </div>
          <span className="font-display font-bold text-gold-accent text-lg">FinControl</span>
        </div>
        <button
          onClick={() => setIsMobileOpen(!isMobileOpen)}
          className="p-2 rounded-lg bg-charcoal-light/40 border border-charcoal-lighter text-paper-dark hover:text-gold-accent transition-colors"
          aria-label="Abrir Menu"
        >
          {isMobileOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
        </button>
      </header>

      {/* Overlay Escuro para Mobile quando a Sidebar abre */}
      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileOpen(false)}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar (Desktop fixa + Mobile Slide-over) */}
      <aside
        className={`fixed md:static top-0 left-0 h-full w-64 max-w-[85vw] flex-none border-r border-charcoal-lighter bg-near-black p-5 z-50 flex flex-col justify-between shrink-0 transition-transform duration-300 ease-in-out ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        <div>
          {/* Logo */}
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-gold-accent to-gold-dark flex items-center justify-center font-bold text-rich-black">
                F
              </div>
              <h1 className="text-2xl font-display font-bold text-gold-accent">FinControl</h1>
            </div>
            {/* Fechar no mobile */}
            <button
              onClick={() => setIsMobileOpen(false)}
              className="md:hidden p-1 text-paper-dark/60 hover:text-paper-dark"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Menu Items */}
          <nav className="space-y-1.5" aria-label="Menu principal">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path || (item.path === '/dashboard' && location.pathname === '/');
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${isActive ? 'bg-gold-accent/15 text-gold-accent border border-gold-accent/30' : 'text-paper-dark/60 hover:text-paper-dark hover:bg-charcoal-light/60'}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <item.icon className="w-5 h-5" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Profile & Logout */}
        <div className="pt-4 border-t border-charcoal-lighter space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-charcoal-light/50 border border-charcoal-lighter">
            <div className="w-9 h-9 rounded-full bg-gold-accent/20 flex items-center justify-center shrink-0">
              <span className="text-gold-accent text-sm font-bold">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-paper-dark text-sm font-medium truncate">{user?.name || 'Usuário'}</p>
              <p className="text-paper-dark/50 text-xs truncate">Moeda: {userCurrency}</p>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-paper-dark/60 hover:text-red-400 hover:bg-red-950/20 transition-colors"
            aria-label="Sair da conta"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto flex flex-col">
        {/* Wrapper do conteúdo (Outlet + Footer) */}
        <div className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-6 lg:p-8">
          {user && !user.emailVerifiedAt && (
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-lg border border-gold-accent/30 bg-gold-accent/10 text-sm text-paper-dark">
              <span className="flex items-center gap-2 flex-1">
                <Mail className="w-4 h-4 text-gold-accent shrink-0" aria-hidden="true" />
                {verificationSent
                  ? 'E-mail de verificação reenviado. Confira sua caixa de entrada.'
                  : 'Seu e-mail ainda não foi verificado.'}
              </span>
              {!verificationSent && (
                <button
                  onClick={resendVerification}
                  disabled={sendingVerification}
                  className="shrink-0 text-gold-accent hover:text-gold-light font-medium disabled:opacity-60"
                >
                  {sendingVerification ? 'Enviando...' : 'Reenviar e-mail de verificação'}
                </button>
              )}
            </div>
          )}
          {children}
        </div>

        {/* Footer */}
        <footer className="mt-auto p-4 text-center text-xs text-paper-dark/50 border-t border-charcoal-lighter">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-sm">
            <Link to="/terms" className="text-gold-accent hover:text-gold-light hover:underline transition-colors">
              Termos de Uso
            </Link>
            <span className="text-paper-dark/40">|</span>
            <Link to="/privacy" className="text-gold-accent hover:text-gold-light hover:underline transition-colors">
              Política de Privacidade
            </Link>
            <span className="text-paper-dark/40">|</span>
            <Link to="/ajuda" className="text-gold-accent hover:text-gold-light hover:underline transition-colors">
              Ajuda
            </Link>
            <span className="text-paper-dark/40">|</span>
            <a href="https://github.com/Emanuel07-coder/Fin-Control/issues" target="_blank" rel="noreferrer" className="text-gold-accent hover:text-gold-light hover:underline transition-colors">
              Fale Conosco
            </a>
          </div>
          <p className="mt-1 text-xs text-paper-dark/40">© 2026 FinControl. Todos os direitos reservados.</p>
        </footer>
      </main>
    </div>
  );
};

// ============================================
// App Content Routes
// ============================================
const AppContent: React.FC = () => {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-rich-black"><Loader2 className="h-8 w-8 text-gold-accent animate-spin" /></div>}>
    <Routes>
      <Route path="/" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/terms" element={<TermsOfUse />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/ajuda" element={<Help />} />
      <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
      <Route path="/transactions" element={<ProtectedRoute><Layout><Transactions /></Layout></ProtectedRoute>} />
      <Route path="/categories" element={<ProtectedRoute><Layout><Categories /></Layout></ProtectedRoute>} />
      <Route path="/budgets" element={<ProtectedRoute><Layout><Budgets /></Layout></ProtectedRoute>} />
      <Route path="/accounts" element={<ProtectedRoute><Layout><Accounts /></Layout></ProtectedRoute>} />
      <Route path="/import" element={<ProtectedRoute><Layout><ImportStatement /></Layout></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Layout><Settings /></Layout></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </Suspense>
  );
};

// ============================================
// Main App Component
// ============================================
const App: React.FC = () => {
  return (
    <Router>
      <AuthProvider>
        <AppContent />
        <CookieBanner />
      </AuthProvider>
    </Router>
  );
};

export default App;
