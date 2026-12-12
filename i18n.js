/* Portal Novel · multi-idiomas (i18n)
   ---------------------------------------------------------------
   Idioma-base do código: português do Brasil (pt). Os dicionários (i18n-en.js, i18n-es.js)
   mapeiam o texto em português para o texto traduzido.

   Como funciona
   1) Descobre o idioma: escolha salva do usuário > idioma do navegador > fuso horário (região).
   2) Traduz a tela inteira (textos, placeholders, title, aria-label, alt) e continua traduzindo
      tudo o que o aplicativo criar depois (MutationObserver).
   3) Guarda o texto ORIGINAL de cada nó, então trocar de idioma (inclusive voltar ao português)
      é instantâneo e sem recarregar a página.
   4) Textos que o usuário escreve (capítulos, comentários, mensagens) NÃO são traduzidos.

   Para adicionar um idioma novo: crie i18n-XX.js chamando PN_I18N.registrar("XX", {...}),
   inclua o arquivo no index.html e acrescente o idioma em IDIOMAS abaixo.

   Depuração: abra o site com ?i18n=debug e veja no console (F12) os textos sem tradução. */
(function () {
  "use strict";
  if (window.PN_I18N) return;

  var CHAVE = "pn_idioma";

  var IDIOMAS = {
    pt: { nome: "Português", curto: "PT", bandeira: "🇧🇷", locale: "pt-BR" },
    en: { nome: "English", curto: "EN", bandeira: "🇺🇸", locale: "en-US" },
    es: { nome: "Español", curto: "ES", bandeira: "🇪🇸", locale: "es-ES" }
  };
  var ORDEM = ["pt", "en", "es"];

  var dicionarios = {};      // idioma -> { exato:{}, modelos:[], prefixos:[], sufixos:[] }
  var atual = "pt";
  var depurar = /[?&]i18n=debug/.test(location.search);
  var semTraducao = {};

  /* ---------------------------------------------------------------
     1. DETECÇÃO DO IDIOMA (região)
  --------------------------------------------------------------- */
  var FUSO_PARA_IDIOMA = {
    // português
    "America/Sao_Paulo": "pt", "America/Bahia": "pt", "America/Fortaleza": "pt", "America/Recife": "pt",
    "America/Belem": "pt", "America/Manaus": "pt", "America/Cuiaba": "pt", "America/Campo_Grande": "pt",
    "America/Porto_Velho": "pt", "America/Rio_Branco": "pt", "America/Boa_Vista": "pt", "America/Maceio": "pt",
    "America/Araguaina": "pt", "America/Noronha": "pt", "America/Santarem": "pt", "America/Eirunepe": "pt",
    "Europe/Lisbon": "pt", "Atlantic/Madeira": "pt", "Atlantic/Azores": "pt", "Africa/Luanda": "pt",
    "Africa/Maputo": "pt", "Atlantic/Cape_Verde": "pt", "Asia/Macau": "pt", "Asia/Dili": "pt",
    // espanhol
    "Europe/Madrid": "es", "Atlantic/Canary": "es", "Africa/Ceuta": "es", "America/Mexico_City": "es",
    "America/Cancun": "es", "America/Monterrey": "es", "America/Merida": "es", "America/Tijuana": "es",
    "America/Chihuahua": "es", "America/Hermosillo": "es", "America/Mazatlan": "es",
    "America/Argentina/Buenos_Aires": "es", "America/Buenos_Aires": "es", "America/Argentina/Cordoba": "es",
    "America/Argentina/Mendoza": "es", "America/Bogota": "es", "America/Lima": "es", "America/Santiago": "es",
    "America/Caracas": "es", "America/Guayaquil": "es", "America/La_Paz": "es", "America/Asuncion": "es",
    "America/Montevideo": "es", "America/Costa_Rica": "es", "America/Panama": "es", "America/Guatemala": "es",
    "America/El_Salvador": "es", "America/Tegucigalpa": "es", "America/Managua": "es", "America/Havana": "es",
    "America/Santo_Domingo": "es", "America/Puerto_Rico": "es", "Pacific/Easter": "es", "Africa/Malabo": "es"
  };

  function idiomaPorCodigo(cod) {
    if (!cod) return null;
    var p = String(cod).toLowerCase().split(/[-_]/)[0];
    return dicionarioOuBase(p) ? p : null;
  }
  function dicionarioOuBase(p) { return p === "pt" || !!IDIOMAS[p]; }

  function detectar() {
    // 1) escolha manual salva
    try {
      var salvo = localStorage.getItem(CHAVE);
      if (salvo && IDIOMAS[salvo]) return salvo;
    } catch (e) {}
    // 2) idioma do navegador/aparelho
    var lista = [];
    try { lista = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || navigator.userLanguage]; } catch (e) {}
    for (var i = 0; i < lista.length; i++) {
      var id = idiomaPorCodigo(lista[i]);
      if (id) return id;
    }
    // 3) região pelo fuso horário (quando o idioma do aparelho não é nenhum dos nossos)
    try {
      var fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (fuso && FUSO_PARA_IDIOMA[fuso]) return FUSO_PARA_IDIOMA[fuso];
    } catch (e) {}
    // 4) resto do mundo: inglês
    return "en";
  }

  /* ---------------------------------------------------------------
     2. TRADUÇÃO DE UM TEXTO
  --------------------------------------------------------------- */
  var cache = {};  // idioma -> { texto_pt: traducao }

  function normalizar(s) { return s.replace(/\s+/g, " ").trim(); }
  function escapar(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // compila "Capítulo {0} de {1}" em regex. {0} = qualquer texto; {#0} = somente número.
  function compilarModelo(pt, destino) {
    var ordem = [];
    var re = escapar(pt).replace(/\\\{(#?)(\d+)\\\}/g, function (_, num, n) { ordem.push(+n); return num ? "(\\d[\\d.,]*)" : "(.+?)"; });
    destino = destino.replace(/\{#(\d+)\}/g, "{$1}");
    return { re: new RegExp("^" + re + "$"), ordem: ordem, destino: destino, tam: pt.length };
  }

  function registrar(idioma, dados) {
    var d = dicionarios[idioma] || (dicionarios[idioma] = { exato: {}, modelos: [], prefixos: [], sufixos: [] });
    var k;
    if (dados.exato) {
      for (k in dados.exato) {
        if (!Object.prototype.hasOwnProperty.call(dados.exato, k)) continue;
        if (/\{#?\d+\}/.test(k)) d.modelos.push(compilarModelo(normalizar(k), dados.exato[k]));
        else d.exato[normalizar(k)] = dados.exato[k];
      }
      d.modelos.sort(function (a, b) { return b.tam - a.tam; });
    }
    if (dados.prefixos) {
      for (k in dados.prefixos) if (Object.prototype.hasOwnProperty.call(dados.prefixos, k)) d.prefixos.push([k, dados.prefixos[k]]);
      d.prefixos.sort(function (a, b) { return b[0].length - a[0].length; });
    }
    if (dados.sufixos) {
      for (k in dados.sufixos) if (Object.prototype.hasOwnProperty.call(dados.sufixos, k)) d.sufixos.push([k, dados.sufixos[k]]);
      d.sufixos.sort(function (a, b) { return b[0].length - a[0].length; });
    }
    delete cache[idioma];
    if (idioma === atual) traduzirTudo();
  }

  // separa emoji/símbolos/pontuação das pontas: "🏠 Início" -> ["🏠 ", "Início", ""]
  var RE_PONTAS = /^([^A-Za-zÀ-ÿ0-9]*)([\s\S]*?)([^A-Za-zÀ-ÿ0-9…?!.:)]*)$/;

  function buscar(d, t, idioma) {
    var r = d.exato[t];
    if (r !== undefined) return r;
    // modelos com {0}
    for (var i = 0; i < d.modelos.length; i++) {
      var m = d.modelos[i], x = m.re.exec(t);
      if (x) {
        return m.destino.replace(/\{(\d+)\}/g, function (_, n) {
          var pos = m.ordem.indexOf(+n);
          if (pos === -1) return "";
          var v = x[pos + 1];
          var tv = d.exato[normalizar(v)];          // o valor pode ser traduzível (gênero, data...)
          return tv === undefined ? v : tv;
        });
      }
    }
    return undefined;
  }

  function traduzirTexto(texto, idioma) {
    idioma = idioma || atual;
    if (idioma === "pt" || !texto) return texto;
    var d = dicionarios[idioma];
    if (!d) return texto;
    var c = cache[idioma] || (cache[idioma] = {});
    if (Object.prototype.hasOwnProperty.call(c, texto)) return c[texto];

    var lead = (/^\s*/.exec(texto) || [""])[0];
    var trail = (/\s*$/.exec(texto) || [""])[0];
    var t = normalizar(texto);
    var res;
    if (t) {
      res = buscar(d, t, idioma);
      if (res === undefined) {
        // sem emoji/símbolos nas pontas
        var p = RE_PONTAS.exec(t);
        if (p && p[2] && (p[1] || p[3])) {
          var r2 = buscar(d, normalizar(p[2]), idioma);
          if (r2 !== undefined) res = p[1] + r2 + p[3];
        }
      }
      if (res === undefined && t.indexOf(" · ") > 0) {
        // textos montados com separador: "Livre · Em andamento · 3 capítulos"
        var partes = t.split(" · "), alguma = false, saida = [];
        for (var k = 0; k < partes.length; k++) {
          var tp = traduzirTexto(partes[k], idioma);
          if (tp !== partes[k]) alguma = true;
          saida.push(tp);
        }
        if (alguma) res = saida.join(" · ");
      }
      if (res === undefined) {
        var i, s;
        for (i = 0; i < d.prefixos.length; i++) {
          s = d.prefixos[i];
          if (t.indexOf(s[0]) === 0 && t.length > s[0].length && limiteDePalavra(s[0], t.charAt(s[0].length))) {
            var resto = t.slice(s[0].length), esp = /^\s*/.exec(resto)[0];
            res = s[1] + esp + traduzirResto(resto.slice(esp.length), idioma); break;
          }
        }
      }
      if (res === undefined) {
        for (i = 0; i < d.sufixos.length; i++) {
          s = d.sufixos[i];
          if (t.length > s[0].length && t.lastIndexOf(s[0]) === t.length - s[0].length && /[\d)]$/.test(t.slice(0, t.length - s[0].length))) { res = traduzirResto(t.slice(0, t.length - s[0].length), idioma) + s[1]; break; }
        }
      }
    }
    if (res === undefined) {
      if (depurar && t && /[A-Za-zÀ-ÿ]{3}/.test(t) && !semTraducao[t]) { semTraducao[t] = 1; try { console.warn("[i18n] sem tradução (" + idioma + "):", t); } catch (e) {} }
      res = texto;
    } else {
      res = lead + res + trail;
    }
    c[texto] = res;
    return res;
  }

  // "Capítulo" não pode casar com "Capítulos": se a chave termina em letra, a próxima não pode ser letra
  function limiteDePalavra(chave, proximo) {
    return !(/[A-Za-zÀ-ÿ0-9]$/.test(chave) && /[A-Za-zÀ-ÿ0-9]/.test(proximo));
  }

  // o "resto" de um prefixo/sufixo (ex.: nome de gênero) é traduzido se existir no dicionário
  function traduzirResto(resto, idioma) {
    var d = dicionarios[idioma];
    var r = d && buscar(d, normalizar(resto), idioma);
    return r === undefined ? resto : r;
  }

  /* ---------------------------------------------------------------
     3. TRADUÇÃO DO DOM (guardando o original de cada nó)
  --------------------------------------------------------------- */
  var ATRIBUTOS = ["placeholder", "title", "aria-label", "alt"];
  var IGNORAR_TAG = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, SVG: 0 };
  // Conteúdo escrito pelos usuários (nunca traduzir): texto dos capítulos, títulos de histórias, nomes, mensagens
  var IGNORAR_SEL = "#lerTexto,#pnOffTexto,#capTexto,[data-no-i18n],[contenteditable='true']," +
    ".book-title,.bs-title,.capa,.livro-capa,#livro h1,#topoTitulo,#pubTitulo,#pubPreviewTitulo,#perfilNome,#perfilSobre," +
    ".chat-bolha,.chat-msg,.mural-post-texto,.mural-post-autor-info,.whatsapp-ultima-msg,.whatsapp-nome,.comentario-texto";

  var origTexto = new WeakMap();   // nó de texto -> {pt, ultimo}
  var origAttr = new WeakMap();    // elemento -> { attr: {pt, ultimo} }
  var aplicando = false;

  function ignorado(el) {
    if (!el || el.nodeType !== 1) return false;
    if (IGNORAR_TAG[el.tagName] === 1) return true;
    try { return !!(el.closest && el.closest(IGNORAR_SEL)); } catch (e) { return false; }
  }

  function tratarTexto(no) {
    var pai = no.parentNode;
    if (!pai || ignorado(pai)) return;
    var valor = no.nodeValue;
    var reg = origTexto.get(no);
    if (reg && valor === reg.ultimo) {
      // ainda é o que nós escrevemos: só reaplicar se o idioma mudou
      if (reg.idioma === atual) return;
    } else {
      // texto novo (ou alterado pelo aplicativo): vira o novo original
      reg = { pt: valor, ultimo: valor, idioma: "pt" };
      origTexto.set(no, reg);
    }
    var novo = traduzirTexto(reg.pt, atual);
    reg.idioma = atual; reg.ultimo = novo;
    if (novo !== valor) { aplicando = true; no.nodeValue = novo; aplicando = false; }
  }

  function tratarAtributos(el) {
    if (!el || el.nodeType !== 1 || ignorado(el)) return;
    var mapa = origAttr.get(el);
    for (var i = 0; i < ATRIBUTOS.length; i++) {
      var a = ATRIBUTOS[i];
      if (!el.hasAttribute(a)) continue;
      var valor = el.getAttribute(a);
      var reg = mapa && mapa[a];
      if (reg && valor === reg.ultimo) { if (reg.idioma === atual) continue; }
      else {
        if (!mapa) { mapa = {}; origAttr.set(el, mapa); }
        reg = mapa[a] = { pt: valor, ultimo: valor, idioma: "pt" };
      }
      var novo = traduzirTexto(reg.pt, atual);
      reg.idioma = atual; reg.ultimo = novo;
      if (novo !== valor) { aplicando = true; el.setAttribute(a, novo); aplicando = false; }
    }
    // botões de envio: value
    if (el.tagName === "INPUT" && /^(button|submit|reset)$/i.test(el.type || "")) {
      var vv = el.getAttribute("value");
      if (vv) {
        mapa = origAttr.get(el) || {}; origAttr.set(el, mapa);
        var rv = mapa.value;
        if (!(rv && vv === rv.ultimo)) rv = mapa.value = { pt: vv, ultimo: vv, idioma: "pt" };
        if (rv.idioma !== atual) {
          var nv = traduzirTexto(rv.pt, atual); rv.idioma = atual; rv.ultimo = nv;
          if (nv !== vv) { aplicando = true; el.setAttribute("value", nv); aplicando = false; }
        }
      }
    }
  }

  function percorrer(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 3) { tratarTexto(raiz); return; }
    if (raiz.nodeType !== 1 && raiz.nodeType !== 11) return;
    if (raiz.nodeType === 1) {
      if (ignorado(raiz)) return;
      tratarAtributos(raiz);
    }
    var filho = raiz.firstChild;
    while (filho) {
      if (filho.nodeType === 3) tratarTexto(filho);
      else if (filho.nodeType === 1) percorrer(filho);
      filho = filho.nextSibling;
    }
  }

  var pendentes = [], agendado = false;
  function agendar() {
    if (agendado) return; agendado = true;
    var f = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    f(function () {
      agendado = false;
      var lote = pendentes; pendentes = [];
      for (var i = 0; i < lote.length; i++) {
        var r = lote[i];
        if (r.nodeType === 3 ? (r.parentNode) : (r.isConnected !== false)) percorrer(r);
      }
    });
  }

  var observador = null;
  function iniciarObservador() {
    if (observador || !window.MutationObserver) return;
    observador = new MutationObserver(function (lista) {
      if (aplicando) return;
      for (var i = 0; i < lista.length; i++) {
        var m = lista[i];
        if (m.type === "childList") {
          for (var j = 0; j < m.addedNodes.length; j++) pendentes.push(m.addedNodes[j]);
        } else if (m.type === "characterData") {
          pendentes.push(m.target);
        } else if (m.type === "attributes") {
          pendentes.push(m.target);
        }
      }
      if (pendentes.length) agendar();
    });
    observador.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATRIBUTOS.concat(["value"])
    });
  }

  function atualizarCabecalho() {
    var info = IDIOMAS[atual];
    document.documentElement.setAttribute("lang", info.locale);
    var descr = {
      pt: "Portal Novel: histórias para ler, escrever e compartilhar, capítulo por capítulo.",
      en: "Portal Novel: stories to read, write and share, chapter by chapter.",
      es: "Portal Novel: historias para leer, escribir y compartir, capítulo a capítulo."
    };
    var ogd = {
      pt: "Histórias para ler, escrever e compartilhar.",
      en: "Stories to read, write and share.",
      es: "Historias para leer, escribir y compartir."
    };
    var m1 = document.querySelector('meta[name="description"]'); if (m1) m1.setAttribute("content", descr[atual] || descr.pt);
    var m2 = document.querySelector('meta[property="og:description"]'); if (m2) m2.setAttribute("content", ogd[atual] || ogd.pt);
    var m3 = document.querySelector('meta[property="og:locale"]'); if (m3) m3.setAttribute("content", info.locale.replace("-", "_"));
  }

  function traduzirTudo() {
    atualizarCabecalho();
    if (document.body) percorrer(document.body);
    var raizes = document.querySelectorAll("#root");
    for (var i = 0; i < raizes.length; i++) percorrer(raizes[i]);
    atualizarSeletor();
  }

  /* ---------------------------------------------------------------
     4. alert / confirm / prompt
  --------------------------------------------------------------- */
  function envolverDialogos() {
    ["alert", "confirm", "prompt"].forEach(function (nome) {
      var orig = window[nome];
      if (typeof orig !== "function" || orig.__pn) return;
      var novo = function (msg, def) {
        var t = (msg == null) ? msg : traduzirTexto(String(msg), atual);
        return nome === "prompt" ? orig.call(window, t, def) : orig.call(window, t);
      };
      novo.__pn = true;
      window[nome] = novo;
    });
  }

  /* ---------------------------------------------------------------
     5. SELETOR DE IDIOMA ("chave")
  --------------------------------------------------------------- */
  var CSS_SELETOR =
    "#pnLangBtn{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 4px;border:1px solid rgba(160,160,160,.55);border-radius:13px;" +
    "background:transparent;color:#fff;font:700 11px system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;line-height:1;flex:0 0 auto;margin:0}"+
    "header .header-right{gap:3px!important}" +
    "@media (max-width:430px){header .header-left{gap:10px!important}header .logo{font-size:17px!important;letter-spacing:.2px!important}header .btn-entrar{padding:8px 12px!important}}" +
    "#pnLangBtn:active{background:rgba(128,128,128,.25)}" +
    "#pnLangBtn.flutuante{position:fixed;top:calc(8px + env(safe-area-inset-top,0px));right:8px;z-index:900;background:#111;color:#fff;border-color:#555}" +
    "#pnLangMenu{position:fixed;z-index:1000;min-width:180px;background:#1d1d1d;color:#f2f2f2;border:1px solid #3a3a3a;border-radius:14px;" +
    "box-shadow:0 10px 30px rgba(0,0,0,.5);padding:6px;display:none;font:15px system-ui,sans-serif}" +
    "#pnLangMenu .pnLangTit{padding:6px 10px 4px;font-size:12px;opacity:.65;text-transform:uppercase;letter-spacing:.04em}" +
    "#pnLangMenu button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:transparent;color:inherit;font:inherit;" +
    "padding:10px;border-radius:10px;text-align:left;cursor:pointer}" +
    "#pnLangMenu button:hover,#pnLangMenu button:active{background:#2c2c2c}" +
    "#pnLangMenu button.on{background:#FF5E62;color:#fff}" +
    "#pnLangMenu .pnLangAuto{font-size:12px;opacity:.7;padding:6px 10px 4px;border-top:1px solid #333;margin-top:4px}" +
    "#pnLangMenu .pnLangAuto a{color:#ff9a9c;text-decoration:underline;cursor:pointer}" +
    ".pn-lang-linha{display:flex;align-items:center;justify-content:space-between;gap:10px}";

  var menu = null, botao = null, itemGaveta = null, itemConfig = null;

  function criarEstilo() {
    if (document.getElementById("pnLangCss")) return;
    var s = document.createElement("style"); s.id = "pnLangCss"; s.textContent = CSS_SELETOR;
    (document.head || document.documentElement).appendChild(s);
  }

  function rotuloBotao() { return IDIOMAS[atual].curto; }

  function abrirMenu(ancora) {
    if (!menu) {
      menu = document.createElement("div"); menu.id = "pnLangMenu"; menu.setAttribute("data-no-i18n", "1");
      menu.setAttribute("role", "menu");
      document.body.appendChild(menu);
      document.addEventListener("click", function (e) {
        if (!menu || menu.style.display !== "block") return;
        if (menu.contains(e.target)) return;
        if (e.target.closest && e.target.closest("#pnLangBtn,.pn-lang-abrir")) return;
        fecharMenu();
      }, true);
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecharMenu(); });
      window.addEventListener("hashchange", fecharMenu);
    }
    desenharMenu();
    menu.style.display = "block";
    var r = ancora.getBoundingClientRect();
    var largura = menu.offsetWidth || 200;
    var esq = Math.min(Math.max(8, r.right - largura), window.innerWidth - largura - 8);
    var topo = r.bottom + 6;
    if (topo + menu.offsetHeight > window.innerHeight - 8) topo = Math.max(8, r.top - menu.offsetHeight - 6);
    menu.style.left = esq + "px"; menu.style.top = topo + "px";
  }
  function fecharMenu() { if (menu) menu.style.display = "none"; }

  function tituloMenu() { return { pt: "Idioma", en: "Language", es: "Idioma" }[atual]; }
  function textoAuto() {
    return {
      pt: "Usar o idioma da minha região",
      en: "Use my region's language",
      es: "Usar el idioma de mi región"
    }[atual];
  }

  function desenharMenu() {
    menu.innerHTML = "";
    var t = document.createElement("div"); t.className = "pnLangTit"; t.textContent = tituloMenu(); menu.appendChild(t);
    ORDEM.forEach(function (id) {
      var i = IDIOMAS[id];
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitemradio");
      b.setAttribute("aria-checked", id === atual ? "true" : "false");
      if (id === atual) b.className = "on";
      b.innerHTML = "<span>" + i.bandeira + "</span><span>" + i.nome + "</span>";
      b.onclick = function () { definir(id, true); fecharMenu(); };
      menu.appendChild(b);
    });
    var auto = document.createElement("div"); auto.className = "pnLangAuto";
    var a = document.createElement("a"); a.textContent = textoAuto();
    a.onclick = function () { try { localStorage.removeItem(CHAVE); } catch (e) {} definir(detectar(), false); fecharMenu(); };
    auto.appendChild(a); menu.appendChild(auto);
  }

  function injetarSeletor() {
    criarEstilo();
    if (!document.body) return false;
    var ok = false;

    // 1) botão no cabeçalho
    var dir = document.querySelector("header .header-right");
    if (dir && !document.getElementById("pnLangBtn")) {
      botao = document.createElement("button"); botao.type = "button"; botao.id = "pnLangBtn";
      botao.setAttribute("data-no-i18n", "1");
      botao.onclick = function (e) { e.stopPropagation(); if (menu && menu.style.display === "block") fecharMenu(); else abrirMenu(botao); };
      dir.insertBefore(botao, dir.firstChild);
      ok = true;
    } else if (document.getElementById("pnLangBtn")) { ok = true; }

    // 2) item no menu lateral
    var ul = document.querySelector(".drawer-menu");
    if (ul && !document.getElementById("pnLangGaveta")) {
      var li = document.createElement("li"); li.id = "pnLangGaveta"; li.setAttribute("data-no-i18n", "1");
      var a = document.createElement("a"); a.href = "javascript:void(0)"; a.className = "pn-lang-abrir";
      a.onclick = function (e) { e.preventDefault(); e.stopPropagation(); abrirMenu(a); };
      li.appendChild(a); ul.insertBefore(li, ul.children[ul.children.length - 1] || null);
      itemGaveta = a;
    }

    // 3) linha em Configurações
    var lista = document.querySelector("#tela-configuracoes .lista-menu");
    if (lista && !document.getElementById("pnLangConfig")) {
      var li2 = document.createElement("li"); li2.id = "pnLangConfig"; li2.setAttribute("data-no-i18n", "1");
      var a2 = document.createElement("a"); a2.href = "javascript:void(0)"; a2.className = "pn-lang-abrir";
      a2.onclick = function (e) { e.preventDefault(); e.stopPropagation(); abrirMenu(a2); };
      li2.appendChild(a2); lista.insertBefore(li2, lista.firstChild);
      itemConfig = a2;
    }
    atualizarSeletor();
    return ok;
  }

  function atualizarSeletor() {
    var i = IDIOMAS[atual];
    var btn = document.getElementById("pnLangBtn");
    if (btn) { btn.textContent = rotuloBotao(); btn.setAttribute("aria-label", tituloMenu() + ": " + i.nome); btn.title = tituloMenu() + ": " + i.nome; }
    var g = document.querySelector("#pnLangGaveta a");
    if (g) g.textContent = "🌐 " + tituloMenu() + " · " + i.nome;
    var c = document.querySelector("#pnLangConfig a");
    if (c) c.innerHTML = "<span>" + tituloMenu() + " · " + i.bandeira + " " + i.nome + "</span> <small>›</small>";
    if (menu && menu.style.display === "block") desenharMenu();
  }

  function garantirSeletor() {
    var tentativas = 0;
    var t = setInterval(function () {
      tentativas++;
      var tem = document.querySelector("header .header-right");
      if (tem) injetarSeletor();
      if (tem && document.querySelector(".drawer-menu") && document.querySelector("#tela-configuracoes .lista-menu")) { clearInterval(t); return; }
      if (tentativas > 60) {  // ~15 s sem achar o cabeçalho: botão flutuante
        clearInterval(t);
        if (!document.getElementById("pnLangBtn") && document.body) {
          criarEstilo();
          var b = document.createElement("button"); b.type = "button"; b.id = "pnLangBtn"; b.className = "flutuante";
          b.setAttribute("data-no-i18n", "1");
          b.onclick = function (e) { e.stopPropagation(); abrirMenu(b); };
          document.body.appendChild(b); atualizarSeletor();
        }
      }
    }, 250);
  }

  /* ---------------------------------------------------------------
     6. API PÚBLICA
  --------------------------------------------------------------- */
  function definir(id, salvar) {
    if (!IDIOMAS[id]) id = "pt";
    atual = id;
    if (salvar) { try { localStorage.setItem(CHAVE, id); } catch (e) {} }
    traduzirTudo();
    try { window.dispatchEvent(new CustomEvent("pn-idioma", { detail: { idioma: id, locale: IDIOMAS[id].locale } })); } catch (e) {}
  }

  window.PN_I18N = {
    registrar: registrar,
    idioma: function () { return atual; },
    locale: function () { return IDIOMAS[atual].locale; },
    definir: function (id) { definir(id, true); },
    t: function (txt) { return traduzirTexto(txt, atual); },
    // instrução para as respostas de IA saírem no idioma escolhido
    dicaIA: function () {
      return { pt: "", en: "Reply in English.", es: "Responde en español." }[atual] || "";
    },
    idiomas: IDIOMAS
  };
  // atalho usado por datas/horas
  window.PN_LOCALE = function () { return IDIOMAS[atual].locale; };

  /* ---------------------------------------------------------------
     7. INÍCIO
  --------------------------------------------------------------- */
  atual = detectar();
  atualizarCabecalho();
  envolverDialogos();

  function iniciar() {
    iniciarObservador();
    traduzirTudo();
    garantirSeletor();
  }
  if (document.readyState === "loading") {
    // observa já durante o carregamento para o primeiro desenho da tela sair traduzido
    iniciarObservador();
    document.addEventListener("DOMContentLoaded", iniciar);
  } else { iniciar(); }
  window.addEventListener("load", function () { traduzirTudo(); envolverDialogos(); });
})();
