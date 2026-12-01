(function () {
    "use strict";

    var imagemSelecionada = "";
    var editorPronto = false;
    var leitorUltimoId = null;

    function pegarEl(id) { return document.getElementById(id); }
    function seguro(url) {
        if (!url || typeof url !== "string") return "";
        if (url.indexOf("data:image/") === 0 || url.indexOf("https://") === 0 || url.indexOf("http://") === 0) return url;
        return "";
    }
    function avisoLocal(msg, erro) {
        if (typeof window.aviso === "function") window.aviso("avisoCap", msg, !!erro);
    }

    function estilo() {
        if (document.getElementById("estiloImagemCapitulos")) return;
        var s = document.createElement("style");
        s.id = "estiloImagemCapitulos";
        s.textContent = `
            .capitulo-imagem-editor{margin-top:14px;padding:14px;border:1px solid var(--borda);border-radius:12px;background:var(--suave-bg)}
            .capitulo-imagem-editor .rot{display:block;margin-bottom:8px}
            .capitulo-imagem-editor input[type=file]{width:100%;margin-top:4px}
            .capitulo-imagem-box{margin-top:12px;display:none;text-align:center}
            .capitulo-imagem-box img{display:block;max-width:100%;max-height:420px;margin:0 auto;border-radius:10px;cursor:zoom-in}
            .capitulo-imagem-leitura{margin:0 0 20px;text-align:center}
            .capitulo-imagem-leitura img{display:block;max-width:100%;max-height:620px;margin:0 auto;border-radius:10px;cursor:zoom-in}
            .capitulo-imagem-modal{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;cursor:zoom-out}
            .capitulo-imagem-modal img{max-width:100%;max-height:100%;object-fit:contain}
        `;
        document.head.appendChild(s);
    }

    function abrirImagem(url) {
        url = seguro(url);
        if (!url) return;
        var fundo = document.createElement("div");
        fundo.className = "capitulo-imagem-modal";
        var img = document.createElement("img");
        img.src = url;
        img.alt = "Imagem do capítulo";
        fundo.appendChild(img);
        fundo.addEventListener("click", function () { fundo.remove(); });
        document.body.appendChild(fundo);
    }

    function atualizarPrevia() {
        var box = pegarEl("capImagemBox");
        var img = pegarEl("capImagemPrevia");
        var info = pegarEl("capImagemInfo");
        var remover = pegarEl("btnRemoverImagemCap");
        if (!box || !img) return;
        var url = seguro(imagemSelecionada);
        if (!url) {
            box.style.display = "none";
            img.removeAttribute("src");
            if (info) info.textContent = "Nenhuma imagem selecionada.";
            if (remover) remover.style.display = "none";
            return;
        }
        img.src = url;
        box.style.display = "block";
        if (info) info.textContent = "Imagem pronta. Salve o capítulo para sincronizar.";
        if (remover) remover.style.display = "inline-block";
    }

    function criarEditor() {
        if (editorPronto || !pegarEl("capTexto")) return;
        estilo();
        var area = pegarEl("capTexto");
        var box = document.createElement("div");
        box.id = "capImagemEditor";
        box.className = "capitulo-imagem-editor";

        var label = document.createElement("label");
        label.className = "rot";
        label.htmlFor = "capImagemArquivo";
        label.textContent = "Imagem do capítulo";

        var input = document.createElement("input");
        input.type = "file";
        input.id = "capImagemArquivo";
        input.accept = "image/*";

        var info = document.createElement("p");
        info.id = "capImagemInfo";
        info.className = "ajuda";
        info.textContent = "Nenhuma imagem selecionada.";

        var prevBox = document.createElement("div");
        prevBox.id = "capImagemBox";
        prevBox.className = "capitulo-imagem-box";
        var img = document.createElement("img");
        img.id = "capImagemPrevia";
        img.alt = "Prévia da imagem do capítulo";
        prevBox.appendChild(img);

        var remover = document.createElement("button");
        remover.id = "btnRemoverImagemCap";
        remover.type = "button";
        remover.className = "btn perigo mini";
        remover.textContent = "Remover imagem";
        remover.style.display = "none";

        box.appendChild(label);
        box.appendChild(input);
        box.appendChild(info);
        box.appendChild(prevBox);
        box.appendChild(remover);
        area.parentNode.insertBefore(box, area.nextSibling);

        input.addEventListener("change", lerArquivo);
        remover.addEventListener("click", function () {
            imagemSelecionada = "";
            atualizarPrevia();
            avisoLocal("Imagem removida. Salve o capítulo para confirmar.", false);
        });
        img.addEventListener("click", function () { abrirImagem(imagemSelecionada); });
        editorPronto = true;
    }

    function lerArquivo(e) {
        var arquivo = e.target.files && e.target.files[0];
        if (!arquivo) return;
        if (!arquivo.type || arquivo.type.indexOf("image/") !== 0) {
            avisoLocal("Escolha uma imagem válida.", true);
            return;
        }
        var leitor = new FileReader();
        leitor.onload = function (ev) {
            var img = new Image();
            img.onload = function () {
                var maxLado = 1200, w = img.width, h = img.height;
                if (w > maxLado || h > maxLado) {
                    if (w > h) { h = Math.round(h * maxLado / w); w = maxLado; }
                    else { w = Math.round(w * maxLado / h); h = maxLado; }
                }
                var canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;
                canvas.getContext("2d").drawImage(img, 0, 0, w, h);
                var qualidade = 0.82;
                var dataUrl = canvas.toDataURL("image/webp", qualidade);
                while (Math.round(dataUrl.length * 3 / 4) > 300 * 1024 && qualidade > 0.30) {
                    qualidade -= 0.08;
                    dataUrl = canvas.toDataURL("image/webp", qualidade);
                }
                var kb = Math.round(dataUrl.length * 3 / 4 / 1024);
                if (kb > 320) {
                    avisoLocal("Essa imagem ficou muito pesada (" + kb + " KB). Escolha outra.", true);
                    return;
                }
                imagemSelecionada = dataUrl;
                atualizarPrevia();
                avisoLocal("Imagem pronta (" + w + "×" + h + " px). Salve o capítulo.", false);
            };
            img.src = ev.target.result;
        };
        leitor.readAsDataURL(arquivo);
    }

    async function carregarImagemAtual() {
        if (!editorPronto || typeof window.editandoId === "undefined" || !window.editandoId) {
            imagemSelecionada = "";
            atualizarPrevia();
            return;
        }
        try {
            var r = await window.db.from("capitulos").select("imagem_url").eq("id", window.editandoId).maybeSingle();
            imagemSelecionada = r.data ? seguro(r.data.imagem_url || "") : "";
            atualizarPrevia();
        } catch (e) {
            imagemSelecionada = "";
            atualizarPrevia();
        }
    }

    function instalarEditor() {
        if ((location.hash || "#inicio") !== "#editor") return;
        criarEditor();
        carregarImagemAtual();
    }

    function instalarSalvamento() {
        if (window.__imagemCapSalvarInstalado) return;
        if (typeof window.salvarCap !== "function") return;
        var original = window.salvarCap;
        window.salvarCap = async function (avisar) {
            var ok = await original(avisar);
            if (!ok || !window.editandoId) return ok;
            try {
                var r = await window.db.from("capitulos").update({ imagem_url: imagemSelecionada || "" }).eq("id", window.editandoId).select().single();
                if (r.error) {
                    if (avisar) avisoLocal("Capítulo salvo, mas não foi possível sincronizar a imagem.", true);
                    return ok;
                }
                if (window.meusCapitulos) {
                    var cap = window.meusCapitulos.find(function (x) { return x.id === window.editandoId; });
                    if (cap) cap.imagem_url = imagemSelecionada || "";
                }
                return ok;
            } catch (e) {
                if (avisar) avisoLocal("Capítulo salvo, mas não foi possível sincronizar a imagem.", true);
                return ok;
            }
        };
        window.__imagemCapSalvarInstalado = true;
    }

    async function inserirImagemLeitura() {
        if (!window.leituraAtual || !window.leituraAtual.idCap) return;
        var id = window.leituraAtual.idCap;
        if (leitorUltimoId === id && document.querySelector(".capitulo-imagem-leitura")) return;
        leitorUltimoId = id;
        var area = pegarEl("lerTexto");
        if (!area) return;
        try {
            var r = await window.db.from("capitulos").select("imagem_url").eq("id", id).maybeSingle();
            var url = r.data ? seguro(r.data.imagem_url || "") : "";
            var antiga = document.querySelector(".capitulo-imagem-leitura");
            if (antiga) antiga.remove();
            if (!url || !area.parentNode) return;
            var figura = document.createElement("div");
            figura.className = "capitulo-imagem-leitura";
            var img = document.createElement("img");
            img.src = url;
            img.alt = "Imagem do capítulo";
            img.addEventListener("click", function () { abrirImagem(url); });
            figura.appendChild(img);
            area.parentNode.insertBefore(figura, area);
        } catch (e) {}
    }

    function observarLeitor() {
        var hash = (location.hash || "").replace("#", "");
        if (hash.indexOf("ler-") !== 0) {
            leitorUltimoId = null;
            return;
        }
        setTimeout(inserirImagemLeitura, 500);
    }

    window.addEventListener("hashchange", function () {
        setTimeout(function () {
            instalarSalvamento();
            instalarEditor();
            observarLeitor();
        }, 150);
    });

    window.addEventListener("load", function () {
        var tentativas = 0;
        var timer = setInterval(function () {
            tentativas++;
            instalarSalvamento();
            if ((location.hash || "") === "#editor") instalarEditor();
            observarLeitor();
            if (window.db && typeof window.salvarCap === "function") clearInterval(timer);
            if (tentativas > 40) clearInterval(timer);
        }, 250);
    });
})();
