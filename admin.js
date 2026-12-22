
document.addEventListener("DOMContentLoaded", async () => {
    const supabaseReady = window.albbAdminReady;

    if (!supabaseReady) {
        console.error("A ligação administrativa não foi iniciada.");
        return;
    }

    try {
        await supabaseReady;
    } catch (error) {
        console.error("Falha na autenticação administrativa:", error);
        return;
    }

    const supabase = window.albbSupabase;

    if (!supabase) {
        console.error("Cliente Supabase administrativo indisponível.");
        return;
    }

    let products = [];
    let editingProductId = null;
    let selectedImageFile = null;

    const $ = (id) => document.getElementById(id);

    const productForm = $("productForm");
    const productType = $("productType");
    const productMargin = $("productMargin");
    const marginField = $("marginField");
    const marginInformation = $("marginInformation");
    const productImage = $("productImage");
    const imagePreview = $("imagePreview");
    const adminProducts = $("adminProducts");
    const searchProducts = $("searchProducts");
    const saveBtn = $("saveBtn");
    const cancelEdit = $("cancelEdit");
    const formMessage = $("formMessage");

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatAOA(value) {
        return Number(value || 0).toLocaleString("pt-PT", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + " AOA";
    }

    function showMessage(message, type = "success") {
        if (formMessage) {
            formMessage.textContent = message;
            formMessage.className = "form-message " + type;
            formMessage.style.display = "block";
        }

        const toast = $("adminToast");

        if (toast) {
            toast.textContent = message;
            toast.className = "admin-toast " + type;
            toast.style.display = "block";

            setTimeout(() => {
                toast.style.display = "none";
            }, 3500);
        }
    }

    function clearMessage() {
        if (formMessage) {
            formMessage.textContent = "";
            formMessage.style.display = "none";
        }
    }

    function updateMarginField() {
        if (!productType || !marginField) return;

        const exclusive = productType.value === "exclusive";

        marginField.style.display = exclusive ? "block" : "none";

        if (productMargin) {
            productMargin.required = exclusive;
        }

        if (marginInformation) {
            marginInformation.textContent = exclusive
                ? "A margem será calculada sobre o preço do produto. Exemplo: 15% de 100.000 AOA corresponde a 15.000 AOA de ganho."
                : "Os produtos do catálogo continuam a usar a comissão de revenda de 0,50%.";
        }
    }

    function showExclusiveLinkPanel(show) {
        const panel = $("exclusiveLinkPanel");

        if (panel) {
            panel.style.display = show ? "block" : "none";
        }
    }

    async function uploadProductImage(file) {
        if (!file) return null;

        const extension = file.name.split(".").pop().toLowerCase();
        const fileName = `${crypto.randomUUID()}.${extension}`;
        const filePath = `products/${fileName}`;

        const { error } = await supabase.storage
            .from("products")
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false
            });

        if (error) throw error;

        const { data } = supabase.storage
            .from("products")
            .getPublicUrl(filePath);

        return data.publicUrl;
    }

    async function loadProducts() {
        if (!adminProducts) return;

        adminProducts.innerHTML = "<p>A carregar produtos...</p>";

        const { data, error } = await supabase
            .from("products")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            console.error("Erro ao carregar produtos:", error);
            adminProducts.innerHTML =
                "<p class='error-message'>Não foi possível carregar os produtos.</p>";
            return;
        }

        products = data || [];
        renderProducts();
    }

    function resetProductForm() {
        if (productForm) productForm.reset();

        editingProductId = null;
        selectedImageFile = null;

        if (productMargin) productMargin.value = "";
        if (imagePreview) {
            imagePreview.innerHTML = "";
            imagePreview.style.display = "none";
        }

        if (cancelEdit) cancelEdit.style.display = "none";
        if (saveBtn) saveBtn.textContent = "Adicionar produto";

        showExclusiveLinkPanel(false);
        clearMessage();
        updateMarginField();
    }

    async function saveProduct(event) {
        event.preventDefault();
        clearMessage();

        const name = $("productName")?.value.trim();
        const price = Number($("productPrice")?.value);
        const description = $("productDescription")?.value.trim() || "";
        const category = $("productCategory")?.value.trim() || "Geral";
        const active = $("productActive")?.checked ?? true;
        const type = productType?.value || "catalog";
        const margin = type === "exclusive"
            ? Number(productMargin?.value)
            : 0;

        if (!name || !Number.isFinite(price) || price <= 0) {
            showMessage("Preencha correctamente o nome e o preço.", "error");
            return;
        }

        if (type === "exclusive" &&
            (!Number.isFinite(margin) || margin <= 0 || margin > 100)) {
            showMessage("Defina uma margem superior a 0% e até 100%.", "error");
            return;
        }

        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = "A guardar...";
        }

        try {
            let imageUrl = $("productImageUrl")?.value || "";

            if (selectedImageFile) {
                imageUrl = await uploadProductImage(selectedImageFile);
            }

            const productData = {
                name,
                price,
                description,
                category,
                image_url: imageUrl,
                active,
                product_type: type,
                margin_rate: margin,
                updated_at: new Date().toISOString()
            };

            let result;

            if (editingProductId) {
                result = await supabase
                    .from("products")
                    .update(productData)
                    .eq("id", editingProductId)
                    .select()
                    .single();
            } else {
                result = await supabase
                    .from("products")
                    .insert(productData)
                    .select()
                    .single();
            }

            if (result.error) throw result.error;

            const savedProduct = result.data;
            const wasEditing = Boolean(editingProductId);

            resetProductForm();
            await loadProducts();

            showMessage(
                wasEditing
                    ? "Produto actualizado com sucesso."
                    : "Produto criado com sucesso."
            );

            if (savedProduct?.product_type === "exclusive") {
                editProduct(savedProduct.id);
            }

        } catch (error) {
            console.error("Erro ao guardar produto:", error);
            showMessage(
                error.message || "Não foi possível guardar o produto.",
                "error"
            );
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                if (!editingProductId) {
                    saveBtn.textContent = "Adicionar produto";
                }
            }
        }
    }

    function editProduct(id) {
        const product = products.find(item => item.id === id);
        if (!product) return;

        editingProductId = id;

        $("productId").value = product.id;
        $("productName").value = product.name || "";
        $("productPrice").value = product.price || "";
        $("productDescription").value = product.description || "";
        $("productCategory").value = product.category || "Geral";
        $("productActive").checked = product.active !== false;

        if (productType) {
            productType.value = product.product_type || "catalog";
        }

        if (productMargin) {
            productMargin.value = product.margin_rate ?? 0;
        }

        updateMarginField();

        if (product.image_url && imagePreview) {
            imagePreview.innerHTML =
                `<img src="${escapeHTML(product.image_url)}" alt="Imagem do produto">`;
            imagePreview.style.display = "block";
        } else if (imagePreview) {
            imagePreview.innerHTML = "";
            imagePreview.style.display = "none";
        }

        if (cancelEdit) cancelEdit.style.display = "inline-flex";
        if (saveBtn) saveBtn.textContent = "Guardar alterações";

        showExclusiveLinkPanel(product.product_type === "exclusive");

        const section = $("products");
        if (section) section.scrollIntoView({ behavior: "smooth" });
    }

    async function toggleProduct(id) {
        const product = products.find(item => item.id === id);
        if (!product) return;

        const newStatus = !product.active;

        const { error } = await supabase
            .from("products")
            .update({
                active: newStatus,
                updated_at: new Date().toISOString()
            })
            .eq("id", id);

        if (error) {
            console.error("Erro ao alterar estado:", error);
            showMessage("Não foi possível alterar o estado do produto.", "error");
            return;
        }

        showMessage(newStatus ? "Produto activado." : "Produto desactivado.");
        await loadProducts();
    }

    async function deleteProduct(id) {
        const product = products.find(item => item.id === id);
        if (!product) return;

        const confirmed = confirm(
            `Pretende eliminar o produto "${product.name}"? Se já tiver histórico de vendas ou revendas, a base de dados poderá impedir a eliminação.`
        );

        if (!confirmed) return;

        const { error } = await supabase
            .from("products")
            .delete()
            .eq("id", id);

        if (error) {
            console.error("Erro ao eliminar produto:", error);
            showMessage(
                "Não foi possível eliminar. Se o produto tiver histórico, desactive-o em vez de o eliminar.",
                "error"
            );
            return;
        }

        showMessage("Produto eliminado com sucesso.");
        await loadProducts();
    }
    
    function renderProducts() {
        if (!adminProducts) return;

        const search = (searchProducts?.value || "").toLowerCase().trim();

        const filtered = products.filter(product => {
            return (
                (product.name || "").toLowerCase().includes(search) ||
                (product.category || "").toLowerCase().includes(search)
            );
        });

        if (filtered.length === 0) {
            adminProducts.innerHTML =
                "<p class='empty-message'>Nenhum produto encontrado.</p>";
            return;
        }

        adminProducts.innerHTML = filtered.map(product => {
            const exclusive = product.product_type === "exclusive";
            const margin = Number(product.margin_rate || 0);
            const gain = Number(product.price || 0) * margin / 100;

            const image = product.image_url
                ? `<img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.name)}">`
                : `<div class="product-placeholder">Sem imagem</div>`;

            return `
                <article class="admin-product-card">
                    ${image}

                    <div class="product-info">
                        <h3>${escapeHTML(product.name)}</h3>

                        <p class="product-price">
                            ${formatAOA(product.price)}
                        </p>

                        <p class="product-description">
                            ${escapeHTML(product.category || "Geral")}
                        </p>

                        <p>
                            Tipo:
                            <strong>
                                ${exclusive ? "Produto exclusivo" : "Catálogo"}
                            </strong>
                        </p>

                        ${exclusive ? `
                            <p>
                                Margem:
                                <strong>${margin.toFixed(2)}%</strong>
                            </p>
                            <p>
                                Ganho estimado:
                                <strong>${formatAOA(gain)}</strong>
                            </p>
                        ` : `
                            <p>Comissão de revenda: <strong>0,50%</strong></p>
                        `}

                        <span class="status ${product.active ? "active" : "inactive"}">
                            ${product.active ? "Activo" : "Inactivo"}
                        </span>

                        <div class="product-actions">
                            <button
                                type="button"
                                class="edit-product-btn"
                                data-action="edit"
                                data-id="${product.id}">
                                Editar
                            </button>

                            <button
                                type="button"
                                class="toggle-product-btn"
                                data-action="toggle"
                                data-id="${product.id}">
                                ${product.active ? "Desactivar" : "Activar"}
                            </button>

                            <button
                                type="button"
                                class="delete-product-btn"
                                data-action="delete"
                                data-id="${product.id}">
                                Eliminar
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join("");
    }

    async function generateExclusiveLink() {
        const productId = editingProductId;

        if (!productId) {
            showMessage("Guarde primeiro o produto exclusivo.", "error");
            return;
        }

        const product = products.find(item => item.id === productId);

        if (!product || product.product_type !== "exclusive") {
            showMessage("Seleccione um produto exclusivo válido.", "error");
            return;
        }

        if (!product.active) {
            showMessage("Active o produto antes de gerar o link.", "error");
            return;
        }

        if (Number(product.margin_rate) <= 0) {
            showMessage("Configure uma margem válida antes de gerar o link.", "error");
            return;
        }

        const button = $("generateExclusiveLink");
        const result = $("exclusiveLinkResult");
        const urlField = $("exclusiveLinkUrl");

        if (button) {
            button.disabled = true;
            button.textContent = "A gerar link...";
        }

        try {
            const { data, error } = await supabase.rpc(
                "admin_create_exclusive_link",
                {
                    p_product_id: productId
                }
            );

            if (error) throw error;

            if (!data) {
                throw new Error("O Supabase não devolveu o identificador do link.");
            }

            const link = new URL(
                "./produto-exclusivo.html",
                window.location.href
            );

            link.searchParams.set("token", data);

            if (urlField) {
                urlField.value = link.toString();
            }

            if (result) {
                result.style.display = "block";
            }

            const message = $("exclusiveLinkMessage");

            if (message) {
                message.textContent = "Link exclusivo gerado com sucesso.";
            }

            showMessage("Link exclusivo gerado com sucesso.");

        } catch (error) {
            console.error("Erro ao gerar link exclusivo:", error);

            showMessage(
                error.message || "Não foi possível gerar o link exclusivo.",
                "error"
            );
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Gerar link exclusivo";
            }
        }
    }

    async function copyExclusiveLink() {
        const urlField = $("exclusiveLinkUrl");

        if (!urlField || !urlField.value) {
            showMessage("Gere primeiro o link exclusivo.", "error");
            return;
        }

        try {
            await navigator.clipboard.writeText(urlField.value);
            showMessage("Link copiado com sucesso.");
        } catch (error) {
            urlField.select();
            urlField.setSelectionRange(0, urlField.value.length);

            const copied = document.execCommand("copy");

            showMessage(
                copied
                    ? "Link copiado com sucesso."
                    : "Não foi possível copiar automaticamente. Seleccione e copie o link.",
                copied ? "success" : "error"
            );
        }
    }

    function setupNavigation() {
        const menuItems = document.querySelectorAll("[data-section]");
        const sections = document.querySelectorAll(".admin-section");

        menuItems.forEach(item => {
            item.addEventListener("click", () => {
                const sectionId = item.dataset.section;

                menuItems.forEach(menu => menu.classList.remove("active"));
                item.classList.add("active");

                sections.forEach(section => {
                    section.style.display =
                        section.id === sectionId ? "block" : "none";
                });

                if (sectionId === "dashboard") {
                    window.updateALBBDashboard?.();
                }

                if (sectionId === "products") {
                    loadProducts();
                }
            });
        });
    }

    if (productForm) {
        productForm.addEventListener("submit", saveProduct);
    }

    if (productType) {
        productType.addEventListener("change", updateMarginField);
    }

    if (productImage) {
        productImage.addEventListener("change", event => {
            const file = event.target.files?.[0];

            if (!file) return;

            if (!file.type.startsWith("image/")) {
                showMessage("Seleccione um ficheiro de imagem válido.", "error");
                productImage.value = "";
                return;
            }

            selectedImageFile = file;

            if (imagePreview) {
                const previewUrl = URL.createObjectURL(file);

                imagePreview.innerHTML =
                    `<img src="${previewUrl}" alt="Pré-visualização da imagem">`;

                imagePreview.style.display = "block";
            }
        });
    }

    if (cancelEdit) {
        cancelEdit.addEventListener("click", resetProductForm);
    }

    if (searchProducts) {
        searchProducts.addEventListener("input", renderProducts);
    }

    if (adminProducts) {
        adminProducts.addEventListener("click", async event => {
            const button = event.target.closest("button[data-action]");

            if (!button) return;

            const id = button.dataset.id;
            const action = button.dataset.action;

            if (action === "edit") {
                editProduct(id);
            }

            if (action === "toggle") {
                await toggleProduct(id);
            }

            if (action === "delete") {
                await deleteProduct(id);
            }
        });
    }

    const generateButton = $("generateExclusiveLink");

    if (generateButton) {
        generateButton.addEventListener("click", generateExclusiveLink);
    }

    const copyButton = $("copyExclusiveLink");

    if (copyButton) {
        copyButton.addEventListener("click", copyExclusiveLink);
    }

    setupNavigation();

    updateMarginField();
    await loadProducts();

    if (typeof window.updateALBBDashboard === "function") {
        window.updateALBBDashboard();
    }

    console.log("Painel administrativo ALBB REEVENDAS iniciado.");
});
