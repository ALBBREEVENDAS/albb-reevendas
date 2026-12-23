/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - V11
   ETAPA 1 DE 4
========================================= */

const ALBB_CONFIG = {
    supabaseUrl: "https://vkjflnijfmwihpqtredc.supabase.co",
    supabaseKey: "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc",
    phoneDomain: "phone.albbreevendas.com"
};

let albbSupabase = null;
let currentUserCache = null;
let productsCache = [];
let albbInitialized = false;
let albbInitPromise = null;

/* =========================================
   OBJECTO PRINCIPAL
========================================= */

const ALBB = {
    commission: 0.005,

    get(key, fallback = []) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : fallback;
        } catch (error) {
            console.error("Erro ao ler armazenamento:", error);
            return fallback;
        }
    },

    save(key, value) {
        try {
            if (value === null || value === undefined) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, JSON.stringify(value));
            }
        } catch (error) {
            console.error("Erro ao guardar armazenamento:", error);
        }
    },

    user() {
        return currentUserCache;
    },

    // CORRECÇÃO: disponibiliza o método usado
    // pelas funções de perfil, compras e revendas.
    getUser() {
        return currentUserCache;
    },

    products() {
        return productsCache.filter(
            product => product.active === true
        );
    },

    cart() {
        return this.get("albb_user_cart", []);
    },

    money(value) {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    },

    requireLogin() {
        if (!currentUserCache) {
            const destination =
                window.location.pathname.split("/").pop() +
                window.location.search;

            window.location.href =
                "login.html?next=" +
                encodeURIComponent(destination);

            return false;
        }

        return true;
    },

    async logout() {
        try {
            if (albbSupabase) {
                await albbSupabase.auth.signOut();
            }
        } catch (error) {
            console.error("Erro ao terminar sessão:", error);
        }

        currentUserCache = null;
        window.location.href = "login.html";
    }
};

/* =========================================
   DESTINO DEPOIS DA AUTENTICAÇÃO
========================================= */

function getSafeReturnPath() {
    const parameters = new URLSearchParams(
        window.location.search
    );

    const requested = parameters.get("next");

    if (!requested) {
        return "perfil.html";
    }

    try {
        const destination = new URL(
            requested,
            window.location.origin
        );

        if (destination.origin !== window.location.origin) {
            return "perfil.html";
        }

        const page = destination.pathname
            .split("/")
            .pop();

        const allowedPages = [
            "pedidos.html",
            "perfil.html",
            "index.html",
            "produtos.html",
            "carrinho.html"
        ];

        if (!allowedPages.includes(page)) {
            return "perfil.html";
        }

        if (page === "pedidos.html") {
            const token = destination.searchParams.get("token");

            if (
                token &&
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)
            ) {
                return "perfil.html";
            }

            return "pedidos.html" +
                (token
                    ? "?token=" + encodeURIComponent(token)
                    : "");
        }

        return page + destination.search;

    } catch (error) {
        console.error("Destino de autenticação inválido:", error);
        return "perfil.html";
    }
}

/* =========================================
   CARREGAR BIBLIOTECA SUPABASE
========================================= */

function loadSupabaseLibrary() {
    return new Promise((resolve, reject) => {
        if (window.supabase) {
            resolve();
            return;
        }

        const existingScript = document.querySelector(
            'script[data-albb-supabase="true"]'
        );

        if (existingScript) {
            existingScript.addEventListener("load", () => {
                if (window.supabase) {
                    resolve();
                } else {
                    reject(
                        new Error("Biblioteca Supabase indisponível.")
                    );
                }
            }, { once: true });

            existingScript.addEventListener("error", () => {
                reject(
                    new Error("Falha ao carregar o Supabase.")
                );
            }, { once: true });

            return;
        }

        const script = document.createElement("script");

        script.src =
            "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

        script.dataset.albbSupabase = "true";

        script.onload = () => {
            if (window.supabase) {
                resolve();
            } else {
                reject(
                    new Error("Biblioteca Supabase indisponível.")
                );
            }
        };

        script.onerror = () => {
            reject(
                new Error("Não foi possível carregar o Supabase.")
            );
        };

        document.head.appendChild(script);
    });
}

/* =========================================
   INICIALIZAR PLATAFORMA
========================================= */

async function initializeALBB() {
    if (albbInitialized) return true;

    if (albbInitPromise) {
        return albbInitPromise;
    }

    albbInitPromise = (async () => {
        try {
            await loadSupabaseLibrary();

            if (!albbSupabase) {
                albbSupabase = window.supabase.createClient(
                    ALBB_CONFIG.supabaseUrl,
                    ALBB_CONFIG.supabaseKey
                );

                window.albbSupabase = albbSupabase;
            }

            await loadCurrentUser();
            await loadProducts();

            // CORRECÇÃO: os filtros só são preparados
            // depois de os produtos estarem carregados.
            initializeProductFilters();

            renderProducts();
            renderCart();

            await renderProfile();
            await renderOrders();
            await renderResales();

            albbInitialized = true;

            return true;

        } catch (error) {
            console.error(
                "Erro ao inicializar ALBB REEVENDAS:",
                error
            );

            throw error;

        } finally {
            albbInitPromise = null;
        }
    })();

    return albbInitPromise;
}

/* =========================================
   NORMALIZAR TELEFONE
========================================= */

function normalizePhone(value) {
    let phone = String(value || "").replace(/\D/g, "");

    if (phone.length === 9) {
        phone = "244" + phone;
    }

    if (phone.length < 11 || phone.length > 15) {
        return null;
    }

    return "+" + phone;
}

/* =========================================
   IDENTIFICAR E-MAIL OU TELEFONE
========================================= */

function identifyContact(value) {
    const contact = String(value || "").trim();

    if (!contact) {
        throw new Error(
            "Introduza o seu e-mail ou número de telefone."
        );
    }

    if (contact.includes("@")) {
        const email = contact.toLowerCase();

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email)) {
            throw new Error("Introduza um e-mail válido.");
        }

        if (email.endsWith("@" + ALBB_CONFIG.phoneDomain)) {
            throw new Error(
                "Este domínio é reservado pelo sistema."
            );
        }

        return {
            type: "email",
            authEmail: email,
            phone: null
        };
    }

    const phone = normalizePhone(contact);

    if (!phone) {
        throw new Error(
            "Introduza um número de telefone válido."
        );
    }

    const digits = phone.replace(/\D/g, "");

    return {
        type: "phone",
        authEmail: digits + "@" + ALBB_CONFIG.phoneDomain,
        phone
    };
}

/* =========================================
   REGISTAR UTILIZADOR
========================================= */

async function registerUser(
    name,
    contact,
    password,
    confirmation
) {
    try {
        if (!albbSupabase) {
            return {
                success: false,
                message: "O sistema ainda está a carregar."
            };
        }

        name = String(name || "").trim();
        password = String(password || "");
        confirmation = String(confirmation || "");

        if (!name || !contact || !password || !confirmation) {
            return {
                success: false,
                message: "Preencha todos os campos."
            };
        }

        if (password.length < 6) {
            return {
                success: false,
                message:
                    "A palavra-passe deve ter pelo menos 6 caracteres."
            };
        }

        if (password !== confirmation) {
            return {
                success: false,
                message: "As palavras-passe não coincidem."
            };
        }

        const identity = identifyContact(contact);

        const { data, error } = await albbSupabase.auth.signUp({
            email: identity.authEmail,
            password,
            options: {
                data: {
                    full_name: name,
                    phone: identity.phone,
                    login_type: identity.type
                }
            }
        });

        if (error) {
            console.error("Erro de registo:", error);

            const message = String(
                error.message || ""
            ).toLowerCase();

            if (
                message.includes("already") ||
                message.includes("registered") ||
                message.includes("duplicate") ||
                message.includes("unique")
            ) {
                return {
                    success: false,
                    message:
                        "Este e-mail ou número já está registado."
                };
            }

            return {
                success: false,
                message:
                    error.message ||
                    "Não foi possível criar a conta."
            };
        }

        if (!data || !data.user) {
            return {
                success: false,
                message:
                    "Não foi possível confirmar a criação da conta."
            };
        }

        if (!data.session) {
            return {
                success: false,
                message:
                    "A conta foi criada, mas precisa de confirmar " +
                    "o registo antes de iniciar sessão."
            };
        }

        await loadCurrentUser();

        if (!currentUserCache) {
            return {
                success: false,
                message:
                    "A conta foi criada, mas o perfil ainda não foi carregado."
            };
        }

        return {
            success: true,
            message: "Conta criada com sucesso."
        };

    } catch (error) {
        console.error("Erro no registo:", error);

        return {
            success: false,
            message:
                error.message ||
                "Ocorreu um erro ao criar a conta."
        };
    }
}

/* =========================================
   INICIAR SESSÃO
========================================= */

async function loginUser(contact, password) {
    try {
        if (!albbSupabase) {
            return {
                success: false,
                message: "O sistema ainda está a carregar."
            };
        }

        contact = String(contact || "").trim();
        password = String(password || "");

        if (!contact || !password) {
            return {
                success: false,
                message: "Introduza os seus dados de acesso."
            };
        }

        const identity = identifyContact(contact);

        const { data, error } =
            await albbSupabase.auth.signInWithPassword({
                email: identity.authEmail,
                password
            });

        if (error) {
            console.error("Erro de autenticação:", error);

            return {
                success: false,
                message:
                    "E-mail/número ou palavra-passe incorrectos."
            };
        }

        if (!data || !data.user) {
            return {
                success: false,
                message:
                    "Não foi possível confirmar a sessão."
            };
        }

        await loadCurrentUser();

        if (!currentUserCache) {
            await albbSupabase.auth.signOut();

            return {
                success: false,
                message:
                    "A sessão foi iniciada, mas o perfil não foi encontrado. " +
                    "Verifique se existe um registo correspondente na tabela profiles."
            };
        }

        if (currentUserCache.status !== "active") {
            await albbSupabase.auth.signOut();

            currentUserCache = null;

            return {
                success: false,
                message:
                    "Esta conta está suspensa. Contacte o administrador."
            };
        }

        return {
            success: true,
            message: "Sessão iniciada com sucesso."
        };

    } catch (error) {
        console.error("Erro no login:", error);

        return {
            success: false,
            message:
                error.message ||
                "Não foi possível iniciar sessão."
        };
    }
}

/* =========================================
   CARREGAR UTILIZADOR, CARTEIRA
   E DADOS BANCÁRIOS
========================================= */

async function loadCurrentUser() {
    if (!albbSupabase) {
        currentUserCache = null;
        return null;
    }

    const {
        data: authData,
        error: authError
    } = await albbSupabase.auth.getUser();

    if (authError || !authData || !authData.user) {
        if (authError) {
            console.error(
                "Erro ao validar sessão:",
                authError
            );
        }

        currentUserCache = null;
        return null;
    }

    const userId = authData.user.id;

    const {
        data: profile,
        error: profileError
    } = await albbSupabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

    if (profileError || !profile) {
        console.error(
            "Erro ao carregar perfil:",
            profileError
        );

        currentUserCache = null;
        return null;
    }

    const {
        data: wallet,
        error: walletError
    } = await albbSupabase
        .from("wallets")
        .select("balance,reserved_balance")
        .eq("user_id", userId)
        .maybeSingle();

    if (walletError) {
        console.error(
            "Erro ao carregar carteira:",
            walletError
        );
    }

    const {
        data: bankDetails,
        error: bankError
    } = await albbSupabase
        .from("user_bank_details")
        .select("account_holder_name,iban")
        .eq("user_id", userId)
        .maybeSingle();

    if (bankError) {
        console.error(
            "Erro ao carregar dados bancários:",
            bankError
        );
    }

    const totalBalance = wallet
        ? Number(wallet.balance || 0)
        : 0;

    const reservedBalance = wallet
        ? Number(wallet.reserved_balance || 0)
        : 0;

    currentUserCache = {
        id: profile.id,
        name: profile.full_name || "",
        email: authData.user.email || "",
        phone: profile.phone || "",
        status: profile.status || "active",

        balance: Math.max(
            0,
            totalBalance - reservedBalance
        ),

        totalBalance,
        reservedBalance,

        walletLoaded: !walletError && !!wallet,

        accountHolderName:
            bankDetails?.account_holder_name || "",

        iban:
            bankDetails?.iban || "",

        bankDetailsLoaded: !bankError
    };

    return currentUserCache;
}

/* =========================================
   OBTER UTILIZADOR ACTUAL
========================================= */

async function getCurrentUser() {
    if (!currentUserCache) {
        await loadCurrentUser();
    }

    return currentUserCache;
}

/* =========================================
   ACTUALIZAR PERFIL
========================================= */

async function updateCurrentUser(changes) {
    if (!currentUserCache) return false;

    console.warn(
        "Actualização de perfil ainda não activada. " +
        "É necessário configurar as permissões RLS."
    );

    return false;
}

/* =========================================
   CARREGAR PRODUTOS DO CATÁLOGO
========================================= */

async function loadProducts() {
    if (!albbSupabase) return false;

    const { data, error } = await albbSupabase
        .from("products")
        .select("*")
        .eq("active", true)
        .eq("product_type", "catalog")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar produtos:", error);

        productsCache = [];

        return false;
    }

    productsCache = data || [];

    return true;
}

/* ===== FIM DA ETAPA 1 DE 4 ===== *//* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - V11
   ETAPA 2 DE 4
========================================= */

/* =========================================
   RENDERIZAR PRODUTOS
========================================= */

function renderProducts(targetId = null, sourceProducts = null) {
    const targetIds = targetId
        ? [targetId]
        : ["productsGrid", "homeProducts"];

    const products = Array.isArray(sourceProducts)
        ? sourceProducts
        : ALBB.products();

    targetIds.forEach(id => {
        const grid = document.getElementById(id);

        if (!grid) return;

        if (!products.length) {
            grid.innerHTML = `
                <div class="empty-products">
                    <div class="empty-icon">▦</div>
                    <strong>Nenhum produto disponível</strong>
                    <p>Volte mais tarde para consultar os produtos.</p>
                </div>
            `;
            return;
        }

        grid.innerHTML = products.map(product => `
            <article class="product-card">
                <img
                    src="${escapeHTML(product.image_url || "")}"
                    alt="${escapeHTML(product.name || "Produto")}"
                    onerror="this.style.display='none'"
                >

                <div class="product-info">
                    <small>${escapeHTML(product.category || "Geral")}</small>

                    <h3>${escapeHTML(product.name || "Produto")}</h3>

                    <p>${escapeHTML(product.description || "")}</p>

                    <strong>${ALBB.money(product.price)}</strong>

                    <button
                        type="button"
                        class="btn btn-primary"
                        onclick="addToCart('${escapeHTML(product.id)}')"
                    >
                        Adicionar ao carrinho
                    </button>

                    <button
                        type="button"
                        class="btn btn-secondary"
                        onclick="requestResale('${escapeHTML(product.id)}', 'catalog', null, this)"
                    >
                        Revender produto
                    </button>

                    <small class="commission-info">
                        Comissão de revenda: 0,50%
                    </small>
                </div>
            </article>
        `).join("");
    });
}

/* =========================================
   PESQUISA E FILTROS DO CATÁLOGO
========================================= */

function initializeProductFilters() {
    const search = document.getElementById("productSearch");
    const category = document.getElementById("categoryFilter");

    if (!search || !category) return;

    const categories = [
        ...new Set(
            ALBB.products()
                .map(product => product.category)
                .filter(Boolean)
        )
    ];

    category.innerHTML =
        '<option value="">Todas as categorias</option>';

    categories.forEach(name => {
        const option = document.createElement("option");

        option.value = name;
        option.textContent = name;

        category.appendChild(option);
    });

    function filterProducts() {
        const term = search.value.trim().toLowerCase();
        const selected = category.value;

        const filtered = ALBB.products().filter(product => {
            const name = String(product.name || "").toLowerCase();

            const description = String(
                product.description || ""
            ).toLowerCase();

            const productCategory = String(
                product.category || ""
            );

            return (
                (name.includes(term) || description.includes(term)) &&
                (!selected || productCategory === selected)
            );
        });

        renderProducts("productsGrid", filtered);
    }

    search.addEventListener("input", filterProducts);
    category.addEventListener("change", filterProducts);

    filterProducts();
}

/* =========================================
   CONSULTAR PRODUTO EXCLUSIVO PELO TOKEN
========================================= */

async function getExclusiveProduct(linkToken) {
    if (!albbSupabase) {
        throw new Error(
            "O sistema ainda não está ligado ao servidor."
        );
    }

    if (!linkToken) {
        throw new Error("O link exclusivo não é válido.");
    }

    const validToken =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!validToken.test(String(linkToken))) {
        throw new Error("A identificação do link é inválida.");
    }

    const { data, error } = await albbSupabase.rpc(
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
            "Não foi possível consultar este produto exclusivo."
        );
    }

    const product = Array.isArray(data)
        ? data[0]
        : data;

    if (!product || !product.product_id) {
        throw new Error(
            "Este produto exclusivo não existe ou já não está disponível."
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
            "Os dados deste produto exclusivo são inválidos."
        );
    }

    return {
        id: product.product_id,
        name: product.product_name || "Produto exclusivo",
        price,
        description: product.product_description || "",
        image_url: product.product_image_url || "",
        margin_rate: margin,
        estimated_gain: gain,
        active: true,
        product_type: "exclusive"
    };
}

/* =========================================
   SOLICITAR REVENDA
========================================= */

async function requestResale(
    productId,
    mode = "catalog",
    linkToken = null,
    button = null
) {
    if (!ALBB.requireLogin()) return false;

    if (!["catalog", "link", "exclusive"].includes(mode)) {
        alert("Modalidade de revenda inválida.");
        return false;
    }

    if (
        (mode === "link" || mode === "exclusive") &&
        !linkToken
    ) {
        alert("O link de revenda não é válido.");
        return false;
    }

    const originalText = button
        ? button.textContent
        : "";

    if (button) {
        button.disabled = true;
        button.textContent = "A processar...";
    }

    try {
        await loadCurrentUser();

        if (!currentUserCache) {
            throw new Error(
                "Não foi possível validar a sua sessão. Entre novamente."
            );
        }

        if (currentUserCache.status !== "active") {
            throw new Error("A sua conta está suspensa.");
        }

        if (!currentUserCache.walletLoaded) {
            throw new Error(
                "Não foi possível carregar a carteira. Tente novamente."
            );
        }

        let product = null;

        if (mode === "exclusive") {
            product = await getExclusiveProduct(linkToken);

            if (
                productId &&
                String(product.id) !== String(productId)
            ) {
                throw new Error(
                    "O produto não corresponde ao link recebido."
                );
            }

            productId = product.id;

        } else {
            product = productsCache.find(
                item => String(item.id) === String(productId)
            );

            if (!product || product.active !== true) {
                throw new Error(
                    "Este produto não está disponível."
                );
            }

            if (product.product_type !== "catalog") {
                throw new Error(
                    "Este produto não pertence ao catálogo."
                );
            }
        }

        const productPrice = Number(product.price || 0);

        if (
            !Number.isFinite(productPrice) ||
            productPrice <= 0
        ) {
            throw new Error("O preço deste produto é inválido.");
        }

        if (currentUserCache.balance < productPrice) {
            throw new Error(
                "Saldo disponível insuficiente.\n\n" +
                "Preço do produto: " +
                ALBB.money(productPrice) +
                "\nSaldo disponível: " +
                ALBB.money(currentUserCache.balance)
            );
        }

        const storageKey = "albb_pending_resale";

        let pending = ALBB.get(storageKey, null);

        const sameRequest =
            pending &&
            pending.userId === currentUserCache.id &&
            String(pending.productId) === String(productId) &&
            pending.mode === mode &&
            pending.linkToken === linkToken &&
            pending.key;

        if (!sameRequest) {
            if (
                !window.crypto ||
                typeof window.crypto.randomUUID !== "function"
            ) {
                throw new Error(
                    "Não foi possível gerar uma identificação segura. " +
                    "Actualize o navegador."
                );
            }

            pending = {
                userId: currentUserCache.id,
                productId,
                mode,
                linkToken,
                key: "albb-resale-" +
                    currentUserCache.id + "-" +
                    window.crypto.randomUUID()
            };

            ALBB.save(storageKey, pending);
        }

        const { data: resaleId, error } =
            await albbSupabase.rpc(
                "request_resale",
                {
                    p_product_id: productId,
                    p_mode: mode,
                    p_link_token: linkToken,
                    p_idempotency_key: pending.key
                }
            );

        if (error) {
            console.error(
                "Erro ao solicitar revenda:",
                error
            );

            throw error;
        }

        if (!resaleId) {
            throw new Error(
                "O sistema não devolveu a identificação da revenda."
            );
        }

        ALBB.save(storageKey, null);

        await loadCurrentUser();
        await renderResales();
        await renderProfile();

        const rewardDescription = mode === "exclusive"
            ? "\nMargem: " + product.margin_rate + "%" +
              "\nGanho estimado: " +
              ALBB.money(product.estimated_gain)
            : "";

        alert(
            "Pedido de revenda enviado com sucesso!\n\n" +
            "Produto: " + product.name +
            "\nValor reservado: " +
            ALBB.money(productPrice) +
            rewardDescription +
            "\n\nO pedido aguarda aprovação do administrador."
        );

        return true;

    } catch (error) {
        console.error(
            "Erro na solicitação de revenda:",
            error
        );

        alert(
            error.message ||
            "Não foi possível solicitar a revenda. Tente novamente."
        );

        return false;

    } finally {
        if (button) {
            button.disabled = false;

            button.textContent =
                originalText || "Revender produto";
        }
    }
}

/* =========================================
   ADICIONAR AO CARRINHO
========================================= */

function addToCart(productId) {
    const product = productsCache.find(
        item => String(item.id) === String(productId)
    );

    if (!product || product.active !== true) {
        alert("Produto não encontrado ou indisponível.");
        return;
    }

    const cart = ALBB.cart();

    const existing = cart.find(
        item => String(item.productId) === String(productId)
    );

    if (existing) {
        existing.quantity = Math.min(
            100,
            Number(existing.quantity || 1) + 1
        );
    } else {
        cart.push({
            productId: product.id,
            quantity: 1
        });
    }

    ALBB.save("albb_user_cart", cart);

    renderCart();

    alert("Produto adicionado ao carrinho.");
}

/* =========================================
   RENDERIZAR CARRINHO
========================================= */

function renderCart() {
    const cartContainer = document.getElementById("cartItems");
    const cartTotal = document.getElementById("cartTotal");
    const cartCount = document.getElementById("cartCount");

    const cart = ALBB.cart();

    let total = 0;
    let quantityTotal = 0;

    const validItems = cart.map(item => {
        const product = productsCache.find(
            product =>
                String(product.id) === String(item.productId)
        );

        if (!product || product.active !== true) {
            return null;
        }

        const quantity = Math.max(
            1,
            Math.min(
                100,
                Math.floor(Number(item.quantity || 1))
            )
        );

        const subtotal =
            Number(product.price || 0) * quantity;

        total += subtotal;
        quantityTotal += quantity;

        return {
            product,
            quantity,
            subtotal
        };
    }).filter(Boolean);

    if (cartContainer) {
        if (!validItems.length) {
            cartContainer.innerHTML = `
                <div class="empty-state">
                    <h3>O carrinho está vazio</h3>
                    <p>Adicione produtos para continuar.</p>
                </div>
            `;
        } else {
            cartContainer.innerHTML = validItems.map(item => `
                <div class="cart-item">
                    <div>
                        <h3>${escapeHTML(item.product.name)}</h3>
                        <p>Quantidade: ${item.quantity}</p>
                        <strong>${ALBB.money(item.subtotal)}</strong>
                    </div>

                    <button
                        type="button"
                        onclick="removeCartItem('${escapeHTML(item.product.id)}')"
                    >
                        Remover
                    </button>
                </div>
            `).join("");
        }
    }

    if (cartTotal) {
        cartTotal.textContent = ALBB.money(total);
    }

    if (cartCount) {
        cartCount.textContent = String(quantityTotal);
    }

    const checkoutButton =
        document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.disabled = validItems.length === 0;
    }
}

/* =========================================
   REMOVER ITEM DO CARRINHO
========================================= */

function removeCartItem(productId) {
    const cart = ALBB.cart().filter(
        item => String(item.productId) !== String(productId)
    );

    ALBB.save("albb_user_cart", cart);

    renderCart();
}

/* =========================================
   FINALIZAR COMPRA
========================================= */

async function createOrder() {
    if (!ALBB.requireLogin()) return false;

    const cart = ALBB.cart();

    if (!cart.length) {
        alert("O carrinho está vazio.");
        return false;
    }

    const checkoutButton =
        document.getElementById("checkoutButton");

    if (checkoutButton && checkoutButton.disabled) {
        return false;
    }

    const originalText = checkoutButton
        ? checkoutButton.textContent
        : "Finalizar compra";

    if (checkoutButton) {
        checkoutButton.disabled = true;
        checkoutButton.textContent = "A processar compra...";
    }

    try {
        await loadCurrentUser();

        if (!currentUserCache) {
            throw new Error(
                "Não foi possível validar a sua sessão."
            );
        }

        if (currentUserCache.status !== "active") {
            throw new Error("A sua conta está suspensa.");
        }

        if (!currentUserCache.walletLoaded) {
            throw new Error(
                "Não foi possível carregar a carteira."
            );
        }

        const items = cart.map(item => ({
            product_id: item.productId,
            quantity: Math.floor(Number(item.quantity || 1))
        }));

        if (items.some(item =>
            !item.product_id ||
            !Number.isInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 100
        )) {
            throw new Error(
                "O carrinho contém dados inválidos."
            );
        }

        let pendingKey = ALBB.get(
            "albb_pending_purchase",
            null
        );

        if (
            !pendingKey ||
            pendingKey.userId !== currentUserCache.id ||
            !pendingKey.key
        ) {
            if (
                !window.crypto ||
                typeof window.crypto.randomUUID !== "function"
            ) {
                throw new Error(
                    "Não foi possível gerar uma identificação segura."
                );
            }

            pendingKey = {
                userId: currentUserCache.id,
                key: "albb-" +
                    currentUserCache.id + "-" +
                    window.crypto.randomUUID()
            };

            ALBB.save("albb_pending_purchase", pendingKey);
        }

        const { data: orderId, error } =
            await albbSupabase.rpc(
                "purchase_products",
                {
                    p_items: items,
                    p_idempotency_key: pendingKey.key
                }
            );

        if (error) {
            console.error("Erro na compra:", error);
            throw error;
        }

        if (!orderId) {
            throw new Error(
                "O sistema não devolveu a identificação da compra."
            );
        }

        ALBB.save("albb_user_cart", []);
        ALBB.save("albb_pending_purchase", null);

        await loadCurrentUser();
        await renderOrders();

        renderCart();
        await renderProfile();

        alert(
            "Compra concluída com sucesso!\n" +
            "Número do pedido: " + orderId
        );

        return true;

    } catch (error) {
        console.error(
            "Erro ao finalizar compra:",
            error
        );

        alert(
            error.message ||
            "Não foi possível concluir a compra. " +
            "Verifique a ligação à internet e tente novamente."
        );

        return false;

    } finally {
        if (checkoutButton) {
            checkoutButton.disabled = false;
            checkoutButton.textContent = originalText;
        }
    }
}

/* ===== FIM DA ETAPA 2 DE 4 ===== *//* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - V11
   ETAPA 3 DE 4
========================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));
}

function formatDate(value) {
    if (!value) return "Data indisponível";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Data indisponível";
    }

    return date.toLocaleString("pt-PT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function getStatusLabel(status) {
    const labels = {
        pending: "Pendente",
        confirmed: "Confirmado",
        cancelled: "Cancelado",
        completed: "Concluído",
        paid: "Pago",
        approved: "Aprovado",
        rejected: "Rejeitado",
        processing: "Em processamento"
    };

    return labels[status] || status || "Indefinido";
}

function getStatusClass(status) {
    if (["confirmed", "completed", "paid", "approved"].includes(status)) {
        return "success";
    }

    if (["cancelled", "rejected"].includes(status)) {
        return "danger";
    }

    return "warning";
}

function findPageContainer(ids) {
    for (const id of ids) {
        const element = document.getElementById(id);

        if (element) return element;
    }

    return null;
}

/* =========================================
   HISTÓRICO DE COMPRAS
========================================= */

async function renderOrders() {
    const container = findPageContainer([
        "ordersList",
        "ordersContainer",
        "myOrders",
        "pedidosList"
    ]);

    if (!container) return;

    const user = ALBB.getUser();

    if (!user || !user.id) {
        container.innerHTML =
            "<p>Inicie sessão para consultar os seus pedidos.</p>";
        return;
    }

    container.innerHTML = "<p>A carregar os seus pedidos...</p>";

    try {
        const { data: orders, error } = await albbSupabase
            .from("orders")
            .select(`
                id,
                status,
                total,
                currency,
                payment_method,
                created_at,
                order_items (
                    id,
                    product_name,
                    unit_price,
                    quantity,
                    subtotal
                )
            `)
            .eq("buyer_id", user.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        if (!orders || orders.length === 0) {
            container.innerHTML =
                "<p>Ainda não existem compras registadas.</p>";
            return;
        }

        container.innerHTML = orders.map(order => {
            const items = order.order_items || [];

            return `
                <article class="history-card">
                    <div class="history-card-header">
                        <strong>Pedido #${escapeHTML(order.id.slice(0, 8))}</strong>

                        <span class="status ${getStatusClass(order.status)}">
                            ${escapeHTML(getStatusLabel(order.status))}
                        </span>
                    </div>

                    <p>Data: ${escapeHTML(formatDate(order.created_at))}</p>

                    <div class="history-items">
                        ${items.map(item => `
                            <div class="history-item">
                                <span>${escapeHTML(item.product_name)}</span>

                                <span>
                                    ${Number(item.quantity)} ×
                                    ${ALBB.money(item.unit_price)}
                                </span>

                                <strong>${ALBB.money(item.subtotal)}</strong>
                            </div>
                        `).join("")}
                    </div>

                    <div class="history-total">
                        <strong>Total:</strong>
                        <strong>${ALBB.money(order.total)}</strong>
                    </div>

                    ${order.payment_method ? `
                        <p>Método de pagamento:
                            ${escapeHTML(order.payment_method)}
                        </p>
                    ` : ""}
                </article>
            `;
        }).join("");

    } catch (error) {
        console.error("Erro ao carregar compras:", error);

        container.innerHTML =
            "<p>Não foi possível carregar o histórico de compras.</p>";
    }
}

/* =========================================
   HISTÓRICO DE REVENDAS
========================================= */

async function renderResales() {
    const container = findPageContainer([
        "resalesList",
        "resalesContainer",
        "myResales",
        "revendasList"
    ]);

    if (!container) return;

    const pendingCountElement =
        document.getElementById("resalesPendingCount");

    const paidCommissionElement =
        document.getElementById("resalesPaidCommission");

    const user = ALBB.getUser();

    if (!user || !user.id) {
        container.innerHTML =
            "<p>Inicie sessão para consultar as suas revendas.</p>";
        return;
    }

    container.innerHTML =
        "<p>A carregar o histórico de revendas...</p>";

    try {
        const { data: resales, error } = await albbSupabase
            .from("resales")
            .select(`
                id,
                product_id,
                mode,
                product_price,
                sale_price,
                commission_rate,
                commission_amount,
                status,
                created_at,
                confirmed_at
            `)
            .eq("seller_id", user.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        if (!resales || resales.length === 0) {
            container.innerHTML =
                "<p>Ainda não existem revendas registadas.</p>";

            if (pendingCountElement) {
                pendingCountElement.textContent = "0";
            }

            if (paidCommissionElement) {
                paidCommissionElement.textContent = ALBB.money(0);
            }

            return;
        }

        const pendingCount = resales.filter(
            resale => resale.status === "pending"
        ).length;

        const productIds = [
            ...new Set(
                resales.map(item => item.product_id).filter(Boolean)
            )
        ];

        let productNames = {};

        if (productIds.length > 0) {
            const { data: products, error: productsError } =
                await albbSupabase
                    .from("products")
                    .select("id, name")
                    .in("id", productIds);

            if (!productsError && products) {
                products.forEach(product => {
                    productNames[product.id] = product.name;
                });
            }
        }

        const resaleIds = resales.map(item => item.id);

        let paidCommissions = {};
        let totalPaid = 0;

        if (resaleIds.length > 0) {
            const { data: commissions, error: commissionError } =
                await albbSupabase
                    .from("commissions")
                    .select("resale_id, amount, status")
                    .in("resale_id", resaleIds)
                    .eq("user_id", user.id);

            if (!commissionError && commissions) {
                commissions.forEach(commission => {
                    if (commission.status === "paid") {
                        const amount = Number(commission.amount || 0);

                        paidCommissions[commission.resale_id] =
                            Number(
                                paidCommissions[commission.resale_id] || 0
                            ) + amount;

                        totalPaid += amount;
                    }
                });
            }
        }

        if (pendingCountElement) {
            pendingCountElement.textContent =
                String(pendingCount);
        }

        if (paidCommissionElement) {
            paidCommissionElement.textContent =
                ALBB.money(totalPaid);
        }

        container.innerHTML = resales.map(resale => {
            const modeLabels = {
                catalog: "Catálogo",
                link: "Link personalizado",
                exclusive: "Produto exclusivo"
            };

            const name = productNames[resale.product_id] ||
                (resale.mode === "exclusive"
                    ? "Produto exclusivo"
                    : "Produto");

            const rate = Number(resale.commission_rate || 0);
            const gain = Number(resale.commission_amount || 0);
            const paid = Number(paidCommissions[resale.id] || 0);

            return `
                <article class="history-card">
                    <div class="history-card-header">
                        <strong>${escapeHTML(name)}</strong>

                        <span class="status ${getStatusClass(resale.status)}">
                            ${escapeHTML(getStatusLabel(resale.status))}
                        </span>
                    </div>

                    <p>Modalidade:
                        ${escapeHTML(modeLabels[resale.mode] || resale.mode)}
                    </p>

                    <p>Data:
                        ${escapeHTML(formatDate(resale.created_at))}
                    </p>

                    <p>Preço do produto:
                        <strong>${ALBB.money(resale.product_price)}</strong>
                    </p>

                    <p>Taxa de ganho:
                        <strong>${rate.toLocaleString("pt-PT")}%</strong>
                    </p>

                    <p>Ganho previsto:
                        <strong>${ALBB.money(gain)}</strong>
                    </p>

                    ${paid > 0 ? `
                        <p>Ganho já pago:
                            <strong>${ALBB.money(paid)}</strong>
                        </p>
                    ` : ""}

                    ${resale.confirmed_at ? `
                        <p>Confirmada em:
                            ${escapeHTML(formatDate(resale.confirmed_at))}
                        </p>
                    ` : ""}
                </article>
            `;
        }).join("");

    } catch (error) {
        console.error("Erro ao carregar revendas:", error);

        container.innerHTML =
            "<p>Não foi possível carregar o histórico de revendas.</p>";
    }
}

/* ===== FIM DA ETAPA 3 DE 4 ===== *//* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - V11
   ETAPA 4 DE 4
========================================= */

/* =========================================
   ELEMENTOS E MENSAGENS
========================================= */

function getElement(...ids) {
    for (const id of ids) {
        const element = document.getElementById(id);

        if (element) return element;
    }

    return null;
}

function generateIdempotencyKey(prefix = "albb") {
    if (
        !window.crypto ||
        typeof window.crypto.randomUUID !== "function"
    ) {
        throw new Error(
            "Não foi possível gerar uma identificação segura."
        );
    }

    return prefix + "-" + window.crypto.randomUUID();
}

function showFormMessage(element, message, type = "info") {
    if (!element) return;

    element.textContent = message;
    element.className = "form-message " + type;
    element.style.display = "block";
}

/* =========================================
   RENDERIZAR PERFIL
========================================= */

async function renderProfile() {
    const user = ALBB.getUser();

    if (!user) return;

    const name = getElement("profileName");
    const email = getElement("profileEmail");
    const phone = getElement("profilePhone");

    const balance = getElement(
        "walletBalance",
        "profileBalance"
    );

    const available = getElement("availableBalance");
    const reserved = getElement("reservedBalance");

    const accountHolder = getElement(
        "profileAccountHolder",
        "accountHolderName"
    );

    const iban = getElement(
        "profileIban",
        "accountIban"
    );

    if (name) {
        name.textContent = user.name || "Não informado";
    }

    if (email) {
        email.textContent = user.email || "Não informado";
    }

    if (phone) {
        phone.textContent = user.phone || "Não informado";
    }

    if (balance) {
        balance.textContent = ALBB.money(
            user.totalBalance ?? user.balance ?? 0
        );
    }

    if (available) {
        available.textContent = ALBB.money(
            user.balance || 0
        );
    }

    if (reserved) {
        reserved.textContent = ALBB.money(
            user.reservedBalance || 0
        );
    }

    if (accountHolder) {
        accountHolder.textContent =
            user.accountHolderName || "Não registado";
    }

    if (iban) {
        iban.textContent =
            user.iban || "Não registado";
    }

    return true;
}

/* =========================================
   SUBMETER DEPÓSITO
========================================= */

async function submitDeposit(event) {
    if (event) event.preventDefault();

    if (!ALBB.requireLogin()) return false;

    const form = getElement("depositForm");
    const amountInput = getElement(
        "depositAmount",
        "amount"
    );

    const proofInput = getElement(
        "depositProof",
        "proofFile"
    );

    const message = getElement(
        "depositMessage",
        "depositStatus"
    );

    const amount = Number(amountInput?.value || 0);
    const file = proofInput?.files?.[0];

    if (
        !Number.isFinite(amount) ||
        amount < 3000 ||
        amount > 2500000
    ) {
        showFormMessage(
            message,
            "O valor deve estar entre 3.000 e 2.500.000 AOA.",
            "error"
        );
        return false;
    }

    if (!file) {
        showFormMessage(
            message,
            "Anexe o comprovativo do depósito.",
            "error"
        );
        return false;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
    ];

    if (!allowedTypes.includes(file.type)) {
        showFormMessage(
            message,
            "Formato inválido. Utilize JPG, PNG, WEBP ou PDF.",
            "error"
        );
        return false;
    }

    if (file.size > 8 * 1024 * 1024) {
        showFormMessage(
            message,
            "O comprovativo não pode ultrapassar 8 MB.",
            "error"
        );
        return false;
    }

    const submitButton = form?.querySelector(
        'button[type="submit"]'
    );

    const originalText = submitButton
        ? submitButton.textContent
        : "";

    try {
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "A enviar...";
        }

        const user = ALBB.getUser();

        const extension = file.name
            .split(".")
            .pop()
            .toLowerCase();

        const filePath =
            user.id + "/" +
            Date.now() + "-" +
            window.crypto.randomUUID() +
            "." + extension;

        const { error: uploadError } =
            await albbSupabase.storage
                .from("albb-deposit-proofs")
                .upload(filePath, file, {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                });

        if (uploadError) throw uploadError;

        const idempotencyKey =
            generateIdempotencyKey("deposit");

        const { data, error } =
            await albbSupabase.rpc(
                "request_deposit",
                {
                    p_amount: amount,
                    p_proof_path: filePath,
                    p_idempotency_key: idempotencyKey
                }
            );

        if (error) throw error;

        if (!data) {
            throw new Error(
                "O servidor não confirmou o pedido."
            );
        }

        form?.reset();

        showFormMessage(
            message,
            "Pedido de depósito enviado com sucesso. Aguarde a análise administrativa.",
            "success"
        );

        await loadCurrentUser();
        await renderProfile();

        return true;

    } catch (error) {
        console.error("Erro no depósito:", error);

        showFormMessage(
            message,
            error.message ||
            "Não foi possível enviar o pedido de depósito.",
            "error"
        );

        return false;

    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = originalText;
        }
    }
}

/* =========================================
   SUBMETER LEVANTAMENTO
========================================= */

async function submitWithdrawal(event) {
    if (event) event.preventDefault();

    if (!ALBB.requireLogin()) return false;

    const form = getElement("withdrawForm");
    const amountInput = getElement("withdrawAmount");
    const message = getElement("withdrawMessage");

    const amount = Number(amountInput?.value || 0);

    if (!Number.isFinite(amount) || amount <= 0) {
        showFormMessage(
            message,
            "Introduza um valor válido para levantamento.",
            "error"
        );
        return false;
    }

    try {
        await loadCurrentUser();

        const user = ALBB.getUser();

        if (!user || !user.walletLoaded) {
            throw new Error(
                "Não foi possível consultar a carteira."
            );
        }

        if (
            !user.iban ||
            !user.accountHolderName
        ) {
            throw new Error(
                "Registe primeiro os seus dados bancários."
            );
        }

        if (amount > Number(user.balance || 0)) {
            throw new Error(
                "O saldo disponível é insuficiente."
            );
        }

        const submitButton = form?.querySelector(
            'button[type="submit"]'
        );

        const originalText = submitButton
            ? submitButton.textContent
            : "";

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "A enviar pedido...";
        }

        try {
            const idempotencyKey =
                generateIdempotencyKey("withdrawal");

            const { data, error } =
                await albbSupabase.rpc(
                    "request_withdrawal",
                    {
                        p_amount: amount,
                        p_idempotency_key: idempotencyKey
                    }
                );

            if (error) throw error;

            if (!data) {
                throw new Error(
                    "O servidor não confirmou o pedido."
                );
            }

            form?.reset();

            showFormMessage(
                message,
                "Pedido de levantamento enviado. Aguarde a análise administrativa, normalmente entre 10 e 30 minutos.",
                "success"
            );

            await loadCurrentUser();
            await renderProfile();

            return true;

        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = originalText;
            }
        }

    } catch (error) {
        console.error("Erro no levantamento:", error);

        showFormMessage(
            message,
            error.message ||
            "Não foi possível enviar o pedido de levantamento.",
            "error"
        );

        return false;
    }
}

/* =========================================
   FORMULÁRIO DE LOGIN
========================================= */

function setupLoginForm() {
    const form = getElement("loginForm");

    if (!form || form.dataset.albbReady === "true") {
        return;
    }

    form.dataset.albbReady = "true";

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const contact = getElement(
            "loginContact",
            "loginEmail",
            "loginIdentifier"
        );

        const password = getElement("loginPassword");

        const message = getElement(
            "loginMessage",
            "formMessage"
        );

        const button = form.querySelector(
            'button[type="submit"]'
        );

        if (!contact?.value.trim() || !password?.value) {
            showFormMessage(
                message,
                "Preencha os dados de acesso.",
                "error"
            );
            return;
        }

        const originalText = button
            ? button.textContent
            : "";

        try {
            if (button) {
                button.disabled = true;
                button.textContent = "A entrar...";
            }

            const result = await loginUser(
                contact.value.trim(),
                password.value
            );

            if (!result || result.success !== true) {
                throw new Error(
                    result?.message || "Dados de acesso inválidos."
                );
            }

            const params = new URLSearchParams(
                window.location.search
            );

            const next = getSafeReturnPath(
                params.get("next")
            );

            window.location.href = next;

        } catch (error) {
            console.error("Erro no login:", error);

            showFormMessage(
                message,
                error.message || "Não foi possível iniciar sessão.",
                "error"
            );

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = originalText;
            }
        }
    });
}

/* =========================================
   FORMULÁRIO DE REGISTO
========================================= */

function setupRegisterForm() {
    const form = getElement("registerForm");

    if (!form || form.dataset.albbReady === "true") {
        return;
    }

    form.dataset.albbReady = "true";

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const name = getElement(
            "registerName",
            "fullName",
            "name"
        );

        const contact = getElement(
            "registerContact",
            "registerEmail",
            "registerPhone"
        );

        const password = getElement("registerPassword");

        const confirmation = getElement(
            "confirmPassword",
            "registerConfirmPassword"
        );

        const message = getElement(
            "registerMessage",
            "formMessage"
        );

        const button = form.querySelector(
            'button[type="submit"]'
        );

        const originalText = button
            ? button.textContent
            : "";

        try {
            if (button) {
                button.disabled = true;
                button.textContent = "A criar conta...";
            }

            const result = await registerUser(
                name?.value.trim(),
                contact?.value.trim(),
                password?.value,
                confirmation?.value
            );

            if (!result || result.success !== true) {
                throw new Error(
                    result?.message || "Não foi possível criar a conta."
                );
            }

            showFormMessage(
                message,
                result.message || "Registo efectuado com sucesso.",
                "success"
            );

            if (result.session) {
                const params = new URLSearchParams(
                    window.location.search
                );

                window.location.href = getSafeReturnPath(
                    params.get("next") || "perfil.html"
                );
            }

        } catch (error) {
            console.error("Erro no registo:", error);

            showFormMessage(
                message,
                error.message || "Não foi possível criar a conta.",
                "error"
            );

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = originalText;
            }
        }
    });
}

/* =========================================
   EVENTOS GERAIS
========================================= */

function setupAppEvents() {
    setupLoginForm();
    setupRegisterForm();

    const depositForm = getElement("depositForm");

    if (depositForm) {
        depositForm.addEventListener(
            "submit",
            submitDeposit
        );
    }

    const withdrawalForm = getElement("withdrawForm");

    if (withdrawalForm) {
        withdrawalForm.addEventListener(
            "submit",
            submitWithdrawal
        );
    }

    document.querySelectorAll(
        "[data-logout], #logoutBtn, #logoutButton"
    ).forEach(button => {
        if (button.dataset.albbReady === "true") return;

        button.dataset.albbReady = "true";

        button.addEventListener("click", event => {
            event.preventDefault();
            ALBB.logout();
        });
    });

    const checkoutButton =
        getElement("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener(
            "click",
            createOrder
        );
    }
}

/* =========================================
   INICIALIZAÇÃO FINAL
========================================= */

document.addEventListener("DOMContentLoaded", async () => {
    setupAppEvents();

    try {
        await initializeALBB();

    } catch (error) {
        console.error(
            "Erro na inicialização do ALBB:",
            error
        );
    }
});

/* ===== FIM DA ETAPA 4 DE 4 ===== */
/* ===== FIM DO APP.JS V11 ===== */
