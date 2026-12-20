/* =========================================
   ALBB REEVENDAS
   ADMINISTRAÇÃO DE PRODUTOS
   VERSÃO 1 — SUPABASE
========================================= */

document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const db = await window.albbAdminReady
        .then(() => window.albbSupabase)
        .catch(() => null);

    const form = document.getElementById("productForm");
    const formMessage = document.getElementById("formMessage");
    const productsContainer = document.getElementById("adminProducts");
    const searchInput = document.getElementById("searchProducts");

    if (!db) {
        if (formMessage) {
            formMessage.textContent =
                "Não foi possível estabelecer ligação com o Supabase.";
        }
        return;
    }

    let products = [];
    let editingId = null;

    const money = value =>
        Number(value || 0).toLocaleString("pt-AO") + " Kz";

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function message(text, type = "success") {
        if (!formMessage) return;

        formMessage.textContent = text;
        formMessage.style.color =
            type === "error" ? "#d94343" : "#159b65";
    }

    function renderProducts() {
        if (!productsContainer) return;

        const search = (searchInput?.value || "").trim().toLowerCase();

        const filtered = products.filter(product => {
            const content = [
                product.name,
                product.category,
                product.description
            ].join(" ").toLowerCase();

            return content.includes(search);
        });

        if (!filtered.length) {
            productsContainer.innerHTML = `
                <div class="empty-state">
                    <p>Nenhum produto encontrado.</p>
                </div>
            `;
            return;
        }

        productsContainer.innerHTML = filtered.map(product => `
            <div class="admin-product-card">
                <div class="admin-product-image">
                    ${
                        product.image_url
                            ? `<img src="${escapeHTML(product.image_url)}"
                                   alt="${escapeHTML(product.name)}">`
                            : `<div class="no-image">Sem imagem</div>`
                    }
                </div>

                <div class="admin-product-info">
                    <h3>${escapeHTML(product.name)}</h3>

                    <p>${escapeHTML(product.category || "Geral")}</p>

                    <strong>${money(product.price)}</strong>

                    <span class="product-status ${
                        product.active ? "active" : "inactive"
                    }">
                        ${product.active ? "Activo" : "Inactivo"}
                    </span>
                </div>

                <div class="admin-product-actions">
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
                </div>
            </div>
        `).join("");
    }

    async function loadProducts() {
        if (productsContainer) {
            productsContainer.innerHTML =
                "<p>A carregar produtos...</p>";
        }

        const { data, error } = await db
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar produtos:", error);
            message("Erro ao carregar produtos: " + error.message, "error");
            return;
        }

        products = data || [];
        renderProducts();
    }

    if (searchInput) {
        searchInput.addEventListener("input", renderProducts);
    }

    await loadProducts();

    // A Parte 2 continua a partir daqui.
});    /* =====================================
       2. CARREGAR IMAGEM PARA O SUPABASE
    ===================================== */

    async function uploadProductImage(file) {
        if (!file) return "";

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            throw new Error("Formato inválido. Use JPG, PNG ou WEBP.");
        }

        if (file.size > 3 * 1024 * 1024) {
            throw new Error("A imagem não pode ultrapassar 3 MB.");
        }

        const extension = file.type.split("/")[1].replace("jpeg", "jpg");
        const fileName =
            "produto-" + Date.now() + "-" +
            Math.random().toString(36).substring(2, 9) +
            "." + extension;

        const { error } = await db.storage
            .from("products")
            .upload(fileName, file, {
                cacheControl: "3600",
                upsert: false,
                contentType: file.type
            });

        if (error) throw error;

        const { data } = db.storage
            .from("products")
            .getPublicUrl(fileName);

        return data.publicUrl;
    }

    /* =====================================
       3. PRÉ-VISUALIZAÇÃO DA IMAGEM
    ===================================== */

    const imageInput = document.getElementById("productImage");
    const imagePreview = document.getElementById("imagePreview");

    if (imageInput && imagePreview) {
        imageInput.addEventListener("change", function () {
            const file = this.files?.[0];

            if (!file) return;

            if (!file.type.startsWith("image/")) {
                message("Seleccione um ficheiro de imagem.", "error");
                this.value = "";
                return;
            }

            const reader = new FileReader();

            reader.onload = event => {
                imagePreview.src = event.target.result;
                imagePreview.style.display = "block";
            };

            reader.readAsDataURL(file);
        });
    }

    /* =====================================
       4. LIMPAR FORMULÁRIO
    ===================================== */

    function resetProductForm() {
        editingId = null;

        if (form) form.reset();

        const idField = document.getElementById("productId");
        const title = document.getElementById("productFormTitle");
        const active = document.getElementById("productActive");

        if (idField) idField.value = "";
        if (title) title.textContent = "Adicionar produto";
        if (active) active.checked = true;

        if (imagePreview) {
            imagePreview.removeAttribute("src");
            imagePreview.style.display = "none";
        }

        const saveBtn = document.getElementById("saveBtn");
        if (saveBtn) saveBtn.textContent = "Guardar produto";

        message("");
    }

    /* =====================================
       5. GUARDAR PRODUTO
    ===================================== */

    if (form) {
        form.addEventListener("submit", async function (event) {
            event.preventDefault();

            const name = document
                .getElementById("productName")?.value.trim();

            const price = Number(
                document.getElementById("productPrice")?.value
            );

            const description = document
                .getElementById("productDescription")?.value.trim();

            const category = document
                .getElementById("productCategory")?.value.trim();

            const active = document
                .getElementById("productActive")?.checked ?? true;

            const file = imageInput?.files?.[0];

            if (!name || !Number.isFinite(price) || price <= 0) {
                message("Preencha o nome e um preço válido.", "error");
                return;
            }

            const saveBtn = document.getElementById("saveBtn");

            if (saveBtn) {
                saveBtn.disabled = true;
                saveBtn.textContent = "A guardar...";
            }

            try {
                let imageUrl = editingId
                    ? products.find(p => p.id === editingId)?.image_url || ""
                    : "";

                if (file) {
                    imageUrl = await uploadProductImage(file);
                }

                const payload = {
                    name,
                    price,
                    description: description || "",
                    category: category || "Geral",
                    image_url: imageUrl,
                    active,
                    updated_at: new Date().toISOString()
                };

                let result;

                if (editingId) {
                    result = await db
                        .from("products")
                        .update(payload)
                        .eq("id", editingId)
                        .select()
                        .single();
                } else {
                    result = await db
                        .from("products")
                        .insert(payload)
                        .select()
                        .single();
                }

                if (result.error) throw result.error;

                message(
                    editingId
                        ? "Produto actualizado com sucesso!"
                        : "Produto criado com sucesso!"
                );

                resetProductForm();
                await loadProducts();

            } catch (error) {
                console.error(error);
                message("Erro: " + error.message, "error");

            } finally {
                if (saveBtn) {
                    saveBtn.disabled = false;
                    saveBtn.textContent = editingId
                        ? "Actualizar produto"
                        : "Guardar produto";
                }
            }
        });
    }

    /* =====================================
       6. EDITAR, ACTIVAR E ELIMINAR
    ===================================== */

    if (productsContainer) {
        productsContainer.addEventListener("click", async function (event) {
            const button = event.target.closest("button[data-id]");
            if (!button) return;

            const id = button.dataset.id;
            const product = products.find(p => p.id === id);

            if (!product) return;

            if (button.classList.contains("edit-product-btn")) {
                editingId = id;

                document.getElementById("productId").value = id;
                document.getElementById("productName").value = product.name;
                document.getElementById("productPrice").value = product.price;
                document.getElementById("productDescription").value =
                    product.description || "";
                document.getElementById("productCategory").value =
                    product.category || "";
                document.getElementById("productActive").checked =
                    product.active;

                if (imagePreview) {
                    if (product.image_url) {
                        imagePreview.src = product.image_url;
                        imagePreview.style.display = "block";
                    } else {
                        imagePreview.removeAttribute("src");
                        imagePreview.style.display = "none";
                    }
                }

                document.getElementById("productFormTitle").textContent =
                    "Editar produto";

                document.getElementById("saveBtn").textContent =
                    "Actualizar produto";

                form.scrollIntoView({ behavior: "smooth" });
                return;
            }

            if (button.classList.contains("toggle-product-btn")) {
                button.disabled = true;

                const { error } = await db
                    .from("products")
                    .update({
                        active: !product.active,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", id);

                button.disabled = false;

                if (error) {
                    message("Erro ao alterar estado: " + error.message, "error");
                    return;
                }

                await loadProducts();
                message("Estado do produto actualizado.");
                return;
            }

            if (button.classList.contains("delete-product-btn")) {
                const confirmed = confirm(
                    "Tem a certeza de que deseja eliminar este produto?"
                );

                if (!confirmed) return;

                button.disabled = true;

                const { error } = await db
                    .from("products")
                    .delete()
                    .eq("id", id);

                if (error) {
                    button.disabled = false;
                    message("Erro ao eliminar: " + error.message, "error");
                    return;
                }

                if (editingId === id) resetProductForm();

                await loadProducts();
                message("Produto eliminado com sucesso.");
            }
        });
    }

    /* =====================================
       7. CANCELAR EDIÇÃO
    ===================================== */

    const cancelButton = document.getElementById("cancelEdit");

    if (cancelButton) {
        cancelButton.addEventListener("click", resetProductForm);
    }
