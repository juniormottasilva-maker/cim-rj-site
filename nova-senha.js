/* CIM-RJ — define uma senha nova a partir de um link de uso único. */
(function () {
  const $ = (id) => document.getElementById(id);
  const token = location.hash.slice(1);
  history.replaceState(null, "", location.pathname); // tira o código da barra de endereço
  const erro = (t) => { $("err").textContent = t; $("err").style.display = "block"; };
  if (!token) { $("f").style.display = "none"; return erro("Link incompleto. Peça um link novo."); }

  $("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("s1").value !== $("s2").value) return erro("As duas senhas estão diferentes.");
    $("err").style.display = "none"; $("b").disabled = true;
    try {
      const r = await fetch("https://muubogojmtfvbtqfdyew.supabase.co/rest/v1/rpc/cimrj_definir_senha", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: "sb_publishable_D5FT--oWJVFMhAeIGIUsUQ_ro4Minav" },
        body: JSON.stringify({ p_token: token, p_senha: $("s1").value }),
      });
      if (!r.ok) throw new Error(r.status);
      const res = await r.json();
      if (res.ok) {
        $("f").reset(); $("f").style.display = "none";
        $("txt").textContent = "Senha criada! Seu usuário é: " + res.usuario;
      } else erro(res.motivo === "curta" ? "Use entre 10 e 72 caracteres." : "Este link venceu ou já foi usado. Peça um novo.");
    } catch (x) { erro("Erro de conexão. Tente de novo."); }
    $("b").disabled = false;
  });
})();
