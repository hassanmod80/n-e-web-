let currentTab = 'dashboard';
let currentProductFilter = 'all';
let productSearchTimer = null;
let productRequestId = 0;
let activeProduct = null;
let adminToken = localStorage.getItem('qetaa_admin_token') || '';
let catalogCache = {
    brands: [],
    models: [],
    categories: [],
    vehicles: [],
    products: [],
    oems: [],
    articleCategories: [],
    articles: [],
    seoPages: [],
    customers: [],
    orders: [],
    roles: [],
    permissions: [],
    users: [],
    imports: [],
};

document.addEventListener('DOMContentLoaded', () => {
    if (!adminToken) {
        showLoginScreen();
        return;
    }

    refreshAll();
});

function showLoginScreen() {
    document.body.innerHTML = `
        <main class="auth-screen">
            <form class="auth-card" onsubmit="adminLogin(event)">
                <div class="admin-logo" style="margin-bottom:18px">
                    <i class="fa-solid fa-car-side"></i>
                    <span>قطع الجنوب</span>
                </div>
                <h1>دخول لوحة الإدارة</h1>
                <p class="muted">أدخل بيانات مدير النظام للمتابعة.</p>
                <div class="field">
                    <label>البريد الإلكتروني</label>
                    <input name="email" type="email" autocomplete="username" required>
                </div>
                <div class="field">
                    <label>كلمة المرور</label>
                    <input name="password" type="password" autocomplete="current-password" required>
                </div>
                <button class="btn btn-primary" type="submit">
                    <i class="fa-solid fa-right-to-bracket"></i>
                    دخول
                </button>
                <div id="toast-lite" class="toast-lite"></div>
            </form>
        </main>
    `;
}

async function adminLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form).entries());

    try {
        const data = await fetchJson(`${API_BASE}/admin/auth/login`, {
            method: 'POST',
            body: JSON.stringify(payload),
            skipAuth: true,
        });

        adminToken = data.token;
        localStorage.setItem('qetaa_admin_token', adminToken);
        window.location.reload();
    } catch (error) {
        toast(error.message, 'error');
    }
}

async function adminLogout() {
    try {
        await fetchJson(`${API_BASE}/admin/auth/logout`, { method: 'POST' });
    } catch (error) {
        // The token may already be expired; local cleanup still matters.
    }

    localStorage.removeItem('qetaa_admin_token');
    adminToken = '';
    showLoginScreen();
}

function setLoading(isLoading) {
    document.getElementById('loading')?.classList.toggle('open', isLoading);
}

function toast(message, type = 'info') {
    const el = document.getElementById('toast-lite');
    el.textContent = message;
    el.style.borderRightColor = type === 'error' ? 'var(--color-error)' : (type === 'success' ? 'var(--color-success)' : 'var(--color-primary)');
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3200);
}

function switchTab(tab) {
    currentTab = tab;
    ['dashboard', 'products', 'catalog', 'fitment', 'content', 'commerce', 'users', 'imports', 'sources'].forEach((name) => {
        document.getElementById(`tab-${name}`).style.display = name === tab ? 'block' : 'none';
        document.getElementById(`nav-${name}`).classList.toggle('active', name === tab);
    });

    if (tab === 'dashboard') loadStats();
    if (tab === 'products') loadProducts();
    if (tab === 'catalog') loadCatalog();
    if (tab === 'fitment') loadFitment();
    if (tab === 'content') loadContent();
    if (tab === 'commerce') loadCommerce();
    if (tab === 'users') loadUsers();
    if (tab === 'imports') loadImports();
    if (tab === 'sources') loadSources();
}

async function refreshAll() {
    if (currentTab === 'dashboard') await loadStats();
    if (currentTab === 'products') await loadProducts();
    if (currentTab === 'catalog') await loadCatalog();
    if (currentTab === 'fitment') await loadFitment();
    if (currentTab === 'content') await loadContent();
    if (currentTab === 'commerce') await loadCommerce();
    if (currentTab === 'users') await loadUsers();
    if (currentTab === 'imports') await loadImports();
    if (currentTab === 'sources') await loadSources();
}

async function fetchJson(url, options = {}) {
    const headers = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...(options.skipAuth ? {} : { 'Authorization': `Bearer ${adminToken}` }),
        ...(options.headers || {}),
    };
    delete options.skipAuth;

    const response = await fetch(url, {
        headers,
        ...options,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        if (response.status === 401 && adminToken) {
            localStorage.removeItem('qetaa_admin_token');
            adminToken = '';
            showLoginScreen();
        }

        const message = data.message || 'تعذر تنفيذ العملية.';
        const details = data.missing_requirements ? ` (${translateRequirements(data.missing_requirements).join('، ')})` : '';
        throw new Error(`${message}${details}`);
    }

    return data;
}

async function loadStats() {
    setLoading(true);
    try {
        const data = await fetchJson(`${API_BASE}/admin/stats`);
        const image = data.image_compliance || {};

        setText('stat-products', data.counts?.parts || 0);
        setText('stat-products-with-images', image.products_with_images || 0);
        setText('stat-products-missing-images', image.products_missing_images || 0);
        setText('stat-image-completion', image.image_completion_percentage || 0);
        setText('stat-ai-images-pending', image.ai_images_pending_review || 0);
        setText('stat-vehicles', data.counts?.vehicles || 0);
        setText('stat-brands', data.counts?.brands || 0);
        setText('stat-missing-fitment', data.warnings?.missing_fitment || 0);
        setText('stat-missing-seo', data.warnings?.missing_seo || 0);

        const bar = document.getElementById('image-completion-bar');
        if (bar) bar.style.width = `${Math.min(image.image_completion_percentage || 0, 100)}%`;
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = Number(value).toLocaleString('ar-SA');
}

function setProductFilter(filter) {
    currentProductFilter = filter;
    ['all', 'missing_images', 'pending_review', 'published'].forEach((name) => {
        document.getElementById(`filter-${name}`)?.classList.toggle('active', name === filter);
    });
    loadProducts();
}

function queueProductSearch() {
    clearTimeout(productSearchTimer);
    productSearchTimer = setTimeout(loadProducts, 350);
}

async function loadProducts() {
    const requestId = ++productRequestId;
    setLoading(true);
    try {
        const params = new URLSearchParams();
        const q = document.getElementById('product-search')?.value?.trim();
        if (q) params.set('q', q);
        if (currentProductFilter === 'missing_images') params.set('missing_images', '1');
        if (['pending_review', 'published'].includes(currentProductFilter)) params.set('status', currentProductFilter);

        const data = await fetchJson(`${API_BASE}/admin/catalog/products?${params.toString()}`);
        if (requestId !== productRequestId) return;
        renderProducts(data.data || []);
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        if (requestId === productRequestId) setLoading(false);
    }
}

function renderProducts(products) {
    const tbody = document.getElementById('products-tbody');

    if (!products.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">لا توجد منتجات في هذا العرض.</td></tr>';
        return;
    }

    tbody.innerHTML = products.map((product) => {
        const image = product.primary_image?.file_path;
        const thumb = image
            ? `<img src="${assetUrl(image)}" alt="${escapeHtml(product.name_ar || product.name_en)}">`
            : '<i class="fa-regular fa-image"></i>';
        const imageBadge = imageBadgeHtml(product);
        const status = statusBadge(product.status, product.review_status);
        const requirements = requirementSummary(product);

        return `
            <tr>
                <td>
                    <div class="product-cell">
                        <div class="product-thumb">${thumb}</div>
                        <div>
                            <div class="product-name">${escapeHtml(product.name_ar || product.name_en || '-')}</div>
                            <div class="muted">${escapeHtml(product.brand?.name_ar || product.brand?.name_en || 'ماركة غير محددة')}</div>
                        </div>
                    </div>
                </td>
                <td>${escapeHtml(product.oem_number || '-')}</td>
                <td>${imageBadge}</td>
                <td>${status}</td>
                <td>${requirements}</td>
                <td>
                    <div class="row-actions">
                        <button class="icon-btn" type="button" onclick="openProduct(${product.id})" title="تفاصيل"><i class="fa-solid fa-eye"></i></button>
                        <button class="icon-btn" type="button" onclick="openImageForm(${product.id})" title="إضافة صورة"><i class="fa-solid fa-image"></i></button>
                        <button class="icon-btn" type="button" onclick="publishProduct(${product.id})" title="نشر"><i class="fa-solid fa-upload"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function imageBadgeHtml(product) {
    const count = product.publishable_images_count || 0;
    const total = product.images_count || 0;
    if (count === 0 && total > 0) return `<span class="badge warn"><i class="fa-solid fa-clock"></i> ${total} صور للمراجعة</span>`;
    if (count === 0) return '<span class="badge bad"><i class="fa-solid fa-xmark"></i> لا توجد صور</span>';
    if (count >= 3 && count <= 5) return `<span class="badge ok"><i class="fa-solid fa-check"></i> ${count} صور</span>`;
    return `<span class="badge warn"><i class="fa-solid fa-image"></i> ${count} صورة</span>`;
}

function statusBadge(status, reviewStatus) {
    if (status === 'published') return '<span class="badge ok"><i class="fa-solid fa-circle-check"></i> منشور</span>';
    if (reviewStatus === 'missing_images') return '<span class="badge bad"><i class="fa-solid fa-image"></i> ينقصه صور</span>';
    if (status === 'pending_review') return '<span class="badge warn"><i class="fa-solid fa-clock"></i> قيد المراجعة</span>';
    return `<span class="badge info">${escapeHtml(status || 'غير محدد')}</span>`;
}

function requirementSummary(product) {
    const missing = [];
    if ((product.publishable_images_count || 0) === 0) missing.push('صور');
    if ((product.oem_numbers_count || 0) === 0 && !product.oem_number) missing.push('OEM');
    if ((product.fitments_count || 0) === 0) missing.push('توافق');
    if (!product.description) missing.push('وصف');
    if (!product.is_seo_indexed) missing.push('SEO');

    if (!missing.length) return '<span class="badge ok">جاهز</span>';
    return `<span class="badge warn">${missing.map(escapeHtml).join('، ')}</span>`;
}

async function openProduct(productId) {
    setLoading(true);
    try {
        const data = await fetchJson(`${API_BASE}/admin/catalog/products/${productId}`);
        activeProduct = data.data;
        openDrawer('تفاصيل المنتج', activeProduct.name_ar || activeProduct.name_en || '', productDetailsHtml(data));
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function productDetailsHtml(payload) {
    const product = payload.data;
    const requirements = payload.missing_requirements || [];
    const images = product.images || [];

    return `
        <div class="req-list">
            ${requirementItem('الصور', !requirements.includes('images'))}
            ${requirementItem('الوصف', !requirements.includes('description'))}
            ${requirementItem('OEM', !requirements.includes('oem'))}
            ${requirementItem('التوافق مع السيارة', !requirements.includes('vehicle_fitment'))}
            ${requirementItem('SEO', !requirements.includes('seo'))}
        </div>
        <div class="panel" style="padding:14px">
            <h3 style="margin-bottom:12px">الصور</h3>
            ${images.length ? images.map(imageItemHtml).join('') : '<p class="muted">لا توجد صور بعد.</p>'}
        </div>
        <button class="btn btn-primary" type="button" onclick="publishProduct(${product.id})">
            <i class="fa-solid fa-upload"></i>
            نشر المنتج
        </button>
    `;
}

function requirementItem(label, ok) {
    return `
        <div class="req-item">
            <span>${label}</span>
            <span class="badge ${ok ? 'ok' : 'bad'}">
                <i class="fa-solid ${ok ? 'fa-check' : 'fa-xmark'}"></i>
                ${ok ? 'مكتمل' : 'ناقص'}
            </span>
        </div>
    `;
}

function imageItemHtml(image) {
    const source = image.source_type === 'ai_generated' ? 'AI' : 'مرجع مستورد';
    const dimensions = image.width && image.height ? `${image.width}×${image.height}` : 'المقاس غير مسجل';
    const reviewClass = image.license_status === 'approved' && image.quality_status === 'approved' ? 'ok' : 'warn';
    const reviewLabel = reviewClass === 'ok' ? 'معتمدة' : 'بانتظار المراجعة';
    const watermarkLabel = image.has_watermark ? 'علامة مائية' : 'بلا علامة مائية';

    return `
        <div class="image-review-item">
            <div class="image-review-thumb">
                <img src="${assetUrl(image.file_path)}" alt="${escapeHtml(image.alt_text_ar || image.alt_text_en || '')}">
            </div>
            <div class="image-review-meta">
                <div class="image-review-file">${escapeHtml(image.file_path.split('/').pop())}</div>
                <div class="image-review-badges">
                    <span class="badge info">${source}</span>
                    <span class="badge info">${dimensions}</span>
                    <span class="badge ${image.has_watermark ? 'bad' : 'ok'}">${watermarkLabel}</span>
                    <span class="badge ${reviewClass}">${reviewLabel}</span>
                </div>
            </div>
        </div>
    `;
}

function openCreateProduct() {
    activeProduct = null;
    openDrawer('منتج جديد', 'سيتم حفظه قيد المراجعة حتى تكتمل الصور والبيانات.', `
        <form class="form-grid" onsubmit="createProduct(event)">
            <div class="field">
                <label>اسم المنتج بالعربية</label>
                <input name="name_ar" required>
            </div>
            <div class="field">
                <label>اسم المنتج بالإنجليزية</label>
                <input name="name_en">
            </div>
            <div class="field">
                <label>رقم OEM أو Part Number</label>
                <input name="oem_number" required>
            </div>
            <div class="field">
                <label>الوصف</label>
                <textarea name="description"></textarea>
            </div>
            <button class="btn btn-primary" type="submit">
                <i class="fa-solid fa-floppy-disk"></i>
                حفظ المنتج
            </button>
        </form>
    `);
}

async function createProduct(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    data.status = 'pending_review';
    data.slug = slugify(data.name_en || data.name_ar);

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/catalog/products`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        toast('تم حفظ المنتج قيد المراجعة.', 'success');
        closeDrawer();
        await loadProducts();
        await loadStats();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

async function openImageForm(productId) {
    setLoading(true);
    try {
        const data = await fetchJson(`${API_BASE}/admin/catalog/products/${productId}`);
        activeProduct = data.data;
        openDrawer('إضافة صورة', activeProduct.name_ar || activeProduct.name_en || '', imageFormHtml(activeProduct));
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function imageFormHtml(product) {
    const oemOptions = (product.oem_numbers || []).map((oem) => `<option value="${oem.id}">${escapeHtml(oem.number)}</option>`).join('');

    return `
        <form class="form-grid" onsubmit="saveImage(event, ${product.id})">
            <div class="field">
                <label>مسار الصورة أو رابطها</label>
                <input name="file_path" placeholder="parts/example/main.webp" required>
            </div>
            <div class="field">
                <label>رقم OEM المرتبط بالصورة</label>
                <select name="oem_number_id">
                    <option value="">بدون ربط</option>
                    ${oemOptions}
                </select>
            </div>
            <div class="field">
                <label>مصدر الصورة</label>
                <select name="source_type" required>
                    <option value="official">رسمية</option>
                    <option value="licensed">مرخصة</option>
                    <option value="owned">تصوير داخلي</option>
                </select>
            </div>
            <div class="field">
                <label>رابط أو مصدر الصورة</label>
                <input name="source_url" placeholder="https://official-source.example/image.webp">
            </div>
            <div class="field">
                <label>مرجع الترخيص</label>
                <input name="license_reference" required>
            </div>
            <div class="field">
                <label>مالك الترخيص</label>
                <input name="license_owner" required>
            </div>
            <div class="field">
                <label>حالة الترخيص</label>
                <select name="license_status">
                    <option value="approved">معتمدة</option>
                    <option value="pending_review">قيد المراجعة</option>
                    <option value="rejected">مرفوضة</option>
                </select>
            </div>
            <div class="field">
                <label>جودة الصورة</label>
                <select name="quality_status">
                    <option value="approved">معتمدة</option>
                    <option value="pending_review">قيد المراجعة</option>
                    <option value="rejected">مرفوضة</option>
                </select>
            </div>
            <div class="field">
                <label>صيغة التحسين</label>
                <select name="optimized_format">
                    <option value="webp">WebP</option>
                    <option value="avif">AVIF</option>
                    <option value="jpg">JPG</option>
                    <option value="png">PNG</option>
                </select>
            </div>
            <div class="field">
                <label>Hash الصورة</label>
                <input name="file_hash" value="image-${Date.now()}" required>
            </div>
            <div class="field">
                <label>الصورة الرئيسية</label>
                <select name="is_primary">
                    <option value="1">نعم</option>
                    <option value="0">لا</option>
                </select>
            </div>
            <button class="btn btn-primary" type="submit">
                <i class="fa-solid fa-image"></i>
                حفظ الصورة
            </button>
        </form>
    `;
}

async function saveImage(event, productId) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    data.is_primary = data.is_primary === '1';
    data.has_watermark = false;
    data.watermark_usage_status = 'not_applicable';
    data.mime_type = data.optimized_format === 'avif' ? 'image/avif' : (data.optimized_format === 'webp' ? 'image/webp' : `image/${data.optimized_format}`);
    data.optimized_at = new Date().toISOString();

    if (!data.oem_number_id) delete data.oem_number_id;

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/catalog/products/${productId}/images`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        toast('تم حفظ الصورة وربطها بالمنتج.', 'success');
        closeDrawer();
        await loadProducts();
        await loadStats();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

async function publishProduct(productId) {
    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/catalog/products/${productId}/publish`, { method: 'POST' });
        toast('تم نشر المنتج.', 'success');
        closeDrawer();
        await loadProducts();
        await loadStats();
    } catch (error) {
        toast(error.message, 'error');
        await loadProducts();
    } finally {
        setLoading(false);
    }
}

async function loadCatalog() {
    setLoading(true);
    try {
        const [brands, models, categories, vehicles, products] = await Promise.all([
            fetchJson(`${API_BASE}/admin/catalog/brands?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/models?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/categories?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/vehicles?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/products`),
        ]);

        catalogCache.brands = brands.data || [];
        catalogCache.models = models.data || [];
        catalogCache.categories = categories.data || [];
        catalogCache.vehicles = vehicles.data || [];
        catalogCache.products = products.data || [];

        renderBrands(catalogCache.brands);
        renderCarModels(catalogCache.models);
        renderCategories(catalogCache.categories);
        renderVehicles(catalogCache.vehicles);
        fillCatalogSelects();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderBrands(brands) {
    const tbody = document.getElementById('brands-tbody');
    if (!tbody) return;

    if (!brands.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد ماركات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = brands.map((brand) => `
        <tr>
            <td>${escapeHtml(brand.name_ar || brand.name_en)}</td>
            <td>${Number(brand.car_models_count || 0).toLocaleString('ar-SA')}</td>
            <td>${brand.is_active === false ? '<span class="badge warn">متوقفة</span>' : '<span class="badge ok">نشطة</span>'}</td>
        </tr>
    `).join('');
}

function renderCarModels(models) {
    const tbody = document.getElementById('models-tbody');
    if (!tbody) return;

    if (!models.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد موديلات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = models.map((model) => `
        <tr>
            <td>${escapeHtml(model.name_ar || model.name_en)}</td>
            <td>${escapeHtml(model.brand?.name_ar || model.brand?.name_en || '-')}</td>
            <td>${escapeHtml(model.year_start || '-')}</td>
        </tr>
    `).join('');
}

function renderCategories(categories) {
    const tbody = document.getElementById('categories-tbody');
    if (!tbody) return;

    if (!categories.length) {
        tbody.innerHTML = '<tr><td colspan="2" class="empty-state">لا توجد تصنيفات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = categories.map((category) => `
        <tr>
            <td>${escapeHtml(category.name_ar || category.name_en)}</td>
            <td>${Number(category.parts_count || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

function renderVehicles(vehicles) {
    const tbody = document.getElementById('vehicles-tbody');
    if (!tbody) return;

    if (!vehicles.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد سيارات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = vehicles.map((vehicle) => `
        <tr>
            <td>${escapeHtml(vehicleLabel(vehicle))}</td>
            <td>${escapeHtml(vehicle.model_year || vehicle.year || '-')}</td>
            <td>${Number(vehicle.fitments_count || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

async function saveBrand(event) {
    await saveAdminForm(event, '/admin/catalog/brands', 'تم حفظ الماركة.', loadCatalog);
}

async function saveCarModel(event) {
    await saveAdminForm(event, '/admin/catalog/models', 'تم حفظ الموديل.', loadCatalog);
}

async function saveCategory(event) {
    await saveAdminForm(event, '/admin/catalog/categories', 'تم حفظ التصنيف.', loadCatalog);
}

async function saveVehicle(event) {
    await saveAdminForm(event, '/admin/catalog/vehicles', 'تم حفظ السيارة.', loadCatalog);
    await loadStats();
}

async function loadFitment() {
    setLoading(true);
    try {
        const [oems, fitments, products, vehicles] = await Promise.all([
            fetchJson(`${API_BASE}/admin/catalog/oem-numbers?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/fitments?review_status=approved&per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/products`),
            fetchJson(`${API_BASE}/admin/catalog/vehicles?per_page=100`),
        ]);

        catalogCache.oems = oems.data || [];
        catalogCache.fitments = fitments.data || [];
        catalogCache.products = products.data || [];
        catalogCache.vehicles = vehicles.data || [];

        renderOemNumbers(catalogCache.oems);
        renderFitments(catalogCache.fitments);
        fillFitmentSelects();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderOemNumbers(oems) {
    const tbody = document.getElementById('oem-tbody');
    if (!tbody) return;

    if (!oems.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد أرقام OEM بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = oems.map((oem) => `
        <tr>
            <td>${escapeHtml(oem.number)}</td>
            <td>${Number(oem.products_count || 0).toLocaleString('ar-SA')}</td>
            <td>${oem.verification_status === 'verified' ? '<span class="badge ok">موثق</span>' : '<span class="badge warn">قيد المراجعة</span>'}</td>
        </tr>
    `).join('');
}

function renderFitments(fitments) {
    const tbody = document.getElementById('fitments-tbody');
    if (!tbody) return;

    if (!fitments.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد توافقات معتمدة بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = fitments.map((fitment) => `
        <tr>
            <td>${escapeHtml(productLabel(fitment.part))}</td>
            <td>${escapeHtml(vehicleLabel(fitment.vehicle))}</td>
            <td>${escapeHtml(fitment.oem_number?.number || '-')}</td>
        </tr>
    `).join('');
}

async function saveOemNumber(event) {
    await saveAdminForm(event, '/admin/catalog/oem-numbers', 'تم حفظ رقم OEM.', loadFitment);
}

async function saveProductOem(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = formPayload(form);
    const productId = payload.product_id;
    delete payload.product_id;

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/catalog/products/${productId}/oem-numbers`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        form.reset();
        toast('تم ربط OEM بالمنتج.', 'success');
        await loadFitment();
        await loadProducts();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

async function saveFitment(event) {
    await saveAdminForm(event, '/admin/catalog/fitments', 'تم اعتماد التوافق.', async () => {
        await loadFitment();
        await loadProducts();
        await loadStats();
    });
}

async function saveAdminForm(event, endpoint, successMessage, reload) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = formPayload(form);

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}${endpoint}`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        form.reset();
        toast(successMessage, 'success');
        await reload();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function fillCatalogSelects() {
    fillSelect('model-brand-select', catalogCache.brands, (brand) => brand.name_ar || brand.name_en);
    fillSelect('vehicle-model-select', catalogCache.models, (model) => `${model.brand?.name_ar || model.brand?.name_en || '-'} - ${model.name_ar || model.name_en}`);
}

function fillFitmentSelects() {
    fillSelect('product-oem-product-select', catalogCache.products, productLabel);
    fillSelect('product-oem-select', catalogCache.oems, (oem) => oem.number);
    fillSelect('fitment-product-select', catalogCache.products, productLabel);
    fillSelect('fitment-vehicle-select', catalogCache.vehicles, vehicleLabel);
    fillSelect('fitment-oem-select', catalogCache.oems, (oem) => oem.number, 'بدون OEM');
}

function fillSelect(id, items, labelFn, emptyLabel = 'اختر') {
    const select = document.getElementById(id);
    if (!select) return;

    const options = (select.multiple ? [] : [`<option value="">${emptyLabel}</option>`])
        .concat(items.map((item) => `<option value="${item.id}">${escapeHtml(labelFn(item))}</option>`));

    select.innerHTML = options.join('');
}

function formPayload(form) {
    const payload = Object.fromEntries(new FormData(form).entries());

    form.querySelectorAll('select[multiple][name]').forEach((select) => {
        payload[select.name] = Array.from(select.selectedOptions).map((option) => option.value);
    });

    Object.keys(payload).forEach((key) => {
        if (payload[key] === '' || (Array.isArray(payload[key]) && payload[key].length === 0)) {
            delete payload[key];
        }
    });

    return payload;
}

function productLabel(product) {
    if (!product) return '-';

    return product.name_ar || product.name_en || product.oem_number || `#${product.id}`;
}

function vehicleLabel(vehicle) {
    if (!vehicle) return '-';

    const brand = vehicle.car_model?.brand?.name_ar || vehicle.car_model?.brand?.name_en || '';
    const model = vehicle.car_model?.name_ar || vehicle.car_model?.name_en || '';
    const year = vehicle.model_year || vehicle.year || '';
    const trim = vehicle.trim ? ` - ${vehicle.trim}` : '';

    return `${brand} ${model} ${year}${trim}`.trim() || `#${vehicle.id}`;
}

async function loadContent() {
    setLoading(true);
    try {
        const [articleCategories, articles, seoPages, products] = await Promise.all([
            fetchJson(`${API_BASE}/admin/content/article-categories?per_page=100`),
            fetchJson(`${API_BASE}/admin/content/articles?per_page=100`),
            fetchJson(`${API_BASE}/admin/content/seo-pages?per_page=100`),
            fetchJson(`${API_BASE}/admin/catalog/products`),
        ]);

        catalogCache.articleCategories = articleCategories.data || [];
        catalogCache.articles = articles.data || [];
        catalogCache.seoPages = seoPages.data || [];
        catalogCache.products = products.data || [];

        renderArticleCategories(catalogCache.articleCategories);
        renderArticles(catalogCache.articles);
        renderSeoPages(catalogCache.seoPages);
        fillContentSelects();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderArticleCategories(categories) {
    const tbody = document.getElementById('article-categories-tbody');
    if (!tbody) return;

    if (!categories.length) {
        tbody.innerHTML = '<tr><td colspan="2" class="empty-state">لا توجد تصنيفات مقالات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = categories.map((category) => `
        <tr>
            <td>${escapeHtml(category.name_ar || category.name_en)}</td>
            <td>${Number(category.articles_count || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

function renderArticles(articles) {
    const tbody = document.getElementById('articles-tbody');
    if (!tbody) return;

    if (!articles.length) {
        tbody.innerHTML = '<tr><td colspan="2" class="empty-state">لا توجد مقالات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = articles.map((article) => `
        <tr>
            <td>${escapeHtml(article.title_ar || article.title_en)}</td>
            <td>${article.status === 'published' ? '<span class="badge ok">منشور</span>' : '<span class="badge warn">مسودة</span>'}</td>
        </tr>
    `).join('');
}

function renderSeoPages(pages) {
    const tbody = document.getElementById('seo-pages-tbody');
    if (!tbody) return;

    if (!pages.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا توجد صفحات SEO بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = pages.map((page) => `
        <tr>
            <td>${escapeHtml(page.title_ar)}</td>
            <td>${escapeHtml(page.type)}</td>
            <td>${page.status === 'published' ? '<span class="badge ok">منشورة</span>' : '<span class="badge warn">مسودة</span>'}</td>
        </tr>
    `).join('');
}

async function saveArticleCategory(event) {
    await saveAdminForm(event, '/admin/content/article-categories', 'تم حفظ تصنيف المقال.', loadContent);
}

async function saveArticle(event) {
    await saveAdminForm(event, '/admin/content/articles', 'تم حفظ المقال.', loadContent);
}

async function saveSeoPage(event) {
    await saveAdminForm(event, '/admin/content/seo-pages', 'تم حفظ صفحة SEO.', loadContent);
}

async function saveProductSeo(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = formPayload(form);
    const productId = payload.product_id;
    delete payload.product_id;

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/catalog/products/${productId}/seo`, {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
        form.reset();
        toast('تم حفظ SEO المنتج.', 'success');
        await loadContent();
        await loadProducts();
        await loadStats();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function fillContentSelects() {
    fillSelect('article-category-select', catalogCache.articleCategories, (category) => category.name_ar || category.name_en, 'بدون تصنيف');
    fillSelect('product-seo-product-select', catalogCache.products, productLabel);
}

async function loadCommerce() {
    setLoading(true);
    try {
        const [report, customers, orders] = await Promise.all([
            fetchJson(`${API_BASE}/admin/reports/operations`),
            fetchJson(`${API_BASE}/admin/customers?per_page=100`),
            fetchJson(`${API_BASE}/admin/orders?per_page=100`),
        ]);

        catalogCache.customers = customers.data || [];
        catalogCache.orders = orders.data || [];

        setText('report-customers', report.commerce?.customers || 0);
        setText('report-orders', report.commerce?.orders || 0);
        setText('report-import-errors', report.imports?.failed_rows || 0);
        setText('report-salla-errors', report.salla?.sync_errors || 0);
        renderCustomers(catalogCache.customers);
        renderOrders(catalogCache.orders);
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderCustomers(customers) {
    const tbody = document.getElementById('customers-tbody');
    if (!tbody) return;

    if (!customers.length) {
        tbody.innerHTML = '<tr><td colspan="3" class="empty-state">لا يوجد عملاء بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = customers.map((customer) => `
        <tr>
            <td>
                <div class="product-name">${escapeHtml(customer.name || '-')}</div>
                <div class="muted">${escapeHtml(customer.email || '-')}</div>
            </td>
            <td>${escapeHtml(customer.phone || '-')}</td>
            <td>${Number(customer.orders_count || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

function renderOrders(orders) {
    const tbody = document.getElementById('orders-tbody');
    if (!tbody) return;

    if (!orders.length) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-state">لا توجد طلبات بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = orders.map((order) => `
        <tr>
            <td>${escapeHtml(order.salla_order_id)}</td>
            <td>${escapeHtml(order.customer?.name || '-')}</td>
            <td><span class="badge info">${escapeHtml(order.status)}</span></td>
            <td>${Number(order.total_amount || 0).toLocaleString('ar-SA')} ${escapeHtml(order.currency || 'SAR')}</td>
        </tr>
    `).join('');
}

async function loadUsers() {
    setLoading(true);
    try {
        const [users, roles, permissions] = await Promise.all([
            fetchJson(`${API_BASE}/admin/users?per_page=100`),
            fetchJson(`${API_BASE}/admin/roles?per_page=100`),
            fetchJson(`${API_BASE}/admin/permissions`),
        ]);

        catalogCache.users = users.data || [];
        catalogCache.roles = roles.data || [];
        catalogCache.permissions = permissions.data || [];

        renderUsers(catalogCache.users);
        renderRoles(catalogCache.roles);
        fillUserSelects();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderUsers(users) {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;

    if (!users.length) {
        tbody.innerHTML = '<tr><td colspan="2" class="empty-state">لا يوجد مستخدمون بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = users.map((user) => `
        <tr>
            <td>
                <div class="product-name">${escapeHtml(user.name)}</div>
                <div class="muted">${escapeHtml(user.email)}</div>
            </td>
            <td>${(user.roles || []).map((role) => `<span class="badge info">${escapeHtml(role.label || role.name)}</span>`).join(' ') || '-'}</td>
        </tr>
    `).join('');
}

function renderRoles(roles) {
    const tbody = document.getElementById('roles-tbody');
    if (!tbody) return;

    if (!roles.length) {
        tbody.innerHTML = '<tr><td colspan="2" class="empty-state">لا توجد أدوار بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = roles.map((role) => `
        <tr>
            <td>${escapeHtml(role.label || role.name)}</td>
            <td>${Number(role.users_count || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

async function saveRole(event) {
    await saveAdminForm(event, '/admin/roles', 'تم حفظ الدور.', loadUsers);
}

async function saveUser(event) {
    await saveAdminForm(event, '/admin/users', 'تم حفظ المستخدم.', loadUsers);
}

function fillUserSelects() {
    fillSelect('role-permissions-select', catalogCache.permissions, (permission) => permission.label || permission.name, 'اختر الصلاحيات');
    fillSelect('user-roles-select', catalogCache.roles, (role) => role.label || role.name, 'اختر الأدوار');
}

async function loadImports() {
    setLoading(true);
    try {
        const imports = await fetchJson(`${API_BASE}/admin/imports?per_page=50`);
        catalogCache.imports = imports.data || [];
        renderImports(catalogCache.imports);
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderImports(imports) {
    const tbody = document.getElementById('imports-tbody');
    if (!tbody) return;

    if (!imports.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">لا توجد عمليات استيراد بعد.</td></tr>';
        return;
    }

    tbody.innerHTML = imports.map((item) => `
        <tr>
            <td>${item.id}</td>
            <td>${escapeHtml(item.type)}</td>
            <td>${importStatusBadge(item.status)}</td>
            <td>${Number(item.successful_rows || 0).toLocaleString('ar-SA')}</td>
            <td>${Number(item.failed_rows || 0).toLocaleString('ar-SA')}</td>
        </tr>
    `).join('');
}

function importStatusBadge(status) {
    if (status === 'completed') return '<span class="badge ok">مكتمل</span>';
    if (status === 'completed_with_errors') return '<span class="badge warn">اكتمل بأخطاء</span>';
    if (status === 'failed') return '<span class="badge bad">فشل</span>';
    return `<span class="badge info">${escapeHtml(status || '-')}</span>`;
}

async function runImport(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = formPayload(form);
    const source = payload.source;
    delete payload.source;

    if (payload.type === 'api') {
        payload.api_url = source;
    } else {
        payload.path = source;
    }

    setLoading(true);
    try {
        await fetchJson(`${API_BASE}/admin/imports`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
        form.reset();
        toast('تم تشغيل الاستيراد وتسجيل النتيجة.', 'success');
        await loadImports();
        await loadStats();
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

async function loadSources() {
    setLoading(true);
    try {
        const data = await fetchJson(`${API_BASE}/admin/sources`);
        renderSources(data.data || []);
    } catch (error) {
        toast(error.message, 'error');
    } finally {
        setLoading(false);
    }
}

function renderSources(sources) {
    const tbody = document.getElementById('sources-tbody');
    if (!sources.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">لا توجد مصادر مضافة.</td></tr>';
        return;
    }

    tbody.innerHTML = sources.map((source) => `
        <tr>
            <td>${escapeHtml(source.name)}</td>
            <td>${source.status === 'active' ? '<span class="badge ok">نشط</span>' : '<span class="badge warn">غير نشط</span>'}</td>
            <td>${Number(source.products_count || 0).toLocaleString('ar-SA')}</td>
            <td>${source.last_sync_at ? new Date(source.last_sync_at).toLocaleString('ar-SA') : '-'}</td>
            <td>${source.last_sync_details ? `${source.last_sync_details.success_rate}%` : '-'}</td>
        </tr>
    `).join('');
}

function openDrawer(title, subtitle, body) {
    document.getElementById('drawer-title').textContent = title;
    document.getElementById('drawer-subtitle').textContent = subtitle || '';
    document.getElementById('drawer-body').innerHTML = body;
    document.getElementById('drawer-backdrop').classList.add('open');
    document.getElementById('admin-drawer').classList.add('open');
}

function closeDrawer() {
    document.getElementById('drawer-backdrop').classList.remove('open');
    document.getElementById('admin-drawer').classList.remove('open');
}

function translateRequirements(requirements = []) {
    const map = {
        images: 'الصور',
        description: 'الوصف',
        oem: 'OEM',
        vehicle_fitment: 'التوافق',
        seo: 'SEO',
    };
    return requirements.map((item) => map[item] || item);
}

function assetUrl(path) {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    return `core/public/${path}`;
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function slugify(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '') || `product-${Date.now()}`;
}
