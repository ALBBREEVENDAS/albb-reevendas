
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V9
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
            if (value === null) {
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

    products() {
        return productsCache.filter(product => product.active === true);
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

            if (token && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
                return "perfil.html";
            }

            return "pedidos.html" +
                (token ? "?token=" + encodeURIComponent(token) : "");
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
                    reject(new Error("Biblioteca Supabase indisponível."));
                }
            }, { once: true });

            existingScript.addEventListener("error", () => {
                reject(new Error("Falha ao carregar o Supabase."));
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
                reject(new Error("Biblioteca Supabase indisponível."));
            }
        };

        script.onerror = () => {
            reject(new Error("Não foi possível carregar o Supabase."));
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

            renderProducts();
            renderCart();
            renderProfile();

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

            const message = String(error.message || "").toLowerCase();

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
                    "A conta foi criada, mas não foi iniciada sessão. " +
                    "Verifique a configuração de confirmação de e-mail."
            };
        }

        await loadCurrentUser();

        if (!currentUserCache) {
            return {
                success: false,
                message:
                    "A conta foi criada, mas o perfil não foi carregado."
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
                    "A sessão foi iniciada, mas o perfil não foi encontrado."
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

        iban: bankDetails?.iban || "",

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
   CARREGAR PRODUTOS
========================================= */

async function loadProducts() {
    if (!albbSupabase) return false;

    const { data, error } = await albbSupabase
        .from("products")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar produtos:", error);

        productsCache = [];

        return false;
    }

    productsCache = data || [];

    return true;
}

/* ===== FIM DA ETAPA 1 DE 4 ===== */

/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V9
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
        !Number.isFinite(gain)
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
        }

        const productPrice = Number(product.price || 0);

        if (!Number.isFinite(productPrice) || productPrice <= 0) {
            throw new Error("O preço deste produto é inválido.");
        }

        if (currentUserCache.balance < productPrice) {
            throw new Error(
                "Saldo disponível insuficiente.\n\n" +
                "Preço do produto: " + ALBB.money(productPrice) +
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
            pending.linkToken === linkToken;

        if (!sameRequest) {
            pending = {
                userId: currentUserCache.id,
                productId,
                mode,
                linkToken,
                key: "albb-resale-" +
                    currentUserCache.id + "-" +
                    crypto.randomUUID()
            };

            ALBB.save(storageKey, pending);
        }

        const { data: resaleId, error } = await albbSupabase.rpc(
            "request_resale",
            {
                p_product_id: productId,
                p_mode: mode,
                p_link_token: linkToken,
                p_idempotency_key: pending.key
            }
        );

        if (error) {
            console.error("Erro ao solicitar revenda:", error);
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

        renderProfile();

        const rewardDescription = mode === "exclusive"
            ? "\nMargem: " + product.margin_rate + "%" +
              "\nGanho estimado: " +
              ALBB.money(product.estimated_gain)
            : "";

        alert(
            "Pedido de revenda enviado com sucesso!\n\n" +
            "Produto: " + product.name +
            "\nValor reservado: " + ALBB.money(productPrice) +
            rewardDescription +
            "\n\nO pedido aguarda aprovação do administrador."
        );

        return true;

    } catch (error) {
        console.error("Erro na solicitação de revenda:", error);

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
            Math.min(100, Math.floor(Number(item.quantity || 1)))
        );

        const subtotal = Number(product.price || 0) * quantity;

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
        cartCount.textContent = quantityTotal;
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
            throw new Error("Não foi possível carregar a carteira.");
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
            throw new Error("O carrinho contém dados inválidos.");
        }

        let pendingKey = ALBB.get(
            "albb_pending_purchase",
            null
        );

        if (
            !pendingKey ||
            pendingKey.userId !== currentUserCache.id
        ) {
            pendingKey = {
                userId: currentUserCache.id,
                key: "albb-" +
                    currentUserCache.id + "-" +
                    crypto.randomUUID()
            };

            ALBB.save("albb_pending_purchase", pendingKey);
        }

        const { data: orderId, error } = await albbSupabase.rpc(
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
        renderProfile();

        alert(
            "Compra concluída com sucesso!\n" +
            "Número do pedido: " + orderId
        );

        return true;

    } catch (error) {
        console.error("Erro ao finalizar compra:", error);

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

/* ===== FIM DA ETAPA 2 DE 4 ===== */

/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V9
   ETAPA 3 DE 4
========================================= */

/* =========================================
   HISTÓRICO DE PEDIDOS
========================================= */

async function renderOrders() {
    const container = document.getElementById("ordersList");

    if (!container) return;

    if (!currentUserCache || !albbSupabase) {
        container.innerHTML = `
            <p class="empty-message">
                Inicie sessão para consultar os seus pedidos.
            </p>
        `;
        return;
    }

    container.innerHTML = "<p>A carregar pedidos...</p>";

    try {
        const { data, error } = await albbSupabase
            .from("orders")
            .select("id,status,total,currency,created_at")
            .eq("buyer_id", currentUserCache.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML = `
                <p class="empty-message">
                    Ainda não possui pedidos.
                </p>
            `;
            return;
        }

        const statusLabels = {
            pending: "Pendente",
            paid: "Pago",
            processing: "Em processamento",
            completed: "Concluído",
            cancelled: "Cancelado",
            refunded: "Reembolsado"
        };

        container.innerHTML = data.map(order => {
            const status =
                statusLabels[order.status] || order.status;

            const date = order.created_at
                ? new Date(order.created_at).toLocaleDateString("pt-PT")
                : "Data indisponível";

            return `
                <div class="order-card">
                    <div>
                        <strong>
                            Pedido #${escapeHTML(String(order.id).slice(0, 8))}
                        </strong>
                        <p>${escapeHTML(date)}</p>
                    </div>

                    <div>
                        <strong>${ALBB.money(order.total)}</strong>
                        <span>${escapeHTML(status)}</span>
                    </div>
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Erro ao carregar pedidos:", error);

        container.innerHTML = `
            <p class="error-message">
                Não foi possível carregar os pedidos.
            </p>
        `;
    }
}

/* =========================================
   HISTÓRICO DE REVENDAS
========================================= */

async function renderResales() {
    const container = document.getElementById("resalesList");

    const pendingElement =
        document.getElementById("resalesPendingCount");

    const commissionElement =
        document.getElementById("resalesPaidCommission");

    if (pendingElement) {
        pendingElement.textContent = "0";
    }

    if (commissionElement) {
        commissionElement.textContent = ALBB.money(0);
    }

    if (!container) return;

    if (!currentUserCache || !albbSupabase) {
        container.innerHTML = `
            <p class="empty-message">
                Inicie sessão para consultar as suas revendas.
            </p>
        `;
        return;
    }

    container.innerHTML = "<p>A carregar revendas...</p>";

    try {
        const { data: resales, error: resaleError } =
            await albbSupabase
                .from("resales")
                .select(`
                    id,
                    product_id,
                    mode,
                    product_price,
                    commission_rate,
                    commission_amount,
                    status,
                    created_at,
                    confirmed_at
                `)
                .eq("seller_id", currentUserCache.id)
                .order("created_at", { ascending: false });

        if (resaleError) throw resaleError;

        const { data: commissions, error: commissionError } =
            await albbSupabase
                .from("commissions")
                .select("amount,status")
                .eq("user_id", currentUserCache.id);

        if (commissionError) throw commissionError;

        const pendingCount = (resales || []).filter(
            resale => resale.status === "pending"
        ).length;

        const paidCommission = (commissions || [])
            .filter(item => item.status === "paid")
            .reduce(
                (total, item) => total + Number(item.amount || 0),
                0
            );

        if (pendingElement) {
            pendingElement.textContent = String(pendingCount);
        }

        if (commissionElement) {
            commissionElement.textContent =
                ALBB.money(paidCommission);
        }

        if (!resales || resales.length === 0) {
            container.innerHTML = `
                <p class="empty-message">
                    Ainda não realizou nenhuma revenda.
                </p>
            `;
            return;
        }

        const statusLabels = {
            pending: "Pendente de aprovação",
            confirmed: "Aprovada",
            cancelled: "Rejeitada"
        };

        container.innerHTML = resales.map(resale => {
            const product = productsCache.find(
                item =>
                    String(item.id) === String(resale.product_id)
            );

            const productName = product
                ? product.name
                : (
                    resale.mode === "exclusive"
                        ? "Produto exclusivo"
                        : "Produto"
                );

            const status =
                statusLabels[resale.status] || resale.status;

            let modeLabel = "Revenda de catálogo";
            let rewardLabel = "Comissão";
            let rateLabel = "Comissão";

            if (resale.mode === "link") {
                modeLabel = "Revenda por link";
            }

            if (resale.mode === "exclusive") {
                modeLabel = "Revenda de produto exclusivo";
                rewardLabel = "Ganho previsto";
                rateLabel = "Margem definida";
            }

            const date = resale.created_at
                ? new Date(resale.created_at).toLocaleDateString("pt-PT")
                : "Data indisponível";

            /*
             * A base de dados guarda a taxa em percentagem.
             * Exemplo: 0.50 significa 0,50%, não 50%.
             */
            const percentage =
                Number(resale.commission_rate || 0);

            return `
                <div class="resale-card">
                    <div class="resale-card-header">
                        <strong>${escapeHTML(productName)}</strong>
                        <span>${escapeHTML(status)}</span>
                    </div>

                    <p>${escapeHTML(modeLabel)}</p>

                    <p>
                        Data:
                        ${escapeHTML(date)}
                    </p>

                    <p>
                        Preço do produto:
                        ${ALBB.money(resale.product_price)}
                    </p>

                    <p>
                        ${escapeHTML(rateLabel)}:
                        ${percentage.toLocaleString("pt-AO", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                        })}%
                    </p>

                    <p>
                        ${escapeHTML(rewardLabel)}:
                        ${ALBB.money(resale.commission_amount)}
                    </p>
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Erro ao carregar revendas:", error);

        container.innerHTML = `
            <p class="error-message">
                Não foi possível carregar o histórico de revendas.
            </p>
        `;
    }
}

/* =========================================
   DEPÓSITOS
========================================= */

async function submitDeposit() {
    alert(
        "A funcionalidade de depósitos ainda não está disponível."
    );
}

/* =========================================
   GERAR CHAVE DE SOLICITAÇÃO
========================================= */

function generateRequestKey(prefix, userId) {
    if (
        !window.crypto ||
        typeof window.crypto.randomUUID !== "function"
    ) {
        throw new Error(
            "Não foi possível gerar uma identificação segura. " +
            "Actualize o navegador."
        );
    }

    return prefix + "-" + userId + "-" +
        window.crypto.randomUUID();
}

/* =========================================
   SOLICITAR LEVANTAMENTO
========================================= */

async function submitWithdrawal() {
    if (!ALBB.requireLogin()) return false;

    const amountInput =
        document.getElementById("withdrawAmount");

    const messageElement =
        document.getElementById("withdrawMessage");

    const button =
        document.querySelector(
            '#withdrawForm [type="submit"]'
        );

    const amount = Number(
        String(amountInput?.value || "").replace(",", ".")
    );

    if (!Number.isFinite(amount) || amount <= 0) {
        showFormMessage(
            messageElement,
            "Introduza um valor de levantamento válido.",
            "error"
        );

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
                "Não foi possível validar a sua sessão."
            );
        }

        if (currentUserCache.status !== "active") {
            throw new Error(
                "A sua conta está suspensa."
            );
        }

        if (!currentUserCache.walletLoaded) {
            throw new Error(
                "Não foi possível carregar a carteira."
            );
        }

        if (!currentUserCache.bankDetailsLoaded) {
            throw new Error(
                "Não foi possível verificar os seus dados bancários."
            );
        }

        if (
            !currentUserCache.accountHolderName ||
            !currentUserCache.iban
        ) {
            throw new Error(
                "Antes de solicitar um levantamento, " +
                "deve guardar o nome do titular e o IBAN."
            );
        }

        if (amount > currentUserCache.balance) {
            throw new Error(
                "Saldo disponível insuficiente.\n\n" +
                "Saldo disponível: " +
                ALBB.money(currentUserCache.balance)
            );
        }

        const idempotencyKey = generateRequestKey(
            "albb-withdrawal",
            currentUserCache.id
        );

        const { data: requestId, error } =
            await albbSupabase.rpc(
                "request_withdrawal",
                {
                    p_amount: amount,
                    p_idempotency_key: idempotencyKey
                }
            );

        if (error) {
            console.error(
                "Erro ao solicitar levantamento:",
                error
            );

            throw error;
        }

        if (!requestId) {
            throw new Error(
                "O sistema não devolveu a identificação do pedido."
            );
        }

        await loadCurrentUser();

        renderProfile();

        if (amountInput) {
            amountInput.value = "";
        }

        showFormMessage(
            messageElement,
            "Pedido de levantamento enviado com sucesso! " +
            "O valor ficou reservado e aguarda análise administrativa. " +
            "Referência: " + requestId,
            "success"
        );

        alert(
            "PEDIDO DE LEVANTAMENTO ENVIADO\n\n" +
            "Valor: " + ALBB.money(amount) +
            "\nTitular: " +
            currentUserCache.accountHolderName +
            "\nIBAN: " + currentUserCache.iban +
            "\n\nO pedido aguarda aprovação administrativa."
        );

        return true;

    } catch (error) {
        console.error(
            "Erro no levantamento:",
            error
        );

        showFormMessage(
            messageElement,
            error.message ||
            "Não foi possível solicitar o levantamento.",
            "error"
        );

        return false;

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent =
                originalText || "Solicitar levantamento";
        }
    }
}

/* =========================================
   HISTÓRICO DE LEVANTAMENTOS
========================================= */

async function renderWithdrawals() {
    const container =
        document.getElementById("withdrawalsList");

    if (!container) return;

    if (!currentUserCache || !albbSupabase) {
        container.innerHTML = `
            <p class="empty-message">
                Inicie sessão para consultar os levantamentos.
            </p>
        `;
        return;
    }

    container.innerHTML =
        "<p>A carregar levantamentos...</p>";

    try {
        const { data, error } = await albbSupabase
            .from("withdrawal_requests")
            .select(`
                id,
                amount,
                account_holder_name,
                iban,
                status,
                admin_note,
                created_at,
                reviewed_at,
                paid_at
            `)
            .eq("user_id", currentUserCache.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML = `
                <p class="empty-message">
                    Ainda não possui pedidos de levantamento.
                </p>
            `;

            return;
        }

        const labels = {
            pending: "Pendente de análise",
            approved: "Aprovado",
            rejected: "Rejeitado",
            paid: "Pago"
        };

        container.innerHTML = data.map(item => {
            const date = item.created_at
                ? new Date(item.created_at).toLocaleString("pt-PT")
                : "Data indisponível";

            const status =
                labels[item.status] || item.status;

            return `
                <article class="withdrawal-card">
                    <div class="withdrawal-card-header">
                        <strong>${ALBB.money(item.amount)}</strong>
                        <span>${escapeHTML(status)}</span>
                    </div>

                    <p>
                        Titular:
                        ${escapeHTML(item.account_holder_name)}
                    </p>

                    <p>
                        IBAN:
                        ${escapeHTML(item.iban)}
                    </p>

                    <p>
                        Data do pedido:
                        ${escapeHTML(date)}
                    </p>

                    ${
                        item.admin_note
                            ? `<p>Observação: ${escapeHTML(item.admin_note)}</p>`
                            : ""
                    }
                </article>
            `;
        }).join("");

    } catch (error) {
        console.error(
            "Erro ao carregar levantamentos:",
            error
        );

        container.innerHTML = `
            <p class="error-message">
                Não foi possível carregar os levantamentos.
            </p>
        `;
    }
}

/* ===== FIM DA ETAPA 3 DE 4 ===== */
// ==========================================
// ALBB REEVENDAS - SISTEMA PRINCIPAL V9
// ETAPA 4 DE 4
// ==========================================

async function renderProfile() {
    const user = await getCurrentUser();

    if (!user) return;

    const nameElement = document.getElementById("profileName");
    const phoneElement = document.getElementById("profilePhone");
    const balanceElement = document.getElementById("profileBalance");

    if (nameElement) {
        nameElement.textContent = user.full_name || "Utilizador";
    }

    if (phoneElement) {
        phoneElement.textContent = user.phone || "";
    }

    if (balanceElement) {
        balanceElement.textContent = ALBB.money(user.balance || 0);
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function showFormMessage(element, message, type = "error") {
    if (!element) return;

    element.textContent = message;
    element.className = `form-message ${type}`;
    element.style.display = "block";
}

function getFormValue(id) {
    const element = document.getElementById(id);
    return element ? element.value.trim() : "";
}

// ==========================================
// EVENTOS DOS FORMULÁRIOS
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    const registerForm = document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", async event => {
            event.preventDefault();

            const name = getFormValue("registerName");
            const phone = getFormValue("registerPhone");
            const password = getFormValue("registerPassword");
            const confirmPassword = getFormValue("confirmPassword");
            const message = document.getElementById("registerMessage");

            if (!name || !phone || !password || !confirmPassword) {
                showFormMessage(message, "Preencha todos os campos.");
                return;
            }

            if (password.length < 6) {
                showFormMessage(message, "A palavra-passe deve ter pelo menos 6 caracteres.");
                return;
            }

            if (password !== confirmPassword) {
                showFormMessage(message, "As palavras-passe não coincidem.");
                return;
            }

            const button = registerForm.querySelector('button[type="submit"]');

            if (button) {
                button.disabled = true;
                button.textContent = "A criar conta...";
            }

            try {
                const result = await registerUser(name, phone, password);

                if (!result) {
                    showFormMessage(message, "Não foi possível criar a conta.");
                    return;
                }

                showFormMessage(
                    message,
                    "Conta criada com sucesso. A redireccionar...",
                    "success"
                );

                window.location.href = getSafeReturnPath();

            } catch (error) {
                console.error("Erro no registo:", error);
                showFormMessage(
                    message,
                    error.message || "Ocorreu um erro ao criar a conta."
                );
            } finally {
                if (button) {
                    button.disabled = false;
                    button.textContent = "Criar conta";
                }
            }
        });
    }

    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", async event => {
            event.preventDefault();

            const phone = getFormValue("loginPhone");
            const password = getFormValue("loginPassword");
            const message = document.getElementById("loginMessage");

            if (!phone || !password) {
                showFormMessage(message, "Informe o telefone e a palavra-passe.");
                return;
            }

            const button = loginForm.querySelector('button[type="submit"]');

            if (button) {
                button.disabled = true;
                button.textContent = "A entrar...";
            }

            try {
                const result = await loginUser(phone, password);

                if (!result) {
                    showFormMessage(message, "Não foi possível iniciar sessão.");
                    return;
                }

                showFormMessage(
                    message,
                    "Sessão iniciada. A redireccionar...",
                    "success"
                );

                window.location.href = getSafeReturnPath();

            } catch (error) {
                console.error("Erro no início de sessão:", error);
                showFormMessage(
                    message,
                    error.message || "Telefone ou palavra-passe incorrectos."
                );
            } finally {
                if (button) {
                    button.disabled = false;
                    button.textContent = "Entrar";
                }
            }
        });
    }

    // ==========================================
    // FINALIZAÇÃO DE COMPRAS
    // ==========================================

    const checkoutButton = document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", async () => {
            await createOrder(checkoutButton);
        });
    }

    // ==========================================
    // FORMULÁRIO DE LEVANTAMENTO
    // ==========================================

    const withdrawalForm = document.getElementById("withdrawalForm");

    if (withdrawalForm) {
        withdrawalForm.addEventListener("submit", async event => {
            event.preventDefault();

            const amount = Number(getFormValue("withdrawalAmount"));
            const message = document.getElementById("withdrawalMessage");

            if (!amount || amount <= 0) {
                showFormMessage(message, "Informe um valor válido.");
                return;
            }

            const button = withdrawalForm.querySelector('button[type="submit"]');

            if (button) {
                button.disabled = true;
                button.textContent = "A enviar...";
            }

            try {
                const result = await submitWithdrawal(amount);

                if (result) {
                    withdrawalForm.reset();

                    showFormMessage(
                        message,
                        "Pedido enviado com sucesso. Aguarde a análise, normalmente entre 10 e 30 minutos.",
                        "success"
                    );

                    if (typeof renderWithdrawals === "function") {
                        await renderWithdrawals();
                    }
                }

            } catch (error) {
                console.error("Erro no levantamento:", error);
                showFormMessage(
                    message,
                    error.message || "Não foi possível enviar o pedido."
                );
            } finally {
                if (button) {
                    button.disabled = false;
                    button.textContent = "Solicitar levantamento";
                }
            }
        });
    }

    // ==========================================
    // INICIALIZAÇÃO GERAL
    // ==========================================

    try {
        await initializeALBB();

        if (typeof renderProfile === "function") {
            await renderProfile();
        }

    } catch (error) {
        console.error("Erro ao inicializar ALBB REEVENDAS:", error);
    }
});
