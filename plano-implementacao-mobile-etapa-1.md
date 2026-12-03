# Plano de implementação — Mobile, etapa 1

## 1. Status e propósito

**Status: planejado e inspecionado; ainda não implementado.**

Este documento transforma a primeira etapa da revisão mobile em fatias executáveis, com arquitetura, critérios de aceite e testes. Nenhuma alteração de código, instalação de dependência, commit ou push faz parte desta entrega.

O objetivo é melhorar a usabilidade mobile do FinTrack sem reescrever o app, sem redesenhar o desktop nesta etapa e sem alterar cálculos financeiros ou persistência.

### Objetivos da etapa

1. Substituir a navegação horizontal mobile por cinco destinos estáveis e previsíveis.
2. Fazer de “Hoje” uma hierarquia de decisão, e não apenas uma coleção de indicadores.
3. Manter o FAB, os toasts e o CTA de “Novo gasto” livres de colisões e encobrimento.
4. Preservar o contexto mínimo de navegação e dos filtros de Despesas ao alternar entre destinos.
5. Corrigir a microcopy dos fluxos críticos.
6. Acrescentar apenas movimento funcional, reutilizando Motion e respeitando redução de movimento.
7. Produzir evidências automatizadas e manuais antes de qualquer declaração de conclusão.

### Premissas confirmadas na inspeção

- O app usa estado local `activeTab`; não há router.
- A troca de aba desmonta o painel atual por meio de `key={activeTab}`.
- Já existe FAB mobile para `newExpense`.
- Motion, `AnimatePresence`, `useReducedMotion` e Lucide React já estão disponíveis.
- Já existem estilos globais para safe area, foco visível, redução de movimento, redução de transparência e contraste aumentado.
- Os testes atuais de `npm test` cobrem matemática financeira, cofre criptográfico e cálculo tributário; não cobrem viewport, foco, teclado ou overflow.
- Não há baseline fresco de lint, testes ou build nesta etapa. Esses resultados precisam ser obtidos antes da implementação.

### Não objetivos

- Não adicionar router nem reescrever a navegação desktop.
- Não criar um sistema genérico de telas, modais, cache ou gerenciamento de estado.
- Não alterar schema, storage, cálculos financeiros, tributação ou cofre.
- Não separar Recorrentes, Envelopes e Dívidas de `ExpensesTab`.
- Não criar recomendações por IA, projeções, motor de ritmo ou novas fórmulas.
- Não adicionar Open Finance, push, tags, importações ou animações ricas.
- Não fazer rewrite global de textos.
- Não corrigir testes legados não relacionados nem ampliar o escopo para falhas preexistentes sem registro e decisão explícita.

---

## 2. Reconciliação obrigatória antes do primeiro RED

Há uma divergência entre duas observações:

- A auditoria visual anterior registrou **11 elementos** na navegação renderizada.
- O código-fonte inspecionado declara **7 tabs principais** em `navItems`: `visao-geral`, `bancos`, `caixinhas`, `contracheque`, `cartoes`, `despesas` e `impostos` (`src/App.tsx:1766–1774`).
- Diagnóstico, backup, cofre, privacidade, tema e lançamento rápido aparecem como ações ou ferramentas separadas.

Antes de escrever qualquer teste de comportamento:

1. Confirmar, em modo somente leitura, que o preview em `127.0.0.1:3000` corresponde à árvore atual do workspace.
2. Registrar os destinos e ações realmente visíveis em `<md`, `md–xl` e `≥xl`.
3. Conferir o diretório de trabalho e a origem do processo que atende a porta, sem encerrar o servidor do usuário.
4. Se houver divergência, investigar build antigo, outro servidor ou alteração posterior à inspeção.
5. Atualizar o inventário do teste com a verdade observada; não alterar código até compreender a origem.

A divergência não deve ser “resolvida” apagando funcionalidades. O critério permanece: **todo destino e toda ação atualmente disponíveis precisam continuar alcançáveis**, salvo remoção explicitamente aprovada.

---

## 3. Mapa atual relevante

| Local | Papel observado | Implicação para a etapa |
| --- | --- | --- |
| `src/App.tsx:122` | `activeTab` em estado local | Manter esse mecanismo; sem router. |
| `src/App.tsx:1766–1774` | Sete tabs principais declaradas | Reconciliar com os 11 itens vistos no preview. |
| `src/App.tsx:1889–2031` | Navegação desktop e strip horizontal mobile/tablet | Isolar a nova barra inferior em `<md`; preservar os demais breakpoints. |
| `src/App.tsx:2126` | Painel com `key={activeTab}` | Elevar apenas o estado mínimo que deve sobreviver à desmontagem. |
| `src/App.tsx:2622–2633` | FAB mobile que abre `newExpense` | Reutilizar; corrigir offset e colisões. |
| `src/components/OverviewTab.tsx:125–129` | `saldoLivre = totalBancos - contasPendentes` | Não prometer desconto de todos os compromissos. |
| `src/components/OverviewTab.tsx:615–750` | Quatro KPIs | Torná-los conteúdo secundário. |
| `src/components/OverviewTab.tsx:752–809` | Diária Segura | Manter como contexto/ritmo, sem nova matemática. |
| `src/components/AppModals.tsx:327–402` | Foco inicial, contenção de foco e restauração | Reutilizar e testar; não presumir comportamento de Escape. |
| `src/components/AppModals.tsx:868–899` | Sheet com dialog, backdrop e Motion | Ajustar overflow somente para o fluxo necessário. |
| `src/components/AppModals.tsx:1838–2032` | Formulário `newExpense` | Aplicar corpo rolável e rodapé persistente. |
| `src/components/AppModals.tsx:2016–2030` | CTA do novo gasto | Garantir visibilidade integral e safe area. |
| `src/components/ExpensesTab.tsx:150–152` | `statusFilter`, `categoryFilter`, `searchQuery` | Preservar somente esses três filtros ao sair e voltar. |
| `src/utils/storage.ts:50–84` | `AppState` | Preservar; nenhuma migração nesta etapa. |
| `src/index.css` | Safe area e preferências de acessibilidade | Reutilizar antes de criar novos utilitários. |
| `package.json` | Node ≥20, TypeScript, Vite, `node:test` via `tsx` | Estender o mínimo; não trocar o stack de testes. |

O arquivo `src/components/OverviewTab.tsx` tem 1.802 linhas. A intervenção deve ser por blocos existentes, não por reescrita integral.

---

## 4. Arquitetura proposta

### 4.1 Princípios

- Manter `activeTab` como fonte de verdade da seção aberta.
- Modelar os cinco destinos mobile como uma projeção da navegação existente, não como um segundo roteador.
- Criar página “Mais” no fluxo normal de conteúdo, nunca como modal.
- Manter todas as ferramentas atuais acessíveis com os handlers já existentes.
- Guardar contexto somente em memória; não persistir novas preferências e não alterar `AppState`.
- Evitar manter todas as telas montadas ou criar cache genérico de rolagem.
- Fazer alterações com opt-in e comportamento padrão inalterado nos componentes compartilhados.

### 4.2 Novos módulos

#### `src/utils/navigation.ts`

Módulo puro, sem React e sem acesso a storage, contendo:

- União de tipos dos destinos primários mobile.
- Tipos das tabs existentes, incluindo `mais` somente se o tipo atual for estendido para isso.
- Mapa exaustivo `activeTab → destino primário`.
- Destino inicial de cada grupo.
- Funções puras mínimas para resolver o destino ativo e a última subseção escolhida.

O mapa deve falhar em tempo de tipo/compilação se uma tab existente ficar sem classificação.

#### `src/components/MobilePrimaryNav.tsx`

- Renderizada somente em `<md`.
- Landmark `<nav aria-label="Navegação principal">`.
- Cinco destinos com texto visível e ícone Lucide.
- `aria-current="page"` somente no destino ativo.
- Conteúdo decorativo dos ícones com `aria-hidden="true"`.
- Alvos de pelo menos 48 × 48 px; em 320 px, cinco itens continuam sem overflow.
- Reserva de safe area inferior e foco não encoberto.
- Indicador ativo discreto, sem animação essencial para compreensão.

Os destinos são navegação entre páginas/seções, não um `tablist`; não aplicar ARIA de tabs nem incluir o FAB como sexto destino.

#### `src/components/MoreTab.tsx`

Página normal dentro do painel principal, com:

- Destinos `contracheque`, `impostos` e `diagnostico`.
- Ações existentes de backup e cofre.
- Demais ações atuais somente se já existirem e forem adequadas a essa página; não duplicar handlers nem criar alternativas paralelas.
- Hierarquia entre destinos, ações e eventuais configurações.
- Rótulos e descrições claros, sem depender apenas de ícones.

### 4.3 Mapeamento dos cinco destinos

| Destino visível | Tabs/seções mapeadas | Comportamento ao selecionar |
| --- | --- | --- |
| **Hoje** | `visao-geral` | Abre a visão principal. |
| **Gastos** | `despesas`, `cartoes` | Abre a última subseção usada nesse grupo; inicialmente `despesas`. |
| **Planejar** | `caixinhas` | Abre Caixinhas. |
| **Patrimônio** | `bancos` | Abre Bancos. |
| **Mais** | `mais`, `contracheque`, `impostos`, `diagnostico` | Abre a última subseção do grupo ou a página “Mais”; ferramentas continuam disponíveis nela. |

Regras:

- “Mais” fica ativo também quando uma de suas subseções estiver aberta.
- Selecionar um grupo restaura apenas sua última subseção durante a sessão em memória.
- Não há promessa de restaurar essa subseção após reload.
- Recorrentes, Envelopes e Dívidas continuam dentro de `ExpensesTab`.
- Cartões continua acessível pelo grupo Gastos e pelos caminhos atuais.
- Nenhum item atual pode desaparecer por causa da classificação.

### 4.4 Estado mínimo preservado

Em `App`, manter somente:

1. A última subseção usada por destino primário, em memória.
2. `statusFilter`, `categoryFilter` e `searchQuery` de Despesas, elevados de `ExpensesTab` e passados por props.

Não elevar buscas, drafts, seleção ou rolagem de outras telas. Não criar provedor global.

### 4.5 Breakpoints e camadas

- `<md`: nova barra inferior; strip horizontal atual deixa de aparecer.
- `md–xl`: strip atual preservada.
- `≥xl`: navegação desktop preservada.
- Conteúdo, FAB e toast recebem offsets coerentes com a altura real da barra e com `env(safe-area-inset-bottom)`.
- A ordem de camadas deve impedir que barra, FAB, toast ou sheet disputem o mesmo espaço interativo.
- Nenhum ajuste global de `z-index` sem teste de regressão no sheet e nos controles existentes.

---

## 5. Especificação funcional e visual

### 5.1 “Hoje”

Renomear o título visível de “Visão Geral” para **“Hoje”** e usar um único DOM semântico para os blocos existentes.

Ordem móvel desejada:

1. Cabeçalho e ações essenciais existentes.
2. **Saldo Livre**, como bloco principal.
3. Ação prioritária existente: radar de vencimentos ou CTA de onboarding, conforme o estado atual.
4. **Diária Segura**, como contexto/ritmo.
5. Quatro KPIs como informação secundária.
6. Demais blocos existentes, sem remoção silenciosa.

Regras de conteúdo:

- Usar **“Disponível após contas pendentes”** no bloco principal.
- A fórmula permanece `totalBancos - contasPendentes`.
- Não usar “Disponível após compromissos”, pois a fórmula atual não desconta automaticamente todas as faturas, metas ou compromissos.
- Reutilizar o radar baseado em `classifyExpenseDueStatus`; a UI atual considera vencidas e contas próximas, com referência a 3 dias.
- Não prometer janela de 7 dias, previsão de saldo ou recomendação por IA.
- Manter Diária Segura com a matemática atual.
- Não duplicar blocos para mobile e desktop e não duplicar IDs.
- No desktop, usar layout responsivo sobre o mesmo DOM e verificar regressões; não aproveitar a etapa para um redesign visual desktop.

**Critérios de aceite — Hoje**

- Em 320–430 px, o saldo e a próxima ação aparecem antes dos quatro KPIs na ordem do DOM e na leitura por tecnologia assistiva.
- A cópia descreve exatamente o cálculo existente.
- Não há alteração nos valores retornados pelas funções financeiras.
- Não existem IDs duplicados nem blocos paralelos divergentes.
- Privacidade ativada continua ocultando todos os valores que já deveriam ser ocultados.
- Temas claro e escuro mantêm contraste e legibilidade.

### 5.2 Sheet “Novo gasto”

Aplicar a correção apenas a esse fluxo, por prop opt-in ou composição mínima no componente existente:

- Altura limitada com `dvh`, com fallback compatível quando necessário.
- Painel em flex ou grid de coluna.
- Cabeçalho e rodapé sem encolher.
- Corpo com `min-h-0` e rolagem própria.
- Rodapé de ação persistente, sem cobrir a última linha rolável.
- Padding inferior que considere safe area.
- CTA integralmente visível, com pelo menos 48 px de altura.
- Foco inicial, contenção, Escape e restauração ao elemento de origem.
- Backdrop e semântica de dialog preservados.

Não criar um `ModalFrame` genérico e não migrar todos os modais. Outro modal só entra no diff se um teste diretamente relacionado comprovar regressão causada por esta mudança.

**Critérios de aceite — sheet**

- O CTA não fica fora da área visível nem sob a barra/home indicator.
- É possível rolar o conteúdo até o último campo sem mover o rodapé para fora da área útil.
- Tab e Shift+Tab permanecem no diálogo enquanto ele estiver aberto.
- Escape fecha o diálogo se esse comportamento for confirmado/implementado no fluxo; o foco retorna ao acionador.
- O foco nunca fica encoberto pelo rodapé, barra inferior ou teclado.
- Com teclado virtual, o campo ativo e a ação continuam utilizáveis em aparelho real.
- Não há rolagem dupla incontrolável nem overflow horizontal.

### 5.3 FAB, toast e conteúdo

- Reutilizar o FAB atual e sua ação `newExpense`.
- Manter o FAB fora da barra de cinco destinos e fora do CTA do sheet.
- Ocultar ou reposicionar corretamente o FAB quando o sheet estiver aberto, sem mudar sua função fora dele.
- Toast não pode cobrir o destino ativo, o FAB ou o CTA.
- O último conteúdo da página precisa poder rolar acima da barra inferior.
- A transição deve ser curta e funcional; `prefers-reduced-motion` remove movimento não essencial sem impedir ações.

### 5.4 Microcopy prioritária

| Texto atual | Novo texto visível |
| --- | --- |
| Visão Geral | Hoje |
| Cockpit Financeiro | Resumo do seu dinheiro |
| Configurar Molde Fixo | Definir contas recorrentes |
| Fatiador… | Limites por categoria |
| Quitar Conta | Marcar como paga |
| Estornar Baixa | Desfazer pagamento |
| Quitada | Paga |

Regras:

- Alterar apenas texto visível, labels acessíveis associados e testes que dependam desses textos.
- Não renomear funções, variáveis, campos internos, chaves de storage ou identificadores estáveis.
- Erros novos, se houver, devem informar o que aconteceu, o impacto e a próxima ação; esta etapa não prevê criar novos fluxos de erro.
- Revisar os estados vazio, carregando, sucesso e erro apenas nos fluxos tocados.

### 5.5 Movimento

- Reutilizar Motion/`AnimatePresence`; não instalar biblioteca de animação.
- Limitar a etapa a entrada/saída do sheet, feedback do destino ativo e transição discreta do FAB quando necessária.
- Duração curta, sem bloquear toque ou leitura.
- Sem parallax, partículas, contadores animados ou coreografia de dashboard nesta etapa.
- `useReducedMotion` e CSS de redução de movimento devem impedir deslocamentos e animações não essenciais.

---

## 6. Arquivos afetados e preservados

A lista é um limite de escopo, não autorização para editar todos os arquivos. Cada alteração precisa ser justificada por um teste ou critério.

| Arquivo | Mudança prevista |
| --- | --- |
| `src/App.tsx` | Integrar barra inferior, página Mais, última subseção e três filtros elevados; ajustar offsets. |
| `src/utils/navigation.ts` | **Novo:** tipos e mapa puro de navegação. |
| `src/components/MobilePrimaryNav.tsx` | **Novo:** cinco destinos mobile. |
| `src/components/MoreTab.tsx` | **Novo:** página de destinos e ações secundárias. |
| `src/components/OverviewTab.tsx` | Reordenar blocos existentes e ajustar a microcopy do Hoje. |
| `src/components/AppModals.tsx` | Ajuste opt-in de layout/overflow do `newExpense`; Escape somente após teste. |
| `src/components/ExpensesTab.tsx` | Receber e controlar por props os três filtros preservados. |
| `src/index.css` | Somente tokens/utilitários locais indispensáveis para barra, safe area e offsets. |
| `src/utils/navigation.test.ts` | **Novo:** testes unitários do mapa com `node:test`. |
| `playwright.config.ts` | **Novo:** configuração de E2E com servidor isolado. |
| `e2e/mobile/*.spec.ts` | **Novo:** testes de viewport, navegação, sheet e preferências. |
| `package.json` e lockfile | Adicionar somente `@playwright/test` como devDependency e script E2E. |

### Preservados sem mudança funcional

- `src/utils/storage.ts` e o schema `AppState`.
- Funções de cálculo financeiro e tributário.
- Implementação criptográfica e fluxos do cofre.
- Handlers de backup, privacidade e demais ações reutilizadas.
- Navegação visual de `md–xl` e desktop.
- Demais modais, salvo regressão diretamente comprovada.
- Testes legados em `tests/*.js`, que não integram `npm test` e não são gate desta etapa.

---

## 7. Infraestrutura mínima de testes

Adicionar **somente `@playwright/test` como devDependency** durante a implementação, porque a infraestrutura atual não consegue verificar viewport, foco, teclado ou overflow.

Não adicionar Vitest, Testing Library, axe ou nova biblioteca de animação nesta etapa. Contraste, leitores de tela, zoom, safe area e teclado virtual terão auditoria manual explícita; ausência de dispositivo significa pendência, não aprovação.

Configuração E2E:

- Servidor próprio em porta isolada, iniciado pelo Playwright e encerrado ao final.
- Não usar o perfil do navegador do usuário nem os dados do preview em `127.0.0.1:3000`.
- Contexto novo por teste, com fixtures fictícias e limpeza do armazenamento do contexto.
- Scripts separados para E2E; manter `npm test` e seus testes atuais.
- Relatórios e capturas gravados como evidências, sem dados reais.

---

## 8. Sequência de implementação em TDD

Cada fatia segue **RED → GREEN → REFACTOR**. O teste que reproduz o problema deve falhar antes da correção, pela razão esperada. Uma falha de configuração não conta como RED válido.

### Fatia 0 — Baseline e reconciliação

1. Reconciliar os 7 itens do código com os 11 observados no preview.
2. Confirmar Node compatível e registrar o estado do Git sem limpar, fazer stash ou sobrescrever trabalho existente.
3. Executar e salvar o resultado dos comandos:

```bash
node --version
git status --short
git stash list
npm run lint
npm test
npm run build
```

4. Separar falhas preexistentes de falhas introduzidas pela etapa.
5. Se o baseline estiver vermelho, registrar o bloqueio; não declarar a etapa verificada sobre uma base que falha.

**Saída:** inventário real de navegação, baseline e limites do diff. Nenhuma correção ainda.

### Fatia 1 — Navegação mobile

**RED**

- Teste unitário falha porque o mapa/tipo ainda não existe ou não classifica todas as tabs.
- E2E falha porque não há cinco destinos fixos, `aria-current` correto ou página Mais.
- E2E demonstra acesso insuficiente aos destinos/ferramentas ou perda dos três filtros, conforme o comportamento reconciliado.

**GREEN**

- Criar `navigation.ts`, `MobilePrimaryNav.tsx` e `MoreTab.tsx`.
- Integrar em `<md`, sem router.
- Implementar última subseção por grupo e elevar somente os três filtros de Despesas.
- Reutilizar os handlers atuais para todas as ações.

**REFACTOR**

- Remover duplicações apenas dentro dos novos componentes e da integração.
- Confirmar que a exaustividade de tipos cobre toda tab atual.
- Não extrair abstração para futuras navegações.

**Gate da fatia:** testes unitários e E2E da navegação verdes; strip tablet e desktop sem regressão; nenhum destino perdido.

### Fatia 2 — Hierarquia do “Hoje”

**RED**

- E2E falha na ordem esperada: saldo/ação prioritária antes dos KPIs.
- Teste de cópia falha se houver afirmação mais ampla que a fórmula.
- Verificação de DOM detecta IDs duplicados se uma duplicação for introduzida.

**GREEN**

- Renomear o título e reordenar os blocos compartilhados.
- Aplicar “Disponível após contas pendentes”.
- Reutilizar radar, onboarding e Diária Segura existentes.

**REFACTOR**

- Ajustar classes responsivas sem extrair um novo dashboard.
- Confirmar que nenhum cálculo mudou.

**Gate da fatia:** ordem semântica, cópia precisa, privacidade, temas e valores inalterados; desktop sem regressão funcional ou visual indevida.

### Fatia 3 — Sheet, FAB e toast

**RED**

- E2E reproduz CTA cortado/fora da viewport ou foco encoberto no menor viewport.
- Testes comprovam colisão de FAB/toast com a barra, quando presente no baseline reconciliado.
- Testes verificam contenção de foco, Escape e restauração sem presumir que Escape já existe.

**GREEN**

- Aplicar layout `dvh` + corpo `min-h-0` rolável + rodapé persistente somente a `newExpense`.
- Ajustar offsets de conteúdo, FAB e toast.
- Implementar Escape somente se a verificação confirmar ausência e o comportamento for necessário ao critério.

**REFACTOR**

- Consolidar somente valores de offset realmente compartilhados.
- Manter o comportamento padrão dos outros modais inalterado.

**Gate da fatia:** E2E verde nos viewports; checklist de teclado virtual e safe area executado em aparelhos ou marcado como pendente/bloqueado.

### Fatia 4 — Microcopy, movimento e revisão final

**RED**

- Testes localizam os textos antigos nos fluxos críticos e os novos rótulos acessíveis ausentes.
- Teste de reduced motion falha se movimento não essencial permanecer.

**GREEN**

- Aplicar somente a tabela de microcopy.
- Ajustar transições funcionais com Motion existente e redução de movimento.

**REFACTOR**

- Remover CSS ou props não utilizados.
- Garantir consistência entre texto visível, nome acessível e testes.

**Gate da fatia:** toda a suíte, lint e build frescos; evidências manuais; diff auditado; aval independente de `@Sec` e `@A11y` no mesmo ciclo.

---

## 9. Testes unitários do mapa de navegação

Usar `node:test` com `assert/strict` e o runner `tsx` já adotado pelo projeto. Incorporar `navigation.test.ts` ao comando de testes sem remover `financeMath.test.ts`, `cryptoVault.test.ts` ou `taxRtcMath.test.ts`.

Cobertura mínima:

1. Toda tab existente resolve para exatamente um dos cinco destinos.
2. `visao-geral` resolve para Hoje.
3. `despesas` e `cartoes` resolvem para Gastos.
4. `caixinhas` resolve para Planejar.
5. `bancos` resolve para Patrimônio.
6. `mais`, `contracheque`, `impostos` e `diagnostico` resolvem para Mais.
7. O destino inicial de Gastos é `despesas`.
8. A última subseção de Gastos alterna corretamente entre `despesas` e `cartoes`.
9. Entrar em uma subseção de Mais mantém Mais como destino ativo.
10. Não há tab classificada em dois grupos nem destino inicial inválido.
11. Backup, cofre, privacidade e tema não são tratados como tabs se forem ações no código reconciliado.

O teste unitário valida o mapa, não a presença visual; o acesso às ferramentas é obrigatório no E2E.

---

## 10. Matriz Playwright

### Viewports obrigatórios

| Nome | Largura × altura |
| --- | --- |
| Mínimo | 320 × 740 |
| Compacto | 360 × 800 |
| iPhone padrão | 375 × 812 |
| Referência | 390 × 844 |
| Grande | 430 × 932 |

Os testes de geometria e navegação rodam nos cinco tamanhos. Testes de comportamento rodam ao menos no mínimo e na referência; qualquer falha encontrada em outro tamanho vira caso permanente para esse tamanho. Claro/escuro e reduced motion são projetos ou cenários explícitos, não verificações visuais informais.

### Casos automatizados

| ID | Cenário | Critério de aceite |
| --- | --- | --- |
| NAV-01 | Barra primária | Exatamente cinco destinos visíveis: Hoje, Gastos, Planejar, Patrimônio e Mais. |
| NAV-02 | Overflow | `scrollWidth <= clientWidth` no documento e na navegação; nenhum item cortado. |
| NAV-03 | Estado atual | Apenas o destino correspondente tem `aria-current="page"`; muda após navegação. |
| NAV-04 | Alvos | Cada destino tem pelo menos 48 × 48 px e nome acessível. |
| NAV-05 | Alcance | Todos os sete destinos principais e as ações/ferramentas reconciliadas continuam alcançáveis. |
| NAV-06 | Mais | Contracheque, Impostos, Diagnóstico, backup e cofre aparecem no fluxo correto, sem modal para a página Mais. |
| NAV-07 | Subseção | Sair e voltar a Gastos/Mais preserva somente a última subseção da sessão. |
| NAV-08 | Filtros | `statusFilter`, `categoryFilter` e `searchQuery` permanecem ao sair de Despesas e voltar. |
| NAV-09 | Breakpoints | Em `md–xl` a strip atual permanece; em `≥xl` não aparece a barra mobile. |
| HOJE-01 | Hierarquia | Saldo Livre e ação prioritária precedem os quatro KPIs no DOM e na tela mobile. |
| HOJE-02 | Precisão | A cópia é “Disponível após contas pendentes”; não afirma descontar todos os compromissos. |
| HOJE-03 | Integridade | Não há IDs duplicados; valores de controle permanecem iguais antes/depois da navegação. |
| HOJE-04 | Privacidade | Acionar privacidade não revela valores no hero, KPIs, Diária ou demais blocos cobertos. |
| UI-01 | FAB | FAB não colide com a barra nem com destinos; continua abrindo `newExpense`. |
| UI-02 | Toast | Toast não encobre barra, FAB ou CTA e permanece legível. |
| UI-03 | Conteúdo final | O último bloco pode ser rolado para acima da barra inferior. |
| SHEET-01 | CTA | O CTA está integralmente dentro da área útil em todos os tamanhos testados. |
| SHEET-02 | Rolagem | O corpo rola até o último campo sem overflow horizontal e sem rodapé cobrindo conteúdo. |
| SHEET-03 | Foco | Tab/Shift+Tab ficam contidos no diálogo aberto. |
| SHEET-04 | Escape | Escape fecha quando aplicável e o foco retorna ao acionador. |
| SHEET-05 | Foco visível | O elemento focado não fica encoberto por rodapé ou barra. |
| A11Y-01 | Reduced motion | Com `reducedMotion: "reduce"`, ações funcionam e movimento não essencial é suprimido. |
| A11Y-02 | Temas | Claro e escuro preservam nomes, foco, ícones e estados; contraste recebe auditoria manual. |
| A11Y-03 | Semântica | Existe um nav nomeado; não há `tablist` indevido; o sheet mantém nome, `role="dialog"` e `aria-modal`. |
| REG-01 | Fluxo de gasto | Criar/editar/pagar/desfazer pagamento com fixture fictícia continua usando os handlers existentes. |

### Evidências automatizadas

- Resultado completo por viewport e tema.
- Screenshot do Hoje, Mais e Novo gasto nos cinco tamanhos.
- Trace e screenshot das falhas.
- Comprovação RED anterior ao patch e GREEN posterior, guardada com a descrição da fatia.
- Nenhum valor real ou dado pessoal em screenshots, traces ou relatórios.

---

## 11. Verificação manual obrigatória

Executar em pelo menos um iPhone com Safari e um Android com Chrome:

1. Abrir e fechar Novo gasto com o teclado virtual.
2. Editar o primeiro, um campo intermediário e o último campo.
3. Confirmar que campo focado e CTA permanecem visíveis e utilizáveis.
4. Verificar home indicator, notch e safe areas em retrato e paisagem.
5. Alternar orientação com o sheet fechado e aberto.
6. Testar zoom ou texto a 200%, sem perda de conteúdo, sobreposição ou rolagem horizontal.
7. Navegar com VoiceOver no iPhone e TalkBack no Android.
8. Confirmar ordem de leitura do Hoje, nome/estado dos cinco destinos e anúncio do diálogo.
9. Confirmar que o foco não fica encoberto e retorna ao acionador ao fechar.
10. Medir contraste dos componentes alterados: no mínimo WCAG 2.2 AA, incluindo 4,5:1 para texto normal, 3:1 para texto grande e 3:1 para componentes/estados gráficos aplicáveis.
11. Testar redução de movimento, contraste aumentado e redução de transparência quando suportados.
12. Testar toques próximos às bordas e rolagem com uma mão nos cinco destinos.

Se os aparelhos não estiverem disponíveis, registrar cada item como **pendente/bloqueado**, identificar o que falta e não declarar `STATUS: VERIFIED`.

---

## 12. Critérios de segurança e privacidade

- Usar apenas fixtures fictícias em contexto de navegador isolado.
- Nunca copiar dados reais do preview ou do perfil do usuário para testes.
- Não incluir dados financeiros, tokens ou segredos em logs, screenshots, traces ou fixtures.
- Não adicionar `dangerouslySetInnerHTML`; textos e entradas continuam renderizados como texto.
- Não introduzir novo storage, nova chave persistida, permissão, endpoint, segredo ou dependência de rede.
- Não alterar schema, criptografia, cofre ou handlers de backup.
- Reutilizar handlers existentes sem contornar validações, confirmações ou estados de autorização.
- Não propagar entradas de usuário para seletores, código ou HTML sem o tratamento já exigido pelo app.
- Manter a proteção de privacidade em todos os blocos reordenados.
- Revisar o diff por segredos e dados reais antes do aval de `@Sec`.

---

## 13. Definition of Done

A etapa só pode ser declarada concluída quando todos os itens aplicáveis estiverem comprovados:

### Escopo e comportamento

- Cinco destinos funcionam em `<md`; tablet e desktop preservados.
- Todos os destinos e ações anteriores continuam alcançáveis.
- Última subseção e três filtros são preservados somente conforme especificado.
- Hoje tem hierarquia e cópia coerentes com a fórmula existente.
- Sheet, FAB, toast e safe area não apresentam colisão ou encobrimento.
- Microcopy limitada aos fluxos definidos; identificadores internos intactos.
- Reduced motion funciona; temas claro/escuro e privacidade não regrediram.

### Evidências frescas

- RED válido arquivado para cada correção de bug.
- `npm run lint` verde após a mudança.
- `npm test` verde, incluindo os testes anteriores e os novos testes do mapa.
- Testes Playwright verdes na matriz definida.
- `npm run build` verde após a mudança.
- `git diff --check` sem erros.
- Diff e `git status --short` auditados; somente arquivos justificados.
- Screenshots/traces sem dados reais.
- Checklists manuais concluídos ou explicitamente pendentes/bloqueados.

### Governança

- Aval explícito e independente de `@Sec` no mesmo ciclo.
- Aval explícito e independente de `@A11y` no mesmo ciclo.
- Qualquer veto gera remediação e nova verificação antes de `STATUS: VERIFIED`.
- Falha preexistente ou dispositivo indisponível é reportado como bloqueio, nunca escondido.
- Nenhum commit ou push sem solicitação explícita.

---

## 14. Fora de escopo e próximas etapas

Não incluir nesta etapa:

- Redesign visual do desktop.
- Tags, Open Finance, notificações push e importações.
- Novas projeções, motor de ritmo, gráficos adicionais ou recomendações por IA.
- Ampliação da fórmula de Saldo Livre.
- Separação de Recorrentes, Envelopes ou Dívidas.
- Animações ricas, coreografadas ou decorativas.
- Rewrite global de UX writing.
- Refatoração global de modais, navegação, storage ou testes legados.

Depois que a etapa mobile estiver realmente verificada e aprovada, a sequência recomendada é: revisão visual do desktop, hierarquia avançada do dashboard, novas funções e, por último, camadas adicionais de movimento e refinamento.
