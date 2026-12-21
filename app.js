
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V3.1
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
            window.location.href = "login.html";
            return false;
        }
        return true;
    },

    async logout() {
        if (albbSupabase) {
            await albbSupabase.auth.signOut();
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

        const script = document.createElement("script");

        script.src =
            "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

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

    try {
        await loadSupabaseLibrary();

        albbSupabase = window.supabase.createClient(
            ALBB_CONFIG.supabaseUrl,
            ALBB_CONFIG.supabaseKey
        );

        window.albbSupabase = albbSupabase;

        localStorage.removeItem("albb_users");
        localStorage.removeItem("albb_user_session");

        await loadCurrentUser();
        await loadProducts();

        renderProducts();
        renderCart();

        await renderOrders();

        renderProfile();

        albbInitialized = true;

        return true;

    } catch (error) {
        console.error("Erro ao inicializar ALBB:", error);
        throw error;
    }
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
            "Introduza um telefone válido com indicativo do país."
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

async function registerUser(name, contact, password, confirmation) {
    try {
        if (!albbSupabase) {
            return {
                success: false,
                message: "O sistema ainda está a carregar. Tente novamente."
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
                message: "A palavra-passe deve ter pelo menos 6 caracteres."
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

            const errorText =
                String(error.message || "").toLowerCase();

            if (
                errorText.includes("already") ||
                errorText.includes("registered") ||
                errorText.includes("duplicate") ||
                errorText.includes("unique")
            ) {
                return {
                    success: false,
                    message: "Este e-mail ou número já está registado."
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
                message: "O Supabase não confirmou a criação da conta."
            };
        }

        if (!data.session) {
            return {
                success: false,
                message:
                    "Conta criada, mas sem sessão iniciada. " +
                    "Verifique se a confirmação de e-mail está desactivada no Supabase."
            };
        }

        await loadCurrentUser();

        if (!currentUserCache) {
            return {
                success: false,
                message:
                    "A conta foi criada, mas o perfil não foi carregado. " +
                    "Contacte o administrador antes de tentar novamente."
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
                message: "O sistema ainda está a carregar. Tente novamente."
            };
        }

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
                password: password
            });

        if (error) {
            console.error("Erro de autenticação:", error);

            return {
                success: false,
                message: "E-mail/número ou palavra-passe incorrectos."
            };
        }

        if (!data || !data.user) {
            return {
                success: false,
                message: "Não foi possível confirmar a sessão."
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
   CARREGAR UTILIZADOR ACTUAL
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

    if (authError || !authData.user) {
        currentUserCache = null;
        return null;
    }

    const {
        data: profile,
        error
    } = await albbSupabase
        .from("profiles")
        .select("*")
        .eq("id", authData.user.id)
        .maybeSingle();

    if (error || !profile) {
        console.error("Erro ao carregar perfil:", error);

        currentUserCache = null;
        return null;
    }

    currentUserCache = {
        id: profile.id,
        name: profile.full_name || "",
        email: authData.user.email || "",
        phone: profile.phone || "",
        status: profile.status || "active",
        balance: 0,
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
        console.error("Erro ao carregar produtos:", error);

        productsCache = [];
        return false;
    }

    productsCache = data || [];

    return true;
}

/* =========================================
   A PARTE 2 CONTINUA AQUI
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
                    onclick="addToCart('${product.id}')"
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

    if (!product) {
        alert("Produto não encontrado.");
        return;
    }

    const cart = ALBB.cart();

    const existing = cart.find(
        item => String(item.productId) === String(productId)
    );

    if (existing) {
        existing.quantity = Number(existing.quantity || 1) + 1;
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

        if (!product) return null;

        const quantity = Math.max(
            1,
            Number(item.quantity || 1)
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
                    onclick="removeCartItem('${item.product.id}')"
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
   CRIAR PEDIDO
========================================= */

async function createOrder() {
    if (!ALBB.requireLogin()) return;

    alert(
        "O processamento de pedidos será activado " +
        "depois da configuração do sistema de pagamentos."
    );
}

/* =========================================
   RENDERIZAR PEDIDOS
========================================= */

async function renderOrders() {
    const container =
        document.getElementById("ordersList");

    if (!container) return;

    container.innerHTML = `
        <div class="empty-state">
            <h3>Os seus pedidos</h3>
            <p>A gestão de pedidos será disponibilizada em breve.</p>
        </div>
    `;
}

/* =========================================
   DEPÓSITOS
========================================= */

async function submitDeposit() {
    if (!ALBB.requireLogin()) return;

    alert(
        "O sistema de depósitos ainda está em configuração."
    );
}

/* =========================================
   LEVANTAMENTOS
========================================= */

async function submitWithdrawal() {
    if (!ALBB.requireLogin()) return;

    alert(
        "O sistema de levantamentos ainda está em configuração."
    );
}

/* =========================================
   RENDERIZAR PERFIL
========================================= */

function renderProfile() {
    const user = ALBB.user();

    if (!user) return;

    const nameElements = document.querySelectorAll(
        "[data-user-name]"
    );

    nameElements.forEach(element => {
        element.textContent = user.name;
    });

    const emailElements = document.querySelectorAll(
        "[data-user-email]"
    );

    emailElements.forEach(element => {
        element.textContent = user.email;
    });

    const phoneElements = document.querySelectorAll(
        "[data-user-phone]"
    );

    phoneElements.forEach(element => {
        element.textContent = user.phone || "Não informado";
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
            "'": "&#039;"
        })[character]
    );
}

/* =========================================
   EVENTOS DOS FORMULÁRIOS
========================================= */

document.addEventListener("DOMContentLoaded", function () {

    /* REGISTO */

    const registerForm =
        document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", async function (event) {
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

            if (message) message.textContent = "";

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
                    window.location.replace("perfil.html");
                    return;
                }

                if (message) {
                    message.textContent = result.message;
                }

            } catch (error) {
                console.error("Erro no registo:", error);

                if (message) {
                    message.textContent =
                        error.message || "Não foi possível criar a conta.";
                }

            } finally {
                if (button) {
                    button.disabled = false;
                    button.textContent = "Criar conta";
                }
            }
        });
    }

    /* LOGIN */

    const loginForm =
        document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", async function (event) {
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

            if (message) {
                message.textContent = "";
            }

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
                    window.location.replace("perfil.html");
                    return;
                }

                if (message) {
                    message.textContent = result.message;
                }

            } catch (error) {
                console.error("Erro no login:", error);

                if (message) {
                    message.textContent =
                        error.message || "Não foi possível iniciar sessão.";
                }

            } finally {
                if (button) {
                    button.disabled = false;
                    button.textContent = "Entrar na minha conta";
                }
            }
        });
    }

    /* FINALIZAR COMPRA */

    const checkoutButton =
        document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", createOrder);
    }

    /* TERMINAR SESSÃO */

    document.querySelectorAll("[data-logout]").forEach(button => {
        button.addEventListener("click", function () {
            ALBB.logout();
        });
    });

    /* ENTRAR */

    const headerLogin =
        document.getElementById("headerLogin");

    if (headerLogin) {
        headerLogin.addEventListener("click", function () {
            window.location.href = "login.html";
        });
    }

    /* ÁREA DE CONTA */

    const accountPromo =
        document.getElementById("accountPromo");

    if (accountPromo) {
        accountPromo.addEventListener("click", function () {
            window.location.href = ALBB.user()
                ? "perfil.html"
                : "login.html";
        });
    }

    /* INICIALIZAR A PLATAFORMA */

    initializeALBB()
        .then(() => {
            console.log(
                "ALBB REEVENDAS inicializado com sucesso."
            );
        })
        .catch(error => {
            console.error(
                "Falha ao iniciar ALBB REEVENDAS:",
                error
            );

            const registerMessage =
                document.getElementById("registerMessage");

            const loginMessage =
                document.getElementById("loginMessage");

            const errorMessage =
                "Não foi possível ligar ao sistema. " +
                "Verifique a internet e tente novamente.";

            if (registerMessage) {
                registerMessage.textContent = errorMessage;
            }

            if (loginMessage) {
                loginMessage.textContent = errorMessage;
            }
        });

});
