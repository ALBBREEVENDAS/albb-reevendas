
/* =========================================
   ALBB REEVENDAS
   PAINEL ADMINISTRATIVO
   VERSÃO 9 — SUPABASE INTEGRADO
========================================= */

document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    /* =====================================
       1. CONFIGURAÇÕES
    ===================================== */

    const $ = id => document.getElementById(id);

    const productForm = $("productForm");
    const productName = $("productName");
    const productPrice = $("productPrice");
    const productDescription = $("productDescription");
    const productCategory = $("productCategory");
    const productImage = $("productImage");
    const productActive = $("productActive");

    const productSearch = $("searchProducts");
    const cancelEditButton = $("cancelEdit");
    const logoutButton = $("logoutButton");

    let editingProductId = null;
    let selectedImageFile = null;
    let currentImageUrl = "";
    let productsCache = [];

    /* =====================================
       2. CLIENTE SUPABASE
    ===================================== */

    async function getAdminClient() {
        const client = await window.albbAdminReady;

        if (!client) {
            throw new Error(
                "Acesso administrativo não autorizado."
            );
        }

        return client;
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
        ) + " AOA";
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

    function setElementText(id, value) {
        const element = $(id);

        if (element) {
            element.textContent = value;
        }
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

            if (
                !targetSection ||
                !targetSection.classList.contains("admin-section")
            ) {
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
                loadProducts();
            }

            if (target === "users") {
                renderUsersSummary();
            }

            if (target === "orders") {
                renderOrdersSummary();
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
       5. CARREGAR PRODUTOS DO SUPABASE
    ===================================== */

    async function loadProducts() {
        const container = $("adminProducts");

        if (container) {
            container.innerHTML = `
                <div class="empty-state">
                    <p>A carregar produtos...</p>
                </div>
            `;
        }

        try {
            const client = await getAdminClient();

            const { data, error } = await client
                .from("products")
                .select("*")
                .order("created_at", { ascending: false });

            if (error) throw error;

            productsCache = (data || []).map(product => ({
                ...product,
                image: product.image_url || "",
                active: product.active === true
            }));

            renderProducts();

            return productsCache;

        } catch (error) {
            console.error(
                "Erro ao carregar produtos:",
                error
            );

            if (container) {
                container.innerHTML = `
                    <div class="empty-state">
                        <p>Não foi possível carregar os produtos.</p>
                    </div>
                `;
            }

            showMessage(
                "Erro ao carregar produtos do Supabase.",
                "error"
            );

            return [];
        }
    }

    function getProducts() {
        return productsCache;
    }

    /* =====================================
       6. PRÉ-VISUALIZAÇÃO DE IMAGEM
    ===================================== */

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
                selectedImageFile = null;
                previewProductImage(currentImageUrl);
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

            selectedImageFile = file;

            const reader = new FileReader();

            reader.onload = function (event) {
                previewProductImage(event.target.result);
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
       7. ENVIAR IMAGEM PARA O STORAGE
    ===================================== */

    async function uploadProductImage(client, file) {
        if (!file) return currentImageUrl;

        const extension = file.name
            .split(".")
            .pop()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

        const fileName =
            crypto.randomUUID() +
            "." +
            (extension || "jpg");

        const filePath = fileName;

        const { error } = await client
            .storage
            .from("products")
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) throw error;

        const { data } = client
            .storage
            .from("products")
            .getPublicUrl(filePath);

        return data.publicUrl;
    }

    /* =====================================
       8. LIMPAR FORMULÁRIO
    ===================================== */

    function resetProductForm() {
        if (productForm) {
            productForm.reset();
        }

        editingProductId = null;
        selectedImageFile = null;
        currentImageUrl = "";

        const submitButton = productForm
            ? productForm.querySelector('[type="submit"]')
            : null;

        if (submitButton) {
            submitButton.textContent = "Adicionar produto";
            submitButton.disabled = false;
        }

        if (cancelEditButton) {
            cancelEditButton.style.display = "none";
        }

        previewProductImage("");
    }

    /* =====================================
       9. GUARDAR PRODUTO NO SUPABASE
    ===================================== */

    async function saveProduct(event) {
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

        const submitButton = productForm
            ? productForm.querySelector('[type="submit"]')
            : null;

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "A guardar...";
        }

        try {
            const client = await getAdminClient();

            const imageUrl = await uploadProductImage(
                client,
                selectedImageFile
            );

            const productData = {
                name,
                price,
                description: productDescription
                    ? productDescription.value.trim()
                    : "",
                category: productCategory
                    ? productCategory.value
                    : "Geral",
                image_url: imageUrl || null,
                active: productActive
                    ? productActive.checked
                    : true,
                updated_at: new Date().toISOString()
            };

            let result;

            if (editingProductId) {
                result = await client
                    .from("products")
                    .update(productData)
                    .eq("id", editingProductId);

            } else {
                result = await client
                    .from("products")
                    .insert(productData);
            }

            if (result.error) {
                throw result.error;
            }

            showMessage(
                editingProductId
                    ? "Produto actualizado com sucesso!"
                    : "Produto adicionado com sucesso!"
            );

            resetProductForm();

            await loadProducts();
            await updateDashboard();

        } catch (error) {
            console.error(
                "Erro ao guardar produto:",
                error
            );

            showMessage(
                error.message ||
                "Não foi possível guardar o produto.",
                "error"
            );

        } finally {
            if (submitButton) {
                submitButton.disabled = false;

                submitButton.textContent = editingProductId
                    ? "Guardar alterações"
                    : "Adicionar produto";
            }
        }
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
       10. EDITAR PRODUTOS
    ===================================== */

    function editProduct(id) {
        const product = getProducts().find(
            item => item.id === id
        );

        if (!product) {
            showMessage(
                "Produto não encontrado.",
                "error"
            );

            return;
        }

        editingProductId = id;
        selectedImageFile = null;
        currentImageUrl = product.image_url || "";

        if (productName) {
            productName.value = product.name || "";
        }

        if (productPrice) {
            productPrice.value = product.price || "";
        }

        if (productDescription) {
            productDescription.value =
                product.description || "";
        }

        if (productCategory) {
            productCategory.value =
                product.category || "Geral";
        }

        if (productActive) {
            productActive.checked =
                product.active === true;
        }

        if (productImage) {
            productImage.value = "";
        }

        previewProductImage(currentImageUrl);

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

        showMessage(
            "A editar produto.",
            "warning"
        );
    }
    
    /* =====================================
       11. ELIMINAR PRODUTOS
    ===================================== */

    async function deleteProduct(id) {
        const confirmed = confirm(
            "Tens a certeza de que pretendes eliminar este produto?"
        );

        if (!confirmed) return;

        try {
            const client = await getAdminClient();

            const { error } = await client
                .from("products")
                .delete()
                .eq("id", id);

            if (error) throw error;

            showMessage(
                "Produto eliminado com sucesso!"
            );

            await loadProducts();
            await updateDashboard();

        } catch (error) {
            console.error(
                "Erro ao eliminar produto:",
                error
            );

            showMessage(
                error.message ||
                "Não foi possível eliminar o produto.",
                "error"
            );
        }
    }

    /* =====================================
       12. ACTIVAR / DESACTIVAR PRODUTOS
    ===================================== */

    async function toggleProduct(id) {
        const product = getProducts().find(
            item => item.id === id
        );

        if (!product) {
            showMessage(
                "Produto não encontrado.",
                "error"
            );

            return;
        }

        try {
            const client = await getAdminClient();

            const { error } = await client
                .from("products")
                .update({
                    active: !product.active,
                    updated_at: new Date().toISOString()
                })
                .eq("id", id);

            if (error) throw error;

            showMessage(
                "Estado do produto actualizado."
            );

            await loadProducts();
            await updateDashboard();

        } catch (error) {
            console.error(
                "Erro ao alterar estado:",
                error
            );

            showMessage(
                "Não foi possível actualizar o produto.",
                "error"
            );
        }
    }

    /* =====================================
       13. LISTAGEM DE PRODUTOS
    ===================================== */

    function renderProducts() {
        const container = $("adminProducts");

        if (!container) return;

        const searchTerm = productSearch
            ? productSearch.value.trim().toLowerCase()
            : "";

        const filtered = getProducts().filter(product => {
            const name = String(
                product.name || ""
            ).toLowerCase();

            const category = String(
                product.category || ""
            ).toLowerCase();

            const description = String(
                product.description || ""
            ).toLowerCase();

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
                        product.image_url
                            ? `
                                <img
                                    src="${escapeHTML(product.image_url)}"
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
                        ${escapeHTML(product.category || "Geral")}
                    </p>

                    <p>
                        ${escapeHTML(product.description || "")}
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
       14. PESQUISA DE PRODUTOS
    ===================================== */

    if (productSearch) {
        productSearch.addEventListener(
            "input",
            renderProducts
        );
    }

    /* =====================================
       15. ACÇÕES DOS PRODUTOS
    ===================================== */

    document.addEventListener("click", function (event) {
        const target = event.target;

        if (!(target instanceof Element)) return;

        const editButton = target.closest(
            ".edit-product-btn"
        );

        const deleteButton = target.closest(
            ".delete-product-btn"
        );

        const toggleButton = target.closest(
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
       16. DASHBOARD — MÓDULO EXTERNO
    ===================================== */

    function updateDashboard() {
        if (
            typeof window.updateALBBDashboard !== "function"
        ) {
            console.error(
                "O módulo admin-dashboard.js não foi carregado."
            );

            return Promise.resolve();
        }

        return window.updateALBBDashboard();
    }

    /* =====================================
       17. RESUMO DE UTILIZADORES
    ===================================== */

    async function renderUsersSummary() {
        const container = $("adminUsers");

        if (!container) return;

        container.innerHTML = `
            <p>A carregar utilizadores...</p>
        `;

        try {
            const client = await getAdminClient();

            const { count, error } = await client
                .from("profiles")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (error) throw error;

            container.innerHTML = `
                <p>
                    Total de utilizadores:
                    <strong>${count ?? 0}</strong>
                </p>
            `;

        } catch (error) {
            console.error(
                "Erro ao consultar utilizadores:",
                error
            );

            container.innerHTML = `
                <p>Não foi possível carregar os utilizadores.</p>
            `;
        }
    }

    /* =====================================
       18. RESUMO DE COMPRAS E VENDAS
    ===================================== */

    async function renderOrdersSummary() {
        const container = $("adminOrders");

        if (!container) return;

        container.innerHTML = `
            <p>A consultar operações...</p>
        `;

        try {
            const client = await getAdminClient();

            const { count, error } = await client
                .from("orders")
                .select("id", {
                    count: "exact",
                    head: true
                });

            if (error) throw error;

            container.innerHTML = `
                <p>
                    Total de operações registadas:
                    <strong>${count ?? 0}</strong>
                </p>
            `;

        } catch (error) {
            console.error(
                "Erro ao consultar operações:",
                error
            );

            container.innerHTML = `
                <p>Não foi possível carregar as operações.</p>
            `;
        }
    }

    /* =====================================
       19. RESUMO DE DEPÓSITOS
    ===================================== */

    function renderDepositsSummary() {
        const container = $("adminDeposits");

        if (!container) return;

        container.innerHTML = `
            <p>
                O módulo de depósitos ainda não está configurado.
            </p>
        `;
    }

    /* =====================================
       20. RESUMO DE LEVANTAMENTOS
    ===================================== */

    function renderWithdrawalsSummary() {
        const container = $("adminWithdrawals");

        if (!container) return;

        container.innerHTML = `
            <p>
                O módulo de levantamentos ainda não está configurado.
            </p>
        `;
    }

    /* =====================================
       21. ACTUALIZAR SECÇÕES
    ===================================== */

    async function refreshAllSections() {
        await Promise.all([
            updateDashboard(),
            loadProducts(),
            renderUsersSummary(),
            renderOrdersSummary()
        ]);

        renderDepositsSummary();
        renderWithdrawalsSummary();
    }

    /* =====================================
       22. BOTÃO DE ACTUALIZAÇÃO
    ===================================== */

    const refreshButton = $("refreshDashboard");

    if (refreshButton) {
        refreshButton.addEventListener("click", async function () {
            refreshButton.disabled = true;

            try {
                await refreshAllSections();

                showMessage(
                    "Painel actualizado."
                );

            } finally {
                refreshButton.disabled = false;
            }
        });
    }

    /* =====================================
       23. TERMINAR SESSÃO
    ===================================== */

    if (logoutButton) {
        logoutButton.addEventListener("click", async function () {
            const confirmed = confirm(
                "Pretendes terminar a sessão administrativa?"
            );

            if (!confirmed) return;

            try {
                const client = await getAdminClient();

                await client.auth.signOut();

                window.location.replace(
                    "./admin-login.html"
                );

            } catch (error) {
                console.error(
                    "Erro ao terminar sessão:",
                    error
                );

                showMessage(
                    "Não foi possível terminar a sessão.",
                    "error"
                );
            }
        });
    }

    /* =====================================
       24. INICIALIZAÇÃO DO PAINEL
    ===================================== */

    async function initializeAdminPanel() {
        try {
            await getAdminClient();

            initializeNavigation();

            await refreshAllSections();

            console.log(
                "ALBB REEVENDAS: painel administrativo versão 9 carregado."
            );

        } catch (error) {
            console.error(
                "Erro na inicialização do painel:",
                error
            );

            showMessage(
                "Não foi possível iniciar o painel administrativo.",
                "error"
            );
        }
    }

    initializeAdminPanel();

});
