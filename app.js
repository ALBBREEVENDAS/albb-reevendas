
/* =====================================
   ALBB REEVENDAS
   SISTEMA PRINCIPAL DO USER
   MODO DE DEMONSTRAÇÃO LOCAL
===================================== */

const ALBB = {
  keys: {
    users: "albb_users",
    session: "albb_user_session",
    products: "albb_admin_products_v3",
    cart: "albb_user_cart",
    orders: "albb_user_orders",
    deposits: "albb_user_deposits",
    withdrawals: "albb_user_withdrawals"
  },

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
    return this.get(this.keys.session, null);
  },

  users() {
    return this.get(this.keys.users, []);
  },

  products() {
    return this.get(this.keys.products, [])
      .filter(product => product.active !== false);
  },

  cart() {
    return this.get(this.keys.cart, []);
  },

  orders() {
    return this.get(this.keys.orders, []);
  },

  money(value) {
    return Number(value || 0).toLocaleString("pt-AO", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " AOA";
  },

  id() {
    return Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8);
  },

  requireLogin() {
    if (!this.user()) {
      window.location.href = "login.html";
      return false;
    }
    return true;
  },

  logout() {
    localStorage.removeItem(this.keys.session);
    window.location.href = "login.html";
  }
};


/* =====================================
   REGISTO
===================================== */

function registerUser(name, phone, password, confirmation) {
  name = name.trim();
  phone = phone.trim();

  if (!name || !phone || !password) {
    return "Preencha todos os campos.";
  }

  if (password.length < 6) {
    return "A palavra-passe deve ter pelo menos 6 caracteres.";
  }

  if (password !== confirmation) {
    return "As palavras-passe não coincidem.";
  }

  const users = ALBB.users();

  if (users.some(user => user.phone === phone)) {
    return "Este número já está registado.";
  }

  const user = {
    id: ALBB.id(),
    name,
    phone,
    password,
    balance: 0,
    iban: "",
    referralCode: ALBB.id().toUpperCase(),
    createdAt: new Date().toISOString(),
    status: "active"
  };

  users.push(user);
  ALBB.save(ALBB.keys.users, users);

  ALBB.save(ALBB.keys.session, {
    id: user.id,
    name: user.name,
    phone: user.phone
  });

  return null;
}


/* =====================================
   LOGIN
===================================== */

function loginUser(phone, password) {
  const user = ALBB.users().find(item =>
    item.phone === phone.trim() &&
    item.password === password
  );

  if (!user) {
    return "Número ou palavra-passe incorrectos.";
  }

  if (user.status !== "active") {
    return "Esta conta não está disponível.";
  }

  ALBB.save(ALBB.keys.session, {
    id: user.id,
    name: user.name,
    phone: user.phone
  });

  return null;
}


/* =====================================
   DADOS DO UTILIZADOR
===================================== */

function getCurrentUser() {
  const session = ALBB.user();

  if (!session) return null;

  return ALBB.users().find(user => user.id === session.id) || null;
}

function updateCurrentUser(changes) {
  const current = getCurrentUser();

  if (!current) return false;

  const users = ALBB.users();
  const index = users.findIndex(user => user.id === current.id);

  if (index === -1) return false;

  users[index] = {
    ...users[index],
    ...changes
  };

  ALBB.save(ALBB.keys.users, users);

  return true;
}


/* =====================================
   PRODUTOS
===================================== */

function renderProducts(containerId = "productsGrid") {
  const container = document.getElementById(containerId);
  if (!container) return;

  const products = ALBB.products();

  if (!products.length) {
    container.innerHTML =
      '<p class="empty-state">Ainda não existem produtos disponíveis.</p>';
    return;
  }

  container.innerHTML = products.map(product => {
    const price = Number(product.price || 0);
    const commission = price * ALBB.commission;

    return `
      <article class="product-card">
        <div class="product-image">
          ${
            product.image
              ? `<img src="${product.image}" alt="${product.name}">`
              : `<div class="no-image">Sem imagem</div>`
          }
        </div>

        <div class="product-info">
          <small>${product.category || "Produto"}</small>
          <h3>${escapeHTML(product.name)}</h3>
          <strong>${ALBB.money(price)}</strong>

          <p class="product-commission">
            Comissão indicativa: ${ALBB.money(commission)}
          </p>

          <button
            class="primary-btn"
            onclick="addToCart('${product.id}')">
            Adicionar ao carrinho
          </button>
        </div>
      </article>
    `;
  }).join("");
}


/* =====================================
   CARRINHO
===================================== */

function addToCart(productId) {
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
      image: product.image || "",
      quantity: 1
    });
  }

  ALBB.save(ALBB.keys.cart, cart);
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

    if (totalElement) totalElement.textContent = ALBB.money(0);
    return;
  }

  let total = 0;

  container.innerHTML = cart.map((item, index) => {
    const subtotal = item.price * item.quantity;
    total += subtotal;

    return `
      <article class="cart-item">
        <div>
          <h3>${escapeHTML(item.name)}</h3>
          <p>${ALBB.money(item.price)} por unidade</p>
          <p>Quantidade: ${item.quantity}</p>
          <strong>${ALBB.money(subtotal)}</strong>
        </div>

        <button class="secondary-btn"
          onclick="removeCartItem(${index})">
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
  ALBB.save(ALBB.keys.cart, cart);
  renderCart();
}


/* =====================================
   PEDIDOS
===================================== */

function createOrder() {
  if (!ALBB.requireLogin()) return;

  const cart = ALBB.cart();

  if (!cart.length) {
    alert("O carrinho está vazio.");
    return;
  }

  const total = cart.reduce((sum, item) =>
    sum + item.price * item.quantity, 0
  );

  const orders = ALBB.orders();

  orders.unshift({
    id: ALBB.id(),
    items: cart,
    total,
    status: "aguardando pagamento",
    date: new Date().toISOString()
  });

  ALBB.save(ALBB.keys.orders, orders);
  ALBB.save(ALBB.keys.cart, []);

  alert("Pedido registado. Aguarde as instruções de pagamento.");

  window.location.href = "pedidos.html";
}

function renderOrders() {
  const container = document.getElementById("ordersList");
  if (!container) return;

  const orders = ALBB.orders();

  if (!orders.length) {
    container.innerHTML =
      '<p class="empty-state">Ainda não existem pedidos.</p>';
    return;
  }

  container.innerHTML = orders.map(order => `
    <article class="order-card">
      <h3>Pedido #${escapeHTML(order.id)}</h3>
      <p>Data: ${new Date(order.date).toLocaleDateString("pt-AO")}</p>
      <p>Valor: <strong>${ALBB.money(order.total)}</strong></p>
      <span class="order-status">${escapeHTML(order.status)}</span>
    </article>
  `).join("");
}


/* =====================================
   DEPÓSITOS
===================================== */

function submitDeposit(amount, proof) {
  if (!ALBB.requireLogin()) return;

  amount = Number(amount);

  if (!Number.isFinite(amount) || amount < 3000 || amount > 2500000) {
    return "O depósito deve estar entre 3.000 e 2.500.000 AOA.";
  }

  if (!proof) {
    return "Seleccione o comprovativo do depósito.";
  }

  const deposits = ALBB.get(ALBB.keys.deposits, []);

  deposits.unshift({
    id: ALBB.id(),
    amount,
    proof,
    status: "pendente",
    date: new Date().toISOString()
  });

  ALBB.save(ALBB.keys.deposits, deposits);

  return null;
}


/* =====================================
   LEVANTAMENTOS
===================================== */

function submitWithdrawal(amount) {
  if (!ALBB.requireLogin()) return;

  amount = Number(amount);

  if (!Number.isFinite(amount) || amount < 2000 || amount > 20000000) {
    return "O levantamento deve estar entre 2.000 e 20.000.000 AOA.";
  }

  const user = getCurrentUser();

  if (!user || !user.iban) {
    return "Registe primeiro o seu IBAN no perfil.";
  }

  if (amount > Number(user.balance || 0)) {
    return "Saldo insuficiente.";
  }

  const withdrawals = ALBB.get(ALBB.keys.withdrawals, []);

  const today = new Date().toISOString().slice(0, 10);

  const alreadyRequested = withdrawals.some(item =>
    item.date.slice(0, 10) === today
  );

  if (alreadyRequested) {
    return "Já existe um pedido de levantamento hoje.";
  }

  withdrawals.unshift({
    id: ALBB.id(),
    amount,
    iban: user.iban,
    status: "pendente",
    date: new Date().toISOString()
  });

  ALBB.save(ALBB.keys.withdrawals, withdrawals);

  return null;
}


/* =====================================
   PERFIL
===================================== */

function renderProfile() {
  const user = getCurrentUser();

  if (!user) return;

  const fields = {
    profileName: user.name,
    profilePhone: user.phone,
    profileBalance: ALBB.money(user.balance),
    profileIBAN: user.iban || ""
  };

  Object.entries(fields).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  });

  const ibanInput = document.getElementById("ibanInput");

  if (ibanInput) {
    ibanInput.value = user.iban || "";
  }

  const referral = document.getElementById("referralLink");

  if (referral) {
    referral.value =
      window.location.origin +
      window.location.pathname.replace(/[^/]*$/, "") +
      "registo.html?ref=" + encodeURIComponent(user.referralCode);
  }
}


/* =====================================
   SEGURANÇA DE TEXTO HTML
===================================== */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}


/* =====================================
   INICIALIZAÇÃO DAS PÁGINAS
===================================== */

document.addEventListener("DOMContentLoaded", () => {

  const registerForm = document.getElementById("registerForm");

  if (registerForm) {
    registerForm.addEventListener("submit", event => {
      event.preventDefault();

      const error = registerUser(
        document.getElementById("registerName").value,
        document.getElementById("registerPhone").value,
        document.getElementById("registerPassword").value,
        document.getElementById("confirmPassword").value
      );

      const message = document.getElementById("registerMessage");

      if (message) {
        message.textContent = error || "Conta criada com sucesso.";
      }

      if (!error) {
        window.location.href = "perfil.html";
      }
    });
  }

  const loginForm = document.getElementById("loginForm");

  if (loginForm) {
    loginForm.addEventListener("submit", event => {
      event.preventDefault();

      const error = loginUser(
        document.getElementById("loginPhone").value,
        document.getElementById("loginPassword").value
      );

      const message = document.getElementById("loginMessage");

      if (message) {
        message.textContent = error || "Entrada efectuada.";
      }

      if (!error) {
        window.location.href = "perfil.html";
      }
    });
  }

  renderProducts();
  renderCart();
  renderOrders();
  renderProfile();

  const checkout = document.getElementById("checkoutButton");

  if (checkout) {
    checkout.addEventListener("click", createOrder);
  }

  const logout = document.getElementById("logoutButton");

  if (logout) {
    logout.addEventListener("click", () => ALBB.logout());
  }

});
