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
