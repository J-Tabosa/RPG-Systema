# Changelog

## 2.2.1 — 2026-12-16

- Barra de pesquisa fixa nos cabeçalhos das ferramentas, resultados inline e Favoritos centralizados no início.
- Eventos com narrativa ampla e painel lateral de informações; cards do Bestiário sem altura fixa.
- Atlas com contagem e lista de encontros, ND e edição de habitats nos dois módulos.
- Diário em linha do tempo por data, sessão e horário separados; recuperação de resultados antigos sem data inventada.

## 2.2 — 2026-12-16

- Avisos em modais, busca inline, perfil no menu e melhorias responsivas.
- Capítulos: ordenação por arraste ou botões, exportação JSON, impressão/PDF, busca, prévia de importação e histórico persistente.
- NPCs: estado, relações, rede, ficha rápida, importação/exportação e aviso de nomes semelhantes.
- Comércio: estoque, negociação, vendas de inventário, histórico e platina; transferências transacionais.
- Quests e eventos: prazos, gatilhos, NPCs, dependências e eventos em tabela.
- Atlas: encontros comuns em locais e pontos de interesse. Diário: calendário, descansos, mortes e resultados de missões.
- Bestiário: variantes, filtros, localização e dificuldade estimada de encontros no Tracker (D&D 5e 2014).
- Base: grid de salas expansível, NPCs e baús com transferências de inventário.
- Dados adicionais são opcionais; mantém os formatos anteriores. A exportação parcial não transporta imagens e mapas. A base e o calendário permanecem locais ao navegador.

## 2.1.1 — 2026-12-16

- Pesquisa geral local com links para registros, favoritos na página inicial e alternância rápida entre perfis.
- Página Configurações: tema, névoa ambiente, modo desempenho, armazenamento, backups e changelog pesquisável.
- PWA instalável com cache versionado dos recursos locais; atualizações aguardam o fechamento das abas antigas.
- Backup geral ZIP, incluindo registros, imagens, cenários e preferências selecionadas. Restauração apenas em perfil sem dados; não sobrescreve campanhas em uso.
- O funcionamento offline requer uma preparação online inicial. Salas remotas e serviços externos ainda precisam de internet.

## 2.1 — 2026-12-16

### Adições
- Gestor de Campanhas com Atlas Mundial, Diário, Quests hierárquicas, Eventos opcionais, NPCs e Grupos e Bestiário.
- NPCs com localização, vínculos a fichas, profissões, grupos e lojas; compras com atualização de estoque, moedas e inventário.
- Referências clicáveis a NPCs e fichas, reconhecimento de nomes e editor de capítulos com formatação e histórico.
- Importação JSON parcial de capítulos, seções e registros, preservando cenários e reutilizando cadastros existentes.
- Backup ZIP completo com fichas, imagens, mapas e estados de cenário.

### Melhorias e correções
- IndexedDB para fichas, campanhas, pastas e catálogos personalizados; migração transacional dos dados legados.
- Conciliação de edições compatíveis entre abas sem recarregar o Tracker; consumo transacional de recursos de magia e habilidade.
- Identificação de fichas ausentes, mensagens de erro de importação mais claras e opção de reutilização de fichas.
- Aba Resumo removida da navegação interna; resumo geral preservado.
- Testes automatizados de regressão e integração Chromium: 130 testes aprovados no PR #32, incluindo transmissão local, sincronização e importação parcial.

### Limitações
- Armazenamento local ao perfil do navegador; não há sincronização em nuvem.
- A importação parcial não inclui imagens e estados de cenário; use o backup completo.
- Conflitos incompatíveis de edição são rejeitados para preservar os dados já gravados.
- As coleções ainda são serializadas em blocos; otimizações por registro são trabalho futuro.

O histórico de versões anteriores permanece no changelog da página inicial.
