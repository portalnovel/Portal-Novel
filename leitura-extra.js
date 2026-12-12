/* Portal Novel - módulo de leitura (aditivo, não altera o código existente)
   1) Lupa: A- / A+ com tamanho salvo por usuário (aparelho + conta Supabase)
   2) Leitura manual: barra fixa, deslizar para os lados e setas do teclado
   3) Leitura offline: baixar capítulo/história, ler sem internet, sincronizar ao voltar
   Se algo falhar aqui, o site continua funcionando como antes. */
(function () {
  "use strict";
  if (window.__pnLeituraExtra) return;
  window.__pnLeituraExtra = true;

  var MIN = 14, MAX = 34, PADRAO = 18;
  var tam = PADRAO, timerSync = null, offlineAberto = null;

  function pronto() { return typeof db !== "undefined" && typeof prepararLeitor === "function"; }
  function uid() { try { return (usuarioLogado && usuarioLogado.id) || "anon"; } catch (e) { return "anon"; } }
  function el(tag, css, txt) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }
  function naLeitura() { return /^#?ler-/.test(location.hash); }

  /* ---------- estilo ---------- */
  function estilo() {
    var s = el("style");
    s.textContent =
      "#lerTexto p,#pnOffTexto p{font-size:var(--pn-fs,18px)!important;line-height:1.75!important}" +
      "#pnBarra{position:fixed;left:0;right:0;bottom:0;z-index:400;display:none;gap:6px;align-items:center;justify-content:center;" +
      "padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:rgba(17,17,17,.94);color:#fff;font:14px system-ui,sans-serif}" +
      "#pnBarra button,#pnOffBar button{min-width:42px;height:40px;border:0;border-radius:10px;background:#2a2a2a;color:#fff;font-size:16px}" +
      "#pnBarra button:active,#pnOffBar button:active{background:#FF5E62}" +
      "#pnBarra button:disabled{opacity:.35}" +
      "#pnToast{position:fixed;left:12px;right:12px;bottom:84px;z-index:600;background:#222;color:#fff;padding:10px 14px;border-radius:10px;font:14px system-ui;display:none;text-align:center}" +
      "#pnOffBtn{position:fixed;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:450;display:none;border:0;border-radius:20px;padding:8px 14px;background:#FF5E62;color:#fff;font:14px system-ui}" +
      "#pnOff{position:fixed;inset:0;z-index:700;background:#111;color:#eee;display:none;overflow:auto;padding:calc(14px + env(safe-area-inset-top,0px)) 16px 90px;font-family:Georgia,serif}" +
      "#pnOff h2{font:600 18px system-ui;margin:0 0 4px}#pnOff .sub{font:13px system-ui;color:#aaa;margin-bottom:14px}" +
      "#pnOffBar{position:fixed;left:0;right:0;bottom:0;display:flex;gap:6px;justify-content:center;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:#000}" +
      ".pnItem{display:block;width:100%;text-align:left;border:0;background:#1d1d1d;color:#eee;padding:12px;border-radius:10px;margin-bottom:8px;font:15px system-ui}" +
      ".pnItem small{display:block;color:#999;margin-top:2px}";
    document.head.appendChild(s);
  }

  function toast(t) {
    var b = document.getElementById("pnToast"); if (!b) return;
    b.textContent = t; b.style.display = "block";
    clearTimeout(b._t); b._t = setTimeout(function () { b.style.display = "none"; }, 2600);
  }

  /* ---------- 1) lupa: tamanho por usuário ---------- */
  function aplicar() { document.documentElement.style.setProperty("--pn-fs", tam + "px"); var r = document.getElementById("pnTam"); if (r) r.textContent = tam; }

  function carregarLocal() {
    try { var v = parseInt(localStorage.getItem("pn_leitura_tam_" + uid()), 10); if (v >= MIN && v <= MAX) tam = v; } catch (e) {}
    aplicar();
  }
  async function carregarConta() {
    try {
      var r = await db.auth.getUser();
      var m = r && r.data && r.data.user && r.data.user.user_metadata;
      var v = m && m.pn_leitura && parseInt(m.pn_leitura.tam, 10);
      if (v >= MIN && v <= MAX && v !== tam) { tam = v; localStorage.setItem("pn_leitura_tam_" + uid(), String(v)); aplicar(); }
    } catch (e) {}
  }
  function mudarTam(d) {
    tam = Math.max(MIN, Math.min(MAX, tam + d)); aplicar();
    try { localStorage.setItem("pn_leitura_tam_" + uid(), String(tam)); } catch (e) {}
    clearTimeout(timerSync);
    timerSync = setTimeout(function () {
      if (uid() === "anon" || !navigator.onLine) return;
      try { db.auth.updateUser({ data: { pn_leitura: { tam: tam } } }); } catch (e) {}
    }, 1500);
  }

  /* ---------- 2) leitura manual ---------- */
  function botaoNav(texto) {
    var nav = document.getElementById("lerNavegacao"); if (!nav) return null;
    var bs = nav.querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) if (bs[i].textContent.indexOf(texto) !== -1) return bs[i];
    return null;
  }
  function irCapitulo(dir) {
    if (offlineAberto) return irOffline(dir);
    var b = botaoNav(dir > 0 ? "Próximo" : "Anterior");
    if (b) { b.click(); window.scrollTo(0, 0); } else toast(dir > 0 ? "Este é o último capítulo" : "Este é o primeiro capítulo");
  }
  function atualizarBarra() {
    var b = document.getElementById("pnBarra"); if (!b) return;
    b.style.display = naLeitura() && !offlineAberto ? "flex" : "none";
    var ant = document.getElementById("pnAnt"), prox = document.getElementById("pnProx");
    if (ant) ant.disabled = !botaoNav("Anterior");
    if (prox) prox.disabled = !botaoNav("Próximo");
  }

  function montarBarra() {
    var t = el("div"); t.id = "pnToast"; document.body.appendChild(t);
    var b = el("div"); b.id = "pnBarra";
    function bt(id, txt, fn, label) { var x = el("button", "", txt); if (id) x.id = id; x.setAttribute("aria-label", label); x.addEventListener("click", fn); b.appendChild(x); return x; }
    bt("pnAnt", "←", function () { irCapitulo(-1); }, "Capítulo anterior");
    bt("", "A−", function () { mudarTam(-2); }, "Diminuir letra");
    var n = el("span", "min-width:30px;text-align:center"); n.id = "pnTam"; b.appendChild(n);
    bt("", "A+", function () { mudarTam(2); }, "Aumentar letra");
    bt("", "⬇", baixarCapituloAtual, "Baixar capítulo");
    bt("", "📚", baixarHistoriaAtual, "Baixar história inteira");
    bt("pnProx", "→", function () { irCapitulo(1); }, "Próximo capítulo");
    document.body.appendChild(b);

    var o = el("button"); o.id = "pnOffBtn"; o.textContent = "📂 Leitura offline"; o.addEventListener("click", abrirOffline); document.body.appendChild(o);

    // deslizar para os lados
    var x0 = 0, y0 = 0;
    document.addEventListener("touchstart", function (e) { if (e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (!(naLeitura() || offlineAberto) || !e.changedTouches.length) return;
      if (window.visualViewport && window.visualViewport.scale > 1.05) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 80 && Math.abs(dy) < 45) irCapitulo(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener("keydown", function (e) {
      if (!(naLeitura() || offlineAberto)) return;
      var t = e.target && e.target.tagName; if (t === "INPUT" || t === "TEXTAREA") return;
      if (e.key === "ArrowRight") irCapitulo(1); else if (e.key === "ArrowLeft") irCapitulo(-1);
    });
  }

  /* ---------- 3) offline (IndexedDB) ---------- */
  var _idb = null;
  function abrirDB() {
    if (_idb) return _idb;
    _idb = new Promise(function (ok, erro) {
      var r = indexedDB.open("pn_offline", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("caps", { keyPath: "idCap" }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { erro(r.error); };
    });
    return _idb;
  }
  async function idb(modo, fn) {
    var d = await abrirDB();
    return new Promise(function (ok, erro) {
      var t = d.transaction("caps", modo), s = t.objectStore("caps"), q = fn(s);
      t.oncomplete = function () { ok(q && q.result); }; t.onerror = function () { erro(t.error); };
    });
  }
  function salvar(reg) { reg.salvoEm = Date.now(); reg.dono = uid(); return idb("readwrite", function (s) { return s.put(reg); }); }
  function todos() { return idb("readonly", function (s) { return s.getAll(); }).then(function (l) { return l || []; }); }

  async function baixarCapituloAtual() {
    try {
      if (!leituraAtual || !leituraAtual.idCap) return toast("Abra um capítulo primeiro");
      var ps = [].slice.call(document.querySelectorAll("#lerTexto p")).map(function (p) { return p.textContent; });
      var hist = (document.getElementById("lerHistoria").textContent || "").split(" · ")[0];
      await salvar({ idCap: leituraAtual.idCap, histId: leituraAtual.id, histTitulo: hist, n: leituraAtual.n,
        total: leituraAtual.total || 0, titulo: document.getElementById("lerTitulo").textContent, texto: ps.join("\n") });
      toast("Capítulo salvo para ler offline ✓");
    } catch (e) { toast("Não foi possível baixar este capítulo"); }
  }

  async function baixarHistoriaAtual() {
    try {
      if (!leituraAtual) return toast("Abra um capítulo primeiro");
      if (!navigator.onLine) return toast("Precisa de internet para baixar");
      var h = await buscarHistoria(leituraAtual.id);
      var caps = (await listarCapitulos(h.id, true, false)) || [];
      for (var i = 0; i < caps.length; i++) {
        toast("Baixando " + (i + 1) + " de " + caps.length + "…");
        var r = await db.from("capitulos").select("id,titulo,texto").eq("id", caps[i].id).maybeSingle();
        if (r.data) await salvar({ idCap: r.data.id, histId: h.id, histTitulo: h.titulo, n: i + 1, total: caps.length, titulo: r.data.titulo || ("Capítulo " + (i + 1)), texto: r.data.texto || "" });
      }
      toast("História baixada (" + caps.length + " capítulos) ✓");
    } catch (e) { toast("Falha ao baixar a história"); }
  }

  async function sincronizar() {
    try {
      var l = (await todos()).filter(function (c) { return c.dono === uid(); }), mudou = 0;
      for (var i = 0; i < l.length; i++) {
        var r = await db.from("capitulos").select("id,titulo,texto").eq("id", l[i].idCap).maybeSingle();
        if (r.data && (r.data.texto || "") !== l[i].texto) { l[i].texto = r.data.texto || ""; l[i].titulo = r.data.titulo || l[i].titulo; await salvar(l[i]); mudou++; }
      }
      if (l.length) toast(mudou ? "Offline sincronizado: " + mudou + " atualizado(s)" : "Offline em dia ✓");
    } catch (e) {}
  }

  function fecharOffline() { var o = document.getElementById("pnOff"); if (o) o.remove(); offlineAberto = null; atualizarBarra(); }

  async function abrirOffline() {
    var lista = (await todos()).filter(function (c) { return c.dono === uid(); });
    var o = document.getElementById("pnOff") || el("div"); o.id = "pnOff"; o.innerHTML = ""; o.style.display = "block";
    document.body.appendChild(o); offlineAberto = { lista: lista, atual: null };
    o.appendChild(el("h2", "", "Leitura offline"));
    o.appendChild(el("div", "", lista.length ? "Toque para ler sem internet" : "Nada baixado ainda. Use ⬇ ou 📚 dentro de um capítulo, com internet.")).className = "sub";
    var porHist = {}; lista.forEach(function (c) { (porHist[c.histId] = porHist[c.histId] || []).push(c); });
    Object.keys(porHist).forEach(function (k) {
      var g = porHist[k].sort(function (a, b) { return a.n - b.n; });
      g.forEach(function (c) {
        var b = el("button"); b.className = "pnItem"; b.textContent = c.histTitulo + " · Cap. " + c.n;
        b.appendChild(el("small", "", c.titulo)); b.addEventListener("click", function () { lerOffline(c); }); o.appendChild(b);
      });
    });
    var bar = el("div"); bar.id = "pnOffBar";
    var f = el("button", "", "Fechar"); f.addEventListener("click", fecharOffline); bar.appendChild(f); o.appendChild(bar);
    atualizarBarra();
  }

  function lerOffline(c) {
    var o = document.getElementById("pnOff"); if (!o) return;
    offlineAberto.atual = c; o.innerHTML = ""; o.scrollTop = 0;
    o.appendChild(el("h2", "", c.histTitulo + " · Cap. " + c.n + (c.total ? " de " + c.total : "")));
    o.appendChild(el("div", "", c.titulo)).className = "sub";
    var t = el("div"); t.id = "pnOffTexto";
    (c.texto || "").split("\n").forEach(function (l) { if (l.trim()) t.appendChild(el("p", "margin:0 0 1em", l)); });
    o.appendChild(t);
    var bar = el("div"); bar.id = "pnOffBar";
    [["←", function () { irOffline(-1); }], ["A−", function () { mudarTam(-2); }], ["A+", function () { mudarTam(2); }], ["→", function () { irOffline(1); }], ["Lista", abrirOffline], ["Fechar", fecharOffline]]
      .forEach(function (p) { var b = el("button", "", p[0]); b.addEventListener("click", p[1]); bar.appendChild(b); });
    o.appendChild(bar);
  }
  function irOffline(dir) {
    var s = offlineAberto; if (!s || !s.atual) return;
    var g = s.lista.filter(function (c) { return c.histId === s.atual.histId; }).sort(function (a, b) { return a.n - b.n; });
    var i = g.findIndex(function (c) { return c.idCap === s.atual.idCap; }), p = g[i + dir];
    if (p) lerOffline(p); else toast(dir > 0 ? "Fim dos capítulos baixados" : "Início dos capítulos baixados");
  }

  function estadoRede() {
    var b = document.getElementById("pnOffBtn"); if (b) b.style.display = navigator.onLine ? "none" : "block";
  }

  /* ---------- arranque ---------- */
  function iniciar() {
    estilo(); montarBarra(); carregarLocal(); carregarConta(); estadoRede(); atualizarBarra();
    window.addEventListener("hashchange", function () { setTimeout(atualizarBarra, 150); });
    var area = document.getElementById("lerNavegacao");
    if (area && window.MutationObserver) new MutationObserver(atualizarBarra).observe(area, { childList: true });
    window.addEventListener("offline", function () { estadoRede(); toast("Sem internet — abra 📂 Leitura offline"); });
    window.addEventListener("online", function () { estadoRede(); sincronizar(); });
    db.auth.onAuthStateChange(function () { setTimeout(function () { carregarLocal(); carregarConta(); }, 300); });
    if (navigator.onLine) setTimeout(sincronizar, 4000);
  }

  var tentativas = 0, espera = setInterval(function () {
    if (pronto()) { clearInterval(espera); try { iniciar(); } catch (e) { console.error("leitura-extra:", e); } }
    else if (++tentativas > 100) clearInterval(espera);
  }, 300);
})();
