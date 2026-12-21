
/* =========================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL - SUPABASE V1
   AUTENTICAÇÃO E CATÁLOGO
========================================= */

const ALBB_CONFIG = {
    supabaseUrl: "https://vkjflnijfmwihpqtredc.supabase.co",
    supabaseKey: "sb_publishable_uxQwLgdhjjMYMYdx_DDEZA_qLSdBYoc",

    // Identificador interno para contas registadas por telefone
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

        script.onload = resolve;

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

    // Remover sessões e utilizadores antigos
    // que continham palavras-passe no navegador.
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
   NORMALIZAR TELEFONE ANGOLANO
========================================= */

function normalizePhone(value) {

    let phone = String(value || "").replace(/\D/g, "");

    // Número local angolano com 9 dígitos
    if (phone.length === 9) {
        phone = "244" + phone;
    }

    // Aceitar apenas números internacionais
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

    if (contact.includes("@")) {

        const email = contact.toLowerCase();

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email)) {
            throw new Error("Introduza um endereço de e-mail válido.");
        }

        return {
            type: "email",
            authEmail: email,
            phone: null
        };
    }

    const phone = normalizePhone(contact);

    if (!phone) {
        throw new Error("Introduza um número de telefone válido, com indicativo do país.");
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

            if (
                error.message.toLowerCase().includes("already") ||
                error.message.toLowerCase().includes("registered")
            ) {
                return "Este e-mail ou número já está registado.";
            }

            return error.message;
        }

        if (!data.session) {
            return "Conta criada, mas não foi iniciada sessão. Confirme se a confirmação de e-mail está desactivada no Supabase.";
        }

        await loadCurrentUser();

        return null;

    } catch (error) {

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

        const { data, error } =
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

    if (error) {

        console.error("Erro ao carregar perfil:", error);

        currentUserCache = null;

        return null;

    }

    currentUserCache = {

        id: profile.id,

        name: profile.full_name || "",

        email: authData.user.email || "",

        phone: profile.phone || "",

        status: profile.status,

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


async function updateCurrentUser(changes) {

    if (!currentUserCache) {
        return false;
    }

    const allowedChanges = {};

    if (changes.name !== undefined) {
        allowedChanges.full_name = changes.name;
    }

    if (changes.phone !== undefined) {
        allowedChanges.phone = changes.phone;
    }

    if (!Object.keys(allowedChanges).length) {
        return false;
    }

    const { error } = await albbSupabase
        .from("profiles")
        .update({
            ...allowedChanges,
            updated_at: new Date().toISOString()
        })
        .eq("id", currentUserCache.id);

    if (error) {
        console.error(error);
        return false;
    }

    await loadCurrentUser();

    return true;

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
   MOSTRAR PRODUTOS
========================================= */

async function renderProducts(containerId = null) {

    if (!albbSupabase) return;

    await loadProducts();

    const containers = containerId
        ? [document.getElementById(containerId)]
        : [
            document.getElementById("productsGrid"),
            document.getElementById("homeProducts")
        ];

    containers.forEach(container => {

        if (!container) return;

        const products = ALBB.products();

        if (!products.length) {

            container.innerHTML = `
                <p class="empty-state">
                    Ainda não existem produtos disponíveis.
                </p>
            `;

            return;

        }

        container.innerHTML = products.map(product => {

            const price = Number(product.price || 0);

            const commission = price * ALBB.commission;

            const image = product.image_url || "";

            return `
                <article class="product-card">

                    <div class="product-image">

                        ${
                            image
                            ? `
                                <img
                                    src="${escapeHTML(image)}"
                                    alt="${escapeHTML(product.name)}"
                                >
                              `
                            : `
                                <div class="no-image">
                                    Sem imagem
                                </div>
                              `
                        }

                    </div>

                    <div class="product-info">

                        <small>
                            ${escapeHTML(product.category || "Produto")}
                        </small>

                        <h3>
                            ${escapeHTML(product.name)}
                        </h3>

                        <strong>
                            ${ALBB.money(price)}
                        </strong>

                        <p class="product-commission">
                            Comissão indicativa:
                            ${ALBB.money(commission)}
                        </p>

                        <button
                            class="primary-btn"
                            onclick="addToCart('${escapeHTML(product.id)}')"
                        >
                            Adicionar ao carrinho
                        </button>

                    </div>

                </article>
            `;

        }).join("");

    });

}


/* =========================================
   CARRINHO
========================================= */

async function addToCart(productId) {

    if (!ALBB.requireLogin()) return;

    const product = ALBB.products().find(item =>
        String(item.id) === String(productId)
    );

    if (!product) {

        alert("Produto não encontrado.");

        return;

    }

    const cart = ALBB.cart();

    const existing = cart.find(item =>
        item.productId === product.id
    );

    if (existing) {

        existing.quantity += 1;

    } else {

        cart.push({

            productId: product.id,

            name: product.name,

            price: Number(product.price),

            image: product.image_url || "",

            quantity: 1

        });

    }

    ALBB.save("albb_user_cart", cart);

    renderCart();

    alert("Produto adicionado ao carrinho.");

}


function renderCart() {

    const container = document.getElementById("cartItems");

    const totalElement = document.getElementById("cartTotal");

    if (!container) return;

    const cart = ALBB.cart();

    if (!cart.length) {

        container.innerHTML =
            '<p class="empty-state">O seu carrinho está vazio.</p>';

        if (totalElement) {
            totalElement.textContent = ALBB.money(0);
        }

        return;

    }

    let total = 0;

    container.innerHTML = cart.map((item, index) => {

        const subtotal = Number(item.price) * Number(item.quantity);

        total += subtotal;

        return `

            <article class="cart-item">

                <div>

                    <h3>${escapeHTML(item.name)}</h3>

                    <p>${ALBB.money(item.price)} por unidade</p>

                    <p>Quantidade: ${item.quantity}</p>

                    <strong>${ALBB.money(subtotal)}</strong>

                </div>

                <button
                    class="secondary-btn"
                    onclick="removeCartItem(${index})"
                >
                    Remover
                </button>

            </article>

        `;

    }).join("");

    if (totalElement) {
        totalElement.textContent = ALBB.money(total);
    }

}


function removeCartItem(index) {

    const cart = ALBB.cart();

    cart.splice(index, 1);

    ALBB.save("albb_user_cart", cart);

    renderCart();

}


/* =========================================
   PEDIDOS - PRÓXIMA FASE
========================================= */

function createOrder() {

    if (!ALBB.requireLogin()) return;

    alert(
        "O sistema de pedidos será ligado ao Supabase na próxima fase."
    );

}


function renderOrders() {

    const container = document.getElementById("ordersList");

    if (!container) return;

    container.innerHTML = `
        <p class="empty-state">
            Os pedidos serão apresentados aqui quando a ligação à base de dados estiver concluída.
        </p>
    `;

}


/* =========================================
   DEPÓSITOS - PRÓXIMA FASE
========================================= */

function submitDeposit() {

    if (!ALBB.requireLogin()) return;

    return "O sistema de depósitos está em preparação.";

}


/* =========================================
   LEVANTAMENTOS - PRÓXIMA FASE
========================================= */

function submitWithdrawal() {

    if (!ALBB.requireLogin()) return;

    return "O sistema de levantamentos está em preparação.";

}


/* =========================================
   PERFIL
========================================= */

async function renderProfile() {

    const user = await getCurrentUser();

    if (!user) return;

    const fields = {

        profileName: user.name,

        profilePhone: user.phone || user.email,

        profileBalance: ALBB.money(user.balance),

        profileIBAN: user.iban || ""

    };

    Object.entries(fields).forEach(([id, value]) => {

        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }

    });

    const ibanInput = document.getElementById("ibanInput");

    if (ibanInput) {
        ibanInput.value = user.iban || "";
    }

    const avatar = document.getElementById("userAvatar");

    if (avatar) {
        avatar.textContent = user.name.charAt(0).toUpperCase() || "U";
    }

}


/* =========================================
   SEGURANÇA HTML
========================================= */

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, char => ({

        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"

    })[char]);

}


/* =========================================
   FORMULÁRIOS E INICIALIZAÇÃO
========================================= */

document.addEventListener("DOMContentLoaded", async () => {

    try {

        await initializeALBB();

        const registerForm = document.getElementById("registerForm");

        if (registerForm) {

            registerForm.addEventListener("submit", async event => {

                event.preventDefault();

                const message = document.getElementById("registerMessage");

                const button = registerForm.querySelector(
                    'button[type="submit"]'
                );

                if (button) button.disabled = true;

                if (message) message.textContent = "A criar a sua conta...";

                const error = await registerUser(

                    document.getElementById("registerName").value,

                    document.getElementById("registerPhone").value,

                    document.getElementById("registerPassword").value,

                    document.getElementById("confirmPassword").value

                );

                if (message) {

                    message.textContent =
                        error || "Conta criada com sucesso!";

                }

                if (!error) {

                    window.location.href = "perfil.html";

                } else if (button) {

                    button.disabled = false;

                }

            });

        }


        const loginForm = document.getElementById("loginForm");

        if (loginForm) {

            loginForm.addEventListener("submit", async event => {

                event.preventDefault();

                const message = document.getElementById("loginMessage");

                const button = loginForm.querySelector(
                    'button[type="submit"]'
                );

                if (button) button.disabled = true;

                if (message) message.textContent = "A verificar os seus dados...";

                const error = await loginUser(

                    document.getElementById("loginPhone").value,

                    document.getElementById("loginPassword").value

                );

                if (message) {

                    message.textContent =
                        error || "Entrada efectuada com sucesso.";

                }

                if (!error) {

                    window.location.href = "perfil.html";

                } else if (button) {

                    button.disabled = false;

                }

            });

        }


       
        const checkout = document.getElementById("checkoutButton");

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
