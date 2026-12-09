# Plano de Teste Manual — Fin-Control

Checklist para validação no navegador antes de publicar:

- [ ] Registrar conta aceitando Termos/Privacidade; sem aceitar, o cadastro é bloqueado.
- [ ] Recarregar a página logado: a sessão é restaurada sem novo login.
- [ ] Logar em dois navegadores/dispositivos: ambos continuam logados (sessões múltiplas).
- [ ] Logout em um dispositivo não derruba o outro; "logout de todas" derruba todos.
- [ ] Criar categoria própria e usar uma categoria padrão em transação/orçamento.
- [ ] Criar transação recorrente mensal começando em 31/01 e conferir fevereiro (clamp).
- [ ] Dashboard: gráficos por categoria somam inclusive categorias com uma única transação.
- [ ] Transações e orçamentos: paginação Anterior/Próxima funciona.
- [ ] Exportar CSV/PDF e JSON (LGPD); abrir o CSV em planilha sem fórmulas executando.
- [ ] Configurações: alterar nome/moeda/tema e senha (sessões encerradas após trocar senha).
- [ ] Banner de cookies: analytics só carrega após "Aceitar analytics".
- [ ] Excluir conta: em caso de erro, a interface avisa e não finge sucesso.
- [ ] Navegação por teclado (Tab) nas telas principais.
