document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    // ==========================================
    // 1. ELEMENTOS DO PAINEL
    // ==========================================

    const db = window.albbSupabase;

    const productForm = document.getElementById("productForm");
    const productId = document.getElementById("productId");
    const productName = document.getElementById("productName");
    const productPrice = document.getElementById("productPrice");
    const productDescription = document.getElementById("productDescription");
    const productCategory = document.getElementById("productCategory");
    const productImage = document.getElementById("productImage");
    const productActive = document.getElementById("productActive");

    const productType = document.getElementById("productType");
    const marginRate = document.getElementById("marginRate");
    const marginGroup = document.getElementById("marginGroup");
    const estimatedGain = document.getElementById("estimatedGain");

    const imagePreview = document.getElementById("imagePreview");
    const saveBtn = document.getElementById("saveBtn");
    const cancelEdit = document.getElementById("cancelEdit");
    const formMessage = document.getElementById("formMessage");

    const searchProducts = document.getElementById("searchProducts");

    const productsContainer =
        document.getElementById("productsContainer") ||
        document.getElementById("adminProducts");

    const exclusiveLinkPanel =
        document.getElementById("exclusiveLinkPanel");

    const exclusiveLinkOutput =
        document.getElementById("exclusiveLinkOutput");

    const copyExclusiveLink =
        document.getElementById("copyExclusiveLink");

    let products = [];
    let editingProduct = false;
    let currentImageUrl = "";

    // ==========================================
    // 2. VERIFICAÇÃO DO SUPABASE
    // ==========================================

    if (!db) {
        console.error("Cliente Supabase não encontrado.");
        showMessage("Erro ao ligar ao servidor.", "error");
        return;
    }

    try {
        if (window.albbAdminReady) {
            await window.albbAdminReady;
        }
    } catch (error) {
        console.error("Erro na verificação administrativa:", error);
        return;
    }

    // ==========================================
    // 3. FUNÇÕES AUXILIARES
    // ==========================================

    function showMessage(message, type = "success") {
        if (!formMessage) return;

        formMessage.textContent = message;
        formMessage.className = "form-message " + type;
        formMessage.style.display = "block";
    }

    function clearMessage() {
        if (!formMessage) return;

        formMessage.textContent = "";
        formMessage.style.display = "none";
    }

    function formatMoney(value) {
        return Number(value || 0).toLocaleString("pt-PT", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getExclusivePublicUrl(token) {
        const basePath = window.location.pathname.includes("/albb-reevendas/")
            ? "/albb-reevendas/"
            : "/";

        return window.location.origin +
            basePath +
            "produto-exclusivo.html?token=" +
            encodeURIComponent(token);
    }

    function calculateEstimatedGain() {
        const price = Number(productPrice?.value || 0);
        const rate = Number(marginRate?.value || 0);

        if (estimatedGain) {
            const gain = price * rate / 100;
            estimatedGain.textContent = formatMoney(gain);
        }
    }

    function updateProductTypeFields() {
        const isExclusive = productType?.value === "exclusive";

        if (marginGroup) {
            marginGroup.style.display = isExclusive ? "block" : "none";
        }

        if (!isExclusive && marginRate) {
            marginRate.value = "0";
        }

        calculateEstimatedGain();
    }

    function setButtonLoading(loading, text = "A guardar...") {
        if (!saveBtn) return;

        saveBtn.disabled = loading;

        if (loading) {
            saveBtn.dataset.originalText = saveBtn.textContent;
            saveBtn.textContent = text;
        } else {
            saveBtn.textContent =
                saveBtn.dataset.originalText || "Guardar produto";
        }
    }

    // ==========================================
    // 4. CARREGAR PRODUTOS DO SUPABASE
    // ==========================================

    async function loadProducts() {
        if (!productsContainer) {
            console.error("Elemento de listagem de produtos não encontrado.");
            return;
        }

        productsContainer.innerHTML =
            '<p class="loading-message">A carregar produtos...</p>';

        const { data, error } = await db
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar produtos:", error);

            productsContainer.innerHTML =
                '<p class="error-message">Não foi possível carregar os produtos.</p>';

            return;
        }

        products = data || [];

        renderProducts(products);
    }

    // ==========================================
    // 5. MOSTRAR PRODUTOS
    // ==========================================

    function renderProducts(list) {
        if (!productsContainer) return;

        if (!list || list.length === 0) {
            productsContainer.innerHTML =
                '<p class="empty-message">Nenhum produto encontrado.</p>';
            return;
        }

        productsContainer.innerHTML = list.map(product => {
            const isExclusive = product.product_type === "exclusive";
            const active = product.active === true;

            const margin = Number(product.margin_rate || 0);
            const gain = Number(product.price || 0) * margin / 100;

            const image = product.image_url
                ? escapeHTML(product.image_url)
                : "";

            return `
                <div class="admin-product-card"
                     data-id="${escapeHTML(product.id)}">

                    <div class="admin-product-image">
                        ${
                            image
                                ? `<img src="${image}" alt="${escapeHTML(product.name)}">`
                                : `<div class="no-product-image">Sem imagem</div>`
                        }
                    </div>

                    <div class="admin-product-info">

                        <h3>${escapeHTML(product.name)}</h3>

                        <p class="product-price">
                            ${formatMoney(product.price)}
                        </p>

                        <p>
                            Categoria:
                            ${escapeHTML(product.category || "Sem categoria")}
                        </p>

                        <p>
                            Tipo:
                            <strong>
                                ${isExclusive ? "Exclusivo" : "Catálogo"}
                            </strong>
                        </p>

                        ${
                            isExclusive
                                ? `
                                    <p>
                                        Margem:
                                        <strong>${margin.toFixed(2)}%</strong>
                                    </p>

                                    <p>
                                        Ganho estimado:
                                        <strong>${formatMoney(gain)}</strong>
                                    </p>

                                    <p class="exclusive-expiration"
                                       data-created="${escapeHTML(product.created_at || "")}">
                                        Prazo de revenda: 12 horas após a criação.
                                    </p>
                                `
                                : ""
                        }

                        <p class="product-status ${active ? "active" : "inactive"}">
                            ${active ? "Activo" : "Inactivo"}
                        </p>

                    </div>

                    <div class="admin-product-actions">

                        <button type="button"
                                class="edit-product"
                                data-id="${escapeHTML(product.id)}">
                            Editar
                        </button>

                        <button type="button"
                                class="toggle-product"
                                data-id="${escapeHTML(product.id)}">
                            ${active ? "Desactivar" : "Activar"}
                        </button>

                        ${
                            isExclusive && active
                                ? `
                                    <button type="button"
                                            class="generate-exclusive-link"
                                            data-id="${escapeHTML(product.id)}">
                                        Gerar link público
                                    </button>
                                `
                                : ""
                        }

                        <button type="button"
                                class="delete-product"
                                data-id="${escapeHTML(product.id)}">
                            Eliminar
                        </button>

                    </div>

                </div>
            `;
        }).join("");

        updateExclusiveExpirationDisplay();
    }

    // ==========================================
    // 6. PESQUISAR PRODUTOS
    // ==========================================

    function filterProducts() {
        const term = String(searchProducts?.value || "")
            .trim()
            .toLowerCase();

        const filtered = products.filter(product => {
            const name = String(product.name || "").toLowerCase();
            const category = String(product.category || "").toLowerCase();

            return name.includes(term) || category.includes(term);
        });

        renderProducts(filtered);
    }

    // ==========================================
    // 7. PRAZO DE EXPIRAÇÃO DOS EXCLUSIVOS
    // ==========================================

    function updateExclusiveExpirationDisplay() {
        const expirationElements = document.querySelectorAll(
            ".exclusive-expiration"
        );

        expirationElements.forEach(element => {
            const createdAt = element.dataset.created;

            if (!createdAt) {
                element.textContent = "Prazo de revenda: 12 horas.";
                return;
            }

            const expiration = new Date(createdAt).getTime() +
                (12 * 60 * 60 * 1000);

            const remaining = expiration - Date.now();

            if (remaining <= 0) {
                element.textContent = "Produto exclusivo expirado.";
                element.classList.add("expired");
                return;
            }

            const hours = Math.floor(remaining / 3600000);
            const minutes = Math.floor((remaining % 3600000) / 60000);

            element.textContent =
                `Tempo restante: ${hours}h ${minutes}min`;
        });
    }

    // A Etapa 2 continua a partir daqui.
       // ==========================================
    // 8. CARREGAR IMAGEM PARA O SUPABASE STORAGE
    // ==========================================

    async function uploadProductImage(file) {
        if (!file) return currentImageUrl;

        if (!file.type.startsWith("image/")) {
            throw new Error("Seleccione um ficheiro de imagem válido.");
        }

        if (file.size > 5 * 1024 * 1024) {
            throw new Error("A imagem não pode ultrapassar 5 MB.");
        }

        const extension = file.name.split(".").pop().toLowerCase();
        const fileName =
            `products/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

        const { error: uploadError } = await db.storage
            .from("products")
            .upload(fileName, file, {
                cacheControl: "3600",
                upsert: false
            });

        if (uploadError) {
            throw uploadError;
        }

        const { data } = db.storage
            .from("products")
            .getPublicUrl(fileName);

        if (!data?.publicUrl) {
            throw new Error("Não foi possível obter o endereço da imagem.");
        }

        return data.publicUrl;
    }

    // ==========================================
    // 9. LIMPAR FORMULÁRIO
    // ==========================================

    function resetForm() {
        productForm?.reset();

        if (productId) productId.value = "";

        editingProduct = false;
        currentImageUrl = "";

        if (imagePreview) {
            imagePreview.innerHTML = "";
            imagePreview.style.display = "none";
        }

        if (saveBtn) {
            saveBtn.textContent = "Guardar produto";
            saveBtn.disabled = false;
        }

        if (cancelEdit) {
            cancelEdit.style.display = "none";
        }

        if (exclusiveLinkPanel) {
            exclusiveLinkPanel.style.display = "none";
        }

        updateProductTypeFields();
        clearMessage();
    }

    // ==========================================
    // 10. VALIDAR FORMULÁRIO
    // ==========================================

    function validateProduct() {
        const name = productName?.value.trim();
        const price = Number(productPrice?.value || 0);
        const type = productType?.value || "catalog";
        const margin = Number(marginRate?.value || 0);

        if (!name) {
            throw new Error("Informe o nome do produto.");
        }

        if (!Number.isFinite(price) || price <= 0) {
            throw new Error("Informe um preço válido.");
        }

        if (!["catalog", "exclusive"].includes(type)) {
            throw new Error("Tipo de produto inválido.");
        }

        if (type === "exclusive") {
            if (!Number.isFinite(margin) || margin <= 0 || margin > 100) {
                throw new Error("A margem deve estar entre 0,01% e 100%.");
            }
        }

        return {
            name,
            price,
            type,
            margin
        };
    }

    // ==========================================
    // 11. GUARDAR OU ACTUALIZAR PRODUTO
    // ==========================================

    async function saveProduct(event) {
        event.preventDefault();

        clearMessage();

        try {
            const validated = validateProduct();

            setButtonLoading(true);

            let imageUrl = currentImageUrl;

            if (productImage?.files?.length) {
                imageUrl = await uploadProductImage(
                    productImage.files[0]
                );
            }

            const payload = {
                name: validated.name,
                price: validated.price,
                description: productDescription?.value.trim() || "",
                category: productCategory?.value || "",
                image_url: imageUrl || null,
                active: productActive
                    ? productActive.checked
                    : true,
                product_type: validated.type,
                margin_rate: validated.type === "exclusive"
                    ? validated.margin
                    : 0,
                updated_at: new Date().toISOString()
            };

            let savedProduct;

            if (editingProduct && productId?.value) {
                const { data, error } = await db
                    .from("products")
                    .update(payload)
                    .eq("id", productId.value)
                    .select()
                    .single();

                if (error) throw error;

                savedProduct = data;

                showMessage("Produto actualizado com sucesso.");
            } else {
                const { data, error } = await db
                    .from("products")
                    .insert(payload)
                    .select()
                    .single();

                if (error) throw error;

                savedProduct = data;

                showMessage("Produto criado com sucesso.");

                // Gerar automaticamente o link de um novo
                // produto exclusivo que esteja activo.
                if (
                    savedProduct.product_type === "exclusive" &&
                    savedProduct.active === true
                ) {
                    try {
                        const token = await generateExclusiveLink(
                            savedProduct.id,
                            false
                        );

                        displayExclusiveLink(token);

                        showMessage(
                            "Produto criado e link exclusivo gerado com sucesso."
                        );
                    } catch (linkError) {
                        console.error(
                            "Erro ao gerar link automático:",
                            linkError
                        );

                        showMessage(
                            "Produto criado, mas não foi possível gerar o link: " +
                            linkError.message,
                            "error"
                        );
                    }
                }
            }

            await loadProducts();

            if (!editingProduct) {
                resetForm();
            } else {
                currentImageUrl = savedProduct.image_url || "";
            }

        } catch (error) {
            console.error("Erro ao guardar produto:", error);
            showMessage(error.message || "Erro ao guardar produto.", "error");
        } finally {
            setButtonLoading(false);
        }
    }

    // ==========================================
    // 12. EDITAR PRODUTO
    // ==========================================

    function editProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        editingProduct = true;
        currentImageUrl = product.image_url || "";

        if (productId) productId.value = product.id;
        if (productName) productName.value = product.name || "";
        if (productPrice) productPrice.value = product.price || "";
        if (productDescription) {
            productDescription.value = product.description || "";
        }
        if (productCategory) {
            productCategory.value = product.category || "";
        }
        if (productActive) {
            productActive.checked = product.active === true;
        }
        if (productType) {
            productType.value = product.product_type || "catalog";
        }
        if (marginRate) {
            marginRate.value = product.margin_rate || 0;
        }

        if (imagePreview) {
            if (currentImageUrl) {
                imagePreview.innerHTML =
                    `<img src="${escapeHTML(currentImageUrl)}" alt="Imagem do produto">`;
                imagePreview.style.display = "block";
            } else {
                imagePreview.innerHTML = "";
                imagePreview.style.display = "none";
            }
        }

        if (saveBtn) {
            saveBtn.textContent = "Actualizar produto";
        }

        if (cancelEdit) {
            cancelEdit.style.display = "inline-block";
        }

        if (exclusiveLinkPanel) {
            exclusiveLinkPanel.style.display = "none";
        }

        updateProductTypeFields();
        clearMessage();

        productForm?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // ==========================================
    // 13. ACTIVAR OU DESACTIVAR PRODUTO
    // ==========================================

    async function toggleProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        const newStatus = !product.active;

        const confirmed = window.confirm(
            newStatus
                ? "Deseja activar este produto?"
                : "Deseja desactivar este produto?"
        );

        if (!confirmed) return;

        try {
            const { error } = await db
                .from("products")
                .update({
                    active: newStatus,
                    updated_at: new Date().toISOString()
                })
                .eq("id", id);

            if (error) throw error;

            showMessage(
                newStatus
                    ? "Produto activado com sucesso."
                    : "Produto desactivado com sucesso."
            );

            await loadProducts();

        } catch (error) {
            console.error("Erro ao alterar estado:", error);
            showMessage(error.message || "Não foi possível alterar o estado.", "error");
        }
    }

    // ==========================================
    // 14. ELIMINAR PRODUTO
    // ==========================================

    async function deleteProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        const confirmed = window.confirm(
            `Tem a certeza que deseja eliminar "${product.name}"?`
        );

        if (!confirmed) return;

        try {
            const { error } = await db
                .from("products")
                .delete()
                .eq("id", id);

            if (error) throw error;

            showMessage("Produto eliminado com sucesso.");

            if (productId?.value === id) {
                resetForm();
            }

            await loadProducts();

        } catch (error) {
            console.error("Erro ao eliminar produto:", error);

            showMessage(
                "Não foi possível eliminar. O produto pode estar associado a operações ou revendas.",
                "error"
            );
        }
    }

    // ==========================================
    // 15. GERAR LINK EXCLUSIVO
    // ==========================================

    async function generateExclusiveLink(id, showPanel = true) {
        const product = products.find(item => item.id === id);

        if (product) {
            const createdAt = new Date(product.created_at).getTime();
            const expiration = createdAt + (12 * 60 * 60 * 1000);

            if (!Number.isFinite(createdAt) || Date.now() >= expiration) {
                throw new Error("O prazo de 12 horas deste produto exclusivo terminou.");
            }

            if (!product.active || product.product_type !== "exclusive") {
                throw new Error("Este produto não está activo ou não é exclusivo.");
            }
        }

        const { data, error } = await db.rpc(
            "admin_create_exclusive_link",
            {
                p_product_id: id
            }
        );

        if (error) throw error;

        // A função SQL devolve directamente o TOKEN.
        // Não fazer uma segunda consulta à tabela resale_links.
        const token = typeof data === "string"
            ? data.trim()
            : "";

        if (!token) {
            throw new Error("A função SQL não devolveu o token do link.");
        }

        if (showPanel) {
            displayExclusiveLink(token);
        }

        return token;
    }

    // ==========================================
    // 16. MOSTRAR LINK GERADO
    // ==========================================

    function displayExclusiveLink(token) {
        const publicUrl = getExclusivePublicUrl(token);

        if (exclusiveLinkOutput) {
            exclusiveLinkOutput.value = publicUrl;
            exclusiveLinkOutput.textContent = publicUrl;
        }

        if (exclusiveLinkPanel) {
            exclusiveLinkPanel.style.display = "block";
        }

        if (exclusiveLinkPanel) {
            exclusiveLinkPanel.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        }
    }

    // ==========================================
    // 17. COPIAR LINK
    // ==========================================

    async function copyLink() {
        const value = exclusiveLinkOutput?.value ||
            exclusiveLinkOutput?.textContent ||
            "";

        if (!value.trim()) {
            showMessage("Não existe link para copiar.", "error");
            return;
        }

        try {
            await navigator.clipboard.writeText(value.trim());

            showMessage("Link copiado com sucesso.");

        } catch (error) {
            console.error("Erro ao copiar link:", error);

            showMessage(
                "Não foi possível copiar automaticamente. Seleccione e copie o link.",
                "error"
            );
        }
    }

    // ==========================================
    // 18. EVENTOS DO FORMULÁRIO
    // ==========================================

    productForm?.addEventListener("submit", saveProduct);

    cancelEdit?.addEventListener("click", resetForm);

    productType?.addEventListener(
        "change",
        updateProductTypeFields
    );

    productPrice?.addEventListener(
        "input",
        calculateEstimatedGain
    );

    marginRate?.addEventListener(
        "input",
        calculateEstimatedGain
    );

    searchProducts?.addEventListener(
        "input",
        filterProducts
    );

    copyExclusiveLink?.addEventListener(
        "click",
        copyLink
    );

    // ==========================================
    // 19. EVENTOS DOS BOTÕES DOS PRODUTOS
    // ==========================================

    productsContainer?.addEventListener("click", async event => {
        const button = event.target.closest("button");

        if (!button) return;

        const id = button.dataset.id;

        if (!id) return;

        if (button.classList.contains("edit-product")) {
            editProduct(id);
            return;
        }

        if (button.classList.contains("toggle-product")) {
            await toggleProduct(id);
            return;
        }

        if (button.classList.contains("delete-product")) {
            await deleteProduct(id);
            return;
        }

        if (button.classList.contains("generate-exclusive-link")) {
            button.disabled = true;
            button.textContent = "A gerar...";

            try {
                await generateExclusiveLink(id, true);
                showMessage("Link exclusivo gerado com sucesso.");
            } catch (error) {
                console.error("Erro ao gerar link:", error);

                showMessage(
                    "Não foi possível gerar o link: " + error.message,
                    "error"
                );
            } finally {
                button.disabled = false;
                button.textContent = "Gerar link público";
            }
        }
    });

    // ==========================================
    // 20. INICIALIZAÇÃO
    // ==========================================

    updateProductTypeFields();

    await loadProducts();

    // Actualizar o contador de expiração periodicamente.
    window.setInterval(
        updateExclusiveExpirationDisplay,
        60000
    );

});
