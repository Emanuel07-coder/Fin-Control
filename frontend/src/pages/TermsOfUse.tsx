import React from 'react';
import { FileText } from 'lucide-react';
import { Alert } from '../components/ui/alert';

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-lg font-display font-bold text-paper-dark mt-8 mb-2">{children}</h2>
);

export const TermsOfUse: React.FC = () => {
  return (
    <div className="min-h-screen bg-rich-black p-4 sm:p-6 md:p-8 max-w-3xl mx-auto">
      <div className="card-premium rounded-xl border border-charcoal-lighter p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-gold-accent/10 flex items-center justify-center">
            <FileText className="w-5 h-5 text-gold-accent" />
          </div>
          <h1 className="text-2xl font-display font-bold text-paper-dark">
            Termos de Uso
          </h1>
        </div>

        <Alert variant="info" title="Última atualização">
          11 de dezembro de 2026
        </Alert>

        <div className="space-y-6 text-paper-dark/70 text-sm leading-relaxed">
          <p>
            Estes Termos regem o uso do FinControl, uma ferramenta de controle
            financeiro pessoal mantida por Emanuel Campos dos Santos. Ao criar
            uma conta, você concorda com estes Termos e com a Política de
            Privacidade.
          </p>

          <H2>1. Conta e segurança</H2>
          <p>
            Você é responsável por manter suas credenciais em sigilo e por tudo
            que acontecer na sua conta. Use uma senha forte e um e-mail que
            você controla, porque é por ele que a recuperação de acesso
            funciona. Para lançar dados, é preciso confirmar o e-mail.
          </p>
          <p>
            A autenticação em dois fatores é opcional. Atenção: ela não tem
            códigos de recuperação. Se você perder o aplicativo autenticador,
            não será possível recuperar nem desativar o recurso pelo site, nem
            redefinindo a senha; nesse caso, escreva para{' '}
            <strong>privacy@fin-control.me</strong> a partir do e-mail da
            conta para pedir a desativação manual ao administrador.
          </p>

          <H2>2. Uso permitido</H2>
          <p>
            O FinControl é para o seu controle financeiro pessoal. Não use o
            serviço para fins ilegais ou fraudulentos, não tente acessar dados
            de outras pessoas, não sobrecarregue nem tente burlar os limites e
            proteções do sistema. Contas que abusarem do serviço podem ser
            suspensas ou encerradas.
          </p>

          <H2>3. Seus dados</H2>
          <p>
            Os dados que você lança são seus. Você pode exportá-los e excluir
            sua conta a qualquer momento em Configurações. O tratamento de
            dados pessoais segue a Política de Privacidade e a LGPD.
          </p>

          <H2>4. Disponibilidade</H2>
          <p>
            O FinControl é um projeto independente, mantido por uma pessoa, e
            é oferecido &ldquo;no estado em que se encontra&rdquo;, sem
            garantia de disponibilidade contínua. Pode haver interrupções para
            manutenção, atualizações ou falhas de provedores. Faça exportações
            periódicas dos seus dados se eles forem críticos para você.
          </p>

          <H2>5. Suporte</H2>
          <p>
            Dúvidas e problemas podem ser enviados para{' '}
            <strong>privacy@fin-control.me</strong>. Como o serviço é mantido
            por uma pessoa que também trabalha e estuda, a resposta pode levar
            alguns dias úteis. Nunca envie sua senha ou códigos de
            autenticação por e-mail; ninguém do FinControl vai pedi-los.
          </p>

          <H2>6. Limitação de responsabilidade</H2>
          <p>
            O FinControl organiza informações que você mesmo lança e não é
            consultoria financeira, contábil ou de investimento. Confira os
            valores antes de tomar decisões com base neles. Não nos
            responsabilizamos por prejuízos decorrentes de dados lançados
            incorretamente ou do uso inadequado do serviço.
          </p>

          <H2>7. Mudanças nestes Termos</H2>
          <p>
            Podemos atualizar estes Termos. Mudanças relevantes serão avisadas
            no próprio site, e a data de atualização no topo desta página
            sempre indica a versão vigente. Continuar usando o FinControl após
            a mudança significa aceitar a nova versão; se não concordar, você
            pode exportar seus dados e excluir a conta.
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

export default TermsOfUse;
