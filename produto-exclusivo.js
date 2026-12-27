
/* =========================================
   ALBB REEVENDAS
   PRODUTO EXCLUSIVO - V3
========================================= */

(function () {
    "use strict";

    const SUPABASE_URL =
        "https://vkjflnijfmwihpqtredc.supabase.co";

    const SUPABASE_KEY =
        "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc";

    let supabaseClient = null;
    let currentProduct = null;
    let linkToken = null;

    const elements = {};

    function getElements() {
        elements.loading = document.getElementById("loadingMessage");
        elements.error = document.getElementById("errorMessage");
        elements.errorText = document.getElementById("errorText");
        elements.card = document.getElementById("productCard");
        elements.image = document.getElementById("productImage");
        elements.name = document.getElementById("productName");
        elements.description = document.getElementById("productDescription");
        elements.price = document.getElementById("productPrice");
        elements.gain = document.getElementById("productGain");
        elements.margin = document.getElementById("productMargin");
        elements.button = document.getElementById("resaleButton");

        const required = [
            "loading",
            "error",
            "errorText",
            "card",
            "image",
            "name",
            "description",
            "price",
            "gain",
            "margin",
            "button"
        ];

        for (const key of required) {
            if (!elements[key]) {
                throw new Error(
                    "Não foi possível localizar um elemento da página: " + key
                );
            }
        }
    }

    function formatAOA(value) {
        return Number(value || 0).toLocaleString("pt-PT", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function showLoading(show) {
        elements.loading.hidden = !show;
    }

    function showError(message) {
        showLoading(false);

        elements.card.hidden = true;
        elements.error.hidden = false;

        elements.errorText.textContent = message;
    }

    // Aceita UUID com hífens ou token hexadecimal de 32 caracteres.
    function validToken(value) {
        const token = String(value || "").trim();

        const tokenWithoutHyphens =
            /^[0-9a-f]{32}$/i;

        const uuidToken =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        return (
            tokenWithoutHyphens.test(token) ||
            uuidToken.test(token)
        );
    }

    function getToken() {
        const params = new URLSearchParams(
            window.location.search
        );

        return (params.get("token") || "").trim();
    }

    function initializeSupabase() {
        if (
            !window.supabase ||
            !window.supabase.createClient
        ) {
            throw new Error(
                "Não foi possível carregar o serviço de ligação."
            );
        }

        supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_KEY
        );
    }

    async function loadProduct() {
        linkToken = getToken();

        if (!linkToken || !validToken(linkToken)) {
            throw new Error(
                "O link do produto é inválido ou está incompleto."
            );
        }

        const { data, error } = await supabaseClient.rpc(
            "get_public_exclusive_product",
            {
                p_token: linkToken
            }
        );

        if (error) {
            console.error(
                "Erro ao consultar produto exclusivo:",
                error
            );

            throw new Error(
                "Não foi possível consultar este produto. Tente novamente mais tarde."
            );
        }

        const product = Array.isArray(data)
            ? data[0]
            : data;

        if (!product || !product.product_id) {
            throw new Error(
                "Este produto não existe, foi desactivado ou o link expirou."
            );
        }

        const price = Number(product.product_price);
        const margin = Number(product.margin_rate);
        const gain = Number(product.estimated_gain);

        if (
            !Number.isFinite(price) ||
            price <= 0 ||
            !Number.isFinite(margin) ||
            margin <= 0 ||
            margin > 100 ||
            !Number.isFinite(gain) ||
            gain < 0
        ) {
            throw new Error(
                "Os dados deste produto não são válidos."
            );
        }

        currentProduct = {
            id: product.product_id,
            name: product.product_name || "Produto exclusivo",
            description: product.product_description || "",
            image: product.product_image_url || "",
            price: price,
            margin: margin,
            gain: gain
        };

        renderProduct();
    }

    function renderProduct() {
        if (!currentProduct) return;

        elements.name.textContent =
            currentProduct.name;

        elements.description.textContent =
            currentProduct.description ||
            "Produto exclusivo disponível para revenda através da ALBB REEVENDAS.";

        elements.price.textContent =
            formatAOA(currentProduct.price);

        elements.gain.textContent =
            formatAOA(currentProduct.gain);

        elements.margin.textContent =
            "Margem de ganho: " +
            currentProduct.margin.toLocaleString("pt-PT") +
            "%";

        if (currentProduct.image) {
            elements.image.src =
                currentProduct.image;

            elements.image.alt =
                currentProduct.name;

            elements.image.style.display = "block";

            elements.image.onerror = function () {
                this.style.display = "none";
            };
        } else {
            elements.image.style.display = "none";
        }

        elements.button.disabled = false;

        elements.button.textContent =
            "Revender este produto";

        elements.button.onclick =
            proceedToResale;

        elements.card.hidden = false;

        elements.error.hidden = true;

        showLoading(false);
    }

    async function proceedToResale() {
        if (!currentProduct || !linkToken) {
            showError(
                "Não foi possível identificar o produto."
            );
            return;
        }

        elements.button.disabled = true;

        elements.button.textContent =
            "A preparar revenda...";

        try {
            const {
                data: sessionData,
                error: sessionError
            } = await supabaseClient.auth.getSession();

            if (sessionError) {
                throw sessionError;
            }

            const session =
                sessionData && sessionData.session
                    ? sessionData.session
                    : null;

            const target =
                "./pedidos.html?mode=exclusive&token=" +
                encodeURIComponent(linkToken);

            if (!session) {
                window.location.href =
                    "./login.html?next=" +
                    encodeURIComponent(target);

                return;
            }

            window.location.href = target;

        } catch (error) {
            console.error(
                "Erro ao continuar:",
                error
            );

            alert(
                error.message ||
                "Não foi possível continuar. Tente novamente."
            );

            elements.button.disabled = false;

            elements.button.textContent =
                "Revender este produto";
        }
    }

    async function initialize() {
        try {
            getElements();

            initializeSupabase();

            await loadProduct();

        } catch (error) {
            console.error(
                "Erro ao iniciar produto exclusivo:",
                error
            );

            showError(
                error.message ||
                "Não foi possível carregar o produto."
            );
        }
    }

    document.addEventListener(
        "DOMContentLoaded",
        initialize
    );

})();
