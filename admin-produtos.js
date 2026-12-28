
document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    // =====================================================
    // 1. ELEMENTOS DA PÁGINA
    // =====================================================

    const $ = (id) => document.getElementById(id);

    const productForm = $("productForm");
    const formMessage = $("formMessage");
    const adminProducts = $("adminProducts");
    const searchProducts = $("searchProducts");

    const productType = $("productType");
    const marginRate = $("marginRate");
    const marginGroup = $("marginGroup");

    const exclusiveLinkPanel = $("exclusiveLinkPanel");
    const exclusiveLinkOutput = $("exclusiveLinkOutput");
    const copyExclusiveLink = $("copyExclusiveLink");

    const imageInput = $("productImage");
    const imagePreview = $("imagePreview");

    // =====================================================
    // 2. ESTADO DA APLICAÇÃO
    // =====================================================

    let db = null;
    let products = [];
    let editingId = null;
    let generatedExclusiveToken = null;
    let expirationTimer = null;

    // =====================================================
    // 3. FUNÇÕES AUXILIARES
    // =====================================================

    function money(value) {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[char];
        });
    }

    function showMessage(message, type = "info") {
        if (!formMessage) {
            alert(message);
            return;
        }

        formMessage.textContent = message;
        formMessage.className = "form-message " + type;
        formMessage.style.display = "block";
    }

    function hideMessage() {
        if (!formMessage) return;

        formMessage.textContent = "";
        formMessage.style.display = "none";
    }

    function setButtonLoading(loading) {
        const button = productForm?.querySelector(
            'button[type="submit"]'
        );

        if (!button) return;

        button.disabled = loading;

        if (loading) {
            button.dataset.originalText = button.textContent;
            button.textContent = "A processar...";
        } else {
            button.textContent =
                button.dataset.originalText || "Guardar produto";
        }
    }

    function getExclusivePublicUrl(token) {
        const url = new URL(
            "./produto-exclusivo.html",
            window.location.href
        );

        url.searchParams.set("token", token);

        return url.toString();
    }

    // =====================================================
    // 4. AUTENTICAÇÃO E LIGAÇÃO AO SUPABASE
    // =====================================================

    try {
        if (!window.albbAdminReady) {
            throw new Error(
                "Protecção administrativa não encontrada."
            );
        }

        await window.albbAdminReady;

        db = window.albbSupabase;

        if (!db) {
            throw new Error(
                "Não foi possível estabelecer ligação ao Supabase."
            );
        }
    } catch (error) {
        console.error("Erro de autenticação:", error);
        alert("Não foi possível confirmar o acesso administrativo.");
        return;
    }

    // =====================================================
    // 5. APRESENTAÇÃO DOS PRODUTOS
    // =====================================================

    function renderProducts(list = products) {
        if (!adminProducts) return;

        if (!list.length) {
            adminProducts.innerHTML = `
                <div class="empty-state">
                    <p>Nenhum produto encontrado.</p>
                </div>
            `;
            return;
        }

        adminProducts.innerHTML = list.map(function (product) {
            const active = product.active === true;
            const exclusive = product.product_type === "exclusive";

            const image = product.image_url
                ? `<img src="${escapeHTML(product.image_url)}"
                       alt="${escapeHTML(product.name)}">`
                : `<div class="product-placeholder">
                       Sem imagem
                   </div>`;

            return `
                <div class="admin-product-card"
                     data-id="${escapeHTML(product.id)}">

                    <div class="product-image">
                        ${image}
                    </div>

                    <div class="product-info">
                        <h3>${escapeHTML(product.name)}</h3>

                        <p class="product-price">
                            ${money(product.price)}
                        </p>

                        <span class="product-type">
                            ${exclusive ? "Produto exclusivo" : "Catálogo"}
                        </span>

                        <span class="status ${active ? "active" : "inactive"}">
                            ${active ? "Activo" : "Inactivo"}
                        </span>

                        ${exclusive ? `
                            <p>
                                Margem:
                                ${Number(product.margin_rate || 0).toFixed(2)}%
                            </p>
                        ` : ""}

                        <div class="product-actions">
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

                            <button type="button"
                                    class="delete-product"
                                    data-id="${escapeHTML(product.id)}">
                                Eliminar
                            </button>

                            ${exclusive && active ? `
                                <button type="button"
                                        class="generate-exclusive-link"
                                        data-id="${escapeHTML(product.id)}">
                                    Gerar link exclusivo
                                </button>
                            ` : ""}
                        </div>
                    </div>
                </div>
            `;
        }).join("");
    }

    // =====================================================
    // 6. CARREGAR PRODUTOS DO SUPABASE
    // =====================================================

    async function loadProducts() {
        if (!adminProducts) return;

        adminProducts.innerHTML = `
            <div class="loading-state">
                A carregar produtos...
            </div>
        `;

        const { data, error } = await db
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar produtos:", error);

            adminProducts.innerHTML = `
                <div class="empty-state">
                    Não foi possível carregar os produtos.
                </div>
            `;

            throw error;
        }

        products = data || [];

        renderProducts();

        return products;
    }
    
    // =====================================================
    // 7. PESQUISA DE PRODUTOS
    // =====================================================

    function filterProducts() {
        const term = (searchProducts?.value || "")
            .trim()
            .toLowerCase();

        const filtered = products.filter(function (product) {
            return (
                String(product.name || "").toLowerCase().includes(term) ||
                String(product.description || "").toLowerCase().includes(term)
            );
        });

        renderProducts(filtered);
    }

    // =====================================================
    // 8. MOSTRAR OU OCULTAR MARGEM EXCLUSIVA
    // =====================================================

    function updateProductTypeFields() {
        const exclusive = productType?.value === "exclusive";

        if (marginGroup) {
            marginGroup.style.display = exclusive ? "block" : "none";
        }

        if (marginRate) {
            marginRate.required = exclusive;
        }
    }

    // =====================================================
    // 9. PRÉ-VISUALIZAÇÃO DA IMAGEM
    // =====================================================

    function previewImage(file) {
        if (!imagePreview) return;

        if (!file) {
            imagePreview.innerHTML = "";
            return;
        }

        if (!file.type.startsWith("image/")) {
            showMessage("Seleccione um ficheiro de imagem válido.", "error");
            return;
        }

        const reader = new FileReader();

        reader.onload = function (event) {
            imagePreview.innerHTML = `
                <img src="${event.target.result}"
                     alt="Pré-visualização"
                     style="max-width:100%;border-radius:10px;">
            `;
        };

        reader.readAsDataURL(file);
    }

    // =====================================================
    // 10. ENVIAR IMAGEM PARA O STORAGE
    // =====================================================

    async function uploadProductImage(file) {
        if (!file) return null;

        const extension = file.name.split(".").pop().toLowerCase();

        const allowedExtensions = [
            "jpg",
            "jpeg",
            "png",
            "webp"
        ];

        if (!allowedExtensions.includes(extension)) {
            throw new Error("Formato de imagem não permitido.");
        }

        const fileName =
            "products/" +
            Date.now() +
            "-" +
            crypto.randomUUID() +
            "." +
            extension;

        const { data, error } = await db.storage
            .from("product-images")
            .upload(fileName, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) {
            console.error("Erro no envio da imagem:", error);
            throw error;
        }

        const { data: publicData } = db.storage
            .from("product-images")
            .getPublicUrl(data.path);

        return publicData.publicUrl;
    }

    // =====================================================
    // 11. LIMPAR FORMULÁRIO
    // =====================================================

    function resetForm() {
        productForm?.reset();

        editingId = null;

        const submitButton = productForm?.querySelector(
            'button[type="submit"]'
        );

        if (submitButton) {
            submitButton.textContent = "Guardar produto";
            delete submitButton.dataset.originalText;
        }

        const cancelButton = $("cancelEdit");

        if (cancelButton) {
            cancelButton.style.display = "none";
        }

        if (imagePreview) {
            imagePreview.innerHTML = "";
        }

        if (imageInput) {
            imageInput.value = "";
        }

        updateProductTypeFields();
        hideMessage();

        if (exclusiveLinkPanel) {
            exclusiveLinkPanel.style.display = "none";
        }

        generatedExclusiveToken = null;

        if (expirationTimer) {
            clearInterval(expirationTimer);
            expirationTimer = null;
        }
    }

    // =====================================================
    // 12. CARREGAR PRODUTO PARA EDIÇÃO
    // =====================================================

    function editProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        editingId = product.id;

        $("productName").value = product.name || "";
        $("productDescription").value = product.description || "";
        $("productPrice").value = product.price || "";

        if (productType) {
            productType.value =
                product.product_type || "catalog";
        }

        if (marginRate) {
            marginRate.value = product.margin_rate ?? 0;
        }

        updateProductTypeFields();

        const submitButton = productForm?.querySelector(
            'button[type="submit"]'
        );

        if (submitButton) {
            submitButton.textContent = "Actualizar produto";
        }

        const cancelButton = $("cancelEdit");

        if (cancelButton) {
            cancelButton.style.display = "inline-block";
        }

        if (imagePreview) {
            imagePreview.innerHTML = product.image_url
                ? `<img src="${escapeHTML(product.image_url)}"
                        alt="Imagem actual"
                        style="max-width:100%;border-radius:10px;">`
                : "";
        }

        hideMessage();

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    // =====================================================
    // 13. ACTIVAR OU DESACTIVAR PRODUTO
    // =====================================================

    async function toggleProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        const newStatus = !product.active;

        const confirmation = confirm(
            newStatus
                ? "Deseja activar este produto?"
                : "Deseja desactivar este produto?"
        );

        if (!confirmation) return;

        try {
            const { error } = await db
                .from("products")
                .update({
                    active: newStatus
                })
                .eq("id", id);

            if (error) throw error;

            showMessage(
                newStatus
                    ? "Produto activado com sucesso."
                    : "Produto desactivado com sucesso.",
                "success"
            );

            await loadProducts();

        } catch (error) {
            console.error("Erro ao alterar produto:", error);

            showMessage(
                error.message || "Não foi possível actualizar o produto.",
                "error"
            );
        }
    }

    // =====================================================
    // 14. ELIMINAR PRODUTO
    // =====================================================

    async function deleteProduct(id) {
        const product = products.find(item => item.id === id);

        if (!product) {
            showMessage("Produto não encontrado.", "error");
            return;
        }

        const confirmation = confirm(
            "Tem a certeza de que deseja eliminar este produto? Esta operação poderá ser impedida se existirem registos associados."
        );

        if (!confirmation) return;

        try {
            const { error } = await db
                .from("products")
                .delete()
                .eq("id", id);

            if (error) throw error;

            showMessage("Produto eliminado com sucesso.", "success");

            await loadProducts();

        } catch (error) {
            console.error("Erro ao eliminar produto:", error);

            showMessage(
                error.message || "Não foi possível eliminar o produto.",
                "error"
            );
        }
    }
    
    // =====================================================
    // 15. MOSTRAR LINK EXCLUSIVO
    // =====================================================

    function displayExclusiveLink(token, product = null) {
        if (!token || !exclusiveLinkPanel || !exclusiveLinkOutput) {
            return;
        }

        generatedExclusiveToken = token;

        const publicUrl = getExclusivePublicUrl(token);

        exclusiveLinkOutput.value = publicUrl;
        exclusiveLinkPanel.style.display = "block";

        if (expirationTimer) {
            clearInterval(expirationTimer);
        }

        const expirationElement = $("exclusiveLinkExpiration");

        if (expirationElement && product?.created_at) {
            function updateExpiration() {
                const createdAt = new Date(product.created_at).getTime();
                const expiresAt = createdAt + (12 * 60 * 60 * 1000);
                const remaining = expiresAt - Date.now();

                if (remaining <= 0) {
                    expirationElement.textContent = "Link expirado";
                    clearInterval(expirationTimer);
                    expirationTimer = null;
                    return;
                }

                const hours = Math.floor(remaining / 3600000);
                const minutes = Math.floor((remaining % 3600000) / 60000);
                const seconds = Math.floor((remaining % 60000) / 1000);

                expirationElement.textContent =
                    `Tempo restante: ${hours}h ${minutes}m ${seconds}s`;
            }

            updateExpiration();
            expirationTimer = setInterval(updateExpiration, 1000);
        }

        exclusiveLinkPanel.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // =====================================================
    // 16. GERAR LINK EXCLUSIVO
    // =====================================================

    async function generateExclusiveLink(
        id,
        showPanel = true,
        productOverride = null
    ) {
        try {
            const product = productOverride ||
                products.find(item => item.id === id);

            if (!product) {
                throw new Error("Produto não encontrado.");
            }

            if (product.product_type !== "exclusive") {
                throw new Error(
                    "Este produto não está configurado como exclusivo."
                );
            }

            if (product.active !== true) {
                throw new Error(
                    "Não é possível gerar um link para um produto inactivo."
                );
            }

            if (product.created_at) {
                const expiresAt =
                    new Date(product.created_at).getTime() +
                    (12 * 60 * 60 * 1000);

                if (Date.now() >= expiresAt) {
                    throw new Error(
                        "O prazo de 12 horas deste produto já terminou."
                    );
                }
            }

            const { data, error } = await db.rpc(
                "admin_create_exclusive_link",
                {
                    p_product_id: id
                }
            );

            if (error) throw error;

            if (typeof data !== "string" || !data.trim()) {
                throw new Error(
                    "A operação foi concluída, mas o Supabase não devolveu um token válido."
                );
            }

            if (showPanel) {
                displayExclusiveLink(data, product);
            }

            return data;

        } catch (error) {
            console.error("Erro ao gerar link exclusivo:", error);

            showMessage(
                error.message || "Não foi possível gerar o link exclusivo.",
                "error"
            );

            return null;
        }
    }

    // =====================================================
    // 17. GUARDAR OU ACTUALIZAR PRODUTO
    // =====================================================

    async function saveProduct(event) {
        event.preventDefault();

        hideMessage();

        const name = $("productName")?.value.trim();
        const description = $("productDescription")?.value.trim();
        const price = Number($("productPrice")?.value);
        const type = productType?.value || "catalog";
        const margin = Number(marginRate?.value || 0);

        if (!name) {
            showMessage("Informe o nome do produto.", "error");
            return;
        }

        if (!Number.isFinite(price) || price <= 0) {
            showMessage("Informe um preço válido.", "error");
            return;
        }

        if (type === "exclusive") {
            if (!Number.isFinite(margin) || margin < 0 || margin > 100) {
                showMessage(
                    "A margem deve estar entre 0% e 100%.",
                    "error"
                );
                return;
            }
        }

        setButtonLoading(true);

        let createdProduct = null;

        try {
            const file = imageInput?.files?.[0] || null;

            let imageUrl = null;

            if (file) {
                imageUrl = await uploadProductImage(file);
            } else if (editingId) {
                const existing = products.find(
                    item => item.id === editingId
                );

                imageUrl = existing?.image_url || null;
            }

            const productData = {
                name,
                description,
                price,
                product_type: type,
                margin_rate: type === "exclusive" ? margin : 0
            };

            if (imageUrl) {
                productData.image_url = imageUrl;
            }

            if (editingId) {
                const { data, error } = await db
                    .from("products")
                    .update(productData)
                    .eq("id", editingId)
                    .select("*")
                    .single();

                if (error) throw error;

                createdProduct = data;

                showMessage(
                    "Produto actualizado com sucesso.",
                    "success"
                );

            } else {
                const { data, error } = await db
                    .from("products")
                    .insert(productData)
                    .select("*")
                    .single();

                if (error) throw error;

                createdProduct = data;

                showMessage(
                    "Produto criado com sucesso.",
                    "success"
                );
            }

            // Gerar automaticamente o link do novo produto exclusivo activo.
            let newToken = null;

            if (
                !editingId &&
                createdProduct.product_type === "exclusive" &&
                createdProduct.active === true
            ) {
                newToken = await generateExclusiveLink(
                    createdProduct.id,
                    false,
                    createdProduct
                );
            }

            await loadProducts();

            resetForm();

            // Mostrar o link depois de limpar o formulário.
            if (newToken) {
                displayExclusiveLink(newToken, createdProduct);
                showMessage(
                    "Produto exclusivo criado e link gerado com sucesso.",
                    "success"
                );
            } else if (
                !editingId &&
                createdProduct.product_type === "exclusive" &&
                createdProduct.active === true
            ) {
                showMessage(
                    "Produto criado, mas não foi possível gerar o link. Consulte a mensagem de erro.",
                    "error"
                );
            } else {
                showMessage(
                    editingId
                        ? "Produto actualizado com sucesso."
                        : "Produto criado com sucesso.",
                    "success"
                );
            }

        } catch (error) {
            console.error("Erro ao guardar produto:", error);

            showMessage(
                error.message || "Não foi possível guardar o produto.",
                "error"
            );

        } finally {
            setButtonLoading(false);
        }
    }

    // =====================================================
    // 18. COPIAR LINK EXCLUSIVO
    // =====================================================

    async function copyExclusiveUrl() {
        const url = exclusiveLinkOutput?.value;

        if (!url) {
            showMessage("Não existe nenhum link para copiar.", "error");
            return;
        }

        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(url);
            } else {
                exclusiveLinkOutput.focus();
                exclusiveLinkOutput.select();

                const copied = document.execCommand("copy");

                if (!copied) {
                    throw new Error("Não foi possível copiar o link.");
                }
            }

            showMessage("Link copiado com sucesso.", "success");

        } catch (error) {
            console.error("Erro ao copiar link:", error);

            showMessage(
                "Não foi possível copiar automaticamente. Seleccione e copie o link manualmente.",
                "error"
            );
        }
    }

    // =====================================================
    // 19. EVENTOS DO FORMULÁRIO
    // =====================================================

    productForm?.addEventListener("submit", saveProduct);

    productType?.addEventListener(
        "change",
        updateProductTypeFields
    );

    imageInput?.addEventListener("change", function () {
        previewImage(imageInput.files?.[0] || null);
    });

    searchProducts?.addEventListener(
        "input",
        filterProducts
    );

    copyExclusiveLink?.addEventListener(
        "click",
        copyExclusiveUrl
    );

    $("cancelEdit")?.addEventListener("click", resetForm);

    // =====================================================
    // 20. EVENTOS DOS BOTÕES DOS PRODUTOS
    // =====================================================

    adminProducts?.addEventListener("click", async function (event) {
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
            await generateExclusiveLink(id);
            return;
        }
    });

    // =====================================================
    // 21. INICIALIZAÇÃO FINAL
    // =====================================================

    updateProductTypeFields();

    try {
        await loadProducts();
        console.log("ALBB REEVENDAS: produtos carregados.");
    } catch (error) {
        console.error("Erro na inicialização dos produtos:", error);
    }

});
