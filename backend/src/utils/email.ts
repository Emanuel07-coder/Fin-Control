/**
 * Envio de e-mail transacional via Resend (HTTPS direto, sem dependência).
 * Se RESEND_API_KEY não estiver configurada, apenas loga um aviso e
 * retorna false — cadastro e recuperação de senha nunca quebram por isso.
 */
const RESEND_API_URL = 'https://api.resend.com/emails';

export const appUrl = (): string =>
  (process.env.APP_URL || 'https://fin-control.me').replace(/\/+$/, '');

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export const sendEmail = async (to: string, subject: string, html: string, text: string): Promise<boolean> => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY não configurada; e-mail não enviado para', to);
    return false;
  }
  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'FinControl <nao-responda@fin-control.me>',
        to: [to],
        subject,
        html,
        text,
      }),
    });
    if (!response.ok) {
      console.error('[email] Resend respondeu', response.status, await response.text().catch(() => ''));
      return false;
    }
    return true;
  } catch (error) {
    console.error('[email] Falha ao enviar e-mail:', error);
    return false;
  }
};

const layout = (title: string, body: string, link: string, button: string): string => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1a1a1a">
  <h1 style="font-size:22px">${escapeHtml(title)}</h1>
  ${body}
  <p style="margin:24px 0"><a href="${link}" style="background:#c9a227;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(button)}</a></p>
  <p style="font-size:13px;color:#555">Se o botão não funcionar, copie e cole este endereço no navegador:<br>${link}</p>
  <p style="font-size:13px;color:#555">Se você não solicitou este e-mail, ignore-o.</p>
</div>`;

export const sendVerificationEmail = async (to: string, name: string, token: string): Promise<boolean> => {
  const link = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail(
    to,
    'Confirme seu e-mail no FinControl',
    layout(
      'Confirme seu e-mail',
      `<p>Olá, ${escapeHtml(name)}! Confirme seu endereço de e-mail para concluir o cadastro no FinControl. O link vale por 24 horas.</p>`,
      link,
      'Confirmar e-mail'
    ),
    `Olá, ${name}! Confirme seu e-mail no FinControl (link válido por 24 horas): ${link}`
  );
};

export const sendPasswordResetEmail = async (to: string, name: string, token: string): Promise<boolean> => {
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail(
    to,
    'Redefina sua senha do FinControl',
    layout(
      'Redefinir senha',
      `<p>Olá, ${escapeHtml(name)}! Recebemos um pedido para redefinir sua senha do FinControl. O link vale por 1 hora e só pode ser usado uma vez.</p>`,
      link,
      'Redefinir senha'
    ),
    `Olá, ${name}! Redefina sua senha do FinControl (link válido por 1 hora, uso único): ${link}`
  );
};
