
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V2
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


/* =========================================
   FUNÇÕES GERAIS
========================================= */

const ALBB = {

    commission: 0.005,

    get(key, fallback = []) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : fallback;
        } catch {
            return fallback;
        }
    },

    save(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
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
   CARREGAR SUPABASE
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
   INICIALIZAR SUPABASE
========================================= */

async function initializeALBB() {

    await loadSupabaseLibrary();

    albbSupabase = window.supabase.createClient(
        ALBB_CONFIG.supabaseUrl,
        ALBB_CONFIG.supabaseKey
    );

    window.albbSupabase = albbSupabase;

    // Remover dados antigos que guardavam
    // palavras-passe no navegador.
    localStorage.removeItem("albb_users");
    localStorage.removeItem("albb_user_session");

    await loadCurrentUser();
    await loadProducts();

    renderProducts();
    renderCart();
    renderOrders();
    renderProfile();

    return true;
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
   IDENTIFICADOR INTERNO DO TELEFONE
========================================= */

function phoneToInternalEmail(phone) {

    const digits = phone.replace(/\D/g, "");

    return digits + "@" + ALBB_CONFIG.phoneDomain;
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
            throw new Error("Introduza um endereço de e-mail válido.");
        }

        if (email.endsWith("@" + ALBB_CONFIG.phoneDomain)) {
            throw new Error(
                "Este domínio de e-mail é reservado pelo sistema."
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
            "Introduza um número de telefone válido, com indicativo do país."
        );
    }

    return {
        type: "phone",
        authEmail: phoneToInternalEmail(phone),
        phone: phone
    };
}


/* =========================================
   REGISTO DE UTILIZADOR
========================================= */

async function registerUser(name, contact, password, confirmation) {

    try {

        name = String(name || "").trim();

        if (!name || !contact || !password) {
            return "Preencha todos os campos.";
        }

        if (password.length < 6) {
            return "A palavra-passe deve ter pelo menos 6 caracteres.";
        }

        if (password !== confirmation) {
            return "As palavras-passe não coincidem.";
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

            const errorText = String(error.message || "").toLowerCase();

            if (
                errorText.includes("already") ||
                errorText.includes("registered") ||
                errorText.includes("duplicate") ||
                errorText.includes("unique")
            ) {
                return "Este e-mail ou número já está registado.";
            }

            return error.message;
        }

        if (!data.session) {
            return "Conta criada, mas não foi iniciada sessão. Verifique se a confirmação de e-mail está desactivada no Supabase.";
        }

        await loadCurrentUser();

        if (!currentUserCache) {
            return "A conta foi criada, mas não foi possível carregar o perfil. Contacte o administrador.";
        }

        return null;

    } catch (error) {

        console.error("Erro no registo:", error);

        return error.message || "Não foi possível criar a conta.";

    }

}


/* =========================================
   LOGIN DE UTILIZADOR
========================================= */

async function loginUser(contact, password) {

    try {

        if (!contact || !password) {
            return "Introduza os seus dados de acesso.";
        }

        const identity = identifyContact(contact);

        const { error } =
            await albbSupabase.auth.signInWithPassword({

                email: identity.authEmail,
                password: password

            });

        if (error) {
            return "E-mail/número ou palavra-passe incorrectos.";
        }

        await loadCurrentUser();

        if (!currentUserCache) {

            await albbSupabase.auth.signOut();

            return "Não foi possível carregar o perfil da sua conta.";

        }

        if (currentUserCache.status !== "active") {

            await albbSupabase.auth.signOut();

            currentUserCache = null;

            return "Esta conta está suspensa. Contacte o administrador.";

        }

        return null;

    } catch (error) {

        console.error("Erro no login:", error);

        return error.message || "Não foi possível iniciar sessão.";

    }

}


/* =========================================
   CARREGAR PERFIL DO UTILIZADOR
========================================= */

async function loadCurrentUser() {

    const { data: authData, error: authError } =
        await albbSupabase.auth.getUser();

    if (authError || !authData.user) {

        currentUserCache = null;

        return null;

    }

    const { data: profile, error } =
        await albbSupabase
            .from("profiles")
            .select("*")
            .eq("id", authData.user.id)
            .single();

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
   DADOS DO UTILIZADOR
========================================= */

async function getCurrentUser() {

    if (!currentUserCache) {
        await loadCurrentUser();
    }

    return currentUserCache;

}


/* PERFIL TEMPORARIAMENTE PROTEGIDO */

async function updateCurrentUser(changes) {

    if (!currentUserCache) {
        return false;
    }

    console.warn(
        "Actualização de perfil ainda não activada. É necessário configurar as permissões RLS."
    );

    return false;

}


/* =========================================
   CARREGAR PRODUTOS DO SUPABASE
========================================= */

async function loadProducts() {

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
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V2
   PARTE 2 DE 2
========================================= */

/* RENDERIZAR PRODUTOS */
function renderProducts(containerId = null) {
    const container = containerId
        ? document.getElementById(containerId)
        : document.getElementById("productsGrid");

    if (!container) return;

    const products = ALBB.products();

    if (!products.length) {
        container.innerHTML = `
            <div class="empty-state">
                <p>Nenhum produto disponível neste momento.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = products.map(product => {
        const price = Number(product.price || 0);
        const commission = price * ALBB.commission;

        return `
            <article class="product-card">
                <img
                    src="${escapeHTML(product.image_url || "https://placehold.co/400x400?text=ALBB")}"
                    alt="${escapeHTML(product.name || "Produto")}"
                    onerror="this.src='https://placehold.co/400x400?text=ALBB'"
                >

                <div class="product-info">
                    <h3>${escapeHTML(product.name || "Produto")}</h3>

                    <p class="product-category">
                        ${escapeHTML(product.category || "Geral")}
                    </p>

                    <p class="product-description">
                        ${escapeHTML(product.description || "")}
                    </p>

                    <strong class="product-price">
                        ${ALBB.money(price)}
                    </strong>

                    <p class="product-commission">
                        Comissão indicativa de 0,50%:
                        ${ALBB.money(commission)}
                    </p>

                    <button
                        type="button"
                        onclick="addToCart('${escapeHTML(product.id)}')"
                    >
                        Adicionar ao carrinho
                    </button>
                </div>
            </article>
        `;
    }).join("");
}

/* ADICIONAR AO CARRINHO */
function addToCart(productId) {
    const product = productsCache.find(
        item => String(item.id) === String(productId)
            && item.active === true
    );

    if (!product) {
        alert("Produto indisponível.");
        return;
    }

    const cart = ALBB.cart();

    const existing = cart.find(
        item => String(item.id) === String(productId)
    );

    if (existing) {
        existing.quantity = Number(existing.quantity || 1) + 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: Number(product.price || 0),
            image_url: product.image_url || "",
            quantity: 1
        });
    }

    ALBB.save("albb_user_cart", cart);

    renderCart();

    alert("Produto adicionado ao carrinho.");
}

/* RENDERIZAR CARRINHO */
function renderCart() {
    const container = document.getElementById("cartItems");
    const totalElement = document.getElementById("cartTotal");

    if (!container) return;

    const cart = ALBB.cart();

    if (!cart.length) {
        container.innerHTML = "<p>O carrinho está vazio.</p>";

        if (totalElement) {
            totalElement.textContent = ALBB.money(0);
        }

        return;
    }

    let total = 0;

    container.innerHTML = cart.map(item => {
        const subtotal =
            Number(item.price || 0) *
            Number(item.quantity || 1);

        total += subtotal;

        return `
            <div class="cart-item">
                <div>
                    <strong>${escapeHTML(item.name)}</strong>
                    <p>
                        ${Number(item.quantity || 1)} ×
                        ${ALBB.money(item.price)}
                    </p>
                </div>

                <button
                    type="button"
                    onclick="removeCartItem('${escapeHTML(item.id)}')"
                >
                    Remover
                </button>
            </div>
        `;
    }).join("");

    if (totalElement) {
        totalElement.textContent = ALBB.money(total);
    }
}

/* REMOVER PRODUTO DO CARRINHO */
function removeCartItem(productId) {
    const cart = ALBB.cart().filter(
        item => String(item.id) !== String(productId)
    );

    ALBB.save("albb_user_cart", cart);
    renderCart();
}

/* FINALIZAR PEDIDO - AINDA NÃO LIGADO AO BACKEND */
async function createOrder() {
    if (!ALBB.requireLogin()) return;

    alert(
        "O sistema de pedidos ainda está em implementação. " +
        "Nenhum pagamento foi realizado."
    );
}

/* HISTÓRICO DE PEDIDOS - AGUARDA IMPLEMENTAÇÃO */
async function renderOrders() {
    const container = document.getElementById("ordersList");

    if (!container) return;

    container.innerHTML = `
        <p>O histórico de pedidos estará disponível numa próxima actualização.</p>
    `;
}

/* DEPÓSITOS - AGUARDA IMPLEMENTAÇÃO */
async function submitDeposit() {
    alert("O sistema de depósitos ainda está em implementação.");
}

/* LEVANTAMENTOS - AGUARDA IMPLEMENTAÇÃO */
async function submitWithdrawal() {
    alert("O sistema de levantamentos ainda está em implementação.");
}

/* RENDERIZAR PERFIL */
function renderProfile() {
    const user = ALBB.user();

    if (!user) return;

    const nameElement = document.getElementById("profileName");
    const emailElement = document.getElementById("profileEmail");
    const phoneElement = document.getElementById("profilePhone");
    const avatarElement = document.getElementById("profileAvatar");

    if (nameElement) {
        nameElement.textContent = user.name || "Utilizador";
    }

    if (emailElement) {
        emailElement.textContent = user.email || "";
    }

    if (phoneElement) {
        phoneElement.textContent = user.phone || "";
    }

    if (avatarElement) {
        avatarElement.textContent =
            (user.name || "U").charAt(0).toUpperCase();
    }
}

/* PROTEGER TEXTO INSERIDO NO HTML */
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

/* EVENTOS DOS FORMULÁRIOS */
document.addEventListener("DOMContentLoaded", function () {

    const registerForm = document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const button = registerForm.querySelector(
                'button[type="submit"]'
            );

            const name = document.getElementById("registerName")?.value || "";
            const contact = document.getElementById("registerPhone")?.value || "";
            const password = document.getElementById("registerPassword")?.value || "";
            const confirmPassword = document.getElementById("confirmPassword")?.value || "";
            const message = document.getElementById("registerMessage");

            if (message) message.textContent = "";

            if (password !== confirmPassword) {
                if (message) {
                    message.textContent = "As palavras-passe não coincidem.";
                }
                return;
            }

            if (button) button.disabled = true;

            const result = await registerUser(
                name,
                contact,
                password
            );

            if (result.success) {
                window.location.href = "perfil.html";
            } else {
                if (message) message.textContent = result.message;

                if (button) button.disabled = false;
            }
        });
    }

    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const button = loginForm.querySelector(
                'button[type="submit"]'
            );

            const contact = document.getElementById("loginPhone")?.value || "";
            const password = document.getElementById("loginPassword")?.value || "";
            const message = document.getElementById("loginMessage");

            if (message) message.textContent = "";

            if (button) button.disabled = true;

            const result = await loginUser(contact, password);

            if (result.success) {
                window.location.href = "perfil.html";
            } else {
                if (message) message.textContent = result.message;

                if (button) button.disabled = false;
            }
        });
    }

    /* BOTÃO DE FINALIZAR COMPRA */
    const checkoutButton = document.getElementById("checkoutButton");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", createOrder);
    }

    /* BOTÕES DE TERMINAR SESSÃO */
    document.querySelectorAll("[data-logout]").forEach(button => {
        button.addEventListener("click", function () {
            ALBB.logout();
        });
    });

    /* LINK DE ENTRADA */
    const headerLogin = document.getElementById("headerLogin");

    if (headerLogin) {
        headerLogin.addEventListener("click", function () {
            window.location.href = "login.html";
        });
    }

    /* ÁREA DE CONTA */
    const accountPromo = document.getElementById("accountPromo");

    if (accountPromo) {
        accountPromo.addEventListener("click", function () {
            window.location.href = ALBB.user()
                ? "perfil.html"
                : "login.html";
        });
    }

    /* ACTUALIZAR CARRINHO */
    renderCart();

});out = document.getElementById("checkoutButton");

        if (checkout) {
            checkout.addEventListener("click", createOrder);
        }

        const logout = document.getElementById("logoutButton");

        if (logout) {
            logout.addEventListener("click", () => ALBB.logout());
        }

        const headerLogin = document.getElementById("headerLogin");

        if (headerLogin && currentUserCache) {
            headerLogin.textContent = "Minha conta";
            headerLogin.href = "perfil.html";
        }

        const accountPromo = document.getElementById("accountPromo");

        if (accountPromo && currentUserCache) {
            accountPromo.style.display = "none";
        }

        console.log("ALBB REEVENDAS: Supabase V1 iniciado.");

    } catch (error) {

        console.error("Erro ao iniciar ALBB REEVENDAS:", error);

        const message =
            document.getElementById("loginMessage") ||
            document.getElementById("registerMessage");

        if (message) {
            message.textContent =
                "Erro de ligação. Actualize a página e tente novamente.";
        }

    }

});
