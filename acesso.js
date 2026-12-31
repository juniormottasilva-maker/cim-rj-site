/* CIM-RJ — acesso ao conteúdo de assinante.
   O texto pago NÃO fica nas páginas: vem do banco, só com login válido. */
(function () {
  const URL_BASE = "https://muubogojmtfvbtqfdyew.supabase.co/rest/v1/rpc/";
  const CHAVE = "sb_publishable_D5FT--oWJVFMhAeIGIUsUQ_ro4Minav";
  const slug = document.currentScript.dataset.slug;
  const $ = (id) => document.getElementById(id);

  async function chamar(funcao, dados) {
    const r = await fetch(URL_BASE + funcao, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CHAVE },
      body: JSON.stringify(dados),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.status === 204 ? null : r.json();
  }

  function erro(texto) { $("err").textContent = texto; $("err").style.display = "block"; }

  function mostrar(html) {
    const area = $("content");
    area.innerHTML = html;
    // scripts inseridos assim não rodam sozinhos: recria cada um
    area.querySelectorAll("script").forEach((s) => {
      const novo = document.createElement("script");
      novo.textContent = s.textContent;
      s.replaceWith(novo);
    });
    $("gate").style.display = "none";
    area.style.display = "block";
    if (location.hash) { const alvo = $(location.hash.slice(1)); if (alvo) alvo.scrollIntoView(); }
  }

  async function abrir() {
    const token = sessionStorage.getItem("cimrj_token");
    if (!token) return;
    const res = await chamar("cimrj_ler_conteudo", { p_token: token, p_slug: slug });
    if (res.ok) return mostrar(res.html);
    if (res.motivo === "sessao") {
      sessionStorage.removeItem("cimrj_token");
      return erro("Seu acesso expirou. Entre de novo.");
    }
    erro("Conteúdo indisponível no momento.");
  }

  window.tryUnlock = async function () {
    const usuario = $("user").value.trim().toLowerCase(), senha = $("pw").value, btn = $("btnEntrar");
    if (!usuario || !senha) return erro("Preencha usuário e senha.");
    $("err").style.display = "none"; btn.textContent = "Verificando..."; btn.disabled = true;
    try {
      const res = await chamar("cimrj_entrar", { p_username: usuario, p_password: senha });
      if (res.ok) {
        sessionStorage.setItem("cimrj_token", res.token);
        sessionStorage.setItem("cimrj_user", usuario);
        $("pw").value = "";
        await abrir();
      } else erro(res.motivo === "espera" ? "Muitas tentativas. Aguarde 15 minutos." : "Usuário ou senha incorretos.");
    } catch (e) { erro("Erro de conexão. Tente novamente em instantes."); }
    btn.textContent = "Entrar"; btn.disabled = false;
  };

  window.lock = async function () {
    const token = sessionStorage.getItem("cimrj_token");
    sessionStorage.removeItem("cimrj_token"); sessionStorage.removeItem("cimrj_user");
    try { if (token) await chamar("cimrj_sair", { p_token: token }); } catch (e) {}
    location.href = "/area-restrita";
  };

  $("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") window.tryUnlock(); });
  abrir().catch(() => erro("Erro de conexão. Tente novamente em instantes."));
})();
