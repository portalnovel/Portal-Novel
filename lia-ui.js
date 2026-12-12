/* Portal Novel · LIA (chat para todos + painel do ADM). Aditivo: se falhar, o site segue normal. */
(function () {
  "use strict";
  if (window.__pnLia) return; window.__pnLia = true;

  var hist = [], ocupado = false, ehAdm = null, aba = "chat";

  function el(tag, css, txt) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function logado() { try { return !!usuarioLogado; } catch (e) { return false; } }
  function pronto() { return typeof db !== "undefined" && typeof usuarioLogado !== "undefined"; }

  var CSS = "#liaFab{position:fixed;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:420;width:52px;height:52px;border:0;border-radius:50%;background:#FF5E62;color:#fff;font:700 15px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.35);display:none}" +
    "#liaPainel{position:fixed;left:0;right:0;bottom:0;margin:0 auto;max-width:560px;height:78vh;z-index:430;background:#161616;color:#eee;border-radius:18px 18px 0 0;display:none;flex-direction:column;font:15px system-ui;box-shadow:0 -6px 24px rgba(0,0,0,.5)}" +
    "#liaPainel button{font:inherit}#liaTopo{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #2c2c2c}" +
    ".liaAba{border:0;background:#262626;color:#ddd;border-radius:14px;padding:5px 12px}.liaAba.on{background:#FF5E62;color:#fff}" +
    "#liaCorpo{flex:1;overflow:auto;padding:12px 14px}.liaMsg{max-width:86%;margin:0 0 8px;padding:9px 12px;border-radius:14px;white-space:pre-wrap;line-height:1.4}" +
    ".liaMsg.eu{margin-left:auto;background:#FF5E62;color:#fff}.liaMsg.lia{background:#262626}" +
    "#liaForm{display:flex;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid #2c2c2c}" +
    "#liaForm input,.liaCx textarea,.liaCx select{flex:1;border:1px solid #333;background:#0f0f0f;color:#eee;border-radius:12px;padding:10px;font:inherit}" +
    ".liaBtn{border:0;border-radius:12px;background:#FF5E62;color:#fff;padding:9px 14px}.liaBtn.cinza{background:#333}" +
    ".liaCard{background:#202020;border-radius:12px;padding:10px;margin-bottom:8px}.liaCard small{color:#999;display:block;margin-bottom:4px}.liaCx{display:flex;flex-direction:column;gap:8px}";

  function montar() {
    var s = el("style"); s.textContent = CSS; document.head.appendChild(s);
    var f = el("button", "", "LIA"); f.id = "liaFab"; f.setAttribute("aria-label", "Conversar com a LIA"); f.onclick = abrir; document.body.appendChild(f);
    var p = el("div"); p.id = "liaPainel"; document.body.appendChild(p);
  }

  function visibilidade() {
    var f = document.getElementById("liaFab"); if (!f) return;
    // Esconde nas telas que têm campo de mensagem/botão Enviar embaixo (conversa, chat da comunidade, editor)
    // e enquanto o teclado está aberto, para o botão LIA nunca ficar por cima do "Enviar".
    var h = location.hash || "";
    var telaComEnviar = /^#?(conversa|comunidade-|editor|nova|entrar|denunciar)/.test(h);
    var digitando = false;
    try { var a = document.activeElement; digitando = !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.id !== "liaCampo" && !document.getElementById("liaPainel").contains(a); } catch (e) {}
    f.style.display = logado() && !/^#?ler-/.test(h) && !telaComEnviar && !digitando ? "block" : "none";
  }

  function abrir() { var p = document.getElementById("liaPainel"); p.style.display = "flex"; desenhar(); verAdm(); }
  function fechar() { document.getElementById("liaPainel").style.display = "none"; }

  async function verAdm() {
    if (ehAdm !== null) return;
    try { var r = await db.rpc("eh_admin"); ehAdm = r.data === true; } catch (e) { ehAdm = false; }
    if (ehAdm) desenhar();
  }

  function desenhar() {
    var p = document.getElementById("liaPainel"); p.innerHTML = "";
    var topo = el("div"); topo.id = "liaTopo";
    topo.appendChild(el("b", "flex:1", "LIA · assistente do Portal Novel"));
    [["chat", "Conversa"]].concat(ehAdm ? [["adm", "Painel ADM"]] : []).forEach(function (a) {
      var b = el("button", "", a[1]); b.className = "liaAba" + (aba === a[0] ? " on" : ""); b.onclick = function () { aba = a[0]; desenhar(); }; topo.appendChild(b);
    });
    var x = el("button", "border:0;background:none;color:#aaa;font-size:20px", "✕"); x.onclick = fechar; topo.appendChild(x);
    p.appendChild(topo);
    var corpo = el("div"); corpo.id = "liaCorpo"; p.appendChild(corpo);
    if (aba === "adm" && ehAdm) painelAdm(corpo); else chat(p, corpo);
  }

  /* ---------- denunciar resposta (exigência da Google Play para IA) ---------- */
  function botaoDenuncia(m, anterior) {
    var caixa = el("div", "margin:-4px 0 10px 6px;font-size:12px");
    var b = el("button", "border:0;background:none;color:#999;padding:2px 4px", "⚑ Denunciar resposta"); b.setAttribute("aria-label", "Denunciar esta resposta da LIA");
    b.onclick = function () {
      caixa.innerHTML = ""; caixa.appendChild(el("span", "color:#bbb;margin-right:6px", "Motivo:"));
      [["ofensiva", "Ofensiva"], ["perigosa", "Perigosa"], ["outra", "Outra"]].forEach(function (o) {
        var x = el("button", "margin-right:6px;padding:4px 10px", o[1]); x.className = "liaBtn cinza";
        x.onclick = function () {
          caixa.textContent = "Enviando…";
          db.rpc("lia_denunciar", { p_pergunta: anterior && anterior.papel === "eu" ? anterior.texto : "", p_resposta: m.texto, p_motivo: o[0] }).then(function (r) {
            caixa.textContent = r.error ? "Não foi possível enviar agora." : "Denúncia enviada. Obrigado ✓"; caixa.style.color = "#bbb";
          });
        }; caixa.appendChild(x);
      });
    };
    caixa.appendChild(b); return caixa;
  }

  /* ---------- conversa ---------- */
  function chat(p, corpo) {
    corpo.appendChild(el("div", "font-size:12px;color:#999;margin-bottom:10px", "Aqui não é bate-papo livre: a LIA ajuda com leitura, escrita e o Portal Novel."));
    if (!hist.length) hist.push({ papel: "lia", texto: "Oi! Eu sou a LIA 😊 Posso ajudar com ideias de história, recomendações de leitura ou dúvidas do Portal Novel." });
    hist.forEach(function (m, i) {
      var bolha = corpo.appendChild(el("div", "", m.texto)); bolha.className = "liaMsg " + (m.papel === "lia" ? "lia" : "eu");
      if (m.papel === "lia" && i > 0 && m.texto !== "…") corpo.appendChild(botaoDenuncia(m, hist[i - 1]));
    });
    corpo.scrollTop = corpo.scrollHeight;
    var form = el("div"); form.id = "liaForm";
    var inp = el("input"); inp.placeholder = "Escreva para a LIA…"; inp.maxLength = 800;
    var bt = el("button", "", "Enviar"); bt.className = "liaBtn";
    function enviar() {
      var t = inp.value.trim(); if (!t || ocupado) return;
      ocupado = true; inp.value = ""; hist.push({ papel: "eu", texto: t }); hist.push({ papel: "lia", texto: "…" }); desenhar();
      db.functions.invoke("lia", { body: { acao: "chat", mensagem: t + (window.PN_I18N && PN_I18N.dicaIA() ? "\n\n(" + PN_I18N.dicaIA() + ")" : ""), idioma: (window.PN_I18N ? PN_I18N.idioma() : "pt"), historico: hist.slice(0, -2).slice(-8) } }).then(function (r) {
        hist.pop(); hist.push({ papel: "lia", texto: (r.data && (r.data.resposta || r.data.erro)) || "A LIA não está disponível agora. Tente de novo em instantes." });
      }).catch(function () { hist.pop(); hist.push({ papel: "lia", texto: "A LIA não está disponível agora." }); })
        .then(function () { ocupado = false; if (document.getElementById("liaPainel").style.display === "flex" && aba === "chat") desenhar(); });
    }
    bt.onclick = enviar; inp.addEventListener("keydown", function (e) { if (e.key === "Enter") enviar(); });
    form.appendChild(inp); form.appendChild(bt); p.appendChild(form);
  }

  /* ---------- painel do ADM ---------- */
  var ROT = { mural: "Mural", sino: "Sino (global)", contatos: "Contatos" };
  async function painelAdm(corpo) {
    corpo.textContent = "Carregando…";
    var r = await db.rpc("lia_painel");
    if (r.error) { corpo.textContent = "Erro: " + r.error.message; return; }
    var d = r.data; corpo.innerHTML = "";
    if (!d.conta_configurada) corpo.appendChild(el("div", "background:#4a2a00;padding:10px;border-radius:10px;margin-bottom:10px", "A conta da LIA ainda não foi configurada (veja o SETUP). Nada será publicado."));

    var pausa = el("div", "display:flex;align-items:center;gap:10px;margin-bottom:12px");
    pausa.appendChild(el("span", "flex:1", d.pausada ? "⏸ Publicações da LIA PAUSADAS" : "▶ LIA publicando normalmente"));
    var bp = el("button", "", d.pausada ? "Retomar" : "Pausar tudo"); bp.className = "liaBtn" + (d.pausada ? "" : " cinza");
    bp.onclick = async function () { await db.rpc("lia_set_pausa", { p: !d.pausada }); painelAdm(corpo); }; pausa.appendChild(bp); corpo.appendChild(pausa);
    corpo.appendChild(el("div", "font-size:12px;color:#999;margin-bottom:12px",
      "Hoje: mural " + d.hoje.mural + "/" + d.limites.mural + " · sino " + d.hoje.sino + "/" + d.limites.sino + " · contatos " + d.hoje.contatos + "/" + d.limites.contatos));

    corpo.appendChild(el("b", "", "Aguardando sua aprovação (" + d.pendentes.length + ")"));
    d.pendentes.forEach(function (x) {
      var c = el("div"); c.className = "liaCard";
      c.appendChild(el("small", "", ROT[x.destino] + " · " + x.tipo)); c.appendChild(el("b", "", x.titulo)); c.appendChild(el("div", "margin:4px 0 8px;white-space:pre-wrap", x.texto));
      var a = el("button", "margin-right:8px", "Aprovar"); a.className = "liaBtn";
      a.onclick = async function () { await db.rpc("lia_decidir", { p_id: x.id, p_aprovar: true }); if (x.destino === "sino") await db.functions.invoke("lia", { body: { acao: "push_publicacao", id: x.id } }); painelAdm(corpo); };
      var n = el("button", "", "Recusar"); n.className = "liaBtn cinza"; n.onclick = async function () { await db.rpc("lia_decidir", { p_id: x.id, p_aprovar: false }); painelAdm(corpo); };
      c.appendChild(a); c.appendChild(n); corpo.appendChild(c);
    });

    var den = d.denuncias || [];
    corpo.appendChild(el("b", "display:block;margin-top:14px", "Denúncias de respostas da LIA (" + den.length + ")"));
    den.forEach(function (x) {
      var c = el("div"); c.className = "liaCard";
      c.appendChild(el("small", "", "Motivo: " + x.motivo + " · " + new Date(x.criado_em).toLocaleString(window.PN_LOCALE ? PN_LOCALE() : "pt-BR")));
      if (x.pergunta) c.appendChild(el("div", "color:#aaa;margin-bottom:4px;white-space:pre-wrap", "Usuário: " + x.pergunta));
      c.appendChild(el("div", "white-space:pre-wrap", "LIA: " + x.resposta));
      var ok = el("button", "margin-top:8px", "Marcar como analisada"); ok.className = "liaBtn cinza";
      ok.onclick = async function () { await db.rpc("lia_denuncia_resolver", { p_id: x.id }); painelAdm(corpo); };
      c.appendChild(ok); corpo.appendChild(c);
    });

    corpo.appendChild(el("b", "display:block;margin-top:14px", "Pedir para a LIA escrever"));
    var cx = el("div"); cx.className = "liaCx";
    var sd = el("select"); [["mural", "Mural da Comunidade"], ["sino", "Sino (todos)"], ["contatos", "Contatos"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; sd.appendChild(op); });
    var st = el("select"); [["aviso", "Aviso importante"], ["atualizacao", "Atualização"], ["novidade", "Novidade"], ["concurso", "Concurso (exige aprovação)"], ["premiacao", "Premiação (exige aprovação)"]].forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; st.appendChild(op); });
    var tx = el("textarea", "min-height:70px"); tx.placeholder = "Sobre o quê? Ex.: nova função de leitura offline"; tx.maxLength = 500;
    var go = el("button", "", "Gerar e publicar"); go.className = "liaBtn"; var msg = el("div", "font-size:13px;color:#bbb");
    go.onclick = async function () {
      if (!tx.value.trim()) return; go.disabled = true; msg.textContent = "A LIA está escrevendo…";
      var r2 = await db.functions.invoke("lia", { body: { acao: "escrever", destino: sd.value, tipo: st.value, tema: tx.value } });
      var o = r2.data || {}; go.disabled = false;
      msg.textContent = o.ok ? (o.status === "pendente" ? "Pronto! Ficou aguardando sua aprovação." : "Publicado ✓") : ("Não publicou: " + (o.motivo || o.erro || "erro"));
      if (o.ok) { tx.value = ""; painelAdm(corpo); }
    };
    [sd, st, tx, go, msg].forEach(function (n2) { cx.appendChild(n2); }); corpo.appendChild(cx);

    corpo.appendChild(el("b", "display:block;margin-top:14px", "Últimas publicações"));
    d.recentes.forEach(function (x) {
      var c = el("div"); c.className = "liaCard";
      c.appendChild(el("small", "", ROT[x.destino] + " · " + x.tipo + " · " + x.status + (x.motivo ? " (" + x.motivo + ")" : "") + " · " + new Date(x.criado_em).toLocaleString(window.PN_LOCALE ? PN_LOCALE() : "pt-BR")));
      c.appendChild(el("div", "white-space:pre-wrap", (x.titulo ? x.titulo + " — " : "") + x.texto));
      if (x.status === "publicada" || x.status === "aprovada") {
        var rm = el("button", "margin-top:8px", "Apagar / desfazer"); rm.className = "liaBtn cinza";
        rm.onclick = async function () { if (confirm("Apagar esta publicação para todos os usuários?")) { await db.rpc("lia_remover", { p_id: x.id }); painelAdm(corpo); } }; c.appendChild(rm);
      }
      corpo.appendChild(c);
    });
  }

  var t = 0, espera = setInterval(function () {
    if (pronto()) {
      clearInterval(espera);
      try {
        montar(); visibilidade();
        window.addEventListener("hashchange", function () { setTimeout(visibilidade, 100); });
        document.addEventListener("focusin", function () { setTimeout(visibilidade, 0); });
        document.addEventListener("focusout", function () { setTimeout(visibilidade, 200); });
        db.auth.onAuthStateChange(function () { ehAdm = null; hist = []; setTimeout(visibilidade, 300); });
        setInterval(visibilidade, 4000);
      } catch (e) { console.error("lia-ui:", e); }
    } else if (++t > 100) clearInterval(espera);
  }, 300);
})();
