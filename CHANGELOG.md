# Changelog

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
