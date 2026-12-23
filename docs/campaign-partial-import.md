# Importação parcial de campanhas

Abra a campanha desejada e clique em **Importar** junto de Sessões / Pastas. Escolha um JSON com o formato abaixo. Não é necessário exportar/importar o ZIP completo.

- Adicionar capítulo(s): mantém os capítulos e cenários anteriores.
- Acrescentar seção: concatena HTML sanitizado ao capítulo escolhido.
- Substituir texto: substitui apenas título/subtítulo/texto (quando aplicável), preservando ID, cenários e vínculos.
- Apenas registros: adiciona NPCs, fichas, quests e eventos sem alterar capítulos.
- IDs existentes são reaproveitados se o tipo coincidir, preservando inclusive o nome atual do registro. Caso contrário, a procura por nome normalizado e tipo precisa ser única. Dados existentes (inventário, PV, estoque, progresso de quest) não são substituídos.
- Uma ameaça nova exige ficha completa em `fichas`. NPCs sem estatísticas podem ser cadastrados sem ficha. Referências ausentes são rejeitadas antes de gravar.
- HTML aceita parágrafos, títulos, tabelas, ênfase, cores em estilo inline e `data-rpg-ref="npc:ID"` / `data-rpg-ref="sheet:ID"`. O editor também identifica automaticamente nomes de NPCs cadastrados.
- Imagens, mapas e estados de cenários continuam no backup completo. A importação parcial não altera esses recursos.
- Use `texto` e opcionalmente `monstrosVinculados` na raiz para importar apenas uma seção, em vez de `sessoes`.

Exemplo:
```json
{
  "format":"RPG-Systema-chapter",
  "version":1,
  "sessoes":[{"id":"cap_10","titulo":"Capítulo 10","subtitulo":"As Marés","texto":"<h2>Ato I — O Porto</h2><p><span data-rpg-ref=\"npc:ormund\">Ormund</span> pede ajuda.</p>","monstrosVinculados":[]}],
  "npcs":[{"id":"ormund","nome":"Ormund","tipo":"NPC","local":"Beliham","relacao":"Neutro","notas":"Administrador do porto."}],
  "fichas":[],
  "quests":[],
  "eventos":[]
}
```

## Trocar uma missão ou um evento em JSON

Em **Quests** ou **Eventos**, use o ícone de download na linha do registro. Também há um botão de exportação nos detalhes. Uma missão leva todas as suas descendentes, mesmo quando a árvore está recolhida ou filtrada. Para enviar só uma subquest, exporte diretamente a linha dela.

1. Edite os textos no JSON mantendo os IDs e a estrutura do arquivo.
2. Na campanha de destino, use **Importar missão** ou **Importar evento** na aba correspondente.
3. Confira na prévia quais registros serão adicionados ou atualizados. Se um ID já existir, escolha entre atualizar mantendo o status local ou criar uma cópia com novos IDs. Os vínculos internos da cópia apontam para os novos registros. O sistema mantém as missões filhas omitidas no arquivo.
4. Para uma subquest avulsa, selecione a missão superior se a original não existir. A prévia avisa quando será necessário remover vínculos ausentes ou referências de texto ambíguas. Cancele para corrigir o arquivo ou confirme para continuar sem esses vínculos.

O arquivo inclui os textos, o progresso, o prazo e os vínculos por ID. NPCs, fichas, sessões, mapas e outros eventos ficam na campanha original. Para transferir esses dados em conjunto, use o backup da campanha.

Exemplos mínimos na versão 1, com a missão superior em primeiro lugar e um único evento por arquivo.

```json
{
  "format": "RPG-Systema-quest",
  "version": 1,
  "quests": [
    {"id": "q1", "tipo": "Principal", "nome": "O farol", "objetivo": "Acender a chama."},
    {"id": "q2", "tipo": "Subquest", "parentId": "q1", "nome": "Buscar o óleo"}
  ]
}
```

```json
{
  "format": "RPG-Systema-event",
  "version": 1,
  "eventos": [
    {"id": "e1", "nome": "Uma luz na baía", "gatilho": "Ao anoitecer", "notas": "Um barco responde ao sinal do farol."}
  ]
}
```
