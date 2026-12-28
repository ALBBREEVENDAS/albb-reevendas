
/* =========================================
   ALBB REEVENDAS
   GESTÃO DE PRODUTOS
   VERSÃO 4 — CATÁLOGO E EXCLUSIVOS
========================================= */

document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const $ = id => document.getElementById(id);

    const form = $("productForm");
    const formMessage = $("formMessage");
    const productsContainer = $("adminProducts");
    const searchInput = $("searchProducts");
    const imageInput = $("productImage");
    const imagePreview = $("imagePreview");
    const saveBtn = $("saveBtn");

    const productIdInput = $("productId");
    const productNameInput = $("productName");
    const productPriceInput = $("productPrice");
    const productDescriptionInput = $("productDescription");
    const productCategoryInput = $("productCategory");
    const productActiveInput = $("productActive");
    const productFormTitle = $("productFormTitle");
    const cancelEditBtn = $("cancelEdit");

    const productTypeInput = $("productType");
    const marginGroup = $("marginGroup");
    const marginRateInput = $("marginRate");
    const estimatedGain = $("estimatedGain");

    const exclusiveLinkPanel = $("exclusiveLinkPanel");
    const exclusiveLinkOutput = $("exclusiveLinkOutput");
    const copyExclusiveLinkBtn = $("copyExclusiveLink");

    let db = null;
    let products = [];
    let editingId = null;
    let selectedImageFile = null;
    let previewObjectUrl = null;

    function message(text, type = "success") {
        if (!formMessage) return;

        formMessage.textContent = text;
        formMessage.className = "form-message " + type;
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

    function money(value) {
        return Number(value || 0).toLocaleString("pt-AO", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function formatDate(value) {
        if (!value) return "Data não disponível";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Data não disponível";
        }

        return date.toLocaleString("pt-AO");
    }

    function generateFileName(file) {
        const extensions = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp"
        };

        const extension = extensions[file.type];

        if (!extension) {
            throw new Error("Formato de imagem não permitido.");
        }

        const uniqueId = window.crypto?.randomUUID
            ? window.crypto.randomUUID()
            : Date.now() + "-" + Math.random().toString(36).slice(2);

        return "produto-" + uniqueId + "." + extension;
    }

    function updateMarginField() {
        const isExclusive = productTypeInput.value === "exclusive";

        marginGroup.style.display = isExclusive ? "block" : "none";
        marginRateInput.required = isExclusive;

        if (!isExclusive) {
            marginRateInput.value = "";
        }

        updateEstimatedGain();
    }

    function updateEstimatedGain() {
        const price = Number(productPriceInput.value || 0);
        const rate = Number(marginRateInput.value || 0);

        const gain = price * rate / 100;

        estimatedGain.textContent =
            "Ganho estimado: " + money(gain);
    }

    function showExclusiveLinkPanel(url) {
        exclusiveLinkOutput.value = url;
        exclusiveLinkPanel.style.display = "block";

        exclusiveLinkPanel.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    function hideExclusiveLinkPanel() {
        exclusiveLinkOutput.value = "";
        exclusiveLinkPanel.style.display = "none";
    }

    function isExclusiveExpired(product) {
        if (!product.created_at) return true;

        const createdAt = new Date(product.created_at).getTime();

        if (!Number.isFinite(createdAt)) return true;

        const twelveHours = 12 * 60 * 60 * 1000;

        return Date.now() >= createdAt + twelveHours;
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

    if (
        !form ||
        !formMessage ||
        !productsContainer ||
        !searchInput ||
        !imageInput ||
        !imagePreview ||
        !saveBtn ||
        !productTypeInput ||
        !marginGroup ||
        !marginRateInput ||
        !estimatedGain ||
        !exclusiveLinkPanel ||
        !exclusiveLinkOutput
    ) {
        console.error("Elementos da página de produtos não encontrados.");
        return;
    }

    try {
        if (!window.albbAdminReady) {
            throw new Error(
                "O sistema de autenticação não foi iniciado."
            );
        }

        await window.albbAdminReady;

        db = window.albbSupabase;

        if (!db) {
            throw new Error(
                "Ligação ao Supabase não encontrada."
            );
        }

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData?.session?.user) {
            throw new Error(
                "Sessão administrativa não encontrada. Inicie sessão novamente."
            );
        }

        console.log("Ligação administrativa ao Supabase estabelecida.");

    } catch (error) {
        console.error("Erro de autenticação:", error);
        message("Erro na ligação: " + error.message, "error");
        return;
    }

    async function loadProducts() {
        productsContainer.innerHTML =
            '<p class="empty-state">A carregar produtos...</p>';

        const { data, error } = await db
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar produtos:", error);

            productsContainer.innerHTML =
                '<p class="empty-state">Não foi possível carregar os produtos.</p>';

            message(
                "Erro ao carregar produtos: " + error.message,
                "error"
            );

            return false;
        }

        products = data || [];

        renderProducts();

        return true;
    }

    function renderProducts() {
        const search = (searchInput.value || "")
            .trim()
            .toLowerCase();

        const filtered = products.filter(product => {
            const content = [
                product.name,
                product.category,
                product.description,
                product.product_type
            ].join(" ").toLowerCase();

            return content.includes(search);
        });

        if (!filtered.length) {
            productsContainer.innerHTML =
                '<p class="empty-state">Nenhum produto encontrado.</p>';
            return;
        }

        productsContainer.innerHTML = filtered.map(product => {
            const isExclusive = product.product_type === "exclusive";
            const typeLabel = isExclusive
                ? "Produto exclusivo"
                : "Produto de catálogo";

            const statusLabel = product.active ? "Activo" : "Inactivo";

            const margin = Number(product.margin_rate || 0);
            const gain = Number(product.price || 0) * margin / 100;

            const exclusiveInfo = isExclusive
                ? `
                    <p class="product-description">
                        Margem: ${margin.toFixed(2)}%
                        <br>
                        Ganho estimado: ${money(gain)}
                    </p>
                    <p class="product-description">
                        ${isExclusiveExpired(product)
                            ? "Prazo de 12 horas expirado."
                            : "Prazo de revenda: 12 horas desde a criação."}
                    </p>
                `
                : "";

            const linkButton = isExclusive
                ? `
                    <button
                        type="button"
                        class="exclusive-btn generate-exclusive-link-btn"
                        data-id="${escapeHTML(product.id)}"
                        ${!product.active || isExclusiveExpired(product) ? "disabled" : ""}>
                        Gerar link
                    </button>
                `
                : "";

            return `
                <article class="admin-product-card">

                    ${
                        product.image_url
                        ? `
                            <img
                                src="${escapeHTML(product.image_url)}"
                                alt="${escapeHTML(product.name)}"
                                loading="lazy"
                            >
                        `
                        : `
                            <div class="product-placeholder">
                                Sem imagem
                            </div>
                        `
                    }

                    <div class="product-info">

                        <h3>${escapeHTML(product.name)}</h3>

                        <span class="product-type ${isExclusive ? "exclusive" : ""}">
                            ${typeLabel}
                        </span>

                        <span class="status ${product.active ? "active" : "inactive"}">
                            ${statusLabel}
                        </span>

                        <p>${escapeHTML(product.category || "Geral")}</p>

                        <p class="product-price">
                            ${money(product.price)}
                        </p>

                        <p class="product-description">
                            ${escapeHTML(product.description || "")}
                        </p>

                        ${exclusiveInfo}

                        <div class="product-actions">

                            <button
                                type="button"
                                class="edit-product-btn"
                                data-id="${escapeHTML(product.id)}">
                                Editar
                            </button>

                            ${linkButton}

                            <button
                                type="button"
                                class="toggle-product-btn"
                                data-id="${escapeHTML(product.id)}">
                                ${product.active ? "Desactivar" : "Activar"}
                            </button>

                            <button
                                type="button"
                                class="delete-btn delete-product-btn"
                                data-id="${escapeHTML(product.id)}">
                                Eliminar
                            </button>

                        </div>

                    </div>
                </article>
            `;
        }).join("");
    }
    
    async function uploadImage(file) {
        if (!file) return "";

        const fileName = generateFileName(file);

        const { data, error } = await db.storage
            .from("products")
            .upload(fileName, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) {
            throw new Error(
                "Erro ao enviar imagem: " + error.message
            );
        }

        if (!data?.path) {
            throw new Error(
                "O Supabase não confirmou o envio da imagem."
            );
        }

        const { data: publicData } = db.storage
            .from("products")
            .getPublicUrl(data.path);

        if (!publicData?.publicUrl) {
            throw new Error(
                "Não foi possível obter o endereço público da imagem."
            );
        }

        return publicData.publicUrl;
    }

    function resetForm() {
        form.reset();

        editingId = null;
        selectedImageFile = null;

        if (productIdInput) {
            productIdInput.value = "";
        }

        productTypeInput.value = "catalog";
        productActiveInput.checked = true;

        productFormTitle.textContent = "Adicionar novo produto";

        imagePreview.innerHTML = "";
        imagePreview.style.display = "none";

        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }

        saveBtn.textContent = "Guardar produto";
        saveBtn.disabled = false;

        updateMarginField();
        hideExclusiveLinkPanel();
    }

    function validateProduct() {
        const name = productNameInput.value.trim();
        const price = Number(productPriceInput.value);
        const type = productTypeInput.value;
        const margin = Number(marginRateInput.value);

        if (!name) {
            throw new Error("Introduza o nome do produto.");
        }

        if (!Number.isFinite(price) || price <= 0) {
            throw new Error("Introduza um preço válido e superior a zero.");
        }

        if (!["catalog", "exclusive"].includes(type)) {
            throw new Error("Seleccione um tipo de produto válido.");
        }

        if (type === "exclusive") {
            if (
                !Number.isFinite(margin) ||
                margin <= 0 ||
                margin > 100
            ) {
                throw new Error(
                    "A margem do produto exclusivo deve ser superior a 0% e não ultrapassar 100%."
                );
            }
        }

        if (selectedImageFile) {
            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(selectedImageFile.type)) {
                throw new Error("Utilize uma imagem JPG, PNG ou WEBP.");
            }

            if (selectedImageFile.size > 3 * 1024 * 1024) {
                throw new Error("A imagem não pode ultrapassar 3 MB.");
            }
        }

        return {
            name,
            price,
            type,
            margin: type === "exclusive" ? margin : 0
        };
    }

    async function saveProduct(event) {
        event.preventDefault();

        let values;

        try {
            values = validateProduct();
        } catch (error) {
            message(error.message, "error");
            return;
        }

        const currentEditingId = editingId;
        const isNewProduct = !currentEditingId;

        saveBtn.disabled = true;
        saveBtn.textContent = "A guardar...";

        try {
            let imageUrl = "";

            if (currentEditingId) {
                const existingProduct = products.find(
                    product => product.id === currentEditingId
                );

                if (!existingProduct) {
                    throw new Error(
                        "O produto que pretende editar não foi encontrado."
                    );
                }

                imageUrl = existingProduct.image_url || "";
            }

            if (selectedImageFile) {
                imageUrl = await uploadImage(selectedImageFile);
            }

            const payload = {
                name: values.name,
                price: values.price,
                description: productDescriptionInput.value.trim(),
                category: productCategoryInput.value.trim() || "Geral",
                image_url: imageUrl,
                active: productActiveInput.checked,
                product_type: values.type,
                margin_rate: values.margin,
                updated_at: new Date().toISOString()
            };

            let result;

            if (currentEditingId) {
                result = await db
                    .from("products")
                    .update(payload)
                    .eq("id", currentEditingId)
                    .select("*")
                    .single();
            } else {
                result = await db
                    .from("products")
                    .insert(payload)
                    .select("*")
                    .single();
            }

            if (result.error) {
                throw result.error;
            }

            if (!result.data?.id) {
                throw new Error(
                    "O Supabase não confirmou o registo do produto."
                );
            }

            const savedProduct = result.data;

            console.log("Produto confirmado no Supabase:", savedProduct);

            resetForm();

            await loadProducts();

            message(
                currentEditingId
                    ? "Produto actualizado com sucesso."
                    : "Produto criado com sucesso.",
                "success"
            );

            /*
             * Para um produto exclusivo acabado de criar,
             * gerar automaticamente o primeiro link público.
             */
            if (
                isNewProduct &&
                savedProduct.product_type === "exclusive" &&
                savedProduct.active
            ) {
                await generateExclusiveLink(savedProduct.id);
            }

        } catch (error) {
            console.error("Erro ao guardar produto:", error);

            message(
                "Falha ao guardar produto: " + error.message,
                "error"
            );

        } finally {
            saveBtn.disabled = false;

            saveBtn.textContent = editingId
                ? "Actualizar produto"
                : "Guardar produto";
        }
    }

    function editProduct(product) {
        editingId = product.id;

        productIdInput.value = product.id;
        productNameInput.value = product.name || "";
        productPriceInput.value = product.price || "";

        productDescriptionInput.value =
            product.description || "";

        productCategoryInput.value =
            product.category || "";

        productActiveInput.checked =
            product.active !== false;

        productTypeInput.value =
            product.product_type === "exclusive"
                ? "exclusive"
                : "catalog";

        marginRateInput.value =
            product.margin_rate || "";

        productFormTitle.textContent = "Editar produto";
        saveBtn.textContent = "Actualizar produto";

        updateMarginField();

        if (product.image_url) {
            imagePreview.innerHTML = `
                <img
                    src="${escapeHTML(product.image_url)}"
                    alt="Imagem actual do produto"
                >
            `;

            imagePreview.style.display = "block";
        } else {
            imagePreview.innerHTML = "";
            imagePreview.style.display = "none";
        }

        hideExclusiveLinkPanel();

        form.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    async function toggleProduct(product) {
        const newStatus = !product.active;

        const confirmed = window.confirm(
            `Confirma que pretende ${newStatus ? "activar" : "desactivar"} este produto?`
        );

        if (!confirmed) return;

        const { data, error } = await db
            .from("products")
            .update({
                active: newStatus,
                updated_at: new Date().toISOString()
            })
            .eq("id", product.id)
            .select("id")
            .single();

        if (error) throw error;

        if (!data?.id) {
            throw new Error("O Supabase não confirmou a alteração.");
        }

        message(
            newStatus
                ? "Produto activado com sucesso."
                : "Produto desactivado com sucesso.",
            "success"
        );

        await loadProducts();
    }

    async function deleteProduct(product) {
        const confirmed = window.confirm(
            "Deseja realmente eliminar este produto? Se já existir histórico de revendas, a base de dados poderá impedir a eliminação. Nesse caso, desactive o produto."
        );

        if (!confirmed) return;

        const { data, error } = await db
            .from("products")
            .delete()
            .eq("id", product.id)
            .select("id")
            .maybeSingle();

        if (error) throw error;

        if (!data?.id) {
            throw new Error(
                "O Supabase não confirmou a eliminação do produto."
            );
        }

        if (editingId === product.id) {
            resetForm();
        }

        message("Produto eliminado com sucesso.", "success");

        await loadProducts();
    }
    
    async function generateExclusiveLink(productId) {
        const product = products.find(
            item => item.id === productId
        );

        if (!product) {
            message("Produto não encontrado.", "error");
            return;
        }

        if (product.product_type !== "exclusive") {
            message("Este produto não é exclusivo.", "error");
            return;
        }

        if (!product.active) {
            message("Active o produto antes de gerar o link.", "error");
            return;
        }

        if (isExclusiveExpired(product)) {
            message(
                "O prazo de 12 horas deste produto já expirou. Crie um novo produto exclusivo para disponibilizar outro link.",
                "error"
            );
            return;
        }

        try {
            message("A gerar link exclusivo...", "success");

            const { data, error } = await db.rpc(
                "admin_create_exclusive_link",
                {
                    p_product_id: productId
                }
            );

            if (error) throw error;

            const linkId = typeof data === "string"
                ? data
                : data?.id;

            if (!linkId) {
                throw new Error(
                    "A base de dados não devolveu o identificador do link."
                );
            }

            const { data: linkData, error: linkError } = await db
                .from("resale_links")
                .select("token")
                .eq("id", linkId)
                .eq("link_type", "exclusive")
                .maybeSingle();

            if (linkError) throw linkError;

            if (!linkData?.token) {
                throw new Error(
                    "Não foi possível localizar o token do link exclusivo."
                );
            }

            const publicUrl = getExclusivePublicUrl(linkData.token);

            showExclusiveLinkPanel(publicUrl);

            message(
                "Link exclusivo criado com sucesso. Partilhe-o antes de terminar o prazo de 12 horas.",
                "success"
            );

            return publicUrl;

        } catch (error) {
            console.error("Erro ao gerar link exclusivo:", error);

            message(
                "Não foi possível gerar o link: " + error.message,
                "error"
            );

            return null;
        }
    }

    async function copyExclusiveLink() {
        const url = exclusiveLinkOutput.value;

        if (!url) {
            message("Não existe nenhum link para copiar.", "error");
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
                    throw new Error("Cópia automática indisponível.");
                }
            }

            message("Link copiado com sucesso.", "success");

        } catch (error) {
            console.error("Erro ao copiar link:", error);

            exclusiveLinkOutput.focus();
            exclusiveLinkOutput.select();

            message(
                "Não foi possível copiar automaticamente. Seleccione e copie o link manualmente.",
                "error"
            );
        }
    }

    /* PESQUISA */

    searchInput.addEventListener("input", renderProducts);

    /* TIPO DE PRODUTO E CÁLCULO DE MARGEM */

    productTypeInput.addEventListener("change", updateMarginField);

    productPriceInput.addEventListener("input", updateEstimatedGain);

    marginRateInput.addEventListener("input", updateEstimatedGain);

    /* PRÉ-VISUALIZAÇÃO DA IMAGEM */

    imageInput.addEventListener("change", function () {
        const file = this.files?.[0];

        selectedImageFile = null;

        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            message(
                "Utilize uma imagem JPG, PNG ou WEBP.",
                "error"
            );

            this.value = "";
            return;
        }

        if (file.size > 3 * 1024 * 1024) {
            message(
                "A imagem não pode ultrapassar 3 MB.",
                "error"
            );

            this.value = "";
            return;
        }

        selectedImageFile = file;
        previewObjectUrl = URL.createObjectURL(file);

        imagePreview.innerHTML = `
            <img
                src="${previewObjectUrl}"
                alt="Pré-visualização do produto"
            >
        `;

        imagePreview.style.display = "block";
    });

    /* FORMULÁRIO */

    form.addEventListener("submit", saveProduct);

    cancelEditBtn?.addEventListener("click", function () {
        resetForm();
        message("Formulário limpo.", "success");
    });

    /* COPIAR LINK */

    copyExclusiveLinkBtn?.addEventListener(
        "click",
        copyExclusiveLink
    );

    /* ACÇÕES DOS PRODUTOS */

    productsContainer.addEventListener("click", async function (event) {
        const button = event.target.closest("button[data-id]");

        if (!button) return;

        const id = button.dataset.id;

        const product = products.find(
            item => item.id === id
        );

        if (!product) {
            message("Produto não encontrado.", "error");
            return;
        }

        if (button.disabled) return;

        button.disabled = true;

        try {
            if (button.classList.contains("edit-product-btn")) {
                editProduct(product);
                return;
            }

            if (button.classList.contains("toggle-product-btn")) {
                await toggleProduct(product);
                return;
            }

            if (button.classList.contains("delete-product-btn")) {
                await deleteProduct(product);
                return;
            }

            if (button.classList.contains("generate-exclusive-link-btn")) {
                await generateExclusiveLink(product.id);
                return;
            }

        } catch (error) {
            console.error("Erro na operação do produto:", error);

            message(
                "Operação não concluída: " + error.message,
                "error"
            );

        } finally {
            button.disabled = false;
        }
    });

    /* INICIALIZAÇÃO */

    updateMarginField();

    hideExclusiveLinkPanel();

    console.log(
        "ALBB REEVENDAS — Gestão de produtos V4 iniciada."
    );

    await loadProducts();

});
