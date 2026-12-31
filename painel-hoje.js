/* Capa do CIM-RJ: preenche o painel "Hoje na região", a faixa de avisos e as
   listas da capa com os dados que o robô grava todo dia em /dados/*.json.
   Só usa textContent: nada do que vem dos portais vira HTML. */
(function () {
  var FUSO = "America/Sao_Paulo", DIA = 864e5;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function pegar(u) { return fetch(u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function quando(s) { return new Date(s + "-03:00"); }
  function reais(v) { return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }); }
  function curto(v) { return v >= 1e6 ? "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: v >= 1e8 ? 0 : 1 }) + " mi" : reais(v); }
  function dataCurta(d) { return d.toLocaleDateString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" }); }
  function frase(s) {
    if (s !== s.toUpperCase()) return s;
    return (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\b(rj|mei|sus|cnpj|ubs|iff|srp)\b/g, function (x) { return x.toUpperCase(); });
  }
  function encurtar(s, n) { return s.length > n ? s.slice(0, n).replace(/\s\S*$/, "") + "…" : s; }
  function set(id, txt) { var e = $(id); if (e) e.textContent = txt; }

  pegar("/dados/indicadores.json").then(function (d) {
    d.itens.forEach(function (i) {
      var n = i.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      set("ind-" + i.id, i.unidade === "R$" ? "R$ " + n : n + "%");
    });
  }).catch(function () {});

  pegar("/dados/licitacoes.json").then(function (d) {
    var agora = new Date();
    var itens = d.itens.map(function (i) { return Object.assign({}, i, { fim: quando(i.prazo) }); })
      .filter(function (i) { return i.fim > agora; });
    var semana = itens.filter(function (i) { return i.fim - agora < 7 * DIA; });
    var total = itens.reduce(function (s, i) { return s + (i.valor || 0); }, 0);
    var ok = d.cidades.filter(function (c) { return c.consultado; }).length;
    set("hoje-abertas", itens.length);
    set("hoje-valor", curto(total));
    set("hoje-semana", semana.length);
    set("hoje-cidades", ok + "/" + d.cidades.length);
    set("hoje-quando", "Atualizado em " + new Date(d.atualizado_em).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }) + " · fontes oficiais");

    var proximas = itens.slice().sort(function (a, b) { return a.fim - b.fim; });
    var faixa = $("faixa");
    if (faixa && proximas.length) {
      var lista = proximas.slice(0, 8);
      faixa.replaceChildren();
      lista.concat(lista).forEach(function (i) {
        var s = el("span"); s.append(el("b", "", i.cidade.toUpperCase()), document.createTextNode(" · " + encurtar(frase(i.objeto), 60) + (i.valor ? " · " + curto(i.valor) : "") + " · fecha " + dataCurta(i.fim)));
        faixa.append(s);
      });
    }

    var cards = $("semana-lista");
    if (cards) {
      var mostrar = (semana.length >= 3 ? semana : proximas).slice(0, 6);
      cards.replaceChildren.apply(cards, mostrar.map(function (i) {
        var a = el("a", "op"); a.href = i.link; a.target = "_blank"; a.rel = "noopener";
        a.append(el("div", "op-onde", i.cidade + " · " + i.categoria), el("div", "op-obj", encurtar(frase(i.objeto), 110)),
          el("div", "op-rodape", (i.valor ? reais(i.valor) : "Valor não informado") + " · fecha " + dataCurta(i.fim)));
        return a;
      }));
      set("semana-titulo", semana.length >= 3 ? semana.length + " licitações fecham nos próximos 7 dias." : "As próximas licitações a fechar.");
    }

    var amostra = $("amostra-lista");
    if (amostra) {
      var maiores = itens.filter(function (i) { return i.valor; }).sort(function (a, b) { return b.valor - a.valor; }).slice(0, 4);
      amostra.replaceChildren.apply(amostra, maiores.map(function (i) {
        var r = el("div", "dossier-row"), esq = el("span");
        esq.append(el("span", "tag", i.cidade), document.createTextNode(encurtar(frase(i.objeto), 70)));
        r.append(esq, el("span", "mono valor", curto(i.valor)));
        return r;
      }));
    }
  }).catch(function () {
    set("hoje-quando", "Dados indisponíveis agora. Veja o Radar ao vivo.");
  });
})();
