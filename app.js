
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V5
   PARTE 1 DE 2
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
        }) + " Kz";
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
        .select("balance")
        .eq("user_id", authData.user.id)
        .maybeSingle();

    if (walletError) {
        console.error(
            "Erro ao carregar carteira:",
            walletError
        );
    }

    currentUserCache = {
        id: profile.id,
        name: profile.full_name || "",
        email: authData.user.email || "",
        phone: profile.phone || "",
        status: profile.status || "active",
        balance: wallet ? Number(wallet.balance || 0) : 0,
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

/* ===== FIM DA PARTE 1 ===== */
/* A PARTE 2 CONTINUA A PARTIR DESTE PONTO */

/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V5
   PARTE 2 DE 2
========================================= */

/* =========================================
   RENDERIZAR PRODUTOS
========================================= */

function renderProducts() {
    const grid = document.getElementById("productsGrid");

    if (!grid) return;

    const products = ALBB.products();

    if (!products.length) {
        grid.innerHTML = `
            <div class="empty-state">
                <h3>Nenhum produto disponível</h3>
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

                <small class="commission-info">
                    Comissão de revenda indicativa: 0,50%
                </small>
            </div>
        </article>
    `).join("");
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
        existing.quantity =
            Number(existing.quantity || 1) + 1;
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
    const cartContainer =
        document.getElementById("cartItems");

    const cartTotal =
        document.getElementById("cartTotal");

    const cartCount =
        document.getElementById("cartCount");

    if (!cartContainer) return;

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

    if (checkoutButton) {
        checkoutButton.disabled = true;
        checkoutButton.textContent = "A processar compra...";
    }

    try {
        await loadCurrentUser();

        if (!currentUserCache) {
            throw new Error("Não foi possível validar a sua sessão.");
        }

        if (currentUserCache.status !== "active") {
            throw new Error("A sua conta está suspensa.");
        }

        const items = cart.map(item => ({
            product_id: item.productId,
            quantity: Math.floor(Number(item.quantity || 1))
        }));

        if (
            items.some(item =>
                !item.product_id ||
                !Number.isInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 100
            )
        ) {
            throw new Error("O carrinho contém dados inválidos.");
        }

        /*
           Uma chave nova é criada para cada tentativa de compra.
           Em caso de falha de comunicação, a mesma chave é
           reutilizada para impedir um segundo desconto.
        */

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

            ALBB.save(
                "albb_pending_purchase",
                pendingKey
            );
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

        /*
           Só limpar o carrinho depois da confirmação
           da função no Supabase.
        */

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

        /*
           Não limpar o carrinho nem a chave pendente
           em caso de erro. Isso permite repetir a mesma
           tentativa sem criar um desconto duplicado.
        */

        return false;

    } finally {
        if (checkoutButton) {
            checkoutButton.disabled = false;
            checkoutButton.textContent = "Finalizar compra";
        }
    }
}

/* =========================================
   RENDERIZAR PEDIDOS REAIS
========================================= */

async function renderOrders() {
    const container =
        document.getElementById("ordersList");

    if (!container) return;

    if (!currentUserCache || !albbSupabase) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>Inicie sessão</h3>
                <p>Entre na sua conta para consultar os pedidos.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="empty-state">
            <p>A carregar os seus pedidos...</p>
        </div>
    `;

    const { data, error } = await albbSupabase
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
        .order("created_at", {
            ascending: false
        });

    if (error) {
        console.error("Erro ao carregar pedidos:", error);

        container.innerHTML = `
            <div class="empty-state">
                <h3>Não foi possível carregar os pedidos</h3>
                <p>Tente novamente mais tarde.</p>
            </div>
        `;
        return;
    }

    if (!data || !data.length) {
        container.innerHTML = `
            <div class="empty-state">
                <h3>Os seus pedidos</h3>
                <p>Ainda não efectuou nenhuma compra.</p>
            </div>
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
        const items = order.order_items || [];

        return `
            <article class="order-card">
                <div class="order-header">
                    <strong>Pedido #${escapeHTML(order.id)}</strong>
                    <span>
                        ${escapeHTML(
                            statusLabels[order.status] ||
                            order.status
                        )}
                    </span>
                </div>

                <p>
                    Data:
                    ${new Date(order.created_at).toLocaleString("pt-AO")}
                </p>

                <div class="order-products">
                    ${items.map(item => `
                        <div class="order-product">
                            <span>
                                ${escapeHTML(item.product_name)}
                                × ${Number(item.quantity)}
                            </span>
                            <strong>
                                ${ALBB.money(item.subtotal)}
                            </strong>
                        </div>
                    `).join("")}
                </div>

                <div class="order-total">
                    Total: ${ALBB.money(order.total)}
                </div>
            </article>
        `;
    }).join("");
}

/* =========================================
   DEPÓSITOS
========================================= */

async function submitDeposit() {
    if (!ALBB.requireLogin()) return false;

    alert(
        "O sistema de depósitos ainda está em configuração."
    );

    return false;
}

/* =========================================
   LEVANTAMENTOS
========================================= */

async function submitWithdrawal() {
    if (!ALBB.requireLogin()) return false;

    alert(
        "O sistema de levantamentos ainda está em configuração."
    );

    return false;
}

/* =========================================
   RENDERIZAR PERFIL
========================================= */

function renderProfile() {
    const user = ALBB.user();

    if (!user) return;

    document.querySelectorAll("[data-user-name]")
        .forEach(element => {
            element.textContent = user.name;
        });

    document.querySelectorAll("[data-user-email]")
        .forEach(element => {
            element.textContent = user.email;
        });

    document.querySelectorAll("[data-user-phone]")
        .forEach(element => {
            element.textContent =
                user.phone || "Não informado";
        });

    document.querySelectorAll("[data-user-balance]")
        .forEach(element => {
            element.textContent = user.walletLoaded
                ? ALBB.money(user.balance)
                : "Indisponível";
        });
}

/* =========================================
   ESCAPAR HTML
========================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}

/* =========================================
   MENSAGENS DOS FORMULÁRIOS
========================================= */

function showFormMessage(element, message, type) {
    if (!element) return;

    element.textContent = message;

    element.style.color =
        type === "success" ? "#159b65" : "#d94343";
}

/* =========================================
   EVENTOS DOS FORMULÁRIOS
========================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* REGISTO */

    const registerForm =
        document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener(
            "submit",
            async function (event) {
                event.preventDefault();

                const button = registerForm.querySelector(
                    'button[type="submit"]'
                );

                const name =
                    document.getElementById("registerName")?.value || "";

                const contact =
                    document.getElementById("registerPhone")?.value || "";

                const password =
                    document.getElementById("registerPassword")?.value || "";

                const confirmation =
                    document.getElementById("confirmPassword")?.value || "";

                const message =
                    document.getElementById("registerMessage");

                showFormMessage(message, "", "error");

                if (button) {
                    button.disabled = true;
                    button.textContent = "A criar conta...";
                }

                try {
                    await initializeALBB();

                    const result = await registerUser(
                        name,
                        contact,
                        password,
                        confirmation
                    );

                    if (result.success) {
                        showFormMessage(
                            message,
                            result.message,
                            "success"
                        );

                        window.location.replace("perfil.html");
                        return;
                    }

                    showFormMessage(
                        message,
                        result.message,
                        "error"
                    );

                } catch (error) {
                    console.error("Erro no registo:", error);

                    showFormMessage(
                        message,
                        error.message ||
                            "Não foi possível criar a conta.",
                        "error"
                    );

                } finally {
                    if (button) {
                        button.disabled = false;
                        button.textContent = "Criar conta";
                    }
                }
            }
        );
    }

    /* LOGIN */

    const loginForm =
        document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener(
            "submit",
            async function (event) {
                event.preventDefault();

                const button = loginForm.querySelector(
                    'button[type="submit"]'
                );

                const contact =
                    document.getElementById("loginPhone")?.value || "";

                const password =
                    document.getElementById("loginPassword")?.value || "";

                const message =
                    document.getElementById("loginMessage");

                showFormMessage(message, "", "error");

                if (button) {
                    button.disabled = true;
                    button.textContent = "A entrar...";
                }

                try {
                    await initializeALBB();

                    const result = await loginUser(
                        contact,
                        password
                    );

                    if (result.success) {
                        showFormMessage(
                            message,
                            "Login efectuado. A abrir o perfil...",
                            "success"
                        );

                        window.location.replace("perfil.html");
                        return;
                    }

                    showFormMessage(
                        message,
                        result.message,
                        "error"
                    );

                } catch (error) {
                    console.error("Erro no login:", error);

                    showFormMessage(
                        message,
                        error.message ||
                            "Não foi possível iniciar sessão.",
                        "error"
                    );

                } finally {
                    if (button) {
                        button.disabled = false;
                        button.textContent = "Entrar";
                    }
                }
            }
        );
    }

    /* TERMINAR SESSÃO */

    document.querySelectorAll("[data-logout]")
        .forEach(button => {
            button.addEventListener("click", function (event) {
                event.preventDefault();
                ALBB.logout();
            });
        });

    const logoutButton =
        document.getElementById("logoutButton");

    if (logoutButton) {
        logoutButton.addEventListener("click", function (event) {
            event.preventDefault();
            ALBB.logout();
        });
    }

    /* CHECKOUT */

    const checkoutButton =
        document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", function (event) {
            event.preventDefault();
            createOrder();
        });
    }

       /* INICIALIZAR PLATAFORMA */

    initializeALBB();

});
