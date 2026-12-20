
/* =========================================
   ALBB REEVENDAS
   PAINEL ADMINISTRATIVO
   DEMONSTRAÇÃO LOCAL - VERSÃO CORRIGIDA
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       ARMAZENAMENTO
    ===================================== */

    // A MESMA CHAVE UTILIZADA PELO APP.JS
    const STORAGE_KEY = "albb_admin_products_v3";

    // Chave da versão anterior do painel
    const OLD_STORAGE_KEY = "albb_admin_products";

    const USERS_KEY = "albb_users";
    const ORDERS_KEY = "albb_user_orders";
    const DEPOSITS_KEY = "albb_user_deposits";
    const WITHDRAWALS_KEY = "albb_user_withdrawals";

    function readStorage(key, fallback = []) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : fallback;
        } catch {
            return fallback;
        }
    }

    function saveStorage(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function loadProducts() {
        let products = readStorage(STORAGE_KEY, null);

        // Recuperar produtos guardados pela versão antiga
        if (!Array.isArray(products) || products.length === 0) {
            const oldProducts = readStorage(OLD_STORAGE_KEY, []);

            if (Array.isArray(oldProducts) && oldProducts.length > 0) {
                products = oldProducts;
                saveStorage(STORAGE_KEY, products);
            }
        }

        if (!Array.isArray(products)) products = [];

        // Normalizar os dados dos produtos
        products = products.map(product => ({
            ...product,
            active: product.active !== false,
            category: product.category || "",
            description: product.description || "",
            image: product.image || ""
        }));

        saveStorage(STORAGE_KEY, products);

        return products;
    }

    let products = loadProducts();
    let editingId = null;


    /* =====================================
       ELEMENTOS
    ===================================== */

    const getField = id => document.getElementById(id);

    const sidebar = document.getElementById("sidebar");
    const menuToggle = getField("menuToggle");
    const overlay = getField("sidebarOverlay");
    const pageTitle = getField("pageTitle");

    const productForm = getField("productForm");
    const productList = getField("adminProducts");
    const imageInput = getField("productImage");
    const imagePreview = getField("imagePreview");
    const formMessage = getField("formMessage");

    const searchInput = getField("searchProducts");


    /* =====================================
       NAVEGAÇÃO DO PAINEL
    ===================================== */

    const sections = [
        "dashboard",
        "products",
        "users",
        "orders",
        "deposits",
        "withdrawals",
        "commissions",
        "offers",
        "reports",
        "settings"
    ];

    const sectionTitles = {
        dashboard: "Dashboard",
        products: "Produtos",
        users: "Utilizadores",
        orders: "Compras e vendas",
        deposits: "Depósitos",
        withdrawals: "Levantamentos",
        commissions: "Comissões",
        offers: "Ofertas especiais",
        reports: "Relatórios",
        settings: "Configurações"
    };

    function showSection(sectionName) {
        if (!sections.includes(sectionName)) return;

        sections.forEach(id => {
            const section = getField(id);

            if (section) {
                section.classList.toggle(
                    "active",
                    id === sectionName
                );

                section.style.display =
                    id === sectionName ? "block" : "none";
            }
        });

        document.querySelectorAll("[data-section]").forEach(item => {
            item.classList.toggle(
                "active",
                item.dataset.section === sectionName
            );
        });

        if (pageTitle) {
            pageTitle.textContent =
                sectionTitles[sectionName] || "Administração";
        }

        if (sidebar) sidebar.classList.remove("open");
        if (overlay) overlay.classList.remove("active");
    }

    document.addEventListener("click", event => {
        const item = event.target.closest("[data-section]");

        if (!item) return;

        const target = item.dataset.section;

        if (sections.includes(target)) {
            showSection(target);
        }
    });

    if (menuToggle && sidebar) {
        menuToggle.addEventListener("click", () => {
            sidebar.classList.toggle("open");

            if (overlay) {
                overlay.classList.toggle(
                    "active",
                    sidebar.classList.contains("open")
                );
            }
        });
    }

    if (overlay) {
        overlay.addEventListener("click", () => {
            sidebar?.classList.remove("open");
            overlay.classList.remove("active");
        });
    }

    showSection("dashboard");


    /* =====================================
       MENSAGENS
    ===================================== */

    function showMessage(message, type = "success") {
        if (!formMessage) {
            alert(message);
            return;
        }

        formMessage.textContent = message;
        formMessage.className = "form-message " + type;

        setTimeout(() => {
            formMessage.textContent = "";
        }, 3500);
    }


    /* =====================================
       GUARDAR PRODUTOS
    ===================================== */

    function saveProducts() {
        saveStorage(STORAGE_KEY, products);
    }


    /* =====================================
       PRÉ-VISUALIZAÇÃO DE IMAGEM
    ===================================== */

    if (imageInput) {
        imageInput.addEventListener("change", () => {

            const file = imageInput.files[0];

            if (!file) return;

            if (!file.type.startsWith("image/")) {
                showMessage(
                    "Selecione um ficheiro de imagem válido.",
                    "error"
                );

                imageInput.value = "";
                return;
            }

            const reader = new FileReader();

            reader.onload = event => {
                if (!imagePreview) return;

                imagePreview.innerHTML = `
                    <img
                        src="${event.target.result}"
                        alt="Pré-visualização do produto">
                `;

                imagePreview.style.display = "block";
            };

            reader.onerror = () => {
                showMessage(
                    "Não foi possível carregar a imagem.",
                    "error"
                );
            };

            reader.readAsDataURL(file);
        });
    }


    /* =====================================
       LIMPAR FORMULÁRIO
    ===================================== */

    function resetForm() {
        if (productForm) productForm.reset();

        editingId = null;

        const idField = getField("productId");
        const saveBtn = getField("saveBtn");
        const formTitle = getField("productFormTitle");

        if (idField) idField.value = "";

        if (saveBtn) {
            saveBtn.textContent = "Guardar produto";
            saveBtn.disabled = false;
        }

        if (formTitle) {
            formTitle.textContent = "Adicionar produto";
        }

        if (imagePreview) {
            imagePreview.innerHTML = "";
            imagePreview.style.display = "none";
        }
    }


    /* =====================================
       GUARDAR OU ATUALIZAR PRODUTO
    ===================================== */

    if (productForm) {

        productForm.addEventListener("submit", event => {

            event.preventDefault();

            const name =
                getField("productName")?.value.trim() || "";

            const price =
                Number(getField("productPrice")?.value);

            const description =
                getField("productDescription")?.value.trim() || "";

            const category =
                getField("productCategory")?.value.trim() || "";

            const active =
                getField("productActive")?.checked ?? true;

            if (!name) {
                showMessage(
                    "Introduza o nome do produto.",
                    "error"
                );
                return;
            }

            if (
                !Number.isFinite(price) ||
                price < 120 ||
                price > 200000
            ) {
                showMessage(
                    "O preço deve estar entre 120 e 200.000 AOA.",
                    "error"
                );
                return;
            }

            const oldProduct = products.find(
                product => product.id === editingId
            );

            const saveBtn = getField("saveBtn");
            const file = imageInput?.files[0];

            if (saveBtn) saveBtn.disabled = true;

            function saveProduct(image) {

                const product = {
                    id: editingId || (
                        Date.now().toString() +
                        Math.random().toString(36).slice(2, 6)
                    ),

                    name,
                    price,
                    description,
                    category,
                    image: image || "",
                    active,

                    createdAt:
                        oldProduct?.createdAt ||
                        new Date().toISOString(),

                    updatedAt: new Date().toISOString()
                };

                if (editingId) {

                    products = products.map(item =>
                        item.id === editingId ? product : item
                    );

                } else {

                    products.unshift(product);

                }

                try {
                    saveProducts();

                    renderProducts();
                    updateStats();
                    resetForm();

                    showMessage(
                        oldProduct
                            ? "Produto atualizado com sucesso."
                            : "Produto cadastrado com sucesso."
                    );

                } catch (error) {

                    showMessage(
                        "Não foi possível guardar. A imagem pode ser demasiado grande para o armazenamento do navegador.",
                        "error"
                    );

                    if (saveBtn) saveBtn.disabled = false;
                }
            }

            if (file) {

                const reader = new FileReader();

                reader.onload = event => {
                    saveProduct(event.target.result);
                };

                reader.onerror = () => {
                    showMessage(
                        "Erro ao carregar a imagem.",
                        "error"
                    );

                    if (saveBtn) saveBtn.disabled = false;
                };

                reader.readAsDataURL(file);

            } else {

                saveProduct(oldProduct?.image || "");

            }

        });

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
       FORMATAÇÃO DE VALORES
    ===================================== */

    function formatMoney(value) {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }


    /* =====================================
       MOSTRAR PRODUTOS NO ADMIN
    ===================================== */

    function renderProducts(list = products) {

        if (!productList) return;

        if (!list.length) {
            productList.innerHTML = `
                <p class="empty-state">
                    Ainda não existem produtos cadastrados.
                </p>
            `;
            return;
        }

        productList.innerHTML = list.map(product => `

            <article class="admin-product-card">

                ${
                    product.image
                        ? `
                            <img
                                src="${product.image}"
                                alt="${escapeHTML(product.name)}">
                        `
                        : `
                            <div class="product-placeholder">
                                Sem imagem
                            </div>
                        `
                }

                <div class="product-info">

                    <h3>${escapeHTML(product.name)}</h3>

                    <p>${formatMoney(product.price)}</p>

                    <small>
                        ${escapeHTML(product.category || "Sem categoria")}
                    </small>

                    <span class="status ${
                        product.active ? "approved" : "rejected"
                    }">
                        ${product.active ? "Ativo" : "Inativo"}
                    </span>

                    <div class="product-actions">

                        <button
                            type="button"
                            data-edit="${escapeHTML(product.id)}">
                            Editar
                        </button>

                        <button
                            type="button"
                            data-toggle="${escapeHTML(product.id)}">
                            ${product.active ? "Desativar" : "Ativar"}
                        </button>

                        <button
                            type="button"
                            data-delete="${escapeHTML(product.id)}">
                            Eliminar
                        </button>

                    </div>

                </div>

            </article>

        `).join("");
    }


    /* =====================================
       EDITAR, ATIVAR E ELIMINAR
    ===================================== */

    if (productList) {

        productList.addEventListener("click", event => {

            const editButton = event.target.closest("[data-edit]");
            const deleteButton = event.target.closest("[data-delete]");
            const toggleButton = event.target.closest("[data-toggle]");


            // EDITAR
            if (editButton) {

                const product = products.find(
                    item => item.id === editButton.dataset.edit
                );

                if (!product) return;

                editingId = product.id;

                getField("productId").value = product.id;
                getField("productName").value = product.name;
                getField("productPrice").value = product.price;
                getField("productDescription").value =
                    product.description || "";

                getField("productCategory").value =
                    product.category || "";

                getField("productActive").checked =
                    product.active !== false;

                if (imagePreview && product.image) {

                    imagePreview.innerHTML = `
                        <img
                            src="${product.image}"
                            alt="Imagem atual do produto">
                    `;

                    imagePreview.style.display = "block";
                }

                const saveBtn = getField("saveBtn");
                const formTitle = getField("productFormTitle");

                if (saveBtn) {
                    saveBtn.textContent = "Atualizar produto";
                }

                if (formTitle) {
                    formTitle.textContent = "Editar produto";
                }

                showSection("products");

                productForm?.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });

                return;
            }


            // ELIMINAR
            if (deleteButton) {

                const id = deleteButton.dataset.delete;

                const confirmed = confirm(
                    "Tem certeza de que deseja eliminar este produto?"
                );

                if (!confirmed) return;

                products = products.filter(
                    item => item.id !== id
                );

                if (editingId === id) {
                    resetForm();
                }

                saveProducts();
                renderProducts();
                updateStats();

                showMessage("Produto eliminado com sucesso.");

                return;
            }


            // ATIVAR OU DESATIVAR
            if (toggleButton) {

                const id = toggleButton.dataset.toggle;

                products = products.map(item =>
                    item.id === id
                        ? {
                            ...item,
                            active: item.active === false
                        }
                        : item
                );

                saveProducts();
                renderProducts();
                updateStats();

                showMessage("Estado do produto atualizado.");
            }

        });

    }


    /* =====================================
       CANCELAR EDIÇÃO
    ===================================== */

    const cancelButton = getField("cancelEdit");

    if (cancelButton) {
        cancelButton.addEventListener("click", resetForm);
    }


    /* =====================================
       PESQUISAR PRODUTOS
    ===================================== */

    if (searchInput) {

        searchInput.addEventListener("input", () => {

            const query = searchInput.value
                .trim()
                .toLowerCase();

            const filtered = products.filter(product =>
                product.name.toLowerCase().includes(query) ||
                (product.category || "").toLowerCase().includes(query)
            );

            renderProducts(filtered);

        });

    }


    /* =====================================
       ESTATÍSTICAS DO DASHBOARD
    ===================================== */

    function updateStats() {

        const total = products.length;

        const active = products.filter(
            product => product.active !== false
        ).length;

        const users = readStorage(USERS_KEY, []);
        const deposits = readStorage(DEPOSITS_KEY, []);
        const withdrawals = readStorage(WITHDRAWALS_KEY, []);
        const orders = readStorage(ORDERS_KEY, []);

        const pendingDeposits = deposits.filter(
            item => item.status === "pendente"
        ).length;

        const pendingWithdrawals = withdrawals.filter(
            item => item.status === "pendente"
        ).length;

        const completedOrders = orders.filter(item =>
            ["concluído", "concluido", "completed", "pago"]
                .includes(String(item.status || "").toLowerCase())
        ).length;

        const values = {
            statProducts: total,
            statActiveProducts: active,
            statUsers: Array.isArray(users) ? users.length : 0,
            statDeposits: pendingDeposits,
            statWithdrawals: pendingWithdrawals,
            statSales: completedOrders
        };

      
     Object.entries(values).forEach(([id, value]) => {

            const element = getField(id);

            if (element) {
                element.textContent = value;
            }

        });

    }


    /* =====================================
       TERMINAR SESSÃO ADMINISTRATIVA
    ===================================== */

    const logoutButton = getField("logoutButton");

    if (logoutButton) {

        logoutButton.addEventListener("click", () => {

            const confirmed = confirm(
                "Deseja terminar a sessão administrativa?"
            );

            if (confirmed) {
                window.location.href = "../login.html";
            }

        });

    }


    /* =====================================
       INICIALIZAÇÃO
    ===================================== */

    renderProducts();
    updateStats();

    console.log(
        "ALBB REEVENDAS: painel administrativo carregado."
    );

});
