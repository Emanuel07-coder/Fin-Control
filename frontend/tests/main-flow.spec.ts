import { test, expect } from '@playwright/test';

test.describe('FinControl - Fluxo Crítico de Autenticação e Conta', () => {

  test('usuário pode se cadastrar, fazer login, acessar configurações e excluir conta', async ({ page }) => {
    // Gerar email único para evitar conflitos de execução
    const timestamp = Date.now();
    const email = `e2e-user-${timestamp}@example.com`;
    const password = 'Teste@123456';
    const name = 'Usuário E2E Teste';

    // 1) Acessar página de registro
    await test.step('Acessar página de registro', async () => {
      await page.goto('/register');
      await expect(page).toHaveURL('/register');
      await expect(page.getByRole('heading', { name: 'Junte-se a nós' })).toBeVisible();
      // O banner de cookies é fixo no rodapé e pode interceptar cliques
      // nos botões mais abaixo da página; dispensar antes do fluxo.
      const essentialOnly = page.getByRole('button', { name: 'Só essenciais' });
      if (await essentialOnly.isVisible().catch(() => false)) {
        await essentialOnly.click();
      }
    });

    // 2) Preencher formulário de registro (incluindo checkbox LGPD)
    await test.step('Preencher formulário de registro com checkbox LGPD', async () => {
      await page.fill('input[name="name"]', name);
      await page.fill('input[name="email"]', email);
      await page.fill('input[name="password"]', password);
      await page.check('input[name="terms"]');
      await page.click('button[type="submit"]:has-text("Criar conta")');
    });

    // 3) Validar redirecionamento para o dashboard após registro
    // (a página tem mais de um <h1> — sidebar + conteúdo — então o
    // seletor precisa ser pelo nome acessível, não só pela tag)
    await test.step('Validar redirecionamento para dashboard após registro', async () => {
      await expect(page).toHaveURL('/dashboard');
      await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
    });

    // 4) Acessar página de configurações
    await test.step('Acessar página de configurações', async () => {
      await page.getByRole('link', { name: 'Configurações' }).click();
      await expect(page).toHaveURL('/settings');
      await expect(page.getByRole('heading', { name: 'Configurações da Conta' })).toBeVisible();
    });

    // 5) Clicar em "Excluir Conta" para abrir modal
    await test.step('Abrir modal de exclusão de conta', async () => {
      await page.getByRole('button', { name: 'Excluir Conta', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Excluir Minha Conta' })).toBeVisible();
      await expect(page.getByText('Atenção: Ação Irreversível')).toBeVisible();
    });

    // 6) Confirmar exclusão no modal (reautenticação: exige a senha atual;
    // o botão só habilita depois de preenchê-la). A conta recém-criada
    // ainda não verificou o e-mail, mas isso não bloqueia a exclusão.
    await test.step('Confirmar exclusão de conta no modal', async () => {
      const confirmButton = page.getByRole('button', { name: 'Excluir Minha Conta', exact: true });
      await expect(confirmButton).toBeDisabled();
      await page.getByLabel('Confirme sua senha atual para excluir a conta').fill(password);
      await expect(confirmButton).toBeEnabled();
      await confirmButton.click();
      await expect(page).toHaveURL('/login');
    });
  });

});
