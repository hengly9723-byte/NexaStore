/**
 * frontend/src/app.js
 * ─────────────────────────────────────────────────────────────────────────────
 * NexaStore — Client-Side Controller
 *
 * Architecture: Module-pattern IIFE to avoid polluting the global scope.
 * State is managed in a small, centralised `state` object.
 * All DOM mutations are handled by dedicated render functions.
 * ─────────────────────────────────────────────────────────────────────────────
 */

(function () {
    'use strict';

    /* =========================================================================
       CONFIG
       ========================================================================= */
    const API_URL = 'http://localhost:5500/backend/index.php';

    /* =========================================================================
       STATE
       ========================================================================= */
    const state = {
        /** @type {Array<{id:number,name:string,price:number,image_url:string,created_at:string}>} */
        products: [],

        /**
         * Cart items: each entry tracks quantity so duplicate adds are grouped.
         * @type {Array<{id:number,name:string,price:number,image_url:string,qty:number}>}
         */
        cart: [],
    };

    /* =========================================================================
       DOM REFERENCES
       ========================================================================= */
    const dom = {
        productsGrid: document.getElementById('productsGrid'),
        shopLoader: document.getElementById('shopLoader'),
        inventoryTableBody: document.getElementById('inventoryTableBody'),
        inventoryCount: document.getElementById('inventoryCount'),
        addProductForm: document.getElementById('addProductForm'),
        productName: document.getElementById('productName'),
        productPrice: document.getElementById('productPrice'),
        productImageUrl: document.getElementById('productImageUrl'),
        imgPreviewWrap: document.getElementById('imgPreviewWrap'),
        formFeedback: document.getElementById('formFeedback'),
        addProductBtn: document.getElementById('addProductBtn'),
        cartBadge: document.getElementById('cartBadge'),
        cartModalBody: document.getElementById('cartModalBody'),
        cartTotal: document.getElementById('cartTotal'),
        checkoutBtn: document.getElementById('checkoutBtn'),
        toastContainer: document.getElementById('toastContainer'),
    };

    /* =========================================================================
       UTILITIES
       ========================================================================= */

    /**
     * Format a number as USD currency string.
     * @param {number} amount
     * @returns {string}  e.g. "$249.99"
     */
    function formatPrice(amount) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
        }).format(amount);
    }

    /**
     * Format an ISO timestamp to a readable short date.
     * @param {string} isoString
     * @returns {string}  e.g. "Jun 3, 2025"
     */
    function formatDate(isoString) {
        return new Date(isoString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    /**
     * Safely escape HTML to prevent XSS when inserting user-supplied strings.
     * @param {string} str
     * @returns {string}
     */
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    /* =========================================================================
       TOAST NOTIFICATIONS
       ========================================================================= */

    /**
     * Display a brief toast notification at the bottom-right of the screen.
     * @param {string}            message
     * @param {'success'|'error'|'info'} [type='info']
     * @param {number}            [duration=3000]   ms before auto-removal
     */
    function showToast(message, type = 'info', duration = 3000) {
        const iconMap = {
            success: 'bi-check-circle-fill',
            error: 'bi-exclamation-circle-fill',
            info: 'bi-info-circle-fill',
        };

        const toast = document.createElement('div');
        toast.className = `toast-item ${type}`;
        toast.innerHTML = `<i class="bi ${iconMap[type] || iconMap.info}"></i> ${escapeHtml(message)}`;

        dom.toastContainer.appendChild(toast);

        const removeToast = () => {
            toast.classList.add('fade-out');
            toast.addEventListener('animationend', () => toast.remove(), { once: true });
        };

        const timer = setTimeout(removeToast, duration);
        toast.addEventListener('click', () => { clearTimeout(timer); removeToast(); });
    }

    /* =========================================================================
       API LAYER
       ========================================================================= */

    /**
     * Central fetch wrapper.
     * Always sends / expects JSON.  Throws a descriptive Error on HTTP or
     * network failures so callers can catch and surface a friendly message.
     *
     * @param {string}  url
     * @param {object}  [options={}]  fetch options (method, body, …)
     * @returns {Promise<any>}        parsed JSON body
     */
    async function apiFetch(url, options = {}) {
        const defaultHeaders = { 'Content-Type': 'application/json' };
        const config = {
            ...options,
            credentials: 'include',
            headers: { ...defaultHeaders, ...(options.headers ?? {}) },
        };

        let response;
        try {
            response = await fetch(url, config);
        } catch (networkError) {
            console.error('DEBUG: Actual fetch error:', networkError);
            throw new Error('Network error — please check your connection and that the server is running.');
        }

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const serverMessage = data?.message ?? `HTTP ${response.status}`;
            throw new Error(serverMessage);
        }

        return data;
    }

    /* =========================================================================
       CORE DATA FUNCTIONS
       ========================================================================= */

    /**
     * Fetch all products from the API and refresh both UI views.
     * Called on page load and after every mutation.
     * @returns {Promise<void>}
     */
    async function fetchProducts() {
        // Show loaders
        dom.shopLoader.style.display = 'flex';
        renderSkeletonTable();

        try {
            const data = await apiFetch(API_URL);

            if (!data.success) {
                throw new Error(data.message ?? 'Unexpected server error.');
            }

            state.products = data.data ?? [];
            renderProductGrid();
            renderInventoryTable();
        } catch (err) {
            console.error('[fetchProducts]', err);
            showToast(err.message, 'error', 5000);

            // Show error state in grid
            dom.productsGrid.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1;">
                    <i class="bi bi-wifi-off"></i>
                    <p style="color:var(--text-muted);margin:0;">${escapeHtml(err.message)}</p>
                </div>`;

            renderInventoryTableEmpty('Could not load products. Is the server running?');
        }
    }

    /**
     * Handle Add Product form submission.
     * Validates client-side, posts to API, resets form, and refreshes UI.
     * @param {SubmitEvent} e
     * @returns {Promise<void>}
     */
    async function addProduct(e) {
        e.preventDefault();
        clearFormFeedback();

        const name = dom.productName.value.trim();
        const price = dom.productPrice.value.trim();
        const image_url = dom.productImageUrl.value.trim();

        // --- Client-side validation ---
        if (!name || !price || !image_url) {
            setFormFeedback('All fields are required.', 'error');
            return;
        }

        const priceNum = parseFloat(price);
        if (isNaN(priceNum) || priceNum < 0) {
            setFormFeedback('Please enter a valid non-negative price.', 'error');
            return;
        }

        // --- Optimistic UI: disable button ---
        dom.addProductBtn.disabled = true;
        dom.addProductBtn.innerHTML = '<span class="spinner-gold" style="width:16px;height:16px;border-width:2px;"></span> Adding…';

        try {
            const data = await apiFetch(API_URL, {
                method: 'POST',
                body: JSON.stringify({ name, price: priceNum, image_url }),
            });

            if (!data.success) {
                throw new Error(data.message ?? 'Failed to add product.');
            }

            // Reset form and preview
            dom.addProductForm.reset();
            resetImagePreview();

            setFormFeedback(`"${data.data.name}" added successfully!`, 'success');
            showToast(`${data.data.name} added!`, 'success');

            // Refresh both views
            await fetchProducts();
        } catch (err) {
            console.error('[addProduct]', err);
            setFormFeedback(err.message, 'error');
            showToast(err.message, 'error', 5000);
        } finally {
            dom.addProductBtn.disabled = false;
            dom.addProductBtn.innerHTML = '<i class="bi bi-cloud-upload"></i> Add Product';
        }
    }

    /**
     * Delete a product by ID after confirmation.
     * @param {number} id
     * @param {string} name  — used in the confirmation dialog
     * @returns {Promise<void>}
     */
    async function deleteProduct(id, name) {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${name}"?\nThis action cannot be undone.`
        );
        if (!confirmed) return;

        // Visually grey-out the row immediately (optimistic update)
        const row = document.getElementById(`inv-row-${id}`);
        if (row) {
            row.style.opacity = '0.4';
            row.style.pointerEvents = 'none';
        }

        try {
            const data = await apiFetch(API_URL, {
                method: 'DELETE',
                body: JSON.stringify({ id }),
            });

            if (!data.success) {
                throw new Error(data.message ?? 'Failed to delete product.');
            }

            showToast(`"${name}" deleted.`, 'info');

            // Also remove item from cart if it was there
            removeFromCartById(id);

            await fetchProducts();
        } catch (err) {
            console.error('[deleteProduct]', err);
            showToast(err.message, 'error', 5000);

            // Revert optimistic update
            if (row) {
                row.style.opacity = '1';
                row.style.pointerEvents = 'auto';
            }
        }
    }

    /* =========================================================================
       RENDER — USER SHOP VIEW
       ========================================================================= */

    /**
     * Render the responsive product card grid from state.products.
     */
    function renderProductGrid() {
        dom.shopLoader.style.display = 'none';

        if (state.products.length === 0) {
            dom.productsGrid.innerHTML = `
                <div class="empty-state">
                    <i class="bi bi-box-seam"></i>
                    <p style="margin:0;">No products yet. Add some in the Admin Dashboard.</p>
                </div>`;
            return;
        }

        // Build card HTML for each product
        function renderProductCard(product) {
            const safeName = escapeHtml(product.name);
            const safeImg = escapeHtml(product.image_url);
            const safePrice = escapeHtml(formatPrice(product.price));

            return `
        <article class="product-card " aria-label="${safeName}">
            <div class="product-img-wrap"
                onclick="openLightbox(this)"
                role="button"
                tabindex="0"
                aria-label="View full image of ${safeName}">
                <img
                    src="${safeImg}"
                    alt="${safeName}"
                    loading="lazy"
                    onerror="this.src='https://placehold.co/520x390/e8e6f0/534AB7?text=No+Image'"
                />
                <div class="img-zoom-hint">
                    <i class="ti ti-zoom-in" aria-hidden="true"></i> View
                </div>
            </div>
            <div class="product-body">
                <div class="product-meta">
                    <div class="product-name">${safeName}</div>
                    <div class="product-price">${safePrice}</div>
                </div>
                <div class="product-divider"></div>
                <button
                    class="btn-add-cart"
                    data-product-id="${product.id}"
                    aria-label="Add ${safeName} to cart">
                    <i class="ti ti-shopping-bag" aria-hidden="true"></i> Add to cart
                </button>
            </div>
        </article>`;
        }

        dom.productsGrid.innerHTML = state.products.map(renderProductCard).join('');

        // Attach listeners to all "Add to Cart" buttons
        dom.productsGrid.querySelectorAll('.btn-add-cart').forEach((btn) => {
            btn.addEventListener('click', handleAddToCart);
        });
    }

    /* =========================================================================
       RENDER — ADMIN INVENTORY TABLE
       ========================================================================= */

    /**
     * Render a loading skeleton inside the inventory table.
     */
    function renderSkeletonTable() {
        const skeletonRows = Array(3).fill(`
            <tr class="skeleton-row">
                <td><div class="skeleton-cell" style="width:48px;height:48px;border-radius:6px;"></div></td>
                <td><div class="skeleton-cell" style="width:160px;"></div></td>
                <td><div class="skeleton-cell" style="width:60px;"></div></td>
                <td><div class="skeleton-cell" style="width:80px;"></div></td>
                <td><div class="skeleton-cell" style="width:70px;"></div></td>
            </tr>`).join('');
        dom.inventoryTableBody.innerHTML = skeletonRows;
        dom.inventoryCount.textContent = '— items';
    }

    document.addEventListener("DOMContentLoaded", function () {
        const container = document.getElementById('navTabsContainer');
        const adminTab = document.getElementById('adminTabItem');
        const shopTab = document.getElementById('shopTabItem');

        // 1. Check if they are admin based on your system's styles
        const checkIsAdmin = () => {
            if (!adminTab) return false;
            // If your system removed 'display: none', or set it to block/inline, they are an admin
            return adminTab.style.display !== 'none';
        };

        function applyRoleStyles() {
            if (!shopTab || !adminTab) return;

            if (checkIsAdmin()) {
                // FORCE BOTH to show for Admin
                shopTab.style.setProperty('display', 'block', 'important');
                adminTab.style.setProperty('display', 'block', 'important');
                console.log("Admin Mode: Showing both Shop and Admin tabs.");
            } else {
                // HIDE BOTH for normal users
                shopTab.style.setProperty('display', 'none', 'important');
                adminTab.style.setProperty('display', 'none', 'important');
                console.log("User Mode: Hiding both Shop and Admin tabs.");
            }
        }

        // 2. Run immediately on page load
        applyRoleStyles();

        // 3. Watch for changes safely without loops
        if (adminTab) {
            const observer = new MutationObserver(applyRoleStyles);
            observer.observe(adminTab, { attributes: true, attributeFilter: ['style'] });
        }
    });

    /**
     * Render an error / empty row inside the inventory table.
     * @param {string} message
     */
    function renderInventoryTableEmpty(message) {
        dom.inventoryTableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center;padding:2.5rem;color:var(--text-muted);">
                    <i class="bi bi-inbox" style="font-size:1.5rem;display:block;margin-bottom:0.5rem;color:var(--text-dim);"></i>
                    ${escapeHtml(message)}
                </td>
            </tr>`;
        dom.inventoryCount.textContent = '0 items';
    }

    /**
     * Render all products in the Admin inventory table from state.products.
     */
    function renderInventoryTable() {
        dom.inventoryCount.textContent = `${state.products.length} item${state.products.length !== 1 ? 's' : ''}`;

        if (state.products.length === 0) {
            renderInventoryTableEmpty('No products in inventory.');
            return;
        }

        const rowsHtml = state.products.map((product) => {
            const safeName = escapeHtml(product.name);
            const safeImg = escapeHtml(product.image_url);
            const safePrice = escapeHtml(formatPrice(product.price));
            const safeDate = escapeHtml(formatDate(product.created_at));

            return `
                <tr id="inv-row-${product.id}">
                    <td>
                        <img
                            class="tbl-thumb"
                            src="${safeImg}"
                            alt="${safeName}"
                            loading="lazy"
                            onerror="this.src='https://placehold.co/48x48/111118/3f3f52?text=?'"
                        />
                    </td>
                    <td title="${safeName}">${safeName}</td>
                    <td class="tbl-price">${safePrice}</td>
                    <td style="color:var(--text-muted);">${safeDate}</td>
                    <td>
                        <button
                            class="btn-delete"
                            data-product-id="${product.id}"
                            data-product-name="${safeName}"
                            aria-label="Delete ${safeName}"
                        >
                            <i class="bi bi-trash3"></i> Delete
                        </button>
                    </td>
                </tr>`;
        }).join('');

        dom.inventoryTableBody.innerHTML = rowsHtml;

        // Attach delete listeners
        dom.inventoryTableBody.querySelectorAll('.btn-delete').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = parseInt(btn.dataset.productId, 10);
                const name = btn.dataset.productName;
                deleteProduct(id, name);
            });
        });
    }

    /* =========================================================================
       FORM HELPERS
       ========================================================================= */

    /**
     * Display feedback message below the Add Product form.
     * @param {string}            message
     * @param {'success'|'error'} type
     */
    function setFormFeedback(message, type) {
        dom.formFeedback.className = `form-feedback ${type}`;
        dom.formFeedback.textContent = message;

        // Auto-clear success messages
        if (type === 'success') {
            setTimeout(clearFormFeedback, 5000);
        }
    }

    /** Hide and reset the form feedback element. */
    function clearFormFeedback() {
        dom.formFeedback.className = 'form-feedback';
        dom.formFeedback.textContent = '';
    }

    /**
     * Update the image preview panel when the user types a URL.
     * Falls back to placeholder on load error.
     */
    function updateImagePreview() {
        const url = dom.productImageUrl.value.trim();

        if (!url) {
            resetImagePreview();
            return;
        }

        const img = new Image();
        img.onload = () => {
            dom.imgPreviewWrap.innerHTML = '';
            img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:inherit;';
            dom.imgPreviewWrap.appendChild(img);
        };
        img.onerror = () => {
            dom.imgPreviewWrap.innerHTML = `
                <div class="img-preview-placeholder">
                    <i class="bi bi-image-fill" style="font-size:1.5rem;display:block;margin-bottom:0.3rem;color:var(--red);"></i>
                    <span style="color:var(--red);">Could not load image</span>
                </div>`;
        };
        img.src = url;
    }

    /** Reset image preview to the placeholder state. */
    function resetImagePreview() {
        dom.imgPreviewWrap.innerHTML = `
            <div class="img-preview-placeholder">
                <i class="bi bi-image" style="font-size:1.5rem;display:block;margin-bottom:0.3rem;color:var(--text-dim);"></i>
                Preview will appear here
            </div>`;
    }

    /* =========================================================================
       CART MECHANICS
       ========================================================================= */

    /**
     * Handle click on an "Add to Cart" button in the product grid.
     * Finds the matching product in state, adds it to the cart, and provides
     * visual feedback on the button.
     * @param {MouseEvent} e
     */
    function handleAddToCart(e) {
        const btn = e.currentTarget;
        const productId = parseInt(btn.dataset.productId, 10);
        const product = state.products.find((p) => p.id === productId);

        if (!product) return;

        addToCart(product);

        // Button feedback
        btn.classList.add('added');
        btn.innerHTML = '<i class="bi bi-bag-check-fill"></i> Added!';

        setTimeout(() => {
            btn.classList.remove('added');
            btn.innerHTML = '<i class="bi bi-bag-plus"></i> Add to Cart';
        }, 1500);
    }

    /**
     * Add a product to the cart state (increments qty if already present).
     * @param {{id:number,name:string,price:number,image_url:string}} product
     */
    function addToCart(product) {
        const existing = state.cart.find((item) => item.id === product.id);

        if (existing) {
            existing.qty += 1;
        } else {
            state.cart.push({
                id: product.id,
                name: product.name,
                price: product.price,
                image_url: product.image_url,
                qty: 1,
            });
        }

        updateCartBadge();
        renderCartModal();
        showToast(`${product.name} added to cart.`, 'success', 2000);
    }

    /**
     * Decrease the quantity of a cart item by 1; remove it if qty reaches 0.
     * @param {number} productId
     */
    function decreaseQty(productId) {
        const idx = state.cart.findIndex((item) => item.id === productId);
        if (idx === -1) return;

        state.cart[idx].qty -= 1;
        if (state.cart[idx].qty <= 0) {
            state.cart.splice(idx, 1);
        }

        updateCartBadge();
        renderCartModal();
    }

    /**
     * Remove all instances of a product from the cart (called when deleted from admin).
     * @param {number} productId
     */
    function removeFromCartById(productId) {
        const idx = state.cart.findIndex((item) => item.id === productId);
        if (idx !== -1) {
            state.cart.splice(idx, 1);
            updateCartBadge();
            renderCartModal();
        }
    }

    /**
     * Update the numeric badge on the Navbar Cart button.
     * Triggers a CSS "bump" animation on change.
     */
    function updateCartBadge() {
        const totalItems = state.cart.reduce((sum, item) => sum + item.qty, 0);
        dom.cartBadge.textContent = totalItems;

        // Re-trigger bump animation
        dom.cartBadge.classList.remove('bump');
        void dom.cartBadge.offsetWidth; // Reflow trick
        dom.cartBadge.classList.add('bump');
    }

    /**
     * Render the contents of the Cart Modal from state.cart.
     * Calculates and updates the total price. Enables / disables Checkout.
     */
    function renderCartModal() {
        if (state.cart.length === 0) {
            dom.cartModalBody.innerHTML = `
                <div class="cart-empty">
                    <i class="bi bi-bag-x"></i>
                    <p style="margin:0;font-size:0.9rem;">Your cart is empty.</p>
                    <p style="margin:0.25rem 0 0;font-size:0.8rem;color:var(--text-dim);">
                        Browse the shop and add some items!
                    </p>
                </div>`;
            dom.cartTotal.textContent = '$0.00';
            dom.checkoutBtn.disabled = true;
            return;
        }

        const itemsHtml = state.cart.map((item) => {
            const safeName = escapeHtml(item.name);
            const safeImg = escapeHtml(item.image_url);
            const itemTotal = item.price * item.qty;

            return `
                <div class="cart-item" id="cart-item-${item.id}">
                    <img
                        class="cart-item-img"
                        src="${safeImg}"
                        alt="${safeName}"
                        onerror="this.src='https://placehold.co/54x54/111118/3f3f52?text=?'"
                    />
                    <div class="cart-item-info">
                        <div class="cart-item-name" title="${safeName}">${safeName}</div>
                        <div class="cart-item-qty">
                            Qty: ${item.qty} × ${escapeHtml(formatPrice(item.price))}
                        </div>
                    </div>
                    <div class="cart-item-price">${escapeHtml(formatPrice(itemTotal))}</div>
                    <button
                        class="btn-remove-item"
                        data-item-id="${item.id}"
                        aria-label="Remove one ${safeName} from cart"
                        title="Remove one"
                    >
                        <i class="bi bi-dash-circle"></i>
                    </button>
                </div>`;
        }).join('');

        dom.cartModalBody.innerHTML = itemsHtml;

        // Attach decrease-qty listeners
        dom.cartModalBody.querySelectorAll('.btn-remove-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                const itemId = parseInt(btn.dataset.itemId, 10);
                decreaseQty(itemId);
            });
        });

        // Calculate total
        const total = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);
        dom.cartTotal.textContent = formatPrice(total);
        dom.checkoutBtn.disabled = false;
    }

    /**
     * Handle the Checkout button click.
     * Posts the cart data to the PHP backend database.
     */
    async function handleCheckout() {
        if (state.cart.length === 0) return;

        const itemCount = state.cart.reduce((sum, item) => sum + item.qty, 0);
        const totalPrice = state.cart.reduce((sum, item) => sum + item.price * item.qty, 0);

        // Disable button while processing to prevent double clicking
        dom.checkoutBtn.disabled = true;
        dom.checkoutBtn.textContent = 'Processing...';

        try {
            // Points directly to checkout.php in your backend folder
            const targetUrl = 'http://localhost:5500/backend/checkout.php';

            // Send the cart data over using your existing apiFetch wrapper
            const data = await apiFetch(targetUrl, {
                method: 'POST',
                body: JSON.stringify({
                    cart: state.cart, // Sends items array containing id, qty, price
                    total_amount: totalPrice
                }),
            });

            if (!data.success) {
                throw new Error(data.message ?? 'Checkout failed.');
            }

            // Clear cart state only if database insert succeeded
            state.cart = [];
            updateCartBadge();
            renderCartModal();

            // Close the bootstrap modal safely
            const cartModalEl = document.getElementById('cartModal');
            const cartModalInst = bootstrap.Modal.getInstance(cartModalEl);
            if (cartModalInst) cartModalInst.hide();

            showToast(
                `Order placed successfully! ${itemCount} item${itemCount !== 1 ? 's' : ''} saved.`,
                'success',
                5000
            );

        } catch (err) {
            console.error('[handleCheckout Error]', err);
            showToast(err.message, 'error', 5000);
        } finally {
            // Restore checkout button status
            dom.checkoutBtn.disabled = false;
            dom.checkoutBtn.textContent = 'Checkout';
        }
    }

    /* =========================================================================
       EVENT LISTENERS
       ========================================================================= */

    /** Wire up all static event listeners (called once on DOMContentLoaded). */
    function bindEvents() {
        // Add Product form
        dom.addProductForm.addEventListener('submit', addProduct);

        // Image URL live preview (debounced)
        let previewDebounce;
        dom.productImageUrl.addEventListener('input', () => {
            clearTimeout(previewDebounce);
            previewDebounce = setTimeout(updateImagePreview, 600);
        });

        // Checkout button
        dom.checkoutBtn.addEventListener('click', handleCheckout);

        // Re-render cart modal whenever it opens (keeps it in sync)
        document.getElementById('cartModal').addEventListener('show.bs.modal', renderCartModal);
    }

    /* =========================================================================
       INIT
       ========================================================================= */

    /** Bootstrap the application. */
    function init() {
        bindEvents();
        fetchProducts();
    }

    // Run once the DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

function openLightbox(wrap) {
    const img = wrap.querySelector('img');
    const lbImg = document.getElementById('lightbox-img');
    lbImg.src = img.src;
    lbImg.alt = img.alt;
    document.getElementById('lightbox').classList.add('open');
}

function closeLightbox() {
    document.getElementById('lightbox').classList.remove('open');
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeLightbox();
});

function toggleCart(btn) {
    btn.classList.toggle('added');
    btn.innerHTML = btn.classList.contains('added')
        ? '<i class="ti ti-check" aria-hidden="true"></i> Added'
        : '<i class="ti ti-shopping-bag" aria-hidden="true"></i> Add to cart';
}