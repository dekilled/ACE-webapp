# Formato do SVG exportado pelo Editor cartográfico (versão 1)

Este documento descreve o SVG que o Editor cartográfico gera em **☰ Menu → 🦟 SVG**, para o app das ovitrampas importar. O arquivo `packages/core/test/fixtures/exemplo-editor.svg` é um exemplo real neste formato. O editor fica em `apps/editor-mapas/index.html`.

> **No app das ovitrampas, use `importarMapaSvg(texto)` de `@ovitrampa/core`** (arquivo `packages/core/src/mapa-svg.ts`). Ele já faz tudo o que este documento descreve e devolve quarteirões, bairros, ruas e córregos em lat/lng e em x/y, mais uma `Georreferencia` igual à do resto do app. As seções abaixo servem de referência.

O mesmo arquivo serve para duas coisas:
1. **Desenho:** abre em qualquer navegador e mostra o mapa pronto.
2. **Dados:** traz grupos invisíveis com quarteirões, bairros, ruas e córregos, com atributos e coordenadas, para outro programa ler.

---

## 1. Identificação do arquivo

```xml
<svg xmlns="http://www.w3.org/2000/svg"
     data-formato="editor-cartografico" data-versao="1"
     viewBox="-80 -60 420 390" width="420" height="390">
```

| Atributo | Para que serve |
|---|---|
| `data-formato="editor-cartografico"` | Confirma que o arquivo veio do editor. Recuse ou avise se faltar. |
| `data-versao="1"` | Versão do formato. Se um dia mudar, o número sobe. |
| `viewBox` | Área do desenho, **em coordenadas do SVG** (ver seção 2). |

> Todas as coordenadas `x, y` do arquivo (nos `d` dos `path`, em `data-cx`, `data-cy`) estão nas **mesmas unidades do `viewBox`**. Não use `width` e `height` para contas: eles são só o tamanho de exibição.

---

## 2. Georreferência: `<metadata id="georreferencia">`

É um JSON (com as aspas escapadas como `&quot;`, porque está dentro do XML). Lendo com `DOMParser`, `textContent` já devolve o JSON limpo.

O campo **`tipo`** diz qual conta usar para transformar `x, y` em latitude e longitude.

### 2.1 `tipo: "mercator"` (mapa feito com o Satélite ao vivo, o caso normal)

```json
{"versao":1,"tipo":"mercator","sistema":"WGS84","projecao":"Web Mercator (EPSG:3857)",
 "ox":12768580,"oy":18372254,"z":17}
```

Conta **exata**:

```js
function xyParaLatLon(x, y, g) {           // g = JSON da metadata
  const n = 256 * 2 ** g.z;
  const X = x + g.ox, Y = y + g.oy;
  return {
    lon: X / n * 360 - 180,
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / n))) * 180 / Math.PI,
  };
}

function latLonParaXY(lat, lon, g) {      // para desenhar uma armadilha no mapa
  const n = 256 * 2 ** g.z, s = Math.sin(lat * Math.PI / 180);
  return {
    x: (lon + 180) / 360 * n - g.ox,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - g.oy,
  };
}

// metros por unidade do SVG, perto da latitude lat
const metrosPorUnidade = (lat, g) => 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** g.z;
```

Em Botumirim, com `z = 17`, **1 unidade do SVG ≈ 1,14 m**.

### 2.2 `tipo: "afim"` ou `"perspectiva"` (mapa feito sobre uma foto, com pontos de controle)

Só acontece se o mapa foi desenhado sobre um print com pontos de controle. Com o Satélite ao vivo, ignore esta parte.

```json
{"versao":1,"tipo":"afim","a":...,"b":...,"c":...,"d":...,"e":...,"f":..., "perspectiva":false, ...}
```

- **afim:** `lon = a*x + b*y + c` e `lat = d*x + e*y + f`
- **perspectiva:** o objeto `perspectiva` traz `a1,b1,c1,a2,b2,c2,g,h`:
  `lon = (a1*x + b1*y + c1) / (g*x + h*y + 1)` e `lat = (a2*x + b2*y + c2) / (g*x + h*y + 1)`
- Se existir `correcao_local` diferente de `false`, a fórmula é só aproximada. Os atributos `data-lat` e `data-lon` dos grupos de dados continuam exatos.

**Dica:** sempre que precisar só do centro de um quarteirão, use os `data-lat` e `data-lon` que já vêm prontos (seção 3). Assim o app nem precisa das fórmulas.

---

## 3. Grupos de dados (invisíveis): `<g id="dados" display="none">`

É aqui que o app das ovitrampas deve ler. As formas são sempre `path` com **apenas `M`, `L` e `Z`** (sem curvas), já com as curvas das ruas convertidas em pontos.

### 3.1 Quarteirões: `#dados-quarteiroes`

```xml
<path id="quarteirao-b200" d="M0 0L90 0L90 80L0 80Z"
      data-numero="1" data-bairro="Centro" data-manual="0"
      data-cx="45" data-cy="40"
      data-lat="-16.8644097" data-lon="-43.0075157"/>
```

| Atributo | Conteúdo |
|---|---|
| `id` | Identificador interno do quarteirão (`quarteirao-…`). Muda se o quarteirão for apagado e refeito. |
| `d` | Contorno do quarteirão, em coordenadas do SVG. |
| `data-numero` | Número do quarteirão (texto, pode vir vazio se ainda não foi numerado). |
| `data-bairro` | Nome do bairro onde fica o centro do quarteirão (vazio se nenhum). |
| `data-manual` | `1` se foi desenhado à mão (quarteirão aberto), `0` se foi detectado pelas ruas. |
| `data-cx`, `data-cy` | Centro do quarteirão, em coordenadas do SVG. |
| `data-lat`, `data-lon` | Centro do quarteirão, em graus (WGS84, 7 casas). |

> Use **`data-numero`** como chave para cruzar com as fichas de campo, não o `id`.

### 3.2 Bairros: `#dados-bairros`

```xml
<path id="bairro-h1" d="M-20 -20L290 -20L290 250L-20 250Z"
      data-nome="Centro" data-cor="#f4a261"
      data-lat="-16.8651797" data-lon="-43.0065501"/>
```

`data-lat` e `data-lon` são o centro do bairro.

### 3.3 Córregos e rios: `#dados-hidrografia`

```xml
<path id="agua-w1" d="M-40 280L...L300 290" data-nome="Córrego do Cedro" data-tipo="corrego"/>
```

`data-tipo` é `corrego` ou `rio`. É uma linha aberta (sem `Z`).

### 3.4 Ruas: `#eixos-das-ruas` (fora do grupo `dados`, mas com traço transparente)

Uma linha central por rua, com todos os trechos da mesma rua emendados:

```xml
<g id="rua-1" data-nome="Rua São José" data-tipos="rua">
  <title>Rua São José</title>
  <path d="M0 0L...L270 0" stroke-width="8"/>
</g>
```

| Atributo | Conteúdo |
|---|---|
| `data-nome` | Nome da rua (vazio se ainda não tem nome). |
| `data-tipos` | Tipos dos trechos, separados por vírgula: `rua`, `avenida`, `travessa`, `ponte`, `canteiro`. |
| `stroke-width` | Largura da rua em unidades do SVG (multiplique por `metrosPorUnidade` para ter metros). |

Uma rua pode ter mais de um `path`, quando os trechos não formam uma linha só (por exemplo, uma rua em "T" com o mesmo nome).

---

## 4. Grupos visuais (só para mostrar)

Estes grupos desenham o mapa bonito. O app pode simplesmente exibir o SVG inteiro como fundo e **não precisa ler** nenhum deles:

`bairros`, `quarteiroes`, `hidrografia`, `ruas`, `nomes`, `numeracao`, `nomes-bairros`.

Um grupo some do arquivo se a camada estava desligada no editor na hora de exportar.

---

## 5. Exemplo de leitura (JavaScript, no navegador)

```js
async function importarMapa(arquivo) {
  const texto = await arquivo.text();
  const doc = new DOMParser().parseFromString(texto, 'image/svg+xml');
  const svg = doc.documentElement;

  if (svg.getAttribute('data-formato') !== 'editor-cartografico')
    throw new Error('Este SVG não veio do Editor cartográfico');

  const meta = doc.getElementById('georreferencia');
  const geo = meta ? JSON.parse(meta.textContent) : null;   // pode ser null se não foi georreferenciado

  const pontos = d => (d.match(/-?\d+(\.\d+)?/g) || []).map(Number)
    .reduce((a, v, i) => (i % 2 ? a[a.length - 1].y = v : a.push({ x: v, y: 0 }), a), []);

  const quarteiroes = [...doc.querySelectorAll('#dados-quarteiroes path')].map(p => ({
    numero: p.getAttribute('data-numero'),
    bairro: p.getAttribute('data-bairro'),
    manual: p.getAttribute('data-manual') === '1',
    centro: { lat: +p.getAttribute('data-lat'), lon: +p.getAttribute('data-lon') },
    contorno: pontos(p.getAttribute('d')),              // em coordenadas do SVG
  }));

  const ruas = [...doc.querySelectorAll('#eixos-das-ruas > g')].map(g => ({
    nome: g.getAttribute('data-nome'),
    tipos: g.getAttribute('data-tipos').split(','),
    linhas: [...g.querySelectorAll('path')].map(p => pontos(p.getAttribute('d'))),
  }));

  return { svgTexto: texto, viewBox: svg.getAttribute('viewBox'), geo, quarteiroes, ruas };
}
```

> Os elementos lidos com `DOMParser` como `image/svg+xml` nem sempre têm `dataset`. Por isso o exemplo usa `getAttribute('data-…')`, que funciona sempre.

---

## 6. Ideia para a grade (uma armadilha por célula)

O lado da célula deve seguir o espaçamento combinado com a coordenação. No core ele é `ESPACAMENTO_M` (hoje 300 m, com raio de área `RAIO_AREA_M` de 150 m).

1. **Metros:** converta tudo para metros locais. Com `tipo: "mercator"`, basta multiplicar `x` e `y` por `metrosPorUnidade(lat do centro, geo)`. Em uma cidade pequena o erro é desprezível.
2. **Grade:** cubra a área dos quarteirões com quadrados do tamanho do espaçamento.
3. **Células úteis:** guarde só as células que tocam algum quarteirão.
4. **Ponto sugerido:** em cada célula, escolha o quarteirão cujo centro está **mais perto do centro da célula**. A armadilha vai para esse quarteirão.
5. **Ajuste em campo:** deixe o agente mover a armadilha (o morador pode não aceitar) e guarde a coordenada final com `xyParaLatLon`.

Para desenhar a armadilha por cima do mapa, use `latLonParaXY` e coloque um `<circle>` nessas coordenadas, dentro do mesmo `viewBox`.

---

## 7. Regras de compatibilidade

- Leia sempre pelo **`id`** dos grupos (`dados-quarteiroes`, `eixos-das-ruas`…), nunca pela ordem dos elementos.
- Ignore atributos e grupos desconhecidos: versões futuras podem acrescentar coisas novas sem quebrar o app.
- Se `data-versao` for maior que a que o app conhece, avise o usuário, mas tente importar mesmo assim.
