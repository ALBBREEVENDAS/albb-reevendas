
/* =========================================
   ALBB REEVENDAS
   GESTÃO DE PRODUTOS
   VERSÃO 2 — SUPABASE
========================================= */

document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const form = document.getElementById("productForm");
    const formMessage = document.getElementById("formMessage");
    const productsContainer = document.getElementById("adminProducts");
    const searchInput = document.getElementById("searchProducts");
    const imageInput = document.getElementById("productImage");
    const imagePreview = document.getElementById("imagePreview");
    const saveBtn = document.getElementById("saveBtn");

    let db = null;
    let products = [];
    let editingId = null;

    function message(text, type = "success") {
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

    /* 1. LIGAÇÃO AO SUPABASE */

    try {
        if (!window.albbAdminReady) {
            throw new Error("O sistema de autenticação não foi iniciado.");
        }

        await window.albbAdminReady;
        db = window.albbSupabase;

        if (!db) {
            throw new Error("Ligação ao Supabase não encontrada.");
        }

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData.session) {
            throw new Error("Sessão administrativa não encontrada.");
        }

    } catch (error) {
        console.error("Ligação:", error);
        message(error.message, "error");
        return;
    }

    /* 2. CARREGAR PRODUTOS */

    async function loadProducts() {
        productsContainer.innerHTML =
            '<p class="empty-state">A carregar produtos...</p>';

        const { data, error } = await db
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro Supabase:", error);
            productsContainer.innerHTML =
                '<p class="empty-state">Erro ao carregar produtos.</p>';
            message(error.message, "error");
            return false;
        }

        products = data || [];
        renderProducts();

        return true;
    }

    /* 3. MOSTRAR PRODUTOS */

    function renderProducts() {
        const search = (searchInput.value || "").trim().toLowerCase();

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
                    ? `<img src="${escapeHTML(product.image_url)}"
                            alt="${escapeHTML(product.name)}">`
                    : `<div class="product-placeholder">Sem imagem</div>`
                }

                <div class="product-info">
                    <h3>${escapeHTML(product.name)}</h3>

                    <p>${escapeHTML(product.category || "Geral")}</p>

                    <p class="product-price">${money(product.price)}</p>

                    <p class="product-description">
                        ${escapeHTML(product.description || "")}
                    </p>

                    <span class="status ${product.active ? "active" : "inactive"}">
                        ${product.active ? "Activo" : "Inactivo"}
                    </span>

                    <div class="product-actions">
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
                            class="delete-btn delete-product-btn"
                            data-id="${escapeHTML(product.id)}">
                            Eliminar
                        </button>
                    </div>
                </div>
            </article>
        `).join("");
    }

    searchInput.addEventListener("input", renderProducts);

    /* 4. PRÉ-VISUALIZAÇÃO */

    imageInput.addEventListener("change", function () {
        const file = this.files[0];

        if (!file) return;

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            message("Utilize uma imagem JPG, PNG ou WEBP.", "error");
            this.value = "";
            return;
        }

        if (file.size > 3 * 1024 * 1024) {
            message("A imagem não pode ultrapassar 3 MB.", "error");
            this.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = function (event) {
            imagePreview.innerHTML =
                `<img src="${event.target.result}" alt="Pré-visualização">`;
            imagePreview.style.display = "block";
        };

        reader.readAsDataURL(file);
    });

    /* 5. ENVIAR IMAGEM */

    async function uploadImage(file) {
        if (!file) return "";

        const extension = file.type.split("/")[1].replace("jpeg", "jpg");
        const fileName =
            "produto-" + crypto.randomUUID() + "." + extension;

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

        if (!data?.publicUrl) {
            throw new Error("Não foi possível obter o endereço da imagem.");
        }

        return data.publicUrl;
    }

    /* 6. LIMPAR FORMULÁRIO */

    function resetForm() {
        form.reset();
        editingId = null;

        document.getElementById("productId").value = "";
        document.getElementById("productFormTitle").textContent =
            "Adicionar novo produto";

        document.getElementById("productActive").checked = true;

        imagePreview.innerHTML = "";
        imagePreview.style.display = "none";

        saveBtn.textContent = "Guardar produto";
        saveBtn.disabled = false;
    }

    document.getElementById("cancelEdit").addEventListener("click", function () {
        resetForm();
        message("");
    });

    /* 7. GUARDAR PRODUTO */

    form.addEventListener("submit", async function (event) {
        event.preventDefault();

        const name = document.getElementById("productName").value.trim();
        const price = Number(document.getElementById("productPrice").value);
        const description =
            document.getElementById("productDescription").value.trim();
        const category =
            document.getElementById("productCategory").value.trim();
        const active =
            document.getElementById("productActive").checked;
        const file = imageInput.files[0];

        if (!name || !Number.isFinite(price) || price <= 0) {
            message("Introduza um nome e um preço válido.", "error");
            return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = "A guardar...";

        try {
            let imageUrl = "";

            if (editingId) {
                imageUrl =
                    products.find(p => p.id === editingId)?.image_url || "";
            }

            if (file) {
                imageUrl = await uploadImage(file);
            }

            const payload = {
                name,
                price,
                description,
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
                    .select("*")
                    .single();
            } else {
                result = await db
                    .from("products")
                    .insert(payload)
                    .select("*")
                    .single();
            }

            if (result.error) throw result.error;

            if (!result.data || !result.data.id) {
                throw new Error("O Supabase não confirmou o registo do produto.");
            }

            message(
                editingId
                    ? "Produto actualizado e confirmado no Supabase!"
                    : "Produto guardado e confirmado no Supabase!"
            );

            resetForm();

            await loadProducts();

        } catch (error) {
            console.error("Erro ao guardar:", error);
            message("Falha ao guardar produto: " + error.message, "error");

        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = editingId
                ? "Actualizar produto"
                : "Guardar produto";
        }
    });

    /* 8. EDITAR, ACTIVAR E ELIMINAR */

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
            document.getElementById("productActive").checked = product.active;

            document.getElementById("productFormTitle").textContent =
                "Editar produto";

            saveBtn.textContent = "Actualizar produto";

            if (product.image_url) {
                imagePreview.innerHTML =
                    `<img src="${escapeHTML(product.image_url)}" alt="Imagem actual">`;
                imagePreview.style.display = "block";
            } else {
                imagePreview.innerHTML = "";
                imagePreview.style.display = "none";
            }

            form.scrollIntoView({ behavior: "smooth" });
            return;
        }

        button.disabled = true;

        try {
            if (button.classList.contains("toggle-product-btn")) {
                const { error } = await db
                    .from("products")
                    .update({
                        active: !product.active,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", id)
                    .select("id")
                    .single();

                if (error) throw error;

                message("Estado do produto actualizado.");
            }

            if (button.classList.contains("delete-product-btn")) {
                if (!confirm("Deseja realmente eliminar este produto?")) {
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
                if (!data) throw new Error("A eliminação não foi confirmada.");

                if (editingId === id) resetForm();

                message("Produto eliminado com sucesso.");
            }

            await loadProducts();

        } catch (error) {
            console.error(error);
            message("Operação não concluída: " + error.message, "error");

        } finally {
            button.disabled = false;
        }
    });

    /* 9. INICIALIZAÇÃO */

    await loadProducts();

});
