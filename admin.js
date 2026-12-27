document.addEventListener("DOMContentLoaded", async () => {
    "use strict";

    const $ = id => document.getElementById(id);

    try {
        if (!window.albbAdminReady) {
            throw new Error("Ligação administrativa não iniciada.");
        }

        await window.albbAdminReady;

        const supabase = window.albbSupabase;

        if (!supabase) {
            throw new Error("Cliente Supabase indisponível.");
        }

        let products = [];
        let users = [];
        let editingProductId = null;
        let selectedImageFile = null;
        let previewObjectUrl = null;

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

        // ==========================================
        // FUNÇÕES AUXILIARES
        // ==========================================

        function escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[char]);
        }

        function formatAOA(value) {
            return Number(value || 0).toLocaleString("pt-AO", {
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

                clearTimeout(toast._hideTimer);

                toast._hideTimer = setTimeout(() => {
                    toast.style.display = "none";
                }, 4000);
            }
        }

        function clearMessage() {
            if (formMessage) {
                formMessage.textContent = "";
                formMessage.style.display = "none";
            }
        }

        function setButtonLoading(button, loading, loadingText, normalText) {
            if (!button) return;

            button.disabled = loading;
            button.textContent = loading ? loadingText : normalText;
        }

        function createIdempotencyKey(prefix = "admin") {
            const randomPart = crypto.randomUUID
                ? crypto.randomUUID()
                : Date.now() + "-" + Math.random().toString(36).slice(2);

            return prefix + "-" + randomPart;
        }

        // ==========================================
        // MARGENS DOS PRODUTOS
        // ==========================================

        function updateMarginField() {
            if (!productType || !marginField) return;

            const exclusive = productType.value === "exclusive";

            marginField.style.display = exclusive ? "block" : "none";

            if (productMargin) {
                productMargin.required = exclusive;
                productMargin.disabled = !exclusive;
            }

            if (marginInformation) {
                marginInformation.textContent = exclusive
                    ? "A margem é calculada sobre o preço do produto. Exemplo: 15% de 100.000 AOA corresponde a 15.000 AOA."
                    : "Os produtos do catálogo continuam a utilizar a comissão de revenda de 0,50%.";
            }
        }

        function showExclusiveLinkPanel(show) {
            const panel = $("exclusiveLinkPanel");

            if (panel) {
                panel.style.display = show ? "block" : "none";
            }
        }

        // ==========================================
        // IMAGENS
        // ==========================================

        function clearImagePreview() {
            if (previewObjectUrl) {
                URL.revokeObjectURL(previewObjectUrl);
                previewObjectUrl = null;
            }

            if (imagePreview) {
                imagePreview.innerHTML = "";
                imagePreview.style.display = "none";
            }
        }

        async function uploadProductImage(file) {
            if (!file) return null;

            const extension = file.name.includes(".")
                ? file.name.split(".").pop().toLowerCase()
                : "jpg";

            const fileName = crypto.randomUUID() + "." + extension;
            const filePath = "products/" + fileName;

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

            if (!data?.publicUrl) {
                throw new Error("Não foi possível obter o endereço da imagem.");
            }

            return data.publicUrl;
        }

        // ==========================================
        // CARREGAR PRODUTOS
        // ==========================================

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

        // ==========================================
        // MOSTRAR PRODUTOS
        // ==========================================

        function renderProducts() {
            if (!adminProducts) return;

            const search = (searchProducts?.value || "")
                .toLowerCase()
                .trim();

            const filtered = products.filter(product => {
                return (
                    String(product.name || "").toLowerCase().includes(search) ||
                    String(product.category || "").toLowerCase().includes(search)
                );
            });

            if (!filtered.length) {
                adminProducts.innerHTML =
                    "<p class='empty-message'>Nenhum produto encontrado.</p>";
                return;
            }

            adminProducts.innerHTML = filtered.map(product => {
                const exclusive = product.product_type === "exclusive";
                const margin = Number(product.margin_rate || 0);
                const gain = Number(product.price || 0) * margin / 100;

                const image = product.image_url
                    ? `<img src="${escapeHTML(product.image_url)}"
                        alt="${escapeHTML(product.name)}">`
                    : `<div class="product-placeholder">Sem imagem</div>`;

                return `
                    <article class="admin-product-card">
                        ${image}

                        <div class="product-info">
                            <h3>${escapeHTML(product.name)}</h3>

                            <p class="product-price">
                                ${formatAOA(product.price)}
                            </p>

                            <p>
                                ${escapeHTML(product.category || "Geral")}
                            </p>

                            <p>
                                Tipo:
                                <strong>
                                    ${exclusive ? "Produto exclusivo" : "Catálogo"}
                                </strong>
                            </p>

                            ${exclusive ? `
                                <p>Margem: <strong>${margin.toFixed(2)}%</strong></p>
                                <p>Ganho estimado: <strong>${formatAOA(gain)}</strong></p>
                            ` : `
                                <p>Comissão de revenda: <strong>0,50%</strong></p>
                            `}

                            <span class="status ${product.active ? "active" : "inactive"}">
                                ${product.active ? "Activo" : "Inactivo"}
                            </span>

                            <div class="product-actions">
                                <button type="button"
                                    data-action="edit"
                                    data-id="${product.id}">
                                    Editar
                                </button>

                                <button type="button"
                                    data-action="toggle"
                                    data-id="${product.id}">
                                    ${product.active ? "Desactivar" : "Activar"}
                                </button>

                                <button type="button"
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

        // ==========================================
        // REINICIAR FORMULÁRIO
        // ==========================================

        function resetProductForm() {
            productForm?.reset();

            editingProductId = null;
            selectedImageFile = null;

            if ($("productId")) $("productId").value = "";
            if ($("productImageUrl")) $("productImageUrl").value = "";

            if (productMargin) {
                productMargin.value = "";
            }

            if (productImage) {
                productImage.value = "";
            }

            clearImagePreview();

            if (cancelEdit) {
                cancelEdit.style.display = "none";
            }

            if (saveBtn) {
                saveBtn.textContent = "Adicionar produto";
                saveBtn.disabled = false;
            }

            if ($("exclusiveLinkResult")) {
                $("exclusiveLinkResult").style.display = "none";
            }

            if ($("exclusiveLinkUrl")) {
                $("exclusiveLinkUrl").value = "";
            }

            showExclusiveLinkPanel(false);
            clearMessage();
            updateMarginField();
        }

        // ==========================================
        // GUARDAR PRODUTO
        // ==========================================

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

            setButtonLoading(
                saveBtn,
                true,
                "A guardar...",
                editingProductId ? "Guardar alterações" : "Adicionar produto"
            );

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

                const wasEditing = Boolean(editingProductId);
                const savedProduct = result.data;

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

                window.updateALBBDashboard?.();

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

        // ==========================================
        // EDITAR PRODUTO
        // ==========================================

        function editProduct(id) {
            const product = products.find(item => item.id === id);
            if (!product) return;

            editingProductId = id;

            $("productId").value = product.id;
            $("productName").value = product.name || "";
            $("productPrice").value = product.price ?? "";
            $("productDescription").value = product.description || "";
            $("productCategory").value = product.category || "Geral";
            $("productActive").checked = product.active !== false;

            if (productType) {
                productType.value = product.product_type || "catalog";
            }

            if (productMargin) {
                productMargin.value = product.margin_rate ?? 0;
            }

            if ($("productImageUrl")) {
                $("productImageUrl").value = product.image_url || "";
            }

            selectedImageFile = null;
            clearImagePreview();

            if (product.image_url && imagePreview) {
                imagePreview.innerHTML =
                    `<img src="${escapeHTML(product.image_url)}"
                        alt="Imagem do produto">`;

                imagePreview.style.display = "block";
            }

            updateMarginField();

            if (cancelEdit) {
                cancelEdit.style.display = "inline-flex";
            }

            if (saveBtn) {
                saveBtn.textContent = "Guardar alterações";
            }

            showExclusiveLinkPanel(product.product_type === "exclusive");

            $("products")?.scrollIntoView({ behavior: "smooth" });
        }// ==========================================
// 7. ACTIVAR / DESACTIVAR PRODUTOS
// ==========================================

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

    showMessage(
        newStatus ? "Produto activado." : "Produto desactivado."
    );

    await loadProducts();
    window.updateALBBDashboard?.();
}

// ==========================================
// 8. ELIMINAR PRODUTOS
// ==========================================

async function deleteProduct(id) {
    const product = products.find(item => item.id === id);
    if (!product) return;

    const confirmed = confirm(
        `Pretende eliminar o produto "${product.name}"? Se existir histórico de vendas ou revendas, a base de dados poderá impedir a eliminação.`
    );

    if (!confirmed) return;

    const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", id);

    if (error) {
        console.error("Erro ao eliminar produto:", error);

        showMessage(
            "Não foi possível eliminar. Se existir histórico associado, desactive o produto para preservar os registos.",
            "error"
        );

        return;
    }

    if (editingProductId === id) {
        resetProductForm();
    }

    showMessage("Produto eliminado com sucesso.");

    await loadProducts();
    window.updateALBBDashboard?.();
}

// ==========================================
// 9. GERAR LINK EXCLUSIVO
// ==========================================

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

    setButtonLoading(
        button,
        true,
        "A gerar link...",
        "Gerar link exclusivo"
    );

    try {
        // 1. Criar o link exclusivo através do RPC
        const { data: linkId, error: createError } = await supabase.rpc(
            "admin_create_exclusive_link",
            {
                p_product_id: productId
            }
        );

        if (createError) throw createError;

        if (!linkId) {
            throw new Error(
                "O Supabase não devolveu o identificador do link."
            );
        }

        // 2. Consultar o verdadeiro token através do ID devolvido
        const { data: linkData, error: tokenError } = await supabase
            .from("resale_links")
            .select("token")
            .eq("id", linkId)
            .eq("link_type", "exclusive")
            .maybeSingle();

        if (tokenError) throw tokenError;

        if (!linkData?.token) {
            throw new Error(
                "O link foi criado, mas não foi possível obter o token público."
            );
        }

        // 3. Construir o endereço público usando o token correcto
        const link = new URL(
            "./produto-exclusivo.html",
            window.location.href
        );

        link.searchParams.set("token", linkData.token);

        // 4. Mostrar o endereço no painel
        if (urlField) {
            urlField.value = link.toString();
        }

        if (result) {
            result.style.display = "block";
        }

        if ($("exclusiveLinkMessage")) {
            $("exclusiveLinkMessage").textContent =
                "Link exclusivo gerado com sucesso.";
        }

        showMessage("Link exclusivo gerado com sucesso.");

    } catch (error) {
        console.error("Erro ao gerar link exclusivo:", error);

        showMessage(
            error.message || "Não foi possível gerar o link exclusivo.",
            "error"
        );

    } finally {
        setButtonLoading(
            button,
            false,
            "A gerar link...",
            "Gerar link exclusivo"
        );
    }
}

// ==========================================
// 10. COPIAR LINK EXCLUSIVO
// ==========================================

async function copyExclusiveLink() {
    const urlField = $("exclusiveLinkUrl");

    if (!urlField?.value) {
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
                : "Seleccione e copie o link manualmente.",
            copied ? "success" : "error"
        );
    }
}

// ==========================================
// 11. CARREGAR UTILIZADORES
// ==========================================

async function loadUsers() {
    const table = $("adminUsers");
    if (!table) return;

    table.innerHTML =
        "<tr><td colspan='5'>A carregar utilizadores...</td></tr>";

    const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, status, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar utilizadores:", error);

        table.innerHTML =
            "<tr><td colspan='5'>Erro ao carregar utilizadores.</td></tr>";

        return;
    }

    users = data || [];
    renderUsers();
}

// ==========================================
// 12. MOSTRAR E PESQUISAR UTILIZADORES
// ==========================================

function renderUsers() {
    const table = $("adminUsers");
    if (!table) return;

    const search = ($("searchUsers")?.value || "")
        .toLowerCase()
        .trim();

    const filtered = users.filter(user => {
        return [
            user.full_name,
            user.email,
            user.phone
        ].some(value =>
            String(value || "").toLowerCase().includes(search)
        );
    });

    if (!filtered.length) {
        table.innerHTML =
            "<tr><td colspan='5'>Nenhum utilizador encontrado.</td></tr>";

        return;
    }

    table.innerHTML = filtered.map(user => `
        <tr>
            <td>${escapeHTML(user.full_name || "Sem nome")}</td>

            <td>${escapeHTML(user.email || "Sem e-mail")}</td>

            <td>${escapeHTML(user.phone || "Sem telefone")}</td>

            <td>
                <span class="status-badge ${
                    user.status === "active" ? "active" : "inactive"
                }">
                    ${user.status === "active" ? "Activo" : "Suspenso"}
                </span>
            </td>

            <td>
                <button
                    type="button"
                    class="view-user-btn"
                    data-user-id="${user.id}">
                    Consultar
                </button>

                <button
                    type="button"
                    class="user-status-btn"
                    data-user-id="${user.id}"
                    data-status="${
                        user.status === "active" ? "suspended" : "active"
                    }">
                    ${user.status === "active" ? "Suspender" : "Activar"}
                </button>
            </td>
        </tr>
    `).join("");
}

// ==========================================
// 13. CONSULTAR DADOS E CARTEIRA
// ==========================================

async function openUserDetails(userId) {
    const user = users.find(item => item.id === userId);
    if (!user) return;

    const panel = $("userDetailsPanel");
    const content = $("userDetailsContent");

    if (!panel || !content) return;

    panel.style.display = "block";
    content.innerHTML = "<p>A carregar dados do utilizador...</p>";

    const { data: wallet, error } = await supabase
        .from("wallets")
        .select("user_id, balance, reserved_balance, updated_at")
        .eq("user_id", userId)
        .maybeSingle();

    if (error) {
        console.error("Erro ao consultar carteira:", error);

        content.innerHTML =
            "<p>Não foi possível consultar a carteira.</p>";

        return;
    }

    const balance = Number(wallet?.balance || 0);
    const reserved = Number(wallet?.reserved_balance || 0);
    const available = Math.max(0, balance - reserved);

    content.innerHTML = `
        <div class="user-detail-item">
            <strong>Nome:</strong>
            ${escapeHTML(user.full_name || "Não informado")}
        </div>

        <div class="user-detail-item">
            <strong>E-mail:</strong>
            ${escapeHTML(user.email || "Não informado")}
        </div>

        <div class="user-detail-item">
            <strong>Telefone:</strong>
            ${escapeHTML(user.phone || "Não informado")}
        </div>

        <div class="user-detail-item">
            <strong>Estado:</strong>
            ${user.status === "active" ? "Activo" : "Suspenso"}
        </div>

        <div class="user-detail-item">
            <strong>Saldo:</strong>
            ${formatAOA(balance)}
        </div>

        <div class="user-detail-item">
            <strong>Saldo reservado:</strong>
            ${formatAOA(reserved)}
        </div>

        <div class="user-detail-item">
            <strong>Saldo disponível:</strong>
            ${formatAOA(available)}
        </div>
    `;

    panel.dataset.userId = userId;
}

// ==========================================
// 14. AJUSTAR SALDO DO UTILIZADOR
// ==========================================

async function adjustUserWallet() {
    const userId = $("userDetailsPanel")?.dataset.userId;
    const operation = $("walletOperation")?.value;
    const amount = Number($("walletAmount")?.value);
    const reason = $("walletReason")?.value.trim();

    if (!userId) {
        showMessage("Seleccione primeiro um utilizador.", "error");
        return;
    }

    if (!["credit", "debit"].includes(operation)) {
        showMessage("Seleccione uma operação válida.", "error");
        return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        showMessage("Introduza um valor válido.", "error");
        return;
    }

    if (amount !== Math.round(amount * 100) / 100) {
        showMessage(
            "O valor não pode ter mais de duas casas decimais.",
            "error"
        );
        return;
    }

    if (!reason || reason.length < 3) {
        showMessage("Informe o motivo do ajuste.", "error");
        return;
    }

    const button = $("adjustWalletButton");

    setButtonLoading(
        button,
        true,
        "A processar...",
        "Ajustar saldo"
    );

    try {
        const { error } = await supabase.rpc(
            "admin_adjust_wallet",
            {
                p_user_id: userId,
                p_operation: operation,
                p_amount: amount,
                p_reason: reason,
                p_idempotency_key: createIdempotencyKey("wallet-adjust")
            }
        );

        if (error) throw error;

        showMessage("Ajuste de carteira efectuado com sucesso.");

        if ($("walletAmount")) {
            $("walletAmount").value = "";
        }

        if ($("walletReason")) {
            $("walletReason").value = "";
        }

        await openUserDetails(userId);

    } catch (error) {
        console.error("Erro no ajuste da carteira:", error);

        showMessage(
            error.message || "Não foi possível ajustar a carteira.",
            "error"
        );

    } finally {
        setButtonLoading(
            button,
            false,
            "A processar...",
            "Ajustar saldo"
        );
    }
}

// ==========================================
// 15. ACTIVAR / SUSPENDER UTILIZADOR
// ==========================================

async function changeUserStatus(userId, status) {
    if (!["active", "suspended"].includes(status)) return;

    const user = users.find(item => item.id === userId);
    if (!user) return;

    const action = status === "suspended" ? "suspender" : "activar";

    if (!confirm(
        `Pretende ${action} a conta de ${
            user.full_name || user.email || "este utilizador"
        }?`
    )) {
        return;
    }

    const { error } = await supabase.rpc(
        "admin_set_user_status",
        {
            p_user_id: userId,
            p_status: status
        }
    );

    if (error) {
        console.error("Erro ao alterar estado:", error);

        showMessage(
            error.message || "Não foi possível alterar o estado.",
            "error"
        );

        return;
    }

    showMessage("Estado do utilizador actualizado.");
    await loadUsers();
}

// ==========================================
// 16. CARREGAR DEPÓSITOS
// ==========================================

async function loadDeposits() {
    const table = $("adminDeposits");
    if (!table) return;

    table.innerHTML =
        "<tr><td colspan='6'>A carregar depósitos...</td></tr>";

    const { data, error } = await supabase
        .from("deposit_requests")
        .select(`
            id,
            user_id,
            amount,
            payment_method,
            payment_entity,
            payment_reference,
            proof_path,
            status,
            admin_note,
            created_at
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar depósitos:", error);
        table.innerHTML =
            "<tr><td colspan='6'>Erro ao carregar depósitos.</td></tr>";
        return;
    }

    renderDeposits(data || []);
}

// ==========================================
// 17. MOSTRAR DEPÓSITOS
// ==========================================

async function renderDeposits(deposits) {
    const table = $("adminDeposits");
    if (!table) return;

    const filter = $("depositStatusFilter")?.value || "all";

    const filtered = deposits.filter(item =>
        filter === "all" || item.status === filter
    );

    if (!filtered.length) {
        table.innerHTML =
            "<tr><td colspan='6'>Nenhum depósito encontrado.</td></tr>";
        return;
    }

    const userIds = [...new Set(filtered.map(item => item.user_id))];

    const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .in("id", userIds);

    if (profileError) {
        console.error("Erro ao carregar dados dos clientes:", profileError);
    }

    const profileMap = new Map(
        (profiles || []).map(user => [user.id, user])
    );

    const rows = await Promise.all(filtered.map(async item => {
        const user = profileMap.get(item.user_id);
        let proofUrl = "";

        if (item.proof_path) {
            const { data: signed, error: signedError } =
                await supabase.storage
                    .from("albb-deposit-proofs")
                    .createSignedUrl(item.proof_path, 300);

            if (!signedError) {
                proofUrl = signed?.signedUrl || "";
            }
        }

        return `
            <tr>
                <td>
                    ${escapeHTML(user?.full_name || "Sem nome")}
                    <br>
                    <small>${escapeHTML(user?.email || user?.phone || "")}</small>
                </td>

                <td>${formatAOA(item.amount)}</td>

                <td>
                    ${escapeHTML(item.payment_method || "—")}
                    <br>
                    <small>${escapeHTML(item.payment_entity || "")}</small>
                </td>

                <td>
                    ${escapeHTML(item.payment_reference || "—")}
                </td>

                <td>
                    <span class="status-badge ${escapeHTML(item.status)}">
                        ${escapeHTML(item.status)}
                    </span>
                    ${
                        proofUrl
                            ? `<br><a href="${escapeHTML(proofUrl)}" target="_blank" rel="noopener">Ver comprovativo</a>`
                            : ""
                    }
                </td>

                <td>
                    ${
                        item.status === "pending"
                            ? `
                                <button
                                    type="button"
                                    class="deposit-review-btn"
                                    data-id="${item.id}"
                                    data-action="approve">
                                    Aprovar
                                </button>

                                <button
                                    type="button"
                                    class="deposit-review-btn"
                                    data-id="${item.id}"
                                    data-action="reject">
                                    Rejeitar
                                </button>
                            `
                            : "Analisado"
                    }
                </td>
            </tr>
        `;
    }));

    table.innerHTML = rows.join("");
}// ==========================================
// 18. ANALISAR DEPÓSITO
// ==========================================

async function reviewDeposit(requestId, action) {
    if (!["approve", "reject"].includes(action)) return;

    const note = prompt(
        action === "approve"
            ? "Observação administrativa (opcional):"
            : "Indique o motivo da rejeição:"
    );

    if (note === null) return;

    if (action === "reject" && !note.trim()) {
        showMessage("Informe o motivo da rejeição.", "error");
        return;
    }

    const { error } = await supabase.rpc(
        "admin_review_deposit",
        {
            p_request_id: requestId,
            p_action: action,
            p_admin_note: note.trim()
        }
    );

    if (error) {
        console.error("Erro ao analisar depósito:", error);
        showMessage(
            error.message || "Não foi possível analisar o depósito.",
            "error"
        );
        return;
    }

    showMessage(
        action === "approve"
            ? "Depósito aprovado."
            : "Depósito rejeitado."
    );

    await loadDeposits();
}

// ==========================================
// 19. CARREGAR LEVANTAMENTOS
// ==========================================

async function loadWithdrawals() {
    const table = $("adminWithdrawals");
    if (!table) return;

    table.innerHTML =
        "<tr><td colspan='6'>A carregar levantamentos...</td></tr>";

    const { data, error } = await supabase
        .from("withdrawal_requests")
        .select(`
            id,
            user_id,
            amount,
            account_holder_name,
            iban,
            status,
            admin_note,
            created_at
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar levantamentos:", error);
        table.innerHTML =
            "<tr><td colspan='6'>Erro ao carregar levantamentos.</td></tr>";
        return;
    }

    renderWithdrawals(data || []);
}

// ==========================================
// 20. MOSTRAR LEVANTAMENTOS
// ==========================================

async function renderWithdrawals(withdrawals) {
    const table = $("adminWithdrawals");
    if (!table) return;

    const filter = $("withdrawalStatusFilter")?.value || "all";

    const filtered = withdrawals.filter(item =>
        filter === "all" || item.status === filter
    );

    if (!filtered.length) {
        table.innerHTML =
            "<tr><td colspan='6'>Nenhum levantamento encontrado.</td></tr>";
        return;
    }

    const userIds = [...new Set(filtered.map(item => item.user_id))];

    const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .in("id", userIds);

    if (error) {
        console.error("Erro ao consultar utilizadores:", error);
    }

    const profileMap = new Map(
        (profiles || []).map(user => [user.id, user])
    );

    table.innerHTML = filtered.map(item => {
        const user = profileMap.get(item.user_id);

        return `
            <tr>
                <td>
                    ${escapeHTML(user?.full_name || "Sem nome")}
                    <br>
                    <small>${escapeHTML(user?.email || user?.phone || "")}</small>
                </td>

                <td>${formatAOA(item.amount)}</td>

                <td>${escapeHTML(item.account_holder_name || "—")}</td>

                <td>${escapeHTML(item.iban || "—")}</td>

                <td>
                    <span class="status-badge ${escapeHTML(item.status)}">
                        ${escapeHTML(item.status)}
                    </span>
                </td>

                <td>
                    ${
                        item.status === "pending"
                            ? `
                                <button
                                    type="button"
                                    class="withdrawal-review-btn"
                                    data-id="${item.id}"
                                    data-action="approve">
                                    Aprovar
                                </button>

                                <button
                                    type="button"
                                    class="withdrawal-review-btn"
                                    data-id="${item.id}"
                                    data-action="reject">
                                    Rejeitar
                                </button>
                            `
                            : item.status === "approved"
                                ? `
                                    <button
                                        type="button"
                                        class="withdrawal-review-btn"
                                        data-id="${item.id}"
                                        data-action="paid">
                                        Marcar como pago
                                    </button>
                                `
                                : "Sem acção"
                    }
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// 21. ANALISAR LEVANTAMENTO
// ==========================================

async function reviewWithdrawal(requestId, action) {
    if (!["approve", "reject", "paid"].includes(action)) return;

    let note = "";

    if (action === "reject") {
        note = prompt("Indique o motivo da rejeição:");
        if (note === null) return;

        if (!note.trim()) {
            showMessage("Informe o motivo da rejeição.", "error");
            return;
        }
    } else if (action === "approve") {
        note = prompt("Observação administrativa (opcional):") || "";
    } else {
        if (!confirm("Confirma que este levantamento já foi pago?")) {
            return;
        }

        note = prompt("Referência ou observação do pagamento (opcional):") || "";
    }

    const { error } = await supabase.rpc(
        "admin_review_withdrawal",
        {
            p_request_id: requestId,
            p_action: action,
            p_admin_note: note.trim()
        }
    );

    if (error) {
        console.error("Erro ao analisar levantamento:", error);
        showMessage(
            error.message || "Não foi possível actualizar o levantamento.",
            "error"
        );
        return;
    }

    showMessage("Levantamento actualizado com sucesso.");
    await loadWithdrawals();
}

// ==========================================
// 22. CARREGAR REVENDAS
// ==========================================

async function loadResales() {
    const table = $("adminResales");
    if (!table) return;

    table.innerHTML =
        "<tr><td colspan='7'>A carregar revendas...</td></tr>";

    const { data, error } = await supabase
        .from("resales")
        .select(`
            id,
            seller_id,
            buyer_id,
            product_id,
            resale_link_id,
            mode,
            product_price,
            sale_price,
            commission_rate,
            commission_amount,
            status,
            created_at
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar revendas:", error);
        table.innerHTML =
            "<tr><td colspan='7'>Erro ao carregar revendas.</td></tr>";
        return;
    }

    renderResales(data || []);
}

// ==========================================
// 23. MOSTRAR REVENDAS
// ==========================================

async function renderResales(resales) {
    const table = $("adminResales");
    if (!table) return;

    const filter = $("resaleStatusFilter")?.value || "all";

    const filtered = resales.filter(item =>
        filter === "all" || item.status === filter
    );

    if (!filtered.length) {
        table.innerHTML =
            "<tr><td colspan='7'>Nenhuma revenda encontrada.</td></tr>";
        return;
    }

    const userIds = [...new Set(
        filtered.flatMap(item => [item.seller_id, item.buyer_id])
            .filter(Boolean)
    )];

    const productIds = [...new Set(
        filtered.map(item => item.product_id).filter(Boolean)
    )];

    const [profileResult, productResult] = await Promise.all([
        userIds.length
            ? supabase.from("profiles")
                .select("id, full_name, email")
                .in("id", userIds)
            : Promise.resolve({ data: [], error: null }),

        productIds.length
            ? supabase.from("products")
                .select("id, name")
                .in("id", productIds)
            : Promise.resolve({ data: [], error: null })
    ]);

    if (profileResult.error) {
        console.error("Erro ao carregar vendedores:", profileResult.error);
    }

    if (productResult.error) {
        console.error("Erro ao carregar produtos:", productResult.error);
    }

    const profileMap = new Map(
        (profileResult.data || []).map(user => [user.id, user])
    );

    const productMap = new Map(
        (productResult.data || []).map(product => [product.id, product])
    );

    table.innerHTML = filtered.map(item => {
        const seller = profileMap.get(item.seller_id);
        const product = productMap.get(item.product_id);

        const modeLabel = {
            catalog: "Catálogo",
            link: "Link personalizado",
            exclusive: "Produto exclusivo"
        }[item.mode] || item.mode;

        return `
            <tr>
                <td>
                    ${escapeHTML(seller?.full_name || "Utilizador")}
                    <br>
                    <small>${escapeHTML(seller?.email || "")}</small>
                </td>

                <td>${escapeHTML(product?.name || "Produto")}</td>

                <td>${escapeHTML(modeLabel)}</td>

                <td>${formatAOA(item.product_price)}</td>

                <td>
                    ${Number(item.commission_rate || 0).toLocaleString("pt-PT")}%
                    <br>
                    <strong>${formatAOA(item.commission_amount)}</strong>
                </td>

                <td>
                    <span class="status-badge ${escapeHTML(item.status)}">
                        ${escapeHTML(item.status)}
                    </span>
                </td>

                <td>
                    ${
                        item.status === "pending"
                            ? `
                                <button
                                    type="button"
                                    class="resale-review-btn"
                                    data-id="${item.id}"
                                    data-action="approve">
                                    Aprovar
                                </button>

                                <button
                                    type="button"
                                    class="resale-review-btn"
                                    data-id="${item.id}"
                                    data-action="reject">
                                    Rejeitar
                                </button>
                            `
                            : "Analisada"
                    }
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// 24. ANALISAR REVENDA
// ==========================================

async function reviewResale(resaleId, decision) {
    if (!["approve", "reject"].includes(decision)) return;

    const actionLabel = decision === "approve" ? "aprovar" : "rejeitar";

    if (!confirm(`Confirma que pretende ${actionLabel} esta revenda?`)) {
        return;
    }

    const { error } = await supabase.rpc(
        "admin_review_resale",
        {
            p_resale_id: resaleId,
            p_decision: decision,
            p_idempotency_key: createIdempotencyKey("resale-review")
        }
    );

    if (error) {
        console.error("Erro ao analisar revenda:", error);
        showMessage(
            error.message || "Não foi possível analisar a revenda.",
            "error"
        );
        return;
    }

    showMessage(
        decision === "approve"
            ? "Revenda aprovada."
            : "Revenda rejeitada."
    );

    await loadResales();
}

// ==========================================
// 25. CARREGAR ENCOMENDAS
// ==========================================

async function loadOrders() {
    const table = $("adminOrders");
    if (!table) return;

    table.innerHTML =
        "<tr><td colspan='6'>A carregar encomendas...</td></tr>";

    const { data, error } = await supabase
        .from("orders")
        .select(`
            id,
            buyer_id,
            status,
            total,
            currency,
            payment_method,
            created_at
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Erro ao carregar encomendas:", error);
        table.innerHTML =
            "<tr><td colspan='6'>Erro ao carregar encomendas.</td></tr>";
        return;
    }

    const orders = data || [];

    const userIds = [...new Set(
        orders.map(order => order.buyer_id).filter(Boolean)
    )];

    const { data: profiles, error: profileError } = userIds.length
        ? await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", userIds)
        : { data: [], error: null };

    if (profileError) {
        console.error("Erro ao carregar clientes:", profileError);
    }

    const profileMap = new Map(
        (profiles || []).map(user => [user.id, user])
    );

    if (!orders.length) {
        table.innerHTML =
            "<tr><td colspan='6'>Nenhuma encomenda encontrada.</td></tr>";
        return;
    }

    table.innerHTML = orders.map(order => {
        const user = profileMap.get(order.buyer_id);

        return `
            <tr>
                <td>${escapeHTML(order.id)}</td>

                <td>
                    ${escapeHTML(user?.full_name || "Sem nome")}
                    <br>
                    <small>${escapeHTML(user?.email || "")}</small>
                </td>

                <td>${formatAOA(order.total)}</td>

                <td>${escapeHTML(order.payment_method || "—")}</td>

                <td>
                    <span class="status-badge ${escapeHTML(order.status)}">
                        ${escapeHTML(order.status)}
                    </span>
                </td>

                <td>
                    ${new Date(order.created_at).toLocaleString("pt-PT")}
                </td>
            </tr>
        `;
    }).join("");
}// ==========================================
// 26. NAVEGAÇÃO DO PAINEL ADMINISTRATIVO
// ==========================================

function setupNavigation() {
    const menuItems = document.querySelectorAll(
        ".menu-item[data-section], .menu-item[data-target]"
    );

    menuItems.forEach(item => {
        item.addEventListener("click", async event => {
            event.preventDefault();

            const target =
                item.dataset.section ||
                item.dataset.target ||
                item.getAttribute("href")?.replace("#", "");

            if (!target) return;

            let section = document.getElementById(target);

            if (!section) {
                section = document.getElementById(`section-${target}`);
            }

            if (!section) return;

            document.querySelectorAll(".admin-section").forEach(element => {
                element.classList.remove("active");
            });

            section.classList.add("active");

            menuItems.forEach(menuItem => {
                menuItem.classList.remove("active");
            });

            item.classList.add("active");

            closeMobileMenu();

            if (target.includes("products")) {
                await loadProducts();
            } else if (target.includes("users")) {
                await loadUsers();
            } else if (target.includes("deposits")) {
                await loadDeposits();
            } else if (target.includes("withdrawals")) {
                await loadWithdrawals();
            } else if (target.includes("resales")) {
                await loadResales();
            } else if (target.includes("orders")) {
                await loadOrders();
            } else if (target.includes("dashboard")) {
                if (typeof window.updateALBBDashboard === "function") {
                    await window.updateALBBDashboard();
                }
            }
        });
    });
}

// ==========================================
// 27. MENU PARA TELEMÓVEL
// ==========================================

function openMobileMenu() {
    document.querySelector(".sidebar")?.classList.add("open");
    $("sidebarOverlay")?.classList.add("show");
}

function closeMobileMenu() {
    document.querySelector(".sidebar")?.classList.remove("open");
    $("sidebarOverlay")?.classList.remove("show");
}

$("menuToggle")?.addEventListener("click", openMobileMenu);

$("sidebarOverlay")?.addEventListener("click", closeMobileMenu);

// ==========================================
// 28. SAIR DA CONTA ADMINISTRATIVA
// ==========================================

$("logoutButton")?.addEventListener("click", async () => {
    if (!confirm("Pretende terminar a sessão administrativa?")) {
        return;
    }

    const { error } = await supabase.auth.signOut();

    if (error) {
        console.error("Erro ao terminar sessão:", error);
        showMessage("Não foi possível terminar a sessão.", "error");
        return;
    }

    window.location.href = "./login.html";
});

// ==========================================
// 29. FORMULÁRIO DE PRODUTOS
// ==========================================

$("productForm")?.addEventListener("submit", saveProduct);

$("productType")?.addEventListener("change", updateMarginField);

$("productImage")?.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (!file) {
        selectedImageFile = null;
        return;
    }

    if (!file.type.startsWith("image/")) {
        showMessage("Seleccione um ficheiro de imagem válido.", "error");
        event.target.value = "";
        selectedImageFile = null;
        return;
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size > maxSize) {
        showMessage("A imagem não pode ultrapassar 5 MB.", "error");
        event.target.value = "";
        selectedImageFile = null;
        return;
    }

    selectedImageFile = file;

    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
    }

    previewObjectUrl = URL.createObjectURL(file);

    const preview = $("imagePreview");

    if (preview) {
        preview.src = previewObjectUrl;
        preview.style.display = "block";
    }
});

$("cancelEdit")?.addEventListener("click", resetProductForm);

// ==========================================
// 30. PESQUISA DE PRODUTOS
// ==========================================

$("searchProducts")?.addEventListener("input", () => {
    renderProducts();
});

// ==========================================
// 31. ACÇÕES DOS PRODUTOS
// ==========================================

$("adminProducts")?.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (!id) return;

    if (action === "edit") {
        editProduct(id);

    } else if (action === "toggle") {
        await toggleProduct(id);

    } else if (action === "delete") {
        await deleteProduct(id);
    }
});

// ==========================================
// 32. LINKS EXCLUSIVOS
// ==========================================

$("generateExclusiveLink")?.addEventListener(
    "click",
    generateExclusiveLink
);

$("copyExclusiveLink")?.addEventListener(
    "click",
    copyExclusiveLink
);

// ==========================================
// 33. PESQUISA E ACÇÕES DOS UTILIZADORES
// ==========================================

$("searchUsers")?.addEventListener("input", renderUsers);

$("adminUsers")?.addEventListener("click", async event => {
    const viewButton = event.target.closest(".view-user-btn");

    if (viewButton) {
        await openUserDetails(viewButton.dataset.userId);
        return;
    }

    const statusButton = event.target.closest(".user-status-btn");

    if (statusButton) {
        await changeUserStatus(
            statusButton.dataset.userId,
            statusButton.dataset.status
        );
    }
});

$("adjustWalletButton")?.addEventListener(
    "click",
    adjustUserWallet
);

$("closeUserDetails")?.addEventListener("click", () => {
    const panel = $("userDetailsPanel");

    if (panel) {
        panel.style.display = "none";
        delete panel.dataset.userId;
    }
});

// ==========================================
// 34. FILTROS E ACÇÕES DOS DEPÓSITOS
// ==========================================

$("depositStatusFilter")?.addEventListener(
    "change",
    loadDeposits
);

$("adminDeposits")?.addEventListener("click", async event => {
    const button = event.target.closest(".deposit-review-btn");

    if (!button) return;

    await reviewDeposit(
        button.dataset.id,
        button.dataset.action
    );
});

// ==========================================
// 35. FILTROS E ACÇÕES DOS LEVANTAMENTOS
// ==========================================

$("withdrawalStatusFilter")?.addEventListener(
    "change",
    loadWithdrawals
);

$("adminWithdrawals")?.addEventListener("click", async event => {
    const button = event.target.closest(".withdrawal-review-btn");

    if (!button) return;

    await reviewWithdrawal(
        button.dataset.id,
        button.dataset.action
    );
});

// ==========================================
// 36. FILTROS E ACÇÕES DAS REVENDAS
// ==========================================

$("resaleStatusFilter")?.addEventListener(
    "change",
    loadResales
);

$("adminResales")?.addEventListener("click", async event => {
    const button = event.target.closest(".resale-review-btn");

    if (!button) return;

    await reviewResale(
        button.dataset.id,
        button.dataset.action
    );
});

// ==========================================
// 37. INICIALIZAÇÃO DO PAINEL
// ==========================================

setupNavigation();

updateMarginField();

await loadProducts();

if (typeof window.updateALBBDashboard === "function") {
    await window.updateALBBDashboard();
}

console.log("ALBB REEVENDAS: painel administrativo carregado.");

// ==========================================
// 38. TRATAMENTO DE ERROS GERAIS
// ==========================================

} catch (error) {
    console.error("Erro ao iniciar painel administrativo:", error);

    const message = document.getElementById("formMessage");

    if (message) {
        message.textContent =
            error.message || "Ocorreu um erro ao carregar o painel.";

        message.className = "message error";
        message.style.display = "block";
    }
}

});
