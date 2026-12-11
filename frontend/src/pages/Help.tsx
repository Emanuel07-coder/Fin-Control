import React from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-lg font-display font-bold text-paper-dark mt-8 mb-2">{children}</h2>
);

export const Help: React.FC = () => {
  return (
    <div className="min-h-screen bg-rich-black p-4 sm:p-6 md:p-8 max-w-3xl mx-auto">
      <div className="card-premium rounded-xl border border-charcoal-lighter p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-gold-accent/10 flex items-center justify-center">
            <LifeBuoy className="w-5 h-5 text-gold-accent" />
          </div>
          <h1 className="text-2xl font-display font-bold text-paper-dark">Ajuda</h1>
        </div>

        <div className="space-y-6 text-paper-dark/70 text-sm leading-relaxed">
          <H2>Como começo?</H2>
          <p>
            Crie a conta, confirme o e-mail pelo link que chega na sua caixa e
            lance a primeira transação. Sem e-mail confirmado você consegue
            entrar e olhar, mas não consegue salvar lançamentos.
          </p>

          <H2>Como importo o extrato do banco?</H2>
          <p>
            Em Importar Extrato, envie o arquivo OFX ou CSV do seu banco,
            confira a prévia e confirme. Lançamentos repetidos são detectados
            e não entram duas vezes.
          </p>

          <H2>O site demorou para abrir. Perdi meus dados?</H2>
          <p>
            Não. No plano atual o servidor &ldquo;dorme&rdquo; quando fica sem
            uso e o primeiro acesso pode levar alguns segundos. Os dados
            continuam salvos.
          </p>

          <H2>Esqueci minha senha.</H2>
          <p>
            Use &ldquo;Esqueci minha senha&rdquo; na tela de login. O link de
            redefinição vale por 1 hora.
          </p>

          <H2>Perdi o aplicativo de autenticação de dois fatores.</H2>
          <p>
            Não há recuperação automática e redefinir a senha não desativa o
            2FA. Escreva para <strong>suporte@fin-control.me</strong> a partir
            do e-mail cadastrado na conta, sem enviar senha nem códigos, que o
            administrador desativa manualmente após confirmar a identidade.
          </p>

          <H2>Como excluo minha conta e meus dados?</H2>
          <p>
            Em Configurações, na exclusão de conta, confirmando com sua senha.
            A exclusão remove a conta e os lançamentos associados.
          </p>

          <H2>Quem vê meus dados?</H2>
          <p>
            Só você. Cada conta enxerga apenas os próprios lançamentos, e o
            banco reforça esse isolamento. Os serviços usados para operar o
            site estão listados na{' '}
            <Link to="/privacy" className="text-gold-accent hover:text-gold-light">
              Política de Privacidade
            </Link>
            .
          </p>

          <H2>Achei um erro. Para onde mando?</H2>
          <p>
            Para <strong>suporte@fin-control.me</strong>, com um print e o que
            você estava tentando fazer. Para assuntos de privacidade e dos
            seus dados, o canal é <strong>privacy@fin-control.me</strong>.
            Nunca envie sua senha. O FinControl é mantido por uma pessoa,
            então a resposta pode levar alguns dias úteis.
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

export default Help;
