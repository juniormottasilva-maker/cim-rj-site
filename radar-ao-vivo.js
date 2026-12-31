/* Radar ao vivo: lê /dados/*.json (gerados pelo robô) e monta a página. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const DIA = 864e5, FUSO = "America/Sao_Paulo";
  const quando = (s) => new Date(s + "-03:00");
  const chaveDia = (d) => d.toLocaleDateString("sv-SE", { timeZone: FUSO });
  const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const curto = (v) => v >= 1e6 ? "R$ " + (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: v >= 1e8 ? 0 : 1 }) + " mi" : reais(v);
  const simples = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  // textos em CAIXA ALTA viram frase normal, devolvendo a maiúscula de cidades e siglas
  let nomes = [];
  const frase = (s) => {
    if (s !== s.toUpperCase()) return s;
    let t = s.charAt(0) + s.slice(1).toLowerCase();
    nomes.forEach((n) => { t = t.split(n.toLowerCase()).join(n); });
    return t.replace(/\b(rj|mei|osc|sus|pnae|cnpj|epi|led|ubs|cras|creas|iff|srp)\b/g, (x) => x.toUpperCase());
  };
  const titulo = (s) => s !== s.toUpperCase() ? s : s.toLowerCase().replace(/[^\s.\-\/]+/g, (p) => /^(de|da|do|das|dos|e|a|o|em|para)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1));

  const pegar = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  pegar("/dados/indicadores.json").then((d) => d.itens.forEach((i) => {
    const c = el("div"), n = i.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const ref = i.referencia.split("-");
    c.append(el("small", "", i.nome), el("span", "num", i.unidade === "R$" ? "R$ " + n : n + i.unidade),
      el("small", "", "Referência: " + (i.id === "ipca" ? ref[1] + "/" + ref[0] : ref[2] + "/" + ref[1] + "/" + ref[0])));
    $("ind").append(c);
  })).catch(() => $("ind").append(el("p", "sub", "Indicadores indisponíveis agora.")));

  let dados;
  try { dados = await pegar("/dados/licitacoes.json"); }
  catch (e) { $("atual").textContent = "Não foi possível carregar o radar agora. Tente de novo em instantes."; $("atual").classList.add("velho"); return; }

  nomes = dados.cidades.map((c) => c.nome);
  const agora = new Date(), feito = new Date(dados.atualizado_em);
  const itens = dados.itens.map((i) => ({ ...i, fim: quando(i.prazo) })).filter((i) => i.fim > agora);
  const velho = agora - feito > 1.5 * DIA;
  $("atual").textContent = (velho ? "Atenção: última atualização em " : "Atualizado em ") + feito.toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
  $("atual").classList.toggle("velho", velho);

  const ok = dados.cidades.filter((c) => c.consultado).length, semana = itens.filter((i) => i.fim - agora < 7 * DIA).length;
  const semValor = itens.filter((i) => !i.valor).length;
  [[itens.length, "licitações abertas"], [curto(itens.reduce((s, i) => s + (i.valor || 0), 0)), "em valor estimado" + (semValor ? ` (${semValor} sem valor informado)` : "")],
   [semana, "fecham em 7 dias"], [ok + " de " + dados.cidades.length, "cidades consultadas"]].forEach(([n, t]) => { const d = el("div"); d.append(el("span", "num", n), el("span", "", t)); $("nums").append(d); });

  dados.cidades.forEach((c) => {
    const li = el("li"), n = itens.filter((i) => i.cidade === c.nome).length;
    li.append(el("span", "", c.nome), c.consultado ? el("span", n ? "mono" : "mono zero", n || "nenhuma") : el("span", "falha", "não consultada"));
    $("cidades").append(li);
  });

  const f = { busca: "", cidade: "", categoria: "", ordem: "prazo", dia: "" };
  let limite = 12;
  const opcoes = (id, todos, chave) => {
    const cont = {}; itens.forEach((i) => (cont[i[chave]] = (cont[i[chave]] || 0) + 1));
    $(id).append(new Option(todos, ""), ...Object.keys(cont).sort((a, b) => a.localeCompare(b, "pt-BR")).map((k) => new Option(`${k} (${cont[k]})`, k)));
  };
  opcoes("cidade", "Todas", "cidade"); opcoes("categoria", "Todos", "categoria");

  const porDia = {}; itens.forEach((i) => { const k = chaveDia(i.fim); porDia[k] = (porDia[k] || 0) + 1; });
  const maior = Math.max(1, ...Object.values(porDia));
  for (let n = 0; n < 35; n++) {
    const d = new Date(agora.getTime() + n * DIA), k = chaveDia(d), q = porDia[k] || 0, b = el("button", "dia" + (n < 7 ? " urg" : ""));
    b.type = "button"; b.dataset.dia = k; b.disabled = !q; b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", `${d.toLocaleDateString("pt-BR", { timeZone: FUSO, day: "numeric", month: "long" })}: ${q} fecham`);
    const barra = el("i"); barra.style.height = (q ? 10 + (q / maior) * 70 : 3) + "px";
    b.append(el("b", "", q || "\u00a0"), barra, el("span", "", k.slice(8) + "/" + k.slice(5, 7)));
    b.onclick = () => { f.dia = f.dia === k ? "" : k; limite = 12; desenhar(); };
    $("regua").append(b);
  }

  function filtrados() {
    const termo = simples(f.busca.trim());
    return itens.filter((i) => (!f.cidade || i.cidade === f.cidade) && (!f.categoria || i.categoria === f.categoria) && (!f.dia || chaveDia(i.fim) === f.dia)
      && (!termo || simples(i.objeto + " " + i.orgao + " " + i.cidade + " " + i.categoria).includes(termo)))
      .sort((a, b) => f.ordem === "valor" ? (b.valor || 0) - (a.valor || 0) : f.ordem === "novo" ? b.publicado.localeCompare(a.publicado) : a.fim - b.fim);
  }
  function botao(texto, url, cls) { const a = el("a", "btn " + cls, texto); a.href = url; a.target = "_blank"; a.rel = "noopener"; return a; }
  function cartao(i) {
    const art = el("article", "item"), a = el("div"), l = el("div", "lado"), texto = frase(i.objeto), dias = Math.floor((new Date(chaveDia(i.fim)) - new Date(chaveDia(agora))) / DIA);
    a.append(el("div", "onde mono", `${i.cidade} · ${i.categoria}`), el("h3", "", texto.length > 150 ? texto.slice(0, 150).replace(/\s\S*$/, "") + "…" : texto), el("div", "org", `${titulo(i.orgao)} · ${i.modalidade}`));
    if (texto.length > 150) { const d = el("details"); d.append(el("summary", "", "Ler o objeto completo"), el("p", "", texto)); a.append(d); }
    const ac = el("div", "acoes"); ac.append(botao("Ver edital oficial", i.link, "cheio")); if (i.disputa) ac.append(botao("Portal da disputa", i.disputa, "")); a.append(ac);
    l.append(i.valor ? el("div", "num", reais(i.valor)) : el("div", "sem", "Valor não informado"),
      el("div", "prazo mono" + (dias < 7 ? " urg" : ""), (dias === 0 ? "Fecha hoje" : dias === 1 ? "Fecha amanhã" : `Fecha em ${dias} dias`)),
      el("div", "prazo mono", i.fim.toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })));
    art.append(a, l); return art;
  }
  function desenhar() {
    const r = filtrados();
    $("lista").replaceChildren(...r.slice(0, limite).map(cartao));
    if (!r.length) $("lista").append(el("p", "vazio", "Nada aberto com esses filtros. Limpe os filtros ou tente outra palavra."));
    $("conta").textContent = r.length === 1 ? "1 oportunidade" : r.length + " oportunidades";
    $("mais").hidden = r.length <= limite; $("limpar").hidden = !(f.busca || f.cidade || f.categoria || f.dia);
    document.querySelectorAll(".dia").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dia === f.dia)));
  }
  ["busca", "cidade", "categoria", "ordem"].forEach((id) => $(id).addEventListener("input", (e) => { f[id] = e.target.value; limite = 12; desenhar(); }));
  $("mais").onclick = () => { limite += 12; desenhar(); };
  $("limpar").onclick = () => { Object.assign(f, { busca: "", cidade: "", categoria: "", dia: "" }); ["busca", "cidade", "categoria"].forEach((i) => ($(i).value = "")); desenhar(); };
  $("baixar").onclick = () => {
    // aspas + proteção para o Excel não executar texto como fórmula
    const cel = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const linhas = [["Cidade", "Setor", "Objeto", "Órgão", "Modalidade", "Valor estimado", "Prazo", "Link"], ...filtrados().map((i) => [i.cidade, i.categoria, i.objeto, i.orgao, i.modalidade, i.valor ? i.valor.toFixed(2).replace(".", ",") : "não informado", i.fim.toLocaleString("pt-BR", { timeZone: FUSO }), i.link])];
    const a = el("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + linhas.map((l) => l.map(cel).join(";")).join("\r\n")], { type: "text/csv" }));
    a.download = "radar-cim-rj-" + chaveDia(agora) + ".csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  desenhar();
})();
