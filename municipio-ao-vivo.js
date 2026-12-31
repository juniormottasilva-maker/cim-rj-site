/* Páginas de município: mostra as licitações abertas hoje na cidade,
   lidas do arquivo que o robô atualiza todo dia. Só usa textContent. */
(function () {
  var alvo = document.getElementById("ao-vivo-municipio");
  if (!alvo) return;
  var FUSO = "America/Sao_Paulo";
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function slug(s) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function reais(v) { return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }); }
  function frase(s) {
    var letras = s.replace(/[^A-Za-zÀ-ÿ]/g, ""), maiusculas = letras.replace(/[^A-ZÀ-Þ]/g, "").length;
    if (!letras.length || maiusculas / letras.length < 0.7) return s;
    return s.charAt(0) + s.slice(1).toLowerCase();
  }
  var aqui = location.pathname.split("/").pop().replace(/\.html$/, "");
  fetch("/dados/licitacoes.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
    var cidade = d.cidades.filter(function (c) { return slug(c.nome) === aqui; })[0];
    if (!cidade) return;
    var agora = new Date();
    var itens = d.itens.filter(function (i) { return i.cidade === cidade.nome && new Date(i.prazo + "-03:00") > agora; })
      .sort(function (a, b) { return a.prazo.localeCompare(b.prazo); });
    var quando = new Date(d.atualizado_em).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
    alvo.replaceChildren(el("div", "eyebrow", "Ao vivo · licitações abertas"),
      el("h2", "", itens.length ? itens.length + (itens.length === 1 ? " licitação aberta agora" : " licitações abertas agora") : "Nenhuma licitação aberta hoje"),
      el("p", "sub", cidade.consultado ? "Consultado no Portal Nacional de Contratações Públicas em " + quando + "." : "O portal não respondeu na última consulta. Mostrando o último dado válido."));
    var lista = el("div", "ao-vivo-lista");
    itens.slice(0, 5).forEach(function (i) {
      var a = el("a", "ao-vivo-item"); a.href = i.link; a.target = "_blank"; a.rel = "noopener";
      a.append(el("span", "", (function (s) { return s.length > 140 ? s.slice(0, 140).replace(/\s\S*$/, "") + "…" : s; })(frase(i.objeto))),
        el("span", "mono", (i.valor ? reais(i.valor) : "Valor não informado") + " · fecha " + new Date(i.prazo + "-03:00").toLocaleDateString("pt-BR", { timeZone: FUSO })));
      lista.append(a);
    });
    alvo.append(lista);
    var ver = el("a", "back", "Ver no Radar ao vivo →"); ver.href = "/radar-ao-vivo"; ver.style.display = "inline-block"; ver.style.marginTop = "18px";
    alvo.append(ver);
  }).catch(function () {});
})();
