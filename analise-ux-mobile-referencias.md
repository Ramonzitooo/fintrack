# FinTrack — direção de refinamento de produto e UX mobile

**Data da análise:** 1 de dezembro de 2026
**Escopo:** arquitetura de informação, dashboard, usabilidade mobile, novas funções, movimento e UX writing.
**Natureza da entrega:** recomendações priorizadas; nenhuma alteração de código ou de design foi aplicada nesta etapa.

> **Decisão central:** o FinTrack já tem um motor financeiro rico. O próximo salto não deve ser “adicionar mais cards”, e sim organizar o que já existe em torno de decisões cotidianas, criar feedback prazeroso e usar palavras que qualquer pessoa entenda.

## 1. Resposta direta: qual layout usamos hoje?

Hoje o app usa uma **barra horizontal rolável com 11 seções no mesmo nível**, seguida por um dashboard composto por vários blocos e indicadores. No mobile, essa estrutura funciona tecnicamente, mas se comporta mais como uma navegação de desktop comprimida do que como uma arquitetura pensada para o polegar.

A recomendação é migrar para:

- **Cinco destinos principais fixos na parte inferior:** Hoje, Gastos, Planejar, Patrimônio e Mais.
- **Uma ação global clara para adicionar**, separada da navegação.
- **Um dashboard “Hoje” com hierarquia de decisão**, em vez de uma coleção de métricas com pesos semelhantes.
- **Conteúdo secundário por divulgação progressiva:** o essencial aparece primeiro; o detalhe continua a um toque de distância.

O Material recomenda de três a cinco destinos em uma navigation bar, cada um com ícone e rótulo. [Material Components](kimi-cite://web?url=https%3A%2F%2Fgithub.com%2Fmaterial-components%2Fmaterial-components-android%2Fblob%2Fmaster%2Fdocs%2Fcomponents%2FBottomNavigation.md&text=Navigation%20bars%20can%20have%20three%20to%20five%20destinations. "citation")

A Apple também recomenda usar tabs para navegação, preservar o estado de cada seção, incluir rótulos e limitar situações de overflow. [Apple HIG — Tab bars](kimi-cite://web?url=https%3A%2F%2Fdeveloper.apple.com%2Fdesign%2Fhuman-interface-guidelines%2Ftab-bars&text=Use%20a%20tab%20bar%20to%20support%20navigation%2C%20not%20to%20provide%20actions. "citation")

## 2. Diagnóstico observado no app

### 2.1 O menu não está “quebrado”; está excessivamente exposto

Em viewport emulado de **375 × 812 px**:

- A página não apresentou overflow horizontal: `scrollWidth = 375`.
- A barra de navegação tinha **1.157 px de conteúdo para 343 px visíveis**.
- “Visão Geral” e “Bancos & Saldos” apareciam por completo; “Caixinhas & FIRE” aparecia parcialmente.
- As demais seções exigiam rolagem horizontal para aparecer por completo.

Isso preserva a funcionalidade, mas cobra três preços: **memória, descoberta e hierarquia**. O usuário precisa lembrar que há mais opções, procurar horizontalmente e entender por que funções tão diferentes parecem ter a mesma importância.

![Estado mobile atual do FinTrack, com dados fictícios de demonstração](design-review-assets/fintrack-mobile-atual.png)

*Captura da auditoria em viewport emulado. Os valores exibidos são fictícios e foram usados apenas para demonstração.*

### 2.2 O modal precisa de ação persistente, não de um redesenho total

No modal “Registrar Gasto em Dezembro de 2026”:

- O painel tinha 729 px de altura útil e 778 px de conteúdo.
- Inicialmente, apenas **20 px dos 44 px** do botão “Registrar Gasto” ficavam visíveis.
- Bastaram **49 px de rolagem** para revelar o CTA por completo.

O problema é pontual: o formulário é quase do tamanho da tela e a ação principal perde presença no momento de concluir. A solução recomendada é um **rodapé de ação fixo dentro do sheet**, com o conteúdo rolável atrás dele e espaço inferior suficiente para não encobrir campos ou foco.

![Modal atual de registro de gasto, com dados fictícios de demonstração](design-review-assets/fintrack-modal-atual.png)

*A captura mostra a densidade do formulário e a proximidade do CTA com a borda inferior. Não representa teste com teclado virtual ou aparelho físico.*

### 2.3 O que não deve ser rotulado incorretamente como bug

- O checkbox visual media 13 × 13 px, mas seu `<label>` clicável media **263 × 44 px**. Portanto, a auditoria não identificou falha de alvo de toque nesse controle.
- Não foram testados teclado virtual, safe-area física, zoom com foco ou leitor de tela em aparelho real. Esses são **testes pendentes**, não defeitos confirmados.
- A WCAG 2.2 AA estabelece 24 × 24 CSS px como mínimo com exceções; 44 × 44 CSS px pertence ao critério aprimorado AAA. [W3C — WCAG 2.2](kimi-cite://web?url=https%3A%2F%2Fwww.w3.org%2FWAI%2FWCAG22%2Fquickref%2F&text=The%20size%20of%20the%20target%20for%20pointer%20inputs%20is%20at%20least%2024%20by%2024%20CSS%20pixels%2C%20except%20when%3A "citation")

## 3. O que aproveitar das referências

A pesquisa separou **prêmios de design** de **benchmarks financeiros**. Um prêmio visual não prova boa usabilidade financeira; um app financeiro popular também não deve ser copiado sem adaptação. O valor está no padrão transferível.

| Referência | Padrão útil | Aplicação recomendada no FinTrack |
|---|---|---|
| **Moonlitt — Apple Design Awards 2026, Interaction** | Controles intuitivos e adequados à plataforma | Navegação simples, gestos previsíveis e ações principais ao alcance do polegar |
| **Tide Guide — Apple Design Awards 2026, Visuals and Graphics** | Muitos dados apresentados com clareza e animação coesa | Gráficos com leitura imediata, unidades claras e movimento que preserva o contexto |
| **Guitar Wiz — Apple Design Awards 2026, Inclusivity** | Acessibilidade como recurso real, não como etapa cosmética | Dynamic Type/zoom, contraste, foco, leitores de tela e alternativa a informação por cor |
| **Copilot Money — Dashboard** | “Free to Spend” no topo, ritmo ideal versus real, revisão, próximos recorrentes e comparação mensal | Reposicionar o Saldo Livre Real como resposta principal e usar o restante como camadas de detalhe |
| **Monzo — Left to Spend** | Valor disponível considerando pagamentos que ainda virão | Explicar o disponível depois dos compromissos, não apenas mostrar o saldo bancário |
| **PocketGuard — Leftover e Pace** | Um número acionável e projeção do fim do mês | Mostrar “no ritmo atual, você termina o mês com…” e permitir correção antes do estouro |
| **YNAB — Auto-Assign** | Preenchimento assistido com prévia, edição e undo | Automatizar envelopes e planejamento somente com prévia explícita e possibilidade de desfazer |
| **Revolut — Analytics e Pockets** | Visão rápida ou aprofundada; separação de dinheiro por finalidade | Resumo simples primeiro, análise detalhada depois; apresentar caixinhas como objetivos concretos |

Os vencedores e finalistas do Apple Design Awards são organizados em seis dimensões, incluindo Interaction, Inclusivity e Visuals and Graphics; as descrições de Moonlitt, Tide Guide e Guitar Wiz sustentam os padrões resumidos acima. [Apple Design Awards](kimi-cite://web?url=https%3A%2F%2Fdeveloper.apple.com%2Fdesign%2Fawards%2F "citation")

O dashboard do Copilot coloca “Free to Spend” no topo e usa linhas distintas para ritmo ideal e real. [Copilot Money — Dashboard](kimi-cite://web?url=https%3A%2F%2Fhelp.copilot.money%2Fen%2Farticles%2F6045480-dashboard-tab-overview&text=The%20top%20of%20the%20Dashboard%20tab%20features%20a%20graph%20with%20spending%20progress%20for%20the%20month. "citation")

O Monzo descreve “Left to Spend” considerando pagamentos próximos. [Monzo — Left to Spend](kimi-cite://web?url=https%3A%2F%2Fmonzo.com%2Fhelp%2Fbudgeting-overdrafts-savings%2Ftrends-left-to-spend-web&text=The%20Balance%20view%20in%20Trends%20will%20give%20you%20an%20idea%20of%20how%20much%20money%20you%E2%80%99ve%20got%20left%20to%20spend%20in%20this%20period%2C%20taking%20into%20account%20any%20payments%20due%20soon. "citation")

O PocketGuard Pace usa o ritmo atual para projetar o saldo no fim do mês. [PocketGuard — Pace](kimi-cite://web?url=https%3A%2F%2Fpocketguard.com%2Fpace%2F&text=Pace%20shows%20your%20projected%20end-of-month%20balance%20based%20on%20current%20spending%20%E2%80%94%20fix%20a%20bad%20trajectory%20before%20it%20becomes%20a%20bad%20month. "citation")

O Leftover destaca o valor disponível depois de contas, orçamentos, metas e dívidas. [PocketGuard — Leftover](kimi-cite://web?url=https%3A%2F%2Fpocketguard.com%2Fleftover%2F&text=Your%20Leftover%20is%20visible%20on%20the%20Dashboard%20and%20in%20the%20Plan%20tab%20%E2%80%94%20open%20it%20anytime%20to%20see%20exactly%20how%20much%20is%20safely%20available%20after%20all%20your%20bills%2C%20budgets%2C%20goals%2C%20and%20debt%20payments%20are%20accounted%20for. "citation")

O YNAB oferece prévia antes de salvar distribuições automáticas e opção de desfazer. [YNAB — Auto-Assign](kimi-cite://web?url=https%3A%2F%2Fsupport.ynab.com%2Fen_us%2Fauto-assign-a-guide-r1gBNbBJo&text=A%20preview%20of%20which%20categories%20money%20is%20being%20assigned%20to%20will%20be%20available. "citation")

A Revolut estrutura analytics para uma olhada rápida ou um mergulho profundo. [Revolut — Budget planner](kimi-cite://web?url=https%3A%2F%2Fwww.revolut.com%2Fbest-budget-planner%2F&text=Manage%20your%20money%20with%20analytics%20made%20for%20a%20quick%20glance%2C%20or%20a%20deeper%20dive. "citation")

### Imagens de referência

![Sugestão de orçamento apresentada pelo assistente do Copilot Money](design-review-assets/copilot-budget-suggestion.webp)

*Referência oficial do Copilot: a sugestão mostra contexto e propõe uma mudança; o usuário mantém a decisão.*

![Visualização de patrimônio do Copilot Money](design-review-assets/copilot-net-worth.webp)

*Referência oficial do Copilot: patrimônio aparece como uma narrativa visual consolidada, não como uma coleção de contas sem hierarquia.*

## 4. Arquitetura mobile proposta

### 4.1 Navegação principal

| Destino | Pergunta que responde | Conteúdo atual reorganizado |
|---|---|---|
| **Hoje** | “Como está meu dinheiro agora e o que precisa da minha atenção?” | Visão Geral, disponível após compromissos, próximos vencimentos, ritmo e uma ação sugerida |
| **Gastos** | “Para onde meu dinheiro está indo?” | Despesas, Cartões, busca, filtros, envelopes de consumo e Dívidas quando o foco for pagamento |
| **Planejar** | “O que preciso reservar e qual é meu próximo passo?” | Contas recorrentes, limites por categoria, Caixinhas, metas, FIRE, estratégias de dívidas e Fechamento |
| **Patrimônio** | “Quanto eu tenho e como isso evolui?” | Bancos & Saldos, Investimentos e Patrimônio consolidado |
| **Mais** | “Onde estão os recursos ocasionais e ajustes?” | Contracheque, Auditoria, Backup/Cofre, importações e configurações |

**Nenhuma funcionalidade precisa ser removida.** Apenas muda o nível em que aparece. Recursos avançados continuam disponíveis, mas deixam de disputar atenção com a tarefa diária.

A divulgação progressiva recomenda mostrar inicialmente apenas as opções mais importantes e oferecer as especializadas mediante solicitação, com um caminho claro até elas. [Nielsen Norman Group — Progressive Disclosure](kimi-cite://web?url=https%3A%2F%2Fwww.nngroup.com%2Farticles%2Fprogressive-disclosure%2F&text=Progressive%20disclosure%20defers%20advanced%20or%20rarely%20used%20features%20to%20a%20secondary%20screen%2C%20making%20applications%20easier%20to%20learn%20and%20less%20error-prone. "citation")

### 4.2 Regras de comportamento

- A barra inferior permanece visível nas seções principais; sheets temporários podem cobri-la.
- Cada destino preserva rolagem, filtros e subnavegação ao sair e voltar.
- Todos os cinco destinos têm ícone e rótulo; o ativo não depende apenas de cor.
- “Adicionar” é ação, não sexto destino. Pode ser um botão flutuante acima da barra ou uma ação persistente no cabeçalho de “Hoje”.
- Badges são reservados para itens que realmente exigem atenção, como vencimento próximo; não viram decoração.
- “Mais” usa uma lista simples e escaneável, não outro carrossel de atalhos.
- A arquitetura usa dois níveis de profundidade sempre que possível, evitando labirintos de menus.

## 5. O novo dashboard “Hoje”

### 5.1 Hierarquia recomendada

1. **Disponível após compromissos**
   Um valor principal, uma frase explicando o que já foi descontado e um link “Ver cálculo”. “Saldo Livre Real” pode continuar como nome técnico no detalhe, enquanto a interface principal responde em linguagem cotidiana.

2. **Próximos vencimentos**
   Os próximos 7 dias primeiro, com valor, data, conta/cartão e ação contextual. Exemplo: “Fatura do Nubank · vence em 3 dias · R$ 840”.

3. **Ritmo do mês**
   Uma linha ou barra comparando ritmo ideal e real. O texto resume a consequência: “Você está gastando R$ 18 por dia acima do planejado”.

4. **Uma ação sugerida**
   Apenas a mais relevante: revisar uma categoria, reservar valor para uma fatura ou reforçar uma meta. Sempre com motivo e prévia quando houver alteração.

5. **Resumos secundários**
   Taxa de poupança, 50/30/20, patrimônio e metas aparecem depois, com entrada para análise completa. Não precisam competir com o valor disponível no primeiro viewport.

### 5.2 Estrutura visual dos blocos

- **Um bloco-herói**, não quatro KPIs com o mesmo peso.
- **Seções com títulos orientados por tarefa:** “Próximos pagamentos”, “Ritmo de gastos”, “Sugestão para este mês”.
- **Tipografia tabular para valores** e escala consistente entre valor principal, valores de lista e metadados.
- **Espaçamento em múltiplos de 8**, com respiro maior entre seções do que dentro delas.
- **Superfícies e bordas semânticas**, evitando um contorno pesado em cada pequeno fragmento.
- **Cor para reforçar significado**, sempre acompanhada de texto ou ícone; verde/vermelho não podem carregar a mensagem sozinhos.
- **Detalhe sob demanda:** “Ver cálculo”, “Ver todas as contas” e “Comparar meses” em vez de explicar tudo simultaneamente.

## 6. Novas funções recomendadas

### Prioridade alta — aproveitam o motor existente

| Função | Valor para o usuário | Implementação de produto |
|---|---|---|
| **Comparar meses** | Entender se está melhorando, sem olhar apenas um mês isolado | Receitas, gastos, taxa de poupança, patrimônio e categorias contra o mês anterior; períodos equivalentes quando o mês estiver em andamento |
| **Projeção de fim de mês** | Corrigir a rota antes de estourar o orçamento | Usar ritmo atual, recorrentes, envelopes, metas e dívidas; mostrar premissas e permitir abrir o cálculo |
| **Central de recorrentes e assinaturas** | Descobrir compromissos e serviços que continuam cobrando | Reunir contas recorrentes e cartões; destacar próximos, aumentos informados e itens sem uso identificado sem afirmar cancelamento automático |
| **Alertas locais configuráveis** | Receber aviso antes de um problema | Vencimento, limite de categoria e disponível abaixo do piso; começar dentro do app, sem prometer push |
| **Fechamento mensal guiado** | Transformar histórico em aprendizado | Revisar pendências, comparar plano versus real e escolher um ajuste para o próximo mês |
| **Tags opcionais** | Analisar viagens, projetos ou eventos sem multiplicar categorias | Tags livres com busca e filtro; manter categoria obrigatória simples e tags fora do fluxo básico até serem necessárias |
| **Automação com prévia e undo** | Economizar trabalho sem perder controle | Sugerir distribuição de envelopes ou repetição do mês anterior; mostrar exatamente o que mudará antes de aplicar |

### Prioridade média — exigem mais validação e engenharia

- **Importação assistida de extratos OFX/CSV**, com mapeamento de colunas, detecção de duplicatas, prévia e confirmação.
- **Regras de categorização editáveis**, sempre com histórico e possibilidade de reverter.
- **Metas com cenários:** “o que acontece se eu guardar mais R$ 200 por mês?”, deixando claro que projeção não é garantia.
- **Personalização dos destaques de Hoje**, sem permitir que a navegação principal mude de posição imprevisivelmente.

### Fase posterior — não devem anteceder os fundamentos

- Open Finance e sincronização bancária.
- Entrada de gastos por WhatsApp ou outros canais externos.
- Espaços compartilhados e colaboração familiar.
- Notificações push multiplataforma.

Esses recursos envolvem backend, consentimento, credenciais, proteção de dados, observabilidade e suporte. Não devem ser apresentados como simples “telas novas”. O Copilot explicita que seu assistente não age sem aprovação; esse é um bom limite também para automações financeiras no FinTrack. [Copilot Money](kimi-cite://web?url=https%3A%2F%2Fwww.copilot.money%2F&text=Your%20money%20assistant%20never%20acts%20without%20your%20approval. "citation")

## 7. Sistema de movimento: o toque primoroso sem exagero

A Apple orienta que o movimento tenha propósito, seja breve, não roube a cena e nunca seja o único canal de uma informação importante. [Apple HIG — Motion](kimi-cite://web?url=https%3A%2F%2Fdeveloper.apple.com%2Fdesign%2Fhuman-interface-guidelines%2Fmotion&text=Add%20motion%20purposefully%2C%20supporting%20the%20experience%20without%20overshadowing%20it. "citation")

### 7.1 Onde animar

| Momento | Movimento recomendado | O que ele comunica |
|---|---|---|
| Toque em botões e destinos | Pequena mudança de preenchimento/opacidade e estado pressionado | “Recebi seu comando” |
| Abertura e fechamento de sheets | Entrada pela borda de origem e saída no caminho inverso | Continuidade espacial |
| Atualização de valor após lançamento | Transição discreta entre valores e destaque temporário da variação | Causa e efeito |
| Progresso de meta ou envelope | Interpolação curta da barra, acompanhada do valor final em texto | Quanto mudou e onde chegou |
| Pagamento concluído | Estado visual de sucesso + toast “Conta marcada como paga” + “Desfazer” | Confirmação e recuperação |
| Troca de período ou filtro em gráfico | Interpolação ou crossfade curto, sem redesenhar a página inteira | Relação entre os dois estados |
| Entrada de listas | Fade/elevação muito sutil apenas quando ajuda a localizar conteúdo novo | O que apareceu ou mudou |
| Skeleton de carregamento | Estrutura proporcional ao conteúdo final | Estabilidade, não espera misteriosa |

### 7.2 Durações propostas

Estas são **recomendações de produto para o FinTrack**, não tokens oficiais extraídos do Material:

- **120–180 ms:** feedback de toque e mudanças pequenas.
- **180–240 ms:** sheets, menus e transições contextuais.
- **200–300 ms:** gráficos e progresso quando a mudança merece explicação visual.

A interação nunca deve esperar a animação terminar. Evitar bounce recorrente, parallax, contadores tipo caça-níquel, confete em toda ação e movimento contínuo no dashboard.

### 7.3 Movimento reduzido

Com `prefers-reduced-motion`:

- Remover deslocamentos amplos, parallax, rotação, escala expressiva e animações decorativas.
- Trocar movimento semântico por fade, highlight ou mudança de estado imediata.
- Manter texto, ícone e anúncio acessível do resultado; a informação não pode desaparecer junto com a animação.
- Evitar carrosséis automáticos e qualquer movimento permanente.

A Apple recomenda reduzir ou remover efeitos decorativos quando movimento reduzido está ativo, preservando alternativas para animações que carregam significado. [Apple — Reduced Motion](kimi-cite://web?url=https%3A%2F%2Fdeveloper.apple.com%2Fhelp%2Fapp-store-connect%2Fmanage-app-accessibility%2Freduced-motion-evaluation-criteria%2F "citation")

## 8. Revisão de UX writing

A diretriz é **clareza antes de personalidade**. Um app financeiro pode ser caloroso sem transformar conceitos simples em apelidos internos que o usuário precisa decifrar.

A Apple recomenda colocar a informação principal primeiro, usar verbos em ações, evitar rótulos excessivamente “criativos” e explicar erros perto do campo com instrução de correção. [Apple HIG — Writing](kimi-cite://web?url=https%3A%2F%2Fdeveloper.apple.com%2Fdesign%2Fhuman-interface-guidelines%2Fwriting&text=Prioritize%20clarity%20and%20avoid%20the%20temptation%20to%20be%20too%20cute%20or%20clever%20with%20your%20labels. "citation")

### 8.1 Antes e depois

| Texto atual encontrado | Sugestão | Motivo |
|---|---|---|
| **Visão Geral** | **Hoje** | Situa a tela na decisão presente, não em um relatório genérico |
| **Cockpit Financeiro** | **Resumo do seu dinheiro** | Remove metáfora técnica e melhora compreensão imediata |
| **Configurar Molde Fixo** | **Definir contas recorrentes** | Nomeia o objeto financeiro real |
| **Fatiador de Envelopes de Rotina** | **Limites por categoria** | Explica a função sem exigir familiaridade com a linguagem interna |
| **Quitar Conta** | **Marcar como paga** | Descreve o efeito da ação no registro |
| **Estornar Baixa** | **Desfazer pagamento** | Substitui jargão contábil por recuperação clara |
| **Saldo Livre Real** como título principal | **Disponível após compromissos** | Responde o significado; o nome técnico pode permanecer no detalhe |

### 8.2 Padrões de voz

- **Direto:** “Você tem R$ 1.240 disponíveis depois das contas previstas.”
- **Sem culpa:** “Restaurante passou do limite em R$ 85. Veja onde ajustar.” em vez de “Você gastou demais”.
- **Específico:** “Fatura vence amanhã” em vez de “Atenção! Existe uma pendência”.
- **Verbo + objeto:** “Adicionar conta”, “Registrar gasto”, “Salvar alterações”, “Desfazer pagamento”.
- **Consistente:** escolher “mês anterior” e repetir; não alternar com “competência passada” fora de contextos formais.
- **Honesto:** projeção é “estimativa”; automação é “sugestão”; dado ausente não vira certeza.

### 8.3 Estados vazios úteis

**Sem conta cadastrada**
Título: “Adicione sua primeira conta”
Texto: “Inclua um banco ou dinheiro em espécie para ver quanto você tem e o que já está comprometido.”
CTA: “Adicionar conta”

**Sem gastos no período**
Título: “Nenhum gasto em dezembro”
Texto: “Registre um gasto para acompanhar seus limites e o ritmo do mês.”
CTA: “Registrar gasto”

**Sem metas**
Título: “Crie uma meta para o seu dinheiro”
Texto: “Defina um valor e um prazo para acompanhar o progresso sem misturar essa reserva com os gastos do mês.”
CTA: “Criar meta”

### 8.4 Erros em três partes

Estrutura: **o que aconteceu + onde/causa conhecida + como corrigir**.

- Valor inválido: “Informe um valor maior que zero.”
- Data inválida: “A data de vencimento não é válida. Escolha uma data no calendário.”
- Backup incompatível: “Não foi possível importar este backup. Verifique se o arquivo JSON foi exportado pelo FinTrack e tente novamente.”
- Falha genérica: “Não foi possível salvar agora. Seus dados continuam neste formulário; tente novamente.”

Não usar “ops”, códigos técnicos isolados ou frases que atribuam culpa. Mensagens de sucesso devem confirmar o resultado e, quando cabível, oferecer **Desfazer**.

## 9. Roadmap priorizado — mobile primeiro

| Ordem | Entrega | Impacto | Esforço | Por que agora |
|---:|---|---|---|---|
| 1 | Nova navegação com cinco destinos e estado preservado | Muito alto | Médio | Corrige a estrutura que afeta todas as telas |
| 2 | “Hoje” com disponível, vencimentos, ritmo e uma ação | Muito alto | Médio | Dá hierarquia ao motor financeiro que já existe |
| 3 | Sheets mobile com CTA persistente e espaço seguro | Alto | Baixo–médio | Melhora conclusão sem redesenhar todos os formulários |
| 4 | Limpeza de UX writing nos fluxos principais | Alto | Baixo | Reduz dúvida imediatamente e prepara a nova arquitetura |
| 5 | Feedback, undo e baseline de acessibilidade | Alto | Médio | Torna ações mais seguras e confiáveis |
| 6 | Sistema de movimento com reduced motion | Médio–alto | Médio | Adiciona refinamento depois que a estrutura estiver correta |
| 7 | Comparação mensal e projeção de fim de mês | Alto | Médio | Converte registro em orientação |
| 8 | Central de recorrentes e alertas locais | Alto | Médio | Aproveita contas, cartões e calendário financeiro |
| 9 | Tags, personalização e automações com prévia | Médio | Médio | Aumenta profundidade sem poluir o fluxo básico |
| 10 | Adaptação desktop da arquitetura validada | Alto no desktop | Médio | Usa aprendizado mobile sem apenas esticar os cards |
| 11 | Importações, Open Finance, colaboração e canais externos | Variável | Alto | Exigem infraestrutura e governança próprias |

### Sequência de execução em três etapas

1. **Estrutura visual e tokens** — navegação, hierarquia de Hoje, blocos, espaçamento e sheets.
2. **Usabilidade e microcopy** — fluxos críticos, feedback, estados vazios, erros, foco e movimento reduzido.
3. **Blindagem de dados e permissões** — prévia/undo, validação de importações, consentimento e segurança antes de qualquer integração.

## 10. Critérios de aceite mensuráveis

### Navegação

- Cinco destinos completamente visíveis, com rótulos, em 320, 360, 375, 390 e 430 px de largura.
- Nenhum overflow horizontal da página nesses viewports.
- O destino ativo é identificado por texto/ícone/estado programático, não apenas por cor.
- Ao sair e voltar a uma seção, filtro e posição relevante são preservados.
- Todas as 11 capacidades atuais continuam alcançáveis na nova arquitetura.

### Dashboard

- O primeiro viewport comunica: valor disponível, próximo compromisso e principal ação/atenção.
- O cálculo do disponível pode ser aberto e explicado sem consultar documentação externa.
- Projeções exibem premissas e são identificadas como estimativas.
- Métricas secundárias não deslocam o valor principal nem criam uma grade de KPIs equivalentes.

### Formulários e sheets

- O CTA principal permanece totalmente alcançável e visível quando aplicável.
- Nenhum campo ou indicador de foco fica totalmente encoberto por rodapé fixo.
- Testes em aparelho físico com teclado virtual, safe-area, rotação e zoom/texto ampliado.
- Erros aparecem junto ao campo, descrevem o problema e indicam a correção.
- Ações destrutivas ou financeiras têm confirmação ou recuperação apropriada.

### Acessibilidade e movimento

- Conformidade WCAG 2.2 AA verificada nos fluxos alterados, incluindo contraste, reflow, teclado, foco e mensagens de status.
- Alvos interativos atendem ao mínimo aplicável; adotar 44 × 44 px como meta de conforto quando possível.
- `prefers-reduced-motion` remove efeitos decorativos e fornece alternativa aos semânticos.
- Nenhuma animação bloqueia entrada, leitura ou conclusão de tarefa.
- Toasts de sucesso/erro são anunciados por tecnologia assistiva sem roubar foco.

### UX writing

- Os termos “Cockpit”, “Molde Fixo”, “Fatiador”, “Quitar Conta” e “Estornar Baixa” saem dos fluxos principais.
- Botões usam verbos e descrevem o resultado.
- Estados vazios dos fluxos principais têm contexto, benefício e próximo passo.
- Alertas informam o que aconteceu e qual ação resolve, sem julgar o usuário.

## 11. O desktop vem depois — mas já tem direção

Depois de validar a arquitetura mobile, o desktop deve usar **a mesma organização semântica**, com navegação lateral ou rail adaptativo:

- **Hoje:** coluna principal com disponível e ritmo; coluna contextual com vencimentos e ação sugerida.
- **Gastos/Planejar:** lista ou tabela principal + painel de detalhe, evitando abrir modais para toda inspeção.
- **Patrimônio:** gráfico de evolução com composição por contas e investimentos abaixo.
- **Mais:** configurações e ferramentas ocasionais, sem ocupar espaço nobre.

Não se deve apenas alargar os cards do telefone. O desktop ganha comparação, densidade e contexto; o telefone mantém prioridade e ação.

## 12. Recomendação final

O “design primoroso” do FinTrack deve vir da combinação de quatro coisas:

1. **Menos escolhas no mesmo nível.**
2. **Uma resposta financeira principal por tela.**
3. **Feedback imediato, reversível e acessível.**
4. **Palavras humanas e consistentes.**

A primeira entrega de implementação deve conter somente **navegação + Hoje + sheets + microcopy crítica + baseline de acessibilidade**. Animações mais ricas, insights avançados e integrações entram depois, sobre uma estrutura que já funciona bem sem elas.
