import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Modal } from '../components/ui/modal';
import { Alert } from '../components/ui/alert';
import api from '../services/api';
import { useThemeStore, ThemePreference } from '../store/themeStore';
import { getApiErrorMessage, getBlobApiErrorMessage } from '../lib/apiError';
import { MfaQrCode } from '../components/MfaQrCode';
import { LogOut, Trash2, User, ShieldAlert, ArrowLeft, Download, ShieldCheck, KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';

interface MfaSetup {
  secret: string;
  otpauthUri: string;
}

const formatSecret = (secret: string): string =>
  secret.replace(/(.{4})/g, '$1 ').trim();

export const Settings: React.FC = () => {
  const { user, logout, deleteAccount, updateUser } = useAuth();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('BRL');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // MFA (TOTP)
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaSetupPassword, setMfaSetupPassword] = useState('');
  const [mfaConfirmCode, setMfaConfirmCode] = useState('');
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaFeedback, setMfaFeedback] = useState<string | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const mfaEnabled = user?.mfaEnabled === true;

  useEffect(() => {
    if (user) { setName(user.name); setCurrency(user.currency); }
  }, [user]);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(deletePassword);
    } catch (err) {
      setDeleteError(
        `${getApiErrorMessage(err, 'Não foi possível excluir a conta.')} Seus dados NÃO foram apagados; tente novamente.`,
      );
      setIsDeleting(false);
    }
  };

  const handleSaveProfile = async () => {
    setFeedback(null);
    try {
      const response = await api.put('/auth/profile', { name, currency });
      updateUser(response.data.data);
      setFeedback('Perfil atualizado com sucesso.');
    } catch (err) {
      setFeedback(getApiErrorMessage(err, 'Não foi possível atualizar o perfil.'));
    }
  };

  const handleChangePassword = async () => {
    setFeedback(null);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setFeedback('Senha alterada. Todas as sessões foram encerradas; faça login novamente.');
      setTimeout(logout, 1500);
    } catch (err) {
      setFeedback(getApiErrorMessage(err, 'Não foi possível alterar a senha. Confira a senha atual.'));
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      // Reautenticação: exportação exige a senha atual (POST com corpo).
      const response = await api.post(
        '/user/me/export',
        { password: exportPassword },
        { responseType: 'blob' },
      );

      const blob = new Blob([response.data], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'fincontrol-data.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      setExportPassword('');
      setIsExportModalOpen(false);
    } catch (err) {
      setExportError(
        await getBlobApiErrorMessage(err, 'Não foi possível exportar seus dados. Tente novamente mais tarde.'),
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleMfaSetup = async () => {
    setMfaBusy(true);
    setMfaError(null);
    setMfaFeedback(null);
    try {
      const response = await api.post('/auth/mfa/setup', { password: mfaSetupPassword });
      const data = (response.data?.data ?? response.data) as Partial<MfaSetup>;
      if (!data.secret || !data.otpauthUri) {
        throw new Error('Resposta de configuração MFA inválida.');
      }
      setMfaSetup({ secret: data.secret, otpauthUri: data.otpauthUri });
    } catch (err) {
      setMfaError(getApiErrorMessage(err, 'Não foi possível iniciar a ativação do MFA.'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleMfaConfirm = async () => {
    setMfaBusy(true);
    setMfaError(null);
    try {
      await api.post('/auth/mfa/confirm', { code: mfaConfirmCode.trim() });
      if (user) updateUser({ ...user, mfaEnabled: true });
      setMfaSetup(null);
      setMfaConfirmCode('');
      setMfaFeedback('Autenticação em dois fatores ativada. No próximo login será pedido o código do aplicativo autenticador.');
    } catch (err) {
      setMfaError(getApiErrorMessage(err, 'Código inválido. Confira o aplicativo autenticador e tente novamente.'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleMfaDisable = async () => {
    setMfaBusy(true);
    setMfaError(null);
    setMfaFeedback(null);
    try {
      await api.post('/auth/mfa/disable', {
        password: mfaDisablePassword,
        code: mfaDisableCode.trim(),
      });
      if (user) updateUser({ ...user, mfaEnabled: false });
      setMfaDisablePassword('');
      setMfaDisableCode('');
      setMfaFeedback('Autenticação em dois fatores desativada.');
    } catch (err) {
      setMfaError(getApiErrorMessage(err, 'Não foi possível desativar o MFA. Confira a senha e o código.'));
    } finally {
      setMfaBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-rich-black p-4 sm:p-6 md:p-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-paper-dark mb-2">
            Configurações da Conta
          </h1>
          <p className="text-paper-dark/60 text-sm">
            Gerencie suas preferências e dados de conta no FinControl.
          </p>
        </div>

        <div className="card-premium rounded-xl border border-charcoal-lighter p-6 mb-8">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 rounded-lg bg-gold-accent/10 flex items-center justify-center">
              <User className="w-5 h-5 text-gold-accent" />
            </div>
            <div>
              <h2 className="text-xl font-display font-bold text-paper-dark">
                {user?.name || 'Usuário'}
              </h2>
              <p className="text-sm text-paper-dark/60">{user?.email}</p>
            </div>
          </div>

          {feedback && <Alert variant="info" title="Configurações">{feedback}</Alert>}
          <div className="space-y-4 mb-8">
            <div>
              <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-name">Nome</label>
              <Input id="settings-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-currency">Moeda</label>
              <select id="settings-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full p-3 rounded-lg bg-charcoal-light border border-charcoal-lighter text-paper-dark">
                <option value="BRL">Real (BRL)</option>
                <option value="USD">Dólar (USD)</option>
                <option value="EUR">Euro (EUR)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-theme">Tema</label>
              <select id="settings-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemePreference)} className="w-full p-3 rounded-lg bg-charcoal-light border border-charcoal-lighter text-paper-dark">
                <option value="dark">Escuro</option>
                <option value="light">Claro</option>
                <option value="system">Sistema</option>
              </select>
              <p className="text-xs text-paper-dark/50 mt-1">A mudança é imediata e fica salva neste navegador.</p>
            </div>
            <Button onClick={handleSaveProfile}>Salvar perfil</Button>
            <div className="pt-4 border-t border-charcoal-lighter space-y-4">
              <div>
                <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-current-password">Senha atual</label>
                <Input id="settings-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-new-password">Nova senha</label>
                <Input id="settings-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <Button variant="secondary" onClick={handleChangePassword} disabled={newPassword.length < 8}>Alterar senha</Button>
            </div>
          </div>

          {/* MFA (TOTP) */}
          <div className="pt-4 border-t border-charcoal-lighter space-y-4 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-charcoal-lighter flex items-center justify-center">
                <KeyRound className="w-4 h-4 text-gold-accent" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-paper-dark font-medium">Autenticação em dois fatores (MFA)</h3>
                <p className="text-xs text-paper-dark/50">
                  {mfaEnabled
                    ? 'Ativa: o login pede o código do aplicativo autenticador.'
                    : 'Proteja o login com um código temporário de aplicativo autenticador (TOTP).'}
                </p>
              </div>
            </div>

            <Alert variant="danger" title="Sem recuperação automática">
              Não há códigos de recuperação. Se você perder o acesso ao aplicativo
              autenticador, não será possível recuperar nem desativar o MFA pelo site,
              nem redefinindo a senha. Nesse caso, entre em contato com o administrador
              do Fin-Control para solicitar a desativação manual.
            </Alert>

            {mfaFeedback && <Alert variant="success" title="MFA">{mfaFeedback}</Alert>}
            {mfaError && <Alert variant="danger" title="Erro">{mfaError}</Alert>}

            {!mfaEnabled && !mfaSetup && (
              <div className="space-y-3 max-w-sm">
                <div>
                  <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-mfa-setup-password">
                    Senha atual (para gerar a chave)
                  </label>
                  <Input
                    id="settings-mfa-setup-password"
                    type="password"
                    autoComplete="current-password"
                    value={mfaSetupPassword}
                    onChange={(e) => setMfaSetupPassword(e.target.value)}
                  />
                </div>
                <Button variant="secondary" onClick={handleMfaSetup} disabled={mfaBusy || !mfaSetupPassword}>
                  {mfaBusy ? 'Gerando segredo...' : 'Ativar MFA'}
                </Button>
              </div>
            )}

            {!mfaEnabled && mfaSetup && (
              <div className="space-y-4">
                <p className="text-sm text-paper-dark/70">
                  Escaneie o QR code com seu aplicativo autenticador (Google Authenticator,
                  Authy etc.). Se preferir, adicione a chave manualmente ou abra o link
                  de configuração neste aparelho:
                </p>
                <div className="flex justify-center sm:justify-start">
                  <MfaQrCode value={mfaSetup.otpauthUri} />
                </div>
                <div>
                  <span className="block text-sm text-paper-dark/60 mb-2" id="settings-mfa-secret-label">
                    Chave secreta
                  </span>
                  <code
                    aria-labelledby="settings-mfa-secret-label"
                    className="block break-all rounded-lg border border-charcoal-lighter bg-near-black/50 p-3 font-mono text-sm tracking-wider text-paper-dark select-all"
                  >
                    {formatSecret(mfaSetup.secret)}
                  </code>
                </div>
                <p className="text-sm">
                  <a href={mfaSetup.otpauthUri} className="text-gold-accent hover:text-gold-light underline break-all">
                    Abrir no aplicativo autenticador
                  </a>
                </p>
                <div>
                  <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-mfa-confirm-code">
                    Código de 6 dígitos do aplicativo
                  </label>
                  <Input
                    id="settings-mfa-confirm-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    maxLength={6}
                    value={mfaConfirmCode}
                    onChange={(e) => setMfaConfirmCode(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={handleMfaConfirm} disabled={mfaBusy || mfaConfirmCode.length !== 6}>
                    {mfaBusy ? 'Confirmando...' : 'Confirmar e ativar'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => { setMfaSetup(null); setMfaConfirmCode(''); }}
                    disabled={mfaBusy}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {mfaEnabled && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-mfa-disable-password">
                    Senha atual
                  </label>
                  <Input
                    id="settings-mfa-disable-password"
                    type="password"
                    autoComplete="current-password"
                    value={mfaDisablePassword}
                    onChange={(e) => setMfaDisablePassword(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-mfa-disable-code">
                    Código do aplicativo autenticador
                  </label>
                  <Input
                    id="settings-mfa-disable-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    maxLength={6}
                    value={mfaDisableCode}
                    onChange={(e) => setMfaDisableCode(e.target.value.replace(/\D/g, ''))}
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={handleMfaDisable}
                  disabled={mfaBusy || !mfaDisablePassword || mfaDisableCode.length !== 6}
                  className="text-red-400 hover:bg-red-900/20 border-red-500/30"
                >
                  {mfaBusy ? 'Desativando...' : 'Desativar MFA'}
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-lg border border-charcoal-lighter bg-near-black/30">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-charcoal-lighter flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-gold-accent" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-paper-dark font-medium">Exportar Meus Dados</p>
                  <p className="text-xs text-paper-dark/50">
                    Baixe todos os seus dados em formato JSON (LGPD - Portabilidade)
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setExportError(null); setIsExportModalOpen(true); }}
                className="gap-2 border-charcoal-lighter text-gold-accent hover:bg-gold-accent/10"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Exportar</span>
              </Button>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border border-charcoal-lighter bg-near-black/30">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-charcoal-lighter flex items-center justify-center">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                </div>
                <div>
                  <p className="text-paper-dark font-medium">Excluir minha conta</p>
                  <p className="text-xs text-paper-dark/50">
                    Apague permanentemente todos os seus dados
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => { setDeleteError(null); setIsDeleteModalOpen(true); }}
                className="text-red-400 hover:bg-red-900/20 border-red-500/30"
              >
                <Trash2 className="w-4 h-4" />
                <span>Excluir Conta</span>
              </Button>
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg border border-charcoal-lighter bg-near-black/30">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-charcoal-lighter flex items-center justify-center">
                  <LogOut className="w-4 h-4 text-paper-dark/60" />
                </div>
                <div>
                  <p className="text-paper-dark font-medium">Sair da conta</p>
                  <p className="text-xs text-paper-dark/50">
                    Encerrar a sessão atual
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={logout}
                className="gap-2 border-charcoal-lighter"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair</span>
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-8">
          <Link to="/dashboard" className="text-gold-accent hover:text-gold-light flex items-center gap-2 text-sm font-medium">
            <ArrowLeft className="w-3 h-3" />
            <span>Voltar ao Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Modal de exportação com reautenticação */}
      <Modal
        isOpen={isExportModalOpen}
        onClose={() => { setIsExportModalOpen(false); setExportPassword(''); }}
        title="Exportar meus dados"
      >
        {exportError && (
          <div className="mb-4">
            <Alert variant="danger" title="Erro">{exportError}</Alert>
          </div>
        )}
        <p className="text-paper-dark/70 text-sm mb-4">
          Por segurança, confirme sua senha atual para baixar a exportação dos seus dados.
        </p>
        <div className="mb-6">
          <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-export-password">
            Senha atual
          </label>
          <Input
            id="settings-export-password"
            type="password"
            autoComplete="current-password"
            value={exportPassword}
            onChange={(e) => setExportPassword(e.target.value)}
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            variant="secondary"
            onClick={() => { setIsExportModalOpen(false); setExportPassword(''); }}
            disabled={isExporting}
            className="flex-1"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleExportData}
            disabled={isExporting || !exportPassword}
            className="flex-1"
          >
            {isExporting ? 'Exportando...' : 'Confirmar e exportar'}
          </Button>
        </div>
      </Modal>

      {/* Modal de Confirmação de Exclusão */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => { setIsDeleteModalOpen(false); setDeletePassword(''); }}
        title="Excluir Minha Conta"
      >
        {deleteError && (
          <div className="mb-4">
            <Alert variant="danger" title="Erro">{deleteError}</Alert>
          </div>
        )}
        <Alert variant="danger" title="Atenção: Ação Irreversível">
          Ao excluir sua conta, todos os seus dados serão permanentemente apagados, incluindo:
        </Alert>
        <ul className="my-6 space-y-2 text-sm text-paper-dark/70 list-disc list-inside">
          <li>Todas as suas transações financeiras</li>
          <li>Todas as suas categorias personalizadas</li>
          <li>Todos os seus orçamentos definidos</li>
          <li>Seu perfil e preferências de conta</li>
        </ul>
        <p className="text-paper-dark/50 text-sm mb-4">
          Esta ação não pode ser desfeita. Após a exclusão, você precisará criar uma nova conta para usar o FinControl novamente.
        </p>
        <div className="mb-6">
          <label className="block text-sm text-paper-dark/60 mb-2" htmlFor="settings-delete-password">
            Confirme sua senha atual para excluir a conta
          </label>
          <Input
            id="settings-delete-password"
            type="password"
            autoComplete="current-password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            variant="secondary"
            onClick={() => { setIsDeleteModalOpen(false); setDeletePassword(''); }}
            disabled={isDeleting}
            className="flex-1"
          >
            Cancelar
          </Button>
          <Button
            variant="secondary"
            onClick={handleDeleteAccount}
            disabled={isDeleting || !deletePassword}
            className="flex-1 bg-red-900 hover:bg-red-800 border-red-500/50 text-red-400"
          >
            {isDeleting ? (
              <span className="animate-pulse">Excluindo...</span>
            ) : (
              <>
                <Trash2 className="w-4 h-4 mr-2" />
                <span>Excluir Minha Conta</span>
              </>
            )}
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default Settings;
