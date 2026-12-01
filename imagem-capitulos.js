(function () {
    "use strict";

    var imagemCapitulo = null;
    var imagemInput = null;
    var caixaImagem = null;
    var observador = null;

    function el(id) {
        return document.getElementById(id);
    }

    function css() {
        if (el("css-imagem-capitulos")) return;

        var s = document.createElement("style");
        s.id = "css-imagem-capitulos";
        s.textContent = `
#editorImagemCapitulo {
    position: relative;
    margin: 14px 0 20px;
    border: 2px dashed #d8d8d8;
    border-radius: 14px;
    min-height: 150px;
    overflow: hidden;
    background: #fafafa;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
}
#editorImagemCapitulo .cap-imagem-texto {
    min-height: 150px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 8px;
    color: #888;
    text-align: center;
    padding: 18px;
    pointer-events: none;
}
#editorImagemCapitulo .cap-imagem-icone {
    font-size: 38px;
    line-height: 1;
}
#editorImagemCapitulo input[type="file"] {
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    opacity: 0 !important;
    display: block !important;
    cursor: pointer !important;
    z-index: 5 !important;
}
#editorImagemCapitulo img {
    display: block;
    width: 100%;
    max-height: 420px;
    object-fit: contain;
    background: #111;
}
#editorImagemCapitulo .cap-imagem-remover {
    position: absolute;
    right: 10px;
    top: 10px;
    z-index: 10;
    border: 0;
    border-radius: 20px;
    padding: 8px 12px;
    background: rgba(0,0,0,.72);
    color: #fff;
    font-weight: 600;
}
#modalImagemCapitulo {
    position: fixed;
    inset: 0;
    z-index: 9999;
    display: none;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,.92);
    padding: 12px;
}
#modalImagemCapitulo img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
}
`;
        document.head.appendChild(s);
    }

    function modalImagem(src) {
        var m = el("modalImagemCapitulo");
        if (!m) {
            m = document.createElement("div");
            m.id = "modalImagemCapitulo";
            m.innerHTML = '<img alt="Imagem do capítulo">';
            document.body.appendChild(m);
            m.addEventListener("click", function () {
                m.style.display = "none";
            });
        }
        m.querySelector("img").src = src;
        m.style.display = "flex";
    }

    function criarEditorImagem() {
        var editor = el("editor");
        if (!editor || !document.body.contains(editor)) return;
        if (el("editorImagemCapitulo")) return;

        css();

        caixaImagem = document.createElement("div");
        caixaImagem.id = "editorImagemCapitulo";

        var texto = document.createElement("div");
        texto.className = "cap-imagem-texto";
        texto.innerHTML = '<div class="cap-imagem-icone">🖼️</div><div>Toque para adicionar imagem da cena</div>';
        caixaImagem.appendChild(texto);

        imagemInput = document.createElement("input");
        imagemInput.type = "file";
        imagemInput.accept = "image/*";
        imagemInput.id = "capImagemArquivo";
        imagemInput.setAttribute("aria-label", "Adicionar imagem da cena");
        caixaImagem.appendChild(imagemInput);

        imagemInput.addEventListener("change", function () {
            var arquivo = imagemInput.files && imagemInput.files[0];
            if (!arquivo) return;
            processarImagem(arquivo);
        });

        // A caixa fica antes do título do capítulo.
        var titulo = el("capTitulo");
        if (titulo && titulo.parentNode) {
            titulo.parentNode.insertBefore(caixaImagem, titulo);
        } else {
            editor.insertBefore(caixaImagem, editor.firstChild);
        }
    }

    function processarImagem(arquivo) {
        if (!arquivo.type || arquivo.type.indexOf("image/") !== 0) {
            alert("Escolha uma imagem.");
            return;
        }

        var leitor = new FileReader();
        leitor.onload = function () {
            var img = new Image();
            img.onload = function () {
                var max = 1200;
                var escala = Math.min(1, max / Math.max(img.width, img.height));
                var w = Math.max(1, Math.round(img.width * escala));
                var h = Math.max(1, Math.round(img.height * escala));

                var canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;

                var ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, w, h);

                reduzirWebp(canvas, 0.82, 0);
            };
            img.src = leitor.result;
        };
        leitor.readAsDataURL(arquivo);
    }

    function reduzirWebp(canvas, qualidade, tentativa) {
        var data = canvas.toDataURL("image/webp", qualidade);
        var bytes = Math.round((data.length * 3) / 4);

        if (bytes > 320000 && tentativa < 6) {
            reduzirWebp(canvas, Math.max(0.45, qualidade - 0.08), tentativa + 1);
            return;
        }

        if (bytes > 320000) {
            var menor = document.createElement("canvas");
            menor.width = Math.round(canvas.width * 0.75);
            menor.height = Math.round(canvas.height * 0.75);
            menor.getContext("2d").drawImage(canvas, 0, 0, menor.width, menor.height);
            reduzirWebp(menor, 0.78, tentativa + 1);
            return;
        }

        imagemCapitulo = data;
        mostrarPrevia();
    }

    function mostrarPrevia() {
        if (!caixaImagem) return;

        caixaImagem.innerHTML = "";

        var img = document.createElement("img");
        img.src = imagemCapitulo;
        img.alt = "Imagem da cena";
        img.addEventListener("click", function (e) {
            e.stopPropagation();
            modalImagem(imagemCapitulo);
        });

        var remover = document.createElement("button");
        remover.type = "button";
        remover.className = "cap-imagem-remover";
        remover.textContent = "Remover";
        remover.addEventListener("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            imagemCapitulo = null;
            if (imagemInput) imagemInput.value = "";
            criarEditorImagemSubstituto();
        });

        caixaImagem.appendChild(img);
        caixaImagem.appendChild(remover);

        // Mantém um input transparente por cima da caixa para o Android abrir a galeria.
        imagemInput = document.createElement("input");
        imagemInput.type = "file";
        imagemInput.accept = "image/*";
        imagemInput.id = "capImagemArquivo";
        imagemInput.setAttribute("aria-label", "Trocar imagem da cena");
        imagemInput.addEventListener("change", function () {
            var arquivo = imagemInput.files && imagemInput.files[0];
            if (arquivo) processarImagem(arquivo);
        });
        caixaImagem.appendChild(imagemInput);
    }

    function criarEditorImagemSubstituto() {
        if (!caixaImagem) return;
        caixaImagem.innerHTML = "";

        var texto = document.createElement("div");
        texto.className = "cap-imagem-texto";
        texto.innerHTML = '<div class="cap-imagem-icone">🖼️</div><div>Toque para adicionar imagem da cena</div>';
        caixaImagem.appendChild(texto);

        imagemInput = document.createElement("input");
        imagemInput.type = "file";
        imagemInput.accept = "image/*";
        imagemInput.id = "capImagemArquivo";
        imagemInput.setAttribute("aria-label", "Adicionar imagem da cena");
        imagemInput.addEventListener("change", function () {
            var arquivo = imagemInput.files && imagemInput.files[0];
            if (arquivo) processarImagem(arquivo);
        });
        caixaImagem.appendChild(imagemInput);
    }

    async function carregarImagemExistente() {
        try {
            if (typeof db === "undefined") return;
            if (typeof editandoId === "undefined" || !editandoId) return;

            var r = await db.from("capitulos")
                .select("imagem_url")
                .eq("id", editandoId)
                .maybeSingle();

            if (r.error || !r.data || !r.data.imagem_url) return;

            imagemCapitulo = r.data.imagem_url;
            mostrarPrevia();
        } catch (e) {
            // Não interfere no editor.
        }
    }

    function envolverSalvar() {
        if (window.__imagemCapituloSalvarEnvolvido) return;
        if (typeof window.salvarCap !== "function") return;

        var original = window.salvarCap;

        window.salvarCap = async function (avisar) {
            var resultado = await original.apply(this, arguments);

            if (resultado && typeof db !== "undefined" &&
                typeof editandoId !== "undefined" && editandoId) {

                var r = await db.from("capitulos")
                    .update({ imagem_url: imagemCapitulo || null })
                    .eq("id", editandoId);

                if (r.error && avisar && typeof aviso === "function") {
                    aviso("avisoCap", "Capítulo salvo, mas a imagem não pôde ser salva.", true);
                }
            }

            return resultado;
        };

        window.__imagemCapituloSalvarEnvolvido = true;
    }

    async function mostrarImagemNoLeitor() {
        try {
            if (typeof db === "undefined") return;
            if (typeof leituraAtual === "undefined" || !leituraAtual || !leituraAtual.idCap) return;

            var area = el("lerTexto");
            if (!area) return;

            var r = await db.from("capitulos")
                .select("imagem_url")
                .eq("id", leituraAtual.idCap)
                .maybeSingle();

            if (r.error || !r.data || !r.data.imagem_url) return;

            var img = document.createElement("img");
            img.src = r.data.imagem_url;
            img.alt = "Imagem da cena";
            img.style.cssText = "display:block;width:100%;max-height:600px;object-fit:contain;margin:0 auto 20px;border-radius:10px;cursor:pointer;";
            img.addEventListener("click", function () {
                modalImagem(r.data.imagem_url);
            });

            area.insertBefore(img, area.firstChild);
        } catch (e) {}
    }

    function vigiarRotas() {
        if (observador) return;

        observador = new MutationObserver(function () {
            var editor = el("editor");
            if (editor && !el("editorImagemCapitulo")) {
                criarEditorImagem();
                carregarImagemExistente();
            }
            envolverSalvar();

            if (location.hash.indexOf("#ler-") === 0) {
                setTimeout(mostrarImagemNoLeitor, 300);
            }
        });

        observador.observe(document.body, { childList: true, subtree: true });

        setTimeout(function () {
            criarEditorImagem();
            carregarImagemExistente();
            envolverSalvar();
        }, 100);
    }

    function iniciar() {
        css();
        vigiarRotas();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar);
    } else {
        iniciar();
    }
})();
