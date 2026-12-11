import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Alert } from '../components/ui/alert';

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-lg font-display font-bold text-paper-dark mt-8 mb-2">{children}</h2>
);
const UL: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ul className="ml-6 space-y-2 text-sm text-paper-dark/70 list-disc">{children}</ul>
);

export const PrivacyPolicy: React.FC = () => {
  return (
    <div className="min-h-screen bg-rich-black p-4 sm:p-6 md:p-8 max-w-3xl mx-auto">
      <div className="card-premium rounded-xl border border-charcoal-lighter p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-gold-accent/10 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-gold-accent" />
          </div>
          <h1 className="text-2xl font-display font-bold text-paper-dark">
            Política de Privacidade
          </h1>
        </div>

        <Alert variant="info" title="Última atualização">
          11 de dezembro de 2026
        </Alert>

        <div className="space-y-6 text-paper-dark/70 text-sm leading-relaxed">
          <p>
            Esta Política explica como o FinControl, mantido por Emanuel Campos
            dos Santos (o &ldquo;controlador&rdquo;), coleta, usa, armazena e
            protege seus dados pessoais, em conformidade com a Lei Geral de
            Proteção de Dados (LGPD - Lei nº 13.709/2018).
          </p>

          <H2>1. Dados que tratamos</H2>
          <UL>
            <li>Conta: nome, e-mail e senha (guardada só como hash, nunca em texto puro).</li>
            <li>Finanças que você lança: transações, categorias, orçamentos, contas e transferências.</li>
            <li>Importações: dados dos extratos OFX/CSV que você envia e uma impressão digital para evitar duplicidade. O arquivo é lido no seu navegador; só as transações confirmadas são enviadas.</li>
            <li>Segurança: tokens de sessão, verificação e recuperação de senha (só o hash), e, se você ativar a autenticação em dois fatores, o segredo do autenticador cifrado.</li>
            <li>Registros técnicos: endereço IP, identificador de requisição e registros de acesso e de erro sem conteúdo financeiro, usados para segurança e diagnóstico.</li>
            <li>Preferências no seu navegador: tema, moeda e consentimento de cookies.</li>
          </UL>

          <H2>2. Para que usamos, e com qual base legal</H2>
          <UL>
            <li>Executar o serviço que você contratou ao criar a conta: autenticação, registro financeiro, gráficos, orçamentos, importação e exportação (execução de contrato).</li>
            <li>Proteger sua conta e o serviço: limites de tentativas, trava de login, detecção de abuso e registros de segurança (legítimo interesse e cumprimento de obrigação legal).</li>
            <li>Enviar e-mails essenciais: verificação de conta e recuperação de senha. Não enviamos marketing.</li>
            <li>Medição de uso do site somente com o seu consentimento no banner de cookies, revogável a qualquer momento.</li>
          </UL>

          <H2>3. Quem processa dados por nós</H2>
          <p>
            Não vendemos seus dados. Para o serviço funcionar, operadores
            tratam dados apenas sob nossas instruções:
          </p>
          <UL>
            <li>Supabase: banco de dados.</li>
            <li>Render: servidor da aplicação e registros técnicos.</li>
            <li>Vercel: hospedagem do site e, com consentimento, medição de uso.</li>
            <li>Resend: envio dos e-mails de verificação e recuperação.</li>
            <li>Upstash: limites anti-abuso, com chaves derivadas por hash do e-mail.</li>
            <li>Sentry: relatórios de erro higienizados, sem corpo de requisição nem dados financeiros.</li>
            <li>Namecheap: registro do domínio e encaminhamento de e-mail de contato.</li>
          </UL>
          <p>
            Alguns desses operadores processam dados fora do Brasil, como nos
            Estados Unidos. Ao usar o FinControl, você está ciente dessa
            transferência internacional necessária à operação do serviço.
          </p>

          <H2>4. Cookies e armazenamento local</H2>
          <p>
            Usamos um cookie essencial de sessão (HttpOnly) para manter você
            conectado com segurança. Preferências como tema e consentimento
            ficam no armazenamento local do navegador. Medição de uso só é
            ativada com o seu consentimento.
          </p>

          <H2>5. Retenção e exclusão</H2>
          <p>
            Seus dados ficam enquanto sua conta existir. Ao excluir a conta em
            Configurações, suas informações pessoais e financeiras são apagadas
            do banco. Registros técnicos de segurança são mantidos pelo período
            necessário à proteção do serviço e ao cumprimento de obrigações
            legais, e depois descartados. Backups, quando existirem, seguem o
            ciclo de rotação do provedor do banco.
          </p>

          <H2>6. Segurança</H2>
          <p>
            Senhas com hash forte, tokens de sessão rotacionados e guardados
            como hash, cookies HttpOnly, proteção contra CSRF, limites de
            tentativas, isolamento entre usuários aplicado também no banco de
            dados (Row Level Security) e segredo de dois fatores cifrado.
            Nenhum sistema é infalível; se algo acontecer com seus dados,
            avisaremos pelos canais disponíveis.
          </p>

          <H2>7. Seus direitos (LGPD)</H2>
          <p>Você pode, a qualquer momento:</p>
          <UL>
            <li>Acessar e corrigir seus dados.</li>
            <li>Exportar seus dados em Configurações.</li>
            <li>Excluir sua conta e os dados associados.</li>
            <li>Revogar consentimentos e pedir informações sobre o tratamento.</li>
          </UL>

          <H2>8. Contato</H2>
          <p>
            Para exercer seus direitos ou tirar dúvidas, escreva para{' '}
            <strong>privacy@fin-control.me</strong>. O FinControl é mantido por
            uma pessoa, então a resposta pode levar alguns dias úteis. Você
            também pode ajustar seus dados na seção{' '}
            <Link to="/settings" className="text-gold-accent hover:text-gold-light">
              Configurações
            </Link>
            .
          </p>

          <div className="mt-8 pt-6 border-t border-charcoal-lighter">
            <p className="text-paper-dark/50 text-xs">
              © 2026 FinControl. Todos os direitos reservados.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
