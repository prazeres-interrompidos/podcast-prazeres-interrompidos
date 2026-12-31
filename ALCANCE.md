# O nosso alcance no mundo

Destaque mensal de países e regiões do projeto, independente das classificações Apple Podcasts. A página inicial mostra exclusivamente as bandeiras e o mês dos dados, sem quantidades, percentagens ou nomes visíveis por país. Os nomes são disponibilizados para tecnologias de assistência. As bandeiras são alinhadas e quebram para novas filas conforme a largura do ecrã.

O resumo público `/api/reach/latest.json` do Observatório é o único ponto de atualização, com `schema_version: 1`, `month: YYYY-MM`, `countries: [códigos ISO de país/região]`, `complete: true` só para meses já fechados e verificados nas fontes. A página não faz qualquer recolha nem calcula contagens. Sem confirmação, dados inválidos ou lista vazia, não mostra o destaque. O mês indicado corresponde aos dados efetivamente publicados; permanece visível até à recolha seguinte, sem inventar posições ou países. A falha temporária de ligação conserva somente o resultado já confirmado na página; não há armazenamento persistente de dados.
A classificação Apple continua em destaque separado abaixo, com Top 10 em Livros/Arte e qualquer posição nacional de 1 a 250 no Top Geral.

Os módulos e estilos mensais são iguais no site e na app. O gerador RSS copia os ficheiros mensais para `public/assets`, inclui o destaque só na página inicial e utiliza a versão de conteúdo nos URLs. A app exibe no modo instalado e deve atualizar a cache do service worker quando os ficheiros mudarem.

Testes: `node --test monthly-reach.test.mjs apple-top10.test.mjs`.
