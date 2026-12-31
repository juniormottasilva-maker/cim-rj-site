"""Robô do CIM-RJ: coleta licitações abertas (PNCP) e indicadores (Banco Central).

Só usa fontes oficiais e gratuitas. Regra de ouro: erro não é zero. Se uma cidade
falhar, mantém o último dado bom dela e marca "consultado": false.
"""
import json, re, sys, time, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

BRT = timezone(timedelta(hours=-3))
AGORA = datetime.now(BRT)
PASTA = Path(__file__).resolve().parent.parent / "dados"
CIDADES = [
    ("Campos dos Goytacazes", 3301009, "Norte"), ("Macaé", 3302403, "Norte"),
    ("São João da Barra", 3305000, "Norte"), ("Quissamã", 3304151, "Norte"),
    ("São Fidélis", 3304805, "Norte"), ("Conceição de Macabu", 3301405, "Norte"),
    ("Carapebus", 3300936, "Norte"), ("Cardoso Moreira", 3301157, "Norte"),
    ("São Francisco de Itabapoana", 3304755, "Norte"), ("Itaperuna", 3302205, "Noroeste"),
    ("Santo Antônio de Pádua", 3304706, "Noroeste"), ("Bom Jesus do Itabapoana", 3300605, "Noroeste"),
    ("Varre-Sai", 3306156, "Noroeste"), ("Miracema", 3303005, "Noroeste"),
    ("Cambuci", 3300902, "Noroeste"), ("Aperibé", 3300159, "Noroeste"),
    ("Itaocara", 3302106, "Noroeste"), ("Natividade", 3303104, "Noroeste"),
    ("Porciúncula", 3304102, "Noroeste"), ("Laje do Muriaé", 3302304, "Noroeste"),
    ("São José de Ubá", 3305133, "Noroeste"), ("Italva", 3302056, "Noroeste"),
]
# A primeira categoria que combinar vale. É uma triagem por palavras, não análise.
CATEGORIAS = [
    ("Obras e engenharia", "obra, construcao, pavimenta, engenharia, reforma, infraestrutura, anel viario, drenagem, recapeamento, urbaniza"),
    ("Alimentação", "genero alimenticio, generos alimenticios, generos a, merenda, cesta basica, cestas basicas, hortifruti, refeico, lanche, achocolatado, bolo, agua mineral, aliment"),
    ("Saúde", "saude, hospital, medicament, medico, odonto, exame, cirurg, enfermagem, dieta, ambulancia, laborator, farmac, teste rapido, testes rapidos, funerario, protetor solar"),
    ("Tecnologia", "software, sistema integrado, informatica, notebook, computador, internet, monitores, nuvem, impressora, tecnolog, digital"),
    ("Eventos e cultura", "evento, show, trio eletrico, palco, cultura, carnaval, artistic, festiv"),
    ("Veículos e transporte", "veiculo, transporte, combustive, pneu, onibus, caminhao, motocicleta"),
    ("Educação", "escolar, escolares, escola, educac, creche, didatic, pedagogic, ensino, esporte"),
    ("Equipamentos e mobiliário", "mobiliario, eletrodomestic, equipamento, bebedouro, ar condicionado, material permanente, materiais permanentes, eletronicos"),
    ("Materiais e uniformes", "uniforme, fardamento, material de, materiais de, cama, placa, artigos"),
    ("Serviços", "servico, credenciamento, contratacao, locacao, prospeccao, parceria"),
]


def baixar(url, tentativas=4):
    for i in range(tentativas):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "CIM-RJ robo (cim-rj-site.netlify.app)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                if r.status == 204:
                    return None
                corpo = r.read()
                return json.loads(corpo) if corpo.strip() else None
        except Exception as e:
            print(f"  tentativa {i + 1} falhou: {e}", file=sys.stderr)
            if i + 1 == tentativas:
                raise
            time.sleep(5 * (i + 1))


def ler(nome):
    try:
        return json.loads((PASTA / nome).read_text("utf-8"))
    except (FileNotFoundError, ValueError):
        return {}


def gravar(nome, dados):
    PASTA.mkdir(exist_ok=True)
    (PASTA / nome).write_text(json.dumps(dados, ensure_ascii=False, indent=1) + "\n", "utf-8")


def categoria(texto):
    limpo = " " + re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFD", texto.lower()).encode("ascii", "ignore").decode())
    for nome, palavras in CATEGORIAS:
        if any(" " + p in limpo for p in palavras.split(", ")):
            return nome
    return "Outros"


def aberta(item):
    return item["prazo"] > AGORA.strftime("%Y-%m-%dT%H:%M:%S")


def link_seguro(u):
    return u if isinstance(u, str) and u.startswith("https://") else None


def cidade(nome, codigo, regiao):
    itens, pagina, total = [], 1, 1
    while pagina <= total:
        q = urllib.parse.urlencode({"dataFinal": (AGORA + timedelta(days=90)).strftime("%Y%m%d"), "uf": "RJ",
                                    "codigoMunicipioIbge": codigo, "pagina": pagina, "tamanhoPagina": 50})
        d = baixar("https://pncp.gov.br/api/consulta/v1/contratacoes/proposta?" + q) or {}
        total = d.get("totalPaginas") or 1
        for c in d.get("data") or []:
            # a lista de "abertas" traz itens revogados e suspensos misturados
            if c.get("situacaoCompraNome") != "Divulgada no PNCP" or not c.get("dataEncerramentoProposta"):
                continue
            objeto = re.sub(r"^\[[^\]]+\]\s*-?\s*", "", " ".join((c.get("objetoCompra") or "").split())).strip(" :-“”\"")
            o = c["orgaoEntidade"]
            itens.append({
                "id": c["numeroControlePNCP"], "cidade": nome, "regiao": regiao, "objeto": objeto,
                "orgao": o["razaoSocial"].strip(), "modalidade": c.get("modalidadeNome"),
                "valor": c.get("valorTotalEstimado") or None, "publicado": (c.get("dataPublicacaoPncp") or "")[:10],
                "prazo": c["dataEncerramentoProposta"], "categoria": categoria(objeto),
                "link": f"https://pncp.gov.br/app/editais/{o['cnpj']}/{c['anoCompra']}/{c['sequencialCompra']}",
                "disputa": link_seguro(c.get("linkSistemaOrigem")),
            })
        pagina += 1
        time.sleep(1)
    return itens


def licitacoes():
    antes = ler("licitacoes.json")
    status_antes = {c["nome"]: c for c in antes.get("cidades", [])}
    itens, cidades = {}, []
    for nome, codigo, regiao in CIDADES:
        print(nome)
        try:
            novos = [i for i in cidade(nome, codigo, regiao) if aberta(i)]
            ok, quando = True, AGORA.isoformat(timespec="minutes")
        except Exception as e:
            print(f"  NÃO CONSULTADO: {e}", file=sys.stderr)
            novos = [i for i in antes.get("itens", []) if i["cidade"] == nome and aberta(i)]
            ok, quando = False, status_antes.get(nome, {}).get("ultima_consulta")
        unicos = {}  # o mesmo edital às vezes é publicado duas vezes
        for i in novos:
            chave = (i["valor"], i["prazo"], unicodedata.normalize("NFD", i["objeto"].lower()).encode("ascii", "ignore")[:60])
            unicos.setdefault(chave, i)
        novos = list(unicos.values())
        itens.update({i["id"]: i for i in novos})
        cidades.append({"nome": nome, "regiao": regiao, "consultado": ok, "ultima_consulta": quando, "abertas": len(novos)})
        time.sleep(1)
    n = sum(c["consultado"] for c in cidades)
    print(f"{n} de {len(cidades)} cidades consultadas, {len(itens)} licitações abertas")
    if n == 0:
        return False
    gravar("licitacoes.json", {"atualizado_em": AGORA.isoformat(timespec="minutes"),
                               "fonte": "Portal Nacional de Contratações Públicas (PNCP)",
                               "cidades": cidades, "itens": sorted(itens.values(), key=lambda i: i["prazo"])})
    return True


def indicadores():
    antes = {i["id"]: i for i in ler("indicadores.json").get("itens", [])}
    saida = []
    for id_, serie, nome, unidade in [("selic", 432, "Taxa Selic", "% ao ano"), ("dolar", 1, "Dólar comercial (venda)", "R$"),
                                      ("ipca", 13522, "Inflação em 12 meses (IPCA)", "%")]:
        try:
            q = {"formato": "json", "dataInicial": (AGORA - timedelta(days=120)).strftime("%d/%m/%Y"), "dataFinal": AGORA.strftime("%d/%m/%Y")}
            d = baixar(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{serie}/dados?" + urllib.parse.urlencode(q))
            dia = lambda x: "-".join(reversed(x["data"].split("/")))
            saida.append({"id": id_, "nome": nome, "unidade": unidade, "valor": float(d[-1]["valor"]), "referencia": dia(d[-1]),
                          "anterior": next((float(x["valor"]) for x in reversed(d) if x["valor"] != d[-1]["valor"]), None)})
        except Exception as e:
            print(f"indicador {nome} NÃO CONSULTADO: {e}", file=sys.stderr)
            if id_ in antes:
                saida.append(antes[id_])
    if saida:
        gravar("indicadores.json", {"atualizado_em": AGORA.isoformat(timespec="minutes"), "fonte": "Banco Central do Brasil (SGS)", "itens": saida})


if __name__ == "__main__":
    indicadores()
    sys.exit(0 if licitacoes() else 1)
