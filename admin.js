
/* =========================================
   ALBB REEVENDAS
   PAINEL ADMINISTRATIVO
   VERSÃO 8 — RECONSTRUÇÃO CORRIGIDA
========================================= */

document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    /* =====================================
       1. CONFIGURAÇÕES
    ===================================== */

    const STORAGE_KEYS = {
        products: "albb_admin_products_v3",
        oldProducts: "albb_admin_products",
        users: "albb_users",
        orders: "albb_user_orders",
        deposits: "albb_user_deposits",
        withdrawals: "albb_user_withdrawals"
    };

    const $ = id => document.getElementById(id);

    const productForm = $("productForm");
    const productName = $("productName");
    const productPrice = $("productPrice");
    const productDescription = $("productDescription");
    const productCategory = $("productCategory");
    const productImage = $("productImage");
    const productActive = $("productActive");

    // IDs corrigidos de acordo com admin.html
    const productSearch = $("searchProducts");
    const cancelEditButton = $("cancelEdit");
    const logoutButton = $("logoutButton");

    let editingProductId = null;
    let selectedImage = "";

    /* =====================================
       2. ARMAZENAMENTO
    ===================================== */

    function readStorage(key, fallback = []) {
        try {
            const value = localStorage.getItem(key);

            if (!value) return fallback;

            const parsed = JSON.parse(value);

            return parsed ?? fallback;

        } catch (error) {
            console.error("Erro ao ler armazenamento:", error);
            return fallback;
        }
    }

    function saveStorage(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
            return true;

        } catch (error) {
            console.error("Erro ao guardar armazenamento:", error);

            showMessage(
                "Não foi possível guardar. Verifica o espaço disponível.",
                "error"
            );

            return false;
        }
    }

    function loadProducts() {
        let products = readStorage(
            STORAGE_KEYS.products,
            null
        );

        if (!Array.isArray(products)) {
            products = readStorage(
                STORAGE_KEYS.oldProducts,
                []
            );

            if (!Array.isArray(products)) {
                products = [];
            }

            saveStorage(STORAGE_KEYS.products, products);
        }

        return products;
    }

    function getProducts() {
        return loadProducts().map((product, index) => ({
            ...product,

            id: product.id ||
                `product_${Date.now()}_${index}`,

            name: product.name ||
                product.nome ||
                "Produto sem nome",

            price: Number(
                product.price ??
                product.preco ??
                0
            ),

            description: product.description ||
                product.descricao ||
                "",

            category: product.category ||
                product.categoria ||
                "Geral",

            image: product.image ||
                product.imagem ||
                "",

            active: product.active !== false &&
                    product.active !== "false"
        }));
    }

    function saveProducts(products) {
        return saveStorage(
            STORAGE_KEYS.products,
            products
        );
    }

    /* =====================================
       3. FUNÇÕES AUXILIARES
    ===================================== */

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

    function formatMoney(value) {
        return Number(value || 0).toLocaleString(
            "pt-AO",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        ) + " Kz";
    }

    function generateId() {
        return "prod_" +
            Date.now() + "_" +
            Math.random().toString(36).substring(2, 9);
    }

    function formatDate(value) {
        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return date.toLocaleDateString("pt-AO");
    }

    function showMessage(message, type = "success") {
        let container = $("adminMessage");

        if (!container) {
            container = document.createElement("div");
            container.id = "adminMessage";

            Object.assign(container.style, {
                position: "fixed",
                top: "15px",
                right: "15px",
                zIndex: "99999",
                maxWidth: "320px"
            });

            document.body.appendChild(container);
        }

        container.textContent = message;

        Object.assign(container.style, {
            padding: "13px 18px",
            borderRadius: "9px",
            color: "#fff",
            fontSize: "14px",
            boxShadow: "0 5px 20px rgba(0,0,0,.2)",
            background:
                type === "error"
                    ? "#dc3545"
                    : type === "warning"
                        ? "#e69500"
                        : "#198754",
            display: "block"
        });

        clearTimeout(showMessage.timer);

        showMessage.timer = setTimeout(() => {
            container.style.display = "none";
        }, 3500);
    }

    /* =====================================
       4. NAVEGAÇÃO DO PAINEL
    ===================================== */

    function initializeNavigation() {
        const buttons = document.querySelectorAll(
            "[data-section]"
        );

        const sections = document.querySelectorAll(
            ".admin-section"
        );

        const pageTitle = $("pageTitle");
        const sidebar = $("sidebar");
        const sidebarOverlay = $("sidebarOverlay");

        const titles = {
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

        function closeSidebar() {
            if (sidebar) {
                sidebar.classList.remove("open");
            }

            if (sidebarOverlay) {
                sidebarOverlay.classList.remove("show");
            }
        }

        function activateSection(target) {
            const targetSection = $(target);

            if (!targetSection ||
                !targetSection.classList.contains("admin-section")) {
                return;
            }

            buttons.forEach(button => {
                button.classList.toggle(
                    "active",
                    button.dataset.section === target
                );
            });

            sections.forEach(section => {
                section.classList.toggle(
                    "active",
                    section === targetSection
                );
            });

            if (pageTitle) {
                pageTitle.textContent =
                    titles[target] || "Painel administrativo";
            }

            closeSidebar();

            if (target === "dashboard") {
                updateDashboard();
            }

            if (target === "products") {
                renderProducts();
            }
        }

        buttons.forEach(button => {
            button.addEventListener("click", function () {
                activateSection(this.dataset.section);
            });
        });

        const menuToggle = $("menuToggle");

        if (menuToggle) {
            menuToggle.addEventListener("click", function () {
                if (!sidebar) return;

                sidebar.classList.toggle("open");

                if (sidebarOverlay) {
                    sidebarOverlay.classList.toggle(
                        "show",
                        sidebar.classList.contains("open")
                    );
                }
            });
        }

        if (sidebarOverlay) {
            sidebarOverlay.addEventListener(
                "click",
                closeSidebar
            );
        }

        const initialSection = document.querySelector(
            ".admin-section.active"
        );

        if (initialSection) {
            activateSection(initialSection.id);
        } else {
            activateSection("dashboard");
        }
    }

    /* =====================================
       5. FORMULÁRIO DE PRODUTOS
    ===================================== */

    function resetProductForm() {
        if (productForm) {
            productForm.reset();
        }

        editingProductId = null;
        selectedImage = "";

        const submitButton = productForm
            ? productForm.querySelector('[type="submit"]')
            : null;

        if (submitButton) {
            submitButton.textContent = "Adicionar produto";
        }

        if (cancelEditButton) {
            cancelEditButton.style.display = "none";
        }

        const preview = $("imagePreview");

        if (preview) {
            preview.innerHTML = "";
        }
    }

    function previewProductImage(source) {
        const preview = $("imagePreview");

        if (!preview) return;

        preview.innerHTML = "";

        if (!source) return;

        const image = document.createElement("img");

        image.src = source;
        image.alt = "Pré-visualização do produto";

        Object.assign(image.style, {
            width: "100%",
            maxWidth: "180px",
            height: "140px",
            objectFit: "cover",
            borderRadius: "10px"
        });

        preview.appendChild(image);
    }

    if (productImage) {
        productImage.addEventListener("change", function () {
            const file = this.files && this.files[0];

            if (!file) {
                selectedImage = "";
                previewProductImage("");
                return;
            }

            if (!file.type.startsWith("image/")) {
                showMessage(
                    "Selecciona uma imagem válida.",
                    "error"
                );

                this.value = "";
                return;
            }

            if (file.size > 3 * 1024 * 1024) {
                showMessage(
                    "A imagem não pode ultrapassar 3 MB.",
                    "error"
                );

                this.value = "";
                return;
            }

            const reader = new FileReader();

            reader.onload = function (event) {
                selectedImage = event.target.result;
                previewProductImage(selectedImage);
            };

            reader.onerror = function () {
                showMessage(
                    "Erro ao carregar imagem.",
                    "error"
                );
            };

            reader.readAsDataURL(file);
        });
    }

    /* =====================================
       6. GUARDAR PRODUTOS
    ===================================== */

    function saveProduct(event) {
        event.preventDefault();

        if (!productName || !productPrice) {
            showMessage(
                "Campos do produto não encontrados.",
                "error"
            );

            return;
        }

        const name = productName.value.trim();
        const price = Number(productPrice.value);

        if (!name) {
            showMessage(
                "Introduz o nome do produto.",
                "error"
            );

            return;
        }

        if (!Number.isFinite(price) || price <= 0) {
            showMessage(
                "Introduz um preço válido.",
                "error"
            );

            return;
        }

        const products = getProducts();

        const existing = editingProductId
            ? products.find(
                item => item.id === editingProductId
            )
            : null;

        const product = {
            id: editingProductId || generateId(),

            name: name,

            price: price,

            description: productDescription
                ? productDescription.value.trim()
                : "",

            category: productCategory
                ? productCategory.value
                : "Geral",

            image: selectedImage ||
                (existing ? existing.image : ""),

            active: productActive
                ? productActive.checked
                : true,

            createdAt: existing
                ? existing.createdAt
                : new Date().toISOString(),

            updatedAt: new Date().toISOString()
        };

        const updated = editingProductId
            ? products.map(item =>
                item.id === editingProductId
                    ? product
                    : item
            )
            : [product, ...products];

        if (!saveProducts(updated)) return;

        showMessage(
            editingProductId
                ? "Produto actualizado com sucesso!"
                : "Produto adicionado com sucesso!"
        );

        resetProductForm();
        renderProducts();
        updateDashboard();
    }

    if (productForm) {
        productForm.addEventListener(
            "submit",
            saveProduct
        );
    }

    if (cancelEditButton) {
        cancelEditButton.addEventListener(
            "click",
            resetProductForm
        );
    }
    
    /* =====================================
       7. EDITAR PRODUTOS
    ===================================== */

    function editProduct(id) {
        const product = getProducts().find(
            item => item.id === id
        );

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        editingProductId = id;

        if (productName) productName.value = product.name;
        if (productPrice) productPrice.value = product.price;

        if (productDescription) {
            productDescription.value = product.description;
        }

        if (productCategory) {
            productCategory.value = product.category;
        }

        if (productActive) {
            productActive.checked = product.active;
        }

        selectedImage = product.image || "";
        previewProductImage(selectedImage);

        const submitButton = productForm
            ? productForm.querySelector('[type="submit"]')
            : null;

        if (submitButton) {
            submitButton.textContent = "Guardar alterações";
        }

        if (cancelEditButton) {
            cancelEditButton.style.display = "inline-block";
        }

        if (productForm) {
            productForm.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

        showMessage("A editar produto.", "warning");
    }

    /* =====================================
       8. ELIMINAR PRODUTOS
    ===================================== */

    function deleteProduct(id) {
        const confirmed = confirm(
            "Tens a certeza de que pretendes eliminar este produto?"
        );

        if (!confirmed) return;

        const updated = getProducts().filter(
            item => item.id !== id
        );

        if (!saveProducts(updated)) return;

        showMessage("Produto eliminado com sucesso!");

        renderProducts();
        updateDashboard();
    }

    /* =====================================
       9. ACTIVAR / DESACTIVAR PRODUTOS
    ===================================== */

    function toggleProduct(id) {
        const updated = getProducts().map(item => {
            if (item.id !== id) return item;

            return {
                ...item,
                active: !item.active,
                updatedAt: new Date().toISOString()
            };
        });

        if (!saveProducts(updated)) return;

        showMessage("Estado do produto actualizado.");

        renderProducts();
        updateDashboard();
    }

    /* =====================================
       10. LISTAGEM DE PRODUTOS
    ===================================== */

    function renderProducts() {
        const container = $("adminProducts");

        if (!container) {
            console.warn(
                "O elemento adminProducts não foi encontrado."
            );
            return;
        }

        const products = getProducts();

        const searchTerm = productSearch
            ? productSearch.value.trim().toLowerCase()
            : "";

        const filtered = products.filter(product => {
            const name = String(product.name || "").toLowerCase();
            const category = String(product.category || "").toLowerCase();
            const description = String(product.description || "").toLowerCase();

            return (
                name.includes(searchTerm) ||
                category.includes(searchTerm) ||
                description.includes(searchTerm)
            );
        });

        if (!filtered.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>Nenhum produto encontrado.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = filtered.map(product => `
            <article class="admin-product-card">

                <div class="admin-product-image">
                    ${
                        product.image
                            ? `
                                <img
                                    src="${escapeHTML(product.image)}"
                                    alt="${escapeHTML(product.name)}"
                                >
                            `
                            : `
                                <div class="no-product-image">
                                    Sem imagem
                                </div>
                            `
                    }
                </div>

                <div class="admin-product-info">

                    <h3>${escapeHTML(product.name)}</h3>

                    <p class="admin-product-price">
                        ${formatMoney(product.price)}
                    </p>

                    <p>
                        Categoria:
                        ${escapeHTML(product.category)}
                    </p>

                    <p>
                        ${escapeHTML(product.description)}
                    </p>

                    <span class="status-badge ${
                        product.active ? "active" : "inactive"
                    }">
                        ${product.active ? "Activo" : "Inactivo"}
                    </span>

                    <div class="admin-product-actions">

                        <button
                            type="button"
                            class="edit-product-btn"
                            data-id="${escapeHTML(product.id)}"
                        >
                            Editar
                        </button>

                        <button
                            type="button"
                            class="toggle-product-btn"
                            data-id="${escapeHTML(product.id)}"
                        >
                            ${product.active ? "Desactivar" : "Activar"}
                        </button>

                        <button
                            type="button"
                            class="delete-product-btn"
                            data-id="${escapeHTML(product.id)}"
                        >
                            Eliminar
                        </button>

                    </div>

                </div>

            </article>
        `).join("");
    }

    /* =====================================
       11. PESQUISA DE PRODUTOS
    ===================================== */

    if (productSearch) {
        productSearch.addEventListener(
            "input",
            renderProducts
        );
    }

    /* =====================================
       12. ACÇÕES DOS PRODUTOS
    ===================================== */

    document.addEventListener("click", function (event) {
        const editButton = event.target.closest(
            ".edit-product-btn"
        );

        const deleteButton = event.target.closest(
            ".delete-product-btn"
        );

        const toggleButton = event.target.closest(
            ".toggle-product-btn"
        );

        if (editButton) {
            editProduct(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteProduct(deleteButton.dataset.id);
        }

        if (toggleButton) {
            toggleProduct(toggleButton.dataset.id);
        }
    });

    /* =====================================
       13. DADOS DA PLATAFORMA
    ===================================== */

    function getUsers() {
        const users = readStorage(
            STORAGE_KEYS.users,
            []
        );

        return Array.isArray(users) ? users : [];
    }

    function getOrders() {
        const orders = readStorage(
            STORAGE_KEYS.orders,
            []
        );

        return Array.isArray(orders) ? orders : [];
    }

    function getDeposits() {
        const deposits = readStorage(
            STORAGE_KEYS.deposits,
            []
        );

        return Array.isArray(deposits) ? deposits : [];
    }

    function getWithdrawals() {
        const withdrawals = readStorage(
            STORAGE_KEYS.withdrawals,
            []
        );

        return Array.isArray(withdrawals) ? withdrawals : [];
    }

    /* =====================================
       14. ESTATÍSTICAS DO DASHBOARD
    ===================================== */

    function updateDashboard() {
        const products = getProducts();
        const users = getUsers();
        const orders = getOrders();
        const deposits = getDeposits();
        const withdrawals = getWithdrawals();

        const activeProducts = products.filter(
            item => item.active === true
        );

        const pendingDeposits = deposits.filter(
            item => String(item.status || "").toLowerCase() === "pending"
        );

        const pendingWithdrawals = withdrawals.filter(
            item => String(item.status || "").toLowerCase() === "pending"
        );

        const totalSales = orders.reduce((total, order) => {
            const status = String(
                order.status || ""
            ).toLowerCase();

            if (
                status === "completed" ||
                status === "concluido" ||
                status === "concluído" ||
                status === "paid" ||
                status === "pago"
            ) {
                return total + Number(
                    order.total ||
                    order.amount ||
                    order.price ||
                    0
                );
            }

            return total;
        }, 0);

        const totalDeposits = deposits.reduce((total, item) => {
            const status = String(
                item.status || ""
            ).toLowerCase();

            if (
                status === "approved" ||
                status === "completed" ||
                status === "concluido" ||
                status === "concluído"
            ) {
                return total + Number(
                    item.amount || item.value || 0
                );
            }

            return total;
        }, 0);

        const totalWithdrawals = withdrawals.reduce((total, item) => {
            const status = String(
                item.status || ""
            ).toLowerCase();

            if (
                status === "approved" ||
                status === "completed" ||
                status === "concluido" ||
                status === "concluído"
            ) {
                return total + Number(
                    item.amount || item.value || 0
                );
            }

            return total;
        }, 0);

        const statistics = {
            statProducts: products.length,
            statActiveProducts: activeProducts.length,
            statUsers: users.length,
            statDeposits: pendingDeposits.length,
            statWithdrawals: pendingWithdrawals.length,
            statSales: formatMoney(totalSales),
            statTotalDeposits: formatMoney(totalDeposits),
            statTotalWithdrawals: formatMoney(totalWithdrawals)
        };

        Object.entries(statistics).forEach(([id, value]) => {
            const element = $(id);

            if (element) {
                element.textContent = value;
            }
        });

        // Cartões alternativos, caso existam no HTML.
        const alternativeStatistics = {
            totalProducts: products.length,
            totalUsers: users.length,
            totalOrders: orders.length,
            totalDeposits: formatMoney(totalDeposits),
            totalWithdrawals: formatMoney(totalWithdrawals)
        };

        Object.entries(alternativeStatistics).forEach(([id, value]) => {
            const element = $(id);

            if (element) {
                element.textContent = value;
            }
        });
    }
    
    /* =====================================
       15. RESUMO DE UTILIZADORES
    ===================================== */

    function renderUsersSummary() {
        const container = $("adminUsers");

        if (!container) return;

        const users = getUsers();

        if (!users.length) {
            container.innerHTML = `
                <p>Nenhum utilizador encontrado.</p>
            `;
            return;
        }

        container.innerHTML = `
            <p>Total de utilizadores: <strong>${users.length}</strong></p>
        `;
    }

    /* =====================================
       16. RESUMO DE COMPRAS E VENDAS
    ===================================== */

    function renderOrdersSummary() {
        const container = $("adminOrders");

        if (!container) return;

        const orders = getOrders();

        if (!orders.length) {
            container.innerHTML = `
                <p>Nenhuma compra registada.</p>
            `;
            return;
        }

        container.innerHTML = `
            <p>Total de operações registadas: <strong>${orders.length}</strong></p>
        `;
    }

    /* =====================================
       17. RESUMO DE DEPÓSITOS
    ===================================== */

    function renderDepositsSummary() {
        const container = $("adminDeposits");

        if (!container) return;

        const deposits = getDeposits();

        if (!deposits.length) {
            container.innerHTML = `
                <p>Nenhum depósito registado.</p>
            `;
            return;
        }

        const pending = deposits.filter(item =>
            String(item.status || "").toLowerCase() === "pending"
        );

        container.innerHTML = `
            <p>Total de depósitos: <strong>${deposits.length}</strong></p>
            <p>Pendentes de verificação: <strong>${pending.length}</strong></p>
        `;
    }

    /* =====================================
       18. RESUMO DE LEVANTAMENTOS
    ===================================== */

    function renderWithdrawalsSummary() {
        const container = $("adminWithdrawals");

        if (!container) return;

        const withdrawals = getWithdrawals();

        if (!withdrawals.length) {
            container.innerHTML = `
                <p>Nenhum levantamento registado.</p>
            `;
            return;
        }

        const pending = withdrawals.filter(item =>
            String(item.status || "").toLowerCase() === "pending"
        );

        container.innerHTML = `
            <p>Total de levantamentos: <strong>${withdrawals.length}</strong></p>
            <p>Pendentes de análise: <strong>${pending.length}</strong></p>
        `;
    }

    /* =====================================
       19. ACTUALIZAR SECÇÕES
    ===================================== */

    function refreshAllSections() {
        updateDashboard();
        renderProducts();
        renderUsersSummary();
        renderOrdersSummary();
        renderDepositsSummary();
        renderWithdrawalsSummary();
    }

    /* =====================================
       20. BOTÃO DE ACTUALIZAÇÃO
    ===================================== */

    const refreshButton = $("refreshDashboard");

    if (refreshButton) {
        refreshButton.addEventListener("click", function () {
            refreshAllSections();
            showMessage("Painel actualizado.");
        });
    }

    /* =====================================
       21. INICIALIZAÇÃO DO PAINEL
    ===================================== */

    initializeNavigation();

    refreshAllSections();

    console.log(
        "ALBB REEVENDAS: painel administrativo versão 8 carregado."
    );

});
: "",
            category: productCategory
                ? productCategory.value
                : "Geral",
            image: selectedImage || (existing ? existing.image : ""),
            active: productActive
                ? productActive.checked
                : true,
            createdAt: existing
                ? existing.createdAt
                : new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        const updated = editingProductId
            ? products.map(item =>
                item.id === editingProductId ? product : item
            )
            : [product, ...products];

        if (!saveProducts(updated)) return;

        showMessage(
            editingProductId
                ? "Produto actualizado com sucesso!"
                : "Produto adicionado com sucesso!"
        );

        resetProductForm();
        renderProducts();
        updateDashboard();
    }

    if (productForm) {
        productForm.addEventListener("submit", saveProduct);
    }

    const cancelEditButton = $("cancelProductEdit");

    if (cancelEditButton) {
        cancelEditButton.addEventListener("click", resetProductForm);
    }

    /* =====================================
       7. EDITAR PRODUTOS
    ===================================== */

    function editProduct(id) {
        const product = getProducts().find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        editingProductId = id;

        if (productName) productName.value = product.name;
        if (productPrice) productPrice.value = product.price;

        if (productDescription) {
            productDescription.value = product.description;
        }

        if (productCategory) {
            productCategory.value = product.category;
        }

        if (productActive) {
            productActive.checked = product.active;
        }

        selectedImage = product.image || "";
        previewProductImage(selectedImage);

        const submitButton = productForm
            ? productForm.querySelector('[type="submit"]')
            : null;

        if (submitButton) {
            submitButton.textContent = "Guardar alterações";
        }

        if (cancelEditButton) {
            cancelEditButton.style.display = "inline-block";
        }

        productForm?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        showMessage("A editar produto.", "warning");
    }

    /* =====================================
       8. ELIMINAR PRODUTOS
    ===================================== */

    function deleteProduct(id) {
        if (!confirm("Tens a certeza de que pretendes eliminar este produto?")) {
            return;
        }

        const updated = getProducts().filter(item => item.id !== id);

        if (!saveProducts(updated)) return;

        showMessage("Produto eliminado com sucesso!");

        renderProducts();
        updateDashboard();
    }

    /* =====================================
       9. ACTIVAR / DESACTIVAR
    ===================================== */

    function toggleProduct(id) {
        const updated = getProducts().map(item => {
            if (item.id !== id) return item;

            return {
                ...item,
                active: !item.active,
                updatedAt: new Date().toISOString()
            };
        });

        if (!saveProducts(updated)) return;

        showMessage("Estado do produto actualizado.");

        renderProducts();
        updateDashboard();
    }

    /* =====================================
       10. LISTAGEM DE PRODUTOS
    ===================================== */

    function renderProducts() {
        const products = getProducts();

        const containers = [
            $("productsList"),
            $("productsTableBody"),
            $("productList"),
            $("adminProductsList"),
            $("productsContainer")
        ].filter(Boolean);

        if (!containers.length) return;

        const searchTerm = productSearch
            ? productSearch.value.trim().toLowerCase()
            : "";

        const filtered = products.filter(product => (
            product.name.toLowerCase().includes(searchTerm) ||
            product.category.toLowerCase().includes(searchTerm) ||
            product.description.toLowerCase().includes(searchTerm)
        ));

        const html = filtered.length
            ? filtered.map(product => `
                <tr>
                    <td>
                        ${
                            product.image
                                ? `<img src="${escapeHTML(product.image)}"
                                    alt="${escapeHTML(product.name)}"
                                    style="width:48px;height:48px;
                                    object-fit:cover;border-radius:7px;">`
                                : "—"
                        }
                    </td>

                    <td>${escapeHTML(product.name)}</td>

                    <td>${formatMoney(product.price)}</td>

                    <td>${escapeHTML(product.category)}</td>

                    <td>
                        <span class="status-badge ${
                            product.active ? "active" : "inactive"
                        }">
                            ${product.active ? "Activo" : "Inactivo"}
                        </span>
                    </td>

                    <td>
                        <button type="button"
                            class="edit-product-btn"
                            data-id="${escapeHTML(product.id)}">
                            Editar
                        </button>

                        <button type="button"
                            class="toggle-product-btn"
                            data-id="${escapeHTML(product.id)}">
                            ${product.active ? "Desactivar" : "Activar"}
                        </button>

                        <button type="button"
                            class="delete-product-btn"
                            data-id="${escapeHTML(product.id)}">
                            Eliminar
                        </button>
                    </td>
                </tr>
            `).join("")
            : `<tr><td colspan="6">Nenhum produto encontrado.</td></tr>`;

        containers.forEach(container => {
            container.innerHTML = html;
        });
    }

    /* =====================================
       11. PESQUISA DE PRODUTOS
    ===================================== */

    if (productSearch) {
        productSearch.addEventListener("input", renderProducts);
    }

    /* =====================================
       12. ACÇÕES DOS PRODUTOS
    ===================================== */

    document.addEventListener("click", function (event) {
        const editButton = event.target.closest(".edit-product-btn");
        const deleteButton = event.target.closest(".delete-product-btn");
        const toggleButton = event.target.closest(".toggle-product-btn");

        if (editButton) {
            editProduct(editButton.dataset.id);
        }

        if (deleteButton) {
            deleteProduct(deleteButton.dataset.id);
        }

        if (toggleButton) {
            toggleProduct(toggleButton.dataset.id);
        }
    });


    /* =====================================
       13. DADOS DOS UTILIZADORES
    ===================================== */

    function getUsers() {
        const users = readStorage(STORAGE_KEYS.users, []);
        return Array.isArray(users) ? users : [];
    }

    function getOrders() {
        const orders = readStorage(STORAGE_KEYS.orders, []);
        return Array.isArray(orders) ? orders : [];
    }

    function getDeposits() {
        const deposits = readStorage(STORAGE_KEYS.deposits, []);
        return Array.isArray(deposits) ? deposits : [];
    }

    function getWithdrawals() {
        const withdrawals = readStorage(STORAGE_KEYS.withdrawals, []);
        return Array.isArray(withdrawals) ? withdrawals : [];
    }

    /* =====================================
       14. ESTATÍSTICAS DO PAINEL
    ===================================== */

    function updateDashboard() {
        const products = getProducts();
        const users = getUsers();
        const orders = getOrders();
        const deposits = getDeposits();
        const withdrawals = getWithdrawals();

        const activeProducts = products.filter(
            item => item.active === true
        );

        const pendingDeposits = deposits.filter(
            item => item.status === "pending"
        );

        const pendingWithdrawals = withdrawals.filter(
            item => item.status === "pending"
        );

        const totalSales = orders.reduce((total, order) => {
            const status = String(order.status || "").toLowerCase();

            if (
                status === "completed" ||
                status === "concluido" ||
                status === "concluído" ||
                status === "paid" ||
                status === "pago"
            ) {
                return total + Number(
                    order.total || order.amount || order.price || 0
                );
            }

            return total;
        }, 0);

        const totalDeposits = deposits.reduce((total, item) => {
            const status = String(item.status || "").toLowerCase();

            if (
                status === "approved" ||
                status === "completed" ||
                status === "approved" ||
                status === "concluido" ||
                status === "concluído"
            ) {
                return total + Number(item.amount || item.value || 0);
            }

            return total;
        }, 0);

        const totalWithdrawals = withdrawals.reduce((total, item) => {
            const status = String(item.status || "").toLowerCase();

            if (
                status === "approved" ||
                status === "completed" ||
                status === "concluido" ||
                status === "concluído"
            ) {
                return total + Number(item.amount || item.value || 0);
            }

            return total;
        }, 0);

        const statistics = {
            statProducts: products.length,
            statActiveProducts: activeProducts.length,
            statUsers: users.length,
            statDeposits: pendingDeposits.length,
            statWithdrawals: pendingWithdrawals.length,
            statSales: formatMoney(totalSales),
            statTotalDeposits: formatMoney(totalDeposits),
            statTotalWithdrawals: formatMoney(totalWithdrawals)
        };

        Object.entries(statistics).forEach(([id, value]) => {
            const element = $(id);

            if (element) {
                element.textContent = value;
            }
        });

        /* Actualizar cartões alternativos */

        const totalProductsElement = $("totalProducts");
        const totalUsersElement = $("totalUsers");
        const totalOrdersElement = $("totalOrders");

        if (totalProductsElement) {
            totalProductsElement.textContent = products.length;
        }

        if (totalUsersElement) {
            totalUsersElement.textContent = users.length;
        }

        if (totalOrdersElement) {
            totalOrdersElement.textContent = orders.length;
        }

        const pendingDepositsElement = $("pendingDeposits");
        const pendingWithdrawalsElement = $("pendingWithdrawals");

        if (pendingDepositsElement) {
            pendingDepositsElement.textContent = pendingDeposits.length;
        }

        if (pendingWithdrawalsElement) {
            pendingWithdrawalsElement.textContent =
                pendingWithdrawals.length;
        }
    }

    /* =====================================
       15. TABELA DE DEPÓSITOS
    ===================================== */

    function renderDeposits() {
        const container = $("depositsTableBody");

        if (!container) return;

        const deposits = getDeposits();

        if (!deposits.length) {
            container.innerHTML = `
                <tr>
                    <td colspan="6">
                        Nenhum depósito encontrado.
                    </td>
                </tr>
            `;
            return;
        }

        container.innerHTML = deposits.map(item => `
            <tr>
                <td>${escapeHTML(item.id || "—")}</td>
                <td>${escapeHTML(item.userName || item.name || "—")}</td>
                <td>${formatMoney(item.amount || item.value || 0)}</td>
                <td>${escapeHTML(item.method || item.paymentMethod || "—")}</td>
                <td>${escapeHTML(item.status || "Pendente")}</td>
                <td>${formatDate(item.createdAt || item.date)}</td>
            </tr>
        `).join("");
    }

    /* =====================================
       16. TABELA DE LEVANTAMENTOS
    ===================================== */

    function renderWithdrawals() {
        const container = $("withdrawalsTableBody");

        if (!container) return;

        const withdrawals = getWithdrawals();

        if (!withdrawals.length) {
            container.innerHTML = `
                <tr>
                    <td colspan="6">
                        Nenhum levantamento encontrado.
                    </td>
                </tr>
            `;
            return;
        }

        container.innerHTML = withdrawals.map(item => `
            <tr>
                <td>${escapeHTML(item.id || "—")}</td>
                <td>${escapeHTML(item.userName || item.name || "—")}</td>
                <td>${formatMoney(item.amount || item.value || 0)}</td>
                <td>${escapeHTML(item.method || "—")}</td>
                <td>${escapeHTML(item.status || "Pendente")}</td>
                <td>${formatDate(item.createdAt || item.date)}</td>
            </tr>
        `).join("");
    }

    /* =====================================
       17. TABELA DE UTILIZADORES
    ===================================== */

    function renderUsers() {
        const container = $("usersTableBody");

        if (!container) return;

        const users = getUsers();

        if (!users.length) {
            container.innerHTML = `
                <tr>
                    <td colspan="5">
                        Nenhum utilizador encontrado.
                    </td>
                </tr>
            `;
            return;
        }

        container.innerHTML = users.map(user => `
            <tr>
                <td>${escapeHTML(user.id || user.user_id || "—")}</td>
                <td>${escapeHTML(user.name || user.nome || "—")}</td>
                <td>${escapeHTML(user.email || "—")}</td>
                <td>${escapeHTML(user.phone || user.telefone || "—")}</td>
                <td>${formatDate(user.createdAt || user.created_at)}</td>
            </tr>
        `).join("");
    }

    /* =====================================
       18. TABELA DE PEDIDOS
    ===================================== */

    function renderOrders() {
        const container = $("ordersTableBody");

        if (!container) return;

        const orders = getOrders();

        if (!orders.length) {
            container.innerHTML = `
                <tr>
                    <td colspan="6">
                        Nenhum pedido encontrado.
                    </td>
                </tr>
            `;
            return;
        }

        container.innerHTML = orders.map(order => `
            <tr>
                <td>${escapeHTML(order.id || "—")}</td>
                <td>${escapeHTML(order.userName || order.name || "—")}</td>
                <td>${formatMoney(order.total || order.amount || 0)}</td>
                <td>${escapeHTML(order.status || "Pendente")}</td>
                <td>${formatDate(order.createdAt || order.date)}</td>
            </tr>
        `).join("");
    }

    /* =====================================
       19. NAVEGAÇÃO E ACTUALIZAÇÃO
    ===================================== */

    function refreshAllSections() {
        renderProducts();
        renderUsers();
        renderOrders();
        renderDeposits();
        renderWithdrawals();
        updateDashboard();
    }

    /* =====================================
       20. BOTÃO DE ACTUALIZAÇÃO
    ===================================== */

    const refreshButton = $("refreshDashboard");

    if (refreshButton) {
        refreshButton.addEventListener("click", function () {
            refreshAllSections();
            showMessage("Painel actualizado.");
        });
    }

    /* =====================================
       21. ENCERRAR SESSÃO
    ===================================== */

    if (logoutButton) {
        logoutButton.addEventListener("click", async function () {
            const confirmed = confirm(
                "Pretendes realmente terminar a sessão administrativa?"
            );

            if (!confirmed) return;

            try {
                const client = window.albbSupabase;

                if (!client) {
                    showMessage(
                        "Não foi possível ligar ao sistema de autenticação.",
                        "error"
                    );
                    return;
                }

                const { error } = await client.auth.signOut();

                if (error) {
                    throw error;
                }

                window.location.replace("./admin-login.html");

            } catch (error) {
                console.error("Erro ao terminar sessão:", error);

                showMessage(
                    "Não foi possível terminar a sessão.",
                    "error"
                );
            }
        });
    }

    /* =====================================
       22. INICIALIZAÇÃO DO PAINEL
    ===================================== */

    initializeNavigation();

    refreshAllSections();

    console.log(
        "ALBB REEVENDAS — Painel administrativo V7 carregado."
    );

});
