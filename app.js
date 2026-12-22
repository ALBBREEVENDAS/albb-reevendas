
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V6
   ETAPA 1 DE 3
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
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.error("Erro ao guardar armazenamento:", error);
        }
    },

    user() {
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
            window.location.href = "login.html";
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

    albbInitPromise = (async function () {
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

            await renderOrders();
            await renderResales();

            renderProfile();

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

        const emailPattern =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
        phone: phone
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

        const { data, error } =
            await albbSupabase.auth.signUp({
                email: identity.authEmail,
                password: password,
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
                message: error.message ||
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
            message: error.message ||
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

        if (!contact || !password) {
            return {
                success: false,
                message:
                    "Introduza os seus dados de acesso."
            };
        }

        const identity = identifyContact(contact);

        const { data, error } =
            await albbSupabase.auth.signInWithPassword({
                email: identity.authEmail,
                password: password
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
            message: error.message ||
                "Não foi possível iniciar sessão."
        };
    }
}

/* =========================================
   CARREGAR UTILIZADOR E CARTEIRA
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
        currentUserCache = null;
        return null;
    }

    const {
        data: profile,
        error: profileError
    } = await albbSupabase
        .from("profiles")
        .select("*")
        .eq("id", authData.user.id)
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
        .eq("user_id", authData.user.id)
        .maybeSingle();

    if (walletError) {
        console.error(
            "Erro ao carregar carteira:",
            walletError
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

        totalBalance: totalBalance,
        reservedBalance: reservedBalance,

        walletLoaded: !walletError && !!wallet,
        iban: ""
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

    const {
        data,
        error
    } = await albbSupabase
        .from("products")
        .select("*")
        .eq("active", true)
        .order("created_at", {
            ascending: false
        });

    if (error) {
        console.error(
            "Erro ao carregar produtos:",
            error
        );

        productsCache = [];
        return false;
    }

    productsCache = data || [];

    return true;
}

/* ===== FIM DA ETAPA 1 DE 3 ===== */
/* =========================================
   ALBB REEVENDAS
   APP.JS V6 - ETAPA 2 DE 3
========================================= */

/* ===== PRODUTOS ===== */

function renderProducts() {
    const container = document.getElementById("productsList");
    if (!container) return;

    if (!productsCache.length) {
        container.innerHTML = `
            <p class="empty-message">
                Nenhum produto disponível neste momento.
            </p>
        `;
        return;
    }

    container.innerHTML = productsCache.map(product => `
        <article class="product-card">
            <img
                src="${escapeHTML(product.image_url || '')}"
                alt="${escapeHTML(product.name || 'Produto')}"
            >

            <div class="product-info">
                <h3>${escapeHTML(product.name)}</h3>

                <p>${escapeHTML(product.description || '')}</p>

                <strong>${ALBB.money(product.price)}</strong>

                <p class="commission-info">
                    Comissão de revenda: 0,50%
                </p>

                <button
                    type="button"
                    onclick="addToCart('${product.id}')"
                >
                    Adicionar ao carrinho
                </button>

                <button
                    type="button"
                    class="resale-button"
                    onclick="requestResale('${product.id}', 'catalog', null, this)"
                >
                    Revender produto
                </button>
            </div>
        </article>
    `).join("");
}

/* ===== SOLICITAR REVENDA ===== */

async function requestResale(productId, mode = "catalog", linkToken = null, button = null) {
    if (button) button.disabled = true;

    try {
        await loadCurrentUser();

        if (!currentUserCache || !currentUserCache.id) {
            alert("Inicie sessão para solicitar uma revenda.");
            return;
        }

        if (!currentUserCache.walletLoaded) {
            alert("Não foi possível carregar a carteira. Tente novamente.");
            return;
        }

        const product = productsCache.find(item => item.id === productId);

        if (!product) {
            alert("Produto não encontrado ou indisponível.");
            return;
        }

        const productPrice = Number(product.price);

        if (!Number.isFinite(productPrice) || productPrice <= 0) {
            alert("O preço deste produto é inválido.");
            return;
        }

        const availableBalance = Number(currentUserCache.balance || 0);

        if (availableBalance < productPrice) {
            alert(
                "Saldo disponível insuficiente.\n\n" +
                "Preço do produto: " + ALBB.money(productPrice) + "\n" +
                "Saldo disponível: " + ALBB.money(availableBalance)
            );
            return;
        }

        const confirmed = confirm(
            "Deseja solicitar a revenda deste produto?\n\n" +
            "Produto: " + product.name + "\n" +
            "Valor a reservar: " + ALBB.money(productPrice) + "\n" +
            "Comissão: " + (mode === "catalog" ? "0,50%" : "conforme o link") +
            "\n\nO valor ficará reservado até à aprovação administrativa."
        );

        if (!confirmed) return;

        const storageKey =
            "albb_resale_" +
            currentUserCache.id + "_" +
            productId + "_" +
            mode + "_" +
            (linkToken || "catalog");

        let idempotencyKey = ALBB.get(storageKey, null);

        if (!idempotencyKey) {
            idempotencyKey =
                "resale_" +
                currentUserCache.id.replace(/-/g, "") + "_" +
                Date.now() + "_" +
                Math.random().toString(36).slice(2, 10);

            ALBB.save(storageKey, idempotencyKey);
        }

        const { data, error } = await supabase.rpc("request_resale", {
            p_product_id: productId,
            p_mode: mode,
            p_link_token: linkToken,
            p_idempotency_key: idempotencyKey
        });

        if (error) {
            console.error("Erro ao solicitar revenda:", error);
            alert(error.message || "Não foi possível solicitar a revenda.");
            return;
        }

        ALBB.save(storageKey, null);

        await loadCurrentUser();

        if (typeof renderResales === "function") {
            await renderResales();
        }

        if (typeof renderProfile === "function") {
            renderProfile();
        }

        alert(
            "Pedido de revenda enviado com sucesso!\n\n" +
            "Valor reservado: " + ALBB.money(productPrice) +
            "\nAguarde a aprovação do administrador."
        );

    } catch (error) {
        console.error("Erro na solicitação de revenda:", error);
        alert("Ocorreu um erro ao solicitar a revenda. Tente novamente.");
    } finally {
        if (button) button.disabled = false;
    }
}

/* ===== CARRINHO ===== */

function addToCart(productId) {
    const product = productsCache.find(item => item.id === productId);

    if (!product) {
        alert("Produto não encontrado.");
        return;
    }

    const existing = cartCache.find(item => item.product_id === productId);

    if (existing) {
        existing.quantity += 1;
    } else {
        cartCache.push({
            product_id: product.id,
            name: product.name,
            price: Number(product.price),
            quantity: 1
        });
    }

    ALBB.save("albb_cart", cartCache);
    renderCart();
}

function removeCartItem(productId) {
    cartCache = cartCache.filter(item => item.product_id !== productId);

    ALBB.save("albb_cart", cartCache);
    renderCart();
}

function renderCart() {
    const container = document.getElementById("cartList");
    if (!container) return;

    if (!cartCache.length) {
        container.innerHTML = `
            <p class="empty-message">
                O carrinho está vazio.
            </p>
        `;

        const totalElement = document.getElementById("cartTotal");
        if (totalElement) totalElement.textContent = ALBB.money(0);

        return;
    }

    let total = 0;

    container.innerHTML = cartCache.map(item => {
        const subtotal = Number(item.price) * Number(item.quantity);
        total += subtotal;

        return `
            <div class="cart-item">
                <div>
                    <strong>${escapeHTML(item.name)}</strong>
                    <p>
                        ${item.quantity} × ${ALBB.money(item.price)}
                    </p>
                    <strong>${ALBB.money(subtotal)}</strong>
                </div>

                <button
                    type="button"
                    onclick="removeCartItem('${item.product_id}')"
                >
                    Remover
                </button>
            </div>
        `;
    }).join("");

    const totalElement = document.getElementById("cartTotal");
    if (totalElement) {
        totalElement.textContent = ALBB.money(total);
    }
}

/* ===== FINALIZAR COMPRA ===== */

async function createOrder() {
    if (!currentUserCache || !currentUserCache.id) {
        alert("Inicie sessão para finalizar a compra.");
        return;
    }

    if (!cartCache.length) {
        alert("O carrinho está vazio.");
        return;
    }

    const checkoutButton = document.getElementById("checkoutButton");

    if (checkoutButton) checkoutButton.disabled = true;

    try {
        const items = cartCache.map(item => ({
            product_id: item.product_id,
            quantity: Number(item.quantity)
        }));

        const storageKey = "albb_order_" + currentUserCache.id;

        let idempotencyKey = ALBB.get(storageKey, null);

        if (!idempotencyKey) {
            idempotencyKey =
                "order_" +
                currentUserCache.id.replace(/-/g, "") + "_" +
                Date.now() + "_" +
                Math.random().toString(36).slice(2, 10);

            ALBB.save(storageKey, idempotencyKey);
        }

        const { data, error } = await supabase.rpc("purchase_products", {
            p_items: items,
            p_idempotency_key: idempotencyKey
        });

        if (error) {
            console.error("Erro ao finalizar compra:", error);
            alert(error.message || "Não foi possível finalizar a compra.");
            return;
        }

        ALBB.save(storageKey, null);
        ALBB.save("albb_cart", []);

        cartCache = [];

        await loadCurrentUser();

        renderCart();

        if (typeof renderOrders === "function") {
            await renderOrders();
        }

        if (typeof renderProfile === "function") {
            renderProfile();
        }

        alert("Compra realizada com sucesso!");

    } catch (error) {
        console.error("Erro ao finalizar compra:", error);
        alert("Ocorreu um erro ao finalizar a compra.");
    } finally {
        if (checkoutButton) checkoutButton.disabled = false;
    }
}

/* ===== FIM DA ETAPA 2 DE 3 ===== *//* =========================================
   ALBB REEVENDAS
   APP.JS V6 - ETAPA 3 DE 3
========================================= */

/* ===== HISTÓRICO DE COMPRAS ===== */

async function renderOrders() {
    const container = document.getElementById("ordersList");
    if (!container) return;

    if (!currentUserCache || !currentUserCache.id) {
        container.innerHTML = `
            <p class="empty-message">Inicie sessão para consultar os seus pedidos.</p>
        `;
        return;
    }

    const { data, error } = await supabase
        .from("orders")
        .select(`
            id,
            status,
            total,
            currency,
            created_at,
            order_items (
                product_name,
                unit_price,
                quantity,
                subtotal
            )
        `)
        .eq("buyer_id", currentUserCache.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar pedidos:", error);
        container.innerHTML = `
            <p class="empty-message">Não foi possível carregar os pedidos.</p>
        `;
        return;
    }

    if (!data || !data.length) {
        container.innerHTML = `
            <p class="empty-message">Ainda não realizou nenhuma compra.</p>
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

    container.innerHTML = data.map(order => `
        <article class="order-card">
            <div class="order-header">
                <strong>Pedido #${escapeHTML(order.id.slice(0, 8))}</strong>
                <span>${escapeHTML(statusLabels[order.status] || order.status)}</span>
            </div>

            <p>
                Data: ${new Date(order.created_at).toLocaleString("pt-AO")}
            </p>

            <div class="order-products">
                ${(order.order_items || []).map(item => `
                    <div>
                        <span>${escapeHTML(item.product_name)}</span>
                        <span>
                            ${Number(item.quantity)} × ${ALBB.money(item.unit_price)}
                        </span>
                    </div>
                `).join("")}
            </div>

            <strong>Total: ${ALBB.money(order.total)}</strong>
        </article>
    `).join("");
}

/* ===== HISTÓRICO DE REVENDAS ===== */

async function renderResales() {
    const container = document.getElementById("resalesList");

    if (!container) return;

    const pendingElement = document.getElementById("resalesPendingCount");
    const commissionElement = document.getElementById("resalesPaidCommission");

    if (!currentUserCache || !currentUserCache.id) {
        container.innerHTML = `
            <p class="empty-message">Inicie sessão para consultar as suas revendas.</p>
        `;

        if (pendingElement) pendingElement.textContent = "0";
        if (commissionElement) commissionElement.textContent = ALBB.money(0);

        return;
    }

    const { data, error } = await supabase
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

    if (error) {
        console.error("Erro ao carregar revendas:", error);

        container.innerHTML = `
            <p class="empty-message">Não foi possível carregar o histórico de revendas.</p>
        `;
        return;
    }

    const resales = data || [];

    const pendingCount = resales.filter(
        resale => resale.status === "pending"
    ).length;

    if (pendingElement) {
        pendingElement.textContent = String(pendingCount);
    }

    const { data: commissions, error: commissionError } = await supabase
        .from("commissions")
        .select("amount,status")
        .eq("user_id", currentUserCache.id);

    let paidTotal = 0;

    if (!commissionError && commissions) {
        paidTotal = commissions
            .filter(item => item.status === "paid")
            .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    }

    if (commissionElement) {
        commissionElement.textContent = ALBB.money(paidTotal);
    }

    if (!resales.length) {
        container.innerHTML = `
            <p class="empty-message">
                Ainda não solicitou nenhuma revenda.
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
            item => item.id === resale.product_id
        );

        const productName = product
            ? product.name
            : "Produto indisponível";

        const modeLabel = resale.mode === "link"
            ? "Revenda por link"
            : "Revenda do catálogo";

        return `
            <article class="resale-card">
                <div class="resale-header">
                    <strong>${escapeHTML(productName)}</strong>
                    <span>${escapeHTML(statusLabels[resale.status] || resale.status)}</span>
                </div>

                <p>${modeLabel}</p>

                <p>
                    Valor reservado:
                    <strong>${ALBB.money(resale.product_price)}</strong>
                </p>

                <p>
                    Comissão:
                    <strong>${Number(resale.commission_rate).toLocaleString("pt-AO")}%</strong>
                </p>

                <p>
                    Valor da comissão:
                    <strong>${ALBB.money(resale.commission_amount)}</strong>
                </p>

                <p>
                    Solicitada em:
                    ${new Date(resale.created_at).toLocaleString("pt-AO")}
                </p>

                ${resale.confirmed_at ? `
                    <p>
                        Aprovada em:
                        ${new Date(resale.confirmed_at).toLocaleString("pt-AO")}
                    </p>
                ` : ""}
            </article>
        `;
    }).join("");
}

/* ===== PERFIL DO UTILIZADOR ===== */

function renderProfile() {
    if (!currentUserCache) return;

    const user = currentUserCache;

    document.querySelectorAll("[data-user-name]").forEach(element => {
        element.textContent = user.name || "";
    });

    document.querySelectorAll("[data-user-email]").forEach(element => {
        element.textContent = user.email || "";
    });

    document.querySelectorAll("[data-user-phone]").forEach(element => {
        element.textContent = user.phone || "";
    });

    document.querySelectorAll("[data-user-balance]").forEach(element => {
        element.textContent = ALBB.money(user.balance || 0);
    });

    document.querySelectorAll("[data-user-total-balance]").forEach(element => {
        element.textContent = ALBB.money(user.totalBalance || 0);
    });

    document.querySelectorAll("[data-user-reserved-balance]").forEach(element => {
        element.textContent = ALBB.money(user.reservedBalance || 0);
    });

    const nameInput = document.getElementById("profileName");
    if (nameInput) nameInput.value = user.name || "";

    const emailInput = document.getElementById("profileEmail");
    if (emailInput) emailInput.value = user.email || "";

    const phoneInput = document.getElementById("profilePhone");
    if (phoneInput) phoneInput.value = user.phone || "";
}

/* ===== SEGURANÇA DE TEXTO HTML ===== */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

/* ===== MENSAGENS DOS FORMULÁRIOS ===== */

function showFormMessage(elementId, message, type = "error") {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.className = "form-message " + type;
}

/* ===== EVENTOS DA PLATAFORMA ===== */

document.addEventListener("DOMContentLoaded", async () => {

    const registerForm = document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", async event => {
            event.preventDefault();

            const formData = new FormData(registerForm);

            const name = formData.get("name");
            const contact = formData.get("contact");
            const password = formData.get("password");

            try {
                const result = await registerUser(name, contact, password);

                if (result && result.error) {
                    showFormMessage(
                        "registerMessage",
                        result.error.message || "Não foi possível criar a conta."
                    );
                    return;
                }

                showFormMessage(
                    "registerMessage",
                    "Conta criada com sucesso!",
                    "success"
                );

                registerForm.reset();

            } catch (error) {
                console.error("Erro no registo:", error);

                showFormMessage(
                    "registerMessage",
                    error.message || "Erro ao criar conta."
                );
            }
        });
    }

    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", async event => {
            event.preventDefault();

            const formData = new FormData(loginForm);

            const contact = formData.get("contact");
            const password = formData.get("password");

            try {
                const result = await loginUser(contact, password);

                if (result && result.error) {
                    showFormMessage(
                        "loginMessage",
                        result.error.message || "Dados de acesso inválidos."
                    );
                    return;
                }

                showFormMessage(
                    "loginMessage",
                    "Sessão iniciada com sucesso!",
                    "success"
                );

                window.location.href = "perfil.html";

            } catch (error) {
                console.error("Erro no login:", error);

                showFormMessage(
                    "loginMessage",
                    error.message || "Não foi possível iniciar sessão."
                );
            }
        });
    }

    const logoutButton = document.getElementById("logoutButton");

    if (logoutButton) {
        logoutButton.addEventListener("click", async () => {
            const confirmed = confirm("Deseja terminar a sessão?");

            if (!confirmed) return;

            const { error } = await supabase.auth.signOut();

            if (error) {
                alert("Não foi possível terminar a sessão.");
                return;
            }

            currentUserCache = null;
            window.location.href = "login.html";
        });
    }

    const checkoutButton = document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", createOrder);
    }

    await initializeALBB();
});

/* ===== FIM DO APP.JS V6 ===== */
