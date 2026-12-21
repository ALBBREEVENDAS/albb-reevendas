
/* =========================================
   ALBB REEVENDAS
   GESTÃO DE PRODUTOS
   VERSÃO 3 — SUPABASE CORRIGIDA
========================================= */

document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    /* 1. ELEMENTOS DA PÁGINA */

    const form = document.getElementById("productForm");
    const formMessage = document.getElementById("formMessage");
    const productsContainer = document.getElementById("adminProducts");
    const searchInput = document.getElementById("searchProducts");
    const imageInput = document.getElementById("productImage");
    const imagePreview = document.getElementById("imagePreview");
    const saveBtn = document.getElementById("saveBtn");

    const productIdInput = document.getElementById("productId");
    const productNameInput = document.getElementById("productName");
    const productPriceInput = document.getElementById("productPrice");
    const productDescriptionInput = document.getElementById("productDescription");
    const productCategoryInput = document.getElementById("productCategory");
    const productActiveInput = document.getElementById("productActive");
    const productFormTitle = document.getElementById("productFormTitle");
    const cancelEditBtn = document.getElementById("cancelEdit");

    let db = null;
    let products = [];
    let editingId = null;

    /* 2. FUNÇÕES AUXILIARES */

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
        return Number(value || 0).toLocaleString("pt-AO") + " AOA";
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

    /* 3. VALIDAR ELEMENTOS */

    if (
        !form ||
        !formMessage ||
        !productsContainer ||
        !searchInput ||
        !imageInput ||
        !imagePreview ||
        !saveBtn
    ) {
        console.error("Elementos da página de produtos não encontrados.");
        return;
    }

    /* 4. LIGAÇÃO AO SUPABASE */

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

        console.log("SESSÃO:", sessionData);
        console.log("ERRO DA SESSÃO:", sessionError);
        console.log(
            "UTILIZADOR:",
            sessionData?.session?.user?.id
        );

        if (sessionError) {
            throw sessionError;
        }

        if (!sessionData?.session?.user) {
            throw new Error(
                "Sessão administrativa não encontrada. Inicie sessão novamente."
            );
        }

        console.log("Ligação ao Supabase estabelecida.");

    } catch (error) {
        console.error("Erro de autenticação:", error);
        message(
            "Erro na ligação: " + error.message,
            "error"
        );
        return;
    }

    /* 5. CARREGAR PRODUTOS */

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

        console.log(
            "Produtos recebidos do Supabase:",
            products.length
        );

        renderProducts();

        return true;
    }

    /* 6. MOSTRAR PRODUTOS */

    function renderProducts() {
        const search = (searchInput.value || "")
            .trim()
            .toLowerCase();

        const filtered = products.filter(product => {
            const content = [
                product.name,
                product.category,
                product.description
            ].join(" ").toLowerCase();

            return content.includes(search);
        });

        if (!filtered.length) {
            productsContainer.innerHTML =
                '<p class="empty-state">Nenhum produto encontrado.</p>';
            return;
        }

        productsContainer.innerHTML = filtered.map(product => `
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

                    <p>${escapeHTML(product.category || "Geral")}</p>

                    <p class="product-price">
                        ${money(product.price)}
                    </p>

                    <p class="product-description">
                        ${escapeHTML(product.description || "")}
                    </p>

                    <span class="status ${product.active ? "active" : "inactive"}">
                        ${product.active ? "Activo" : "Inactivo"}
                    </span>

                    <div class="product-actions">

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
                            class="delete-btn delete-product-btn"
                            data-id="${escapeHTML(product.id)}"
                        >
                            Eliminar
                        </button>

                    </div>

                </div>
            </article>
        `).join("");
    }

    searchInput.addEventListener("input", renderProducts);

    /* 7. PRÉ-VISUALIZAÇÃO DA IMAGEM */

    imageInput.addEventListener("change", function () {
        const file = this.files[0];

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

        const reader = new FileReader();

        reader.onload = function (event) {
            imagePreview.innerHTML = `
                <img
                    src="${event.target.result}"
                    alt="Pré-visualização"
                >
            `;

            imagePreview.style.display = "block";
        };

        reader.onerror = function () {
            message(
                "Não foi possível pré-visualizar a imagem.",
                "error"
            );
        };

        reader.readAsDataURL(file);
    });

    /* 8. ENVIAR IMAGEM PARA O STORAGE */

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

    /* 9. LIMPAR FORMULÁRIO */

    function resetForm() {
        form.reset();

        editingId = null;

        if (productIdInput) {
            productIdInput.value = "";
        }

        if (productFormTitle) {
            productFormTitle.textContent =
                "Adicionar novo produto";
        }

        if (productActiveInput) {
            productActiveInput.checked = true;
        }

        imagePreview.innerHTML = "";
        imagePreview.style.display = "none";

        saveBtn.textContent = "Guardar produto";
        saveBtn.disabled = false;
    }

    if (cancelEditBtn) {
        cancelEditBtn.addEventListener("click", function () {
            resetForm();
            message("");
        });
    }

    /* 10. GUARDAR OU ACTUALIZAR PRODUTO */

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = productNameInput.value.trim();

        const price = Number(
            productPriceInput.value
        );

        const description =
            productDescriptionInput.value.trim();

        const category =
            productCategoryInput.value.trim();

        const active =
            productActiveInput.checked;

        const file = imageInput.files[0];

        if (!name) {
            message(
                "Introduza o nome do produto.",
                "error"
            );
            return;
        }

        if (!Number.isFinite(price) || price <= 0) {
            message(
                "Introduza um preço válido e superior a zero.",
                "error"
            );
            return;
        }

        if (file) {
            if (
                !["image/jpeg", "image/png", "image/webp"].includes(file.type)
            ) {
                message(
                    "Formato de imagem inválido.",
                    "error"
                );
                return;
            }

            if (file.size > 3 * 1024 * 1024) {
                message(
                    "A imagem não pode ultrapassar 3 MB.",
                    "error"
                );
                return;
            }
        }

        const currentEditingId = editingId;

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

            if (file) {
                imageUrl = await uploadImage(file);
            }

            const payload = {
                name: name,
                price: price,
                description: description,
                category: category || "Geral",
                image_url: imageUrl,
                active: active,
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

            if (!result.data || !result.data.id) {
                throw new Error(
                    "O Supabase não confirmou o registo do produto."
                );
            }

            console.log(
                "PRODUTO CONFIRMADO NO SUPABASE:",
                result.data
            );

            resetForm();

            message(
                currentEditingId
                    ? "Produto actualizado e confirmado no Supabase!"
                    : "Produto criado e confirmado no Supabase!"
            );

            await loadProducts();

        } catch (error) {
            console.error(
                "ERRO AO GUARDAR PRODUTO:",
                error
            );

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
    });

    /* 11. EDITAR, ACTIVAR E ELIMINAR */

    productsContainer.addEventListener("click", async function (event) {

        const button = event.target.closest("button[data-id]");

        if (!button) return;

        const id = button.dataset.id;

        const product = products.find(
            item => item.id === id
        );

        if (!product) return;

        /* EDITAR */

        if (button.classList.contains("edit-product-btn")) {

            editingId = id;

            productIdInput.value = id;
            productNameInput.value = product.name;
            productPriceInput.value = product.price;

            productDescriptionInput.value =
                product.description || "";

            productCategoryInput.value =
                product.category || "";

            productActiveInput.checked =
                product.active;

            productFormTitle.textContent =
                "Editar produto";

            saveBtn.textContent =
                "Actualizar produto";

            if (product.image_url) {
                imagePreview.innerHTML = `
                    <img
                        src="${escapeHTML(product.image_url)}"
                        alt="Imagem actual"
                    >
                `;

                imagePreview.style.display = "block";

            } else {

                imagePreview.innerHTML = "";
                imagePreview.style.display = "none";

            }

            form.scrollIntoView({
                behavior: "smooth"
            });

            return;
        }

        /* ACTIVAR / DESACTIVAR / ELIMINAR */

        button.disabled = true;

        try {

            /* ACTIVAR OU DESACTIVAR */

            if (button.classList.contains("toggle-product-btn")) {

                const { data, error } = await db
                    .from("products")
                    .update({
                        active: !product.active,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", id)
                    .select("id")
                    .single();

                if (error) throw error;

                if (!data?.id) {
                    throw new Error(
                        "O Supabase não confirmou a alteração."
                    );
                }

                message(
                    product.active
                        ? "Produto desactivado com sucesso."
                        : "Produto activado com sucesso."
                );
            }

            /* ELIMINAR */

            if (button.classList.contains("delete-product-btn")) {

                const confirmed = confirm(
                    "Deseja realmente eliminar este produto?"
                );

                if (!confirmed) {
                    button.disabled = false;
                    return;
                }

                const { data, error } = await db
                    .from("products")
                    .delete()
                    .eq("id", id)
                    .select("id")
                    .single();

                if (error) throw error;

                if (!data?.id) {
                    throw new Error(
                        "O Supabase não confirmou a eliminação."
                    );
                }

                if (editingId === id) {
                    resetForm();
                }

                message(
                    "Produto eliminado com sucesso."
                );
            }

            await loadProducts();

        } catch (error) {

            console.error(
                "ERRO NA OPERAÇÃO:",
                error
            );

            message(
                "Operação não concluída: " + error.message,
                "error"
            );

        } finally {

            button.disabled = false;

        }
    });

    /* 12. INICIALIZAÇÃO */

    console.log(
        "ALBB REEVENDAS — Gestão de produtos iniciada."
    );

    await loadProducts();

});
