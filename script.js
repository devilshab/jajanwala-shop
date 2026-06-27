// ================================================================
// 📦 SCRIPT.JS – Kirana Store (पूरा कोड)
// ================================================================

// ---------- GLOBALS ----------
let currentUser = null;
let isSuperAdmin = false;
let currentPage = 'home';
let currentAdminSection = 'dashboard';
let selectedProductId = null;
let selectedOrderId = null;
let selectedComplaintId = null;
let currentLanguage = 'hi';
let currentOrderTab = 'pending';
let allCategories = [];
let allProducts = [];
let allOrders = [];
let currentCategoryForProducts = '';

const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// ---------- SUPER ADMINS ----------
const SUPER_ADMINS = ['nitinshab43@gmail.com']; // 🔑 अपना ईमेल डालें

// ================================================================
// 🔐 AUTHENTICATION
// ================================================================

async function handleLogin() {
    const email = $('login-email').value.trim();
    const pass = $('login-password').value.trim();
    const errEl = $('login-error');
    errEl.style.display = 'none';
    if (!email || !pass) {
        errEl.textContent = 'Please enter email and password.';
        errEl.style.display = 'block';
        return;
    }
    try {
        await auth.signInWithEmailAndPassword(email, pass);
        closeModal('login-modal');
        $('login-email').value = '';
        $('login-password').value = '';
    } catch (e) {
        errEl.textContent = e.message;
        errEl.style.display = 'block';
    }
}

async function handleSignup() {
    const email = $('login-email').value.trim();
    const pass = $('login-password').value.trim();
    const errEl = $('login-error');
    errEl.style.display = 'none';
    if (!email || !pass) {
        errEl.textContent = 'Please enter email and password.';
        errEl.style.display = 'block';
        return;
    }
    try {
        const cred = await auth.createUserWithEmailAndPassword(email, pass);
        await db.collection('users').doc(cred.user.uid).set({
            email: email,
            role: 'user',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        closeModal('login-modal');
        $('login-email').value = '';
        $('login-password').value = '';
        alert('✅ Account created! Please login.');
    } catch (e) {
        errEl.textContent = e.message;
        errEl.style.display = 'block';
    }
}

async function handleLogout() {
    await auth.signOut();
    location.reload();
}

auth.onAuthStateChanged(async user => {
    currentUser = user;
    if (user) {
        isSuperAdmin = SUPER_ADMINS.includes(user.email);
        const doc = await db.collection('users').doc(user.uid).get();
        const role = doc.exists ? doc.data().role : 'user';
        if (isSuperAdmin || role === 'admin') {
            isSuperAdmin = true;
            showAdminUI();
            loadAllAdminData();
        } else {
            isSuperAdmin = false;
            hideAdminPanel();
        }
        $('auth-btn').textContent = isSuperAdmin ? '👤 Admin' : '👤 User';
        $('auth-btn').onclick = () => { if (isSuperAdmin) toggleAdminPanel(); else handleLogout(); };
        $('nav-admin-link').style.display = isSuperAdmin ? 'inline-block' : 'none';
        $('mobile-nav-admin').style.display = isSuperAdmin ? 'block' : 'none';
        if (isSuperAdmin) $('admin-user-badge').textContent = `👤 ${user.email}`;
        loadUserOrders();
        loadUserData();
    } else {
        isSuperAdmin = false;
        $('auth-btn').textContent = 'Login';
        $('auth-btn').onclick = () => openModal('login-modal');
        $('nav-admin-link').style.display = 'none';
        $('mobile-nav-admin').style.display = 'none';
        hideAdminPanel();
        $('orders-container').innerHTML = '<p class="empty-message">Please login to see your orders.</p>';
    }
});

// ================================================================
// 👤 USER DATA
// ================================================================

async function loadUserData() {
    if (!currentUser) return;
    const doc = await db.collection('users').doc(currentUser.uid).get();
    if (doc.exists) {
        const data = doc.data();
        // Store scratch cards
        if (data.scratchCards) {
            // We'll store in window variable
            window.userScratchCards = data.scratchCards || [];
        }
    }
}

// ================================================================
// 📊 ADMIN UI
// ================================================================

function toggleAdminPanel() {
    const panel = $('admin-panel');
    if (panel.style.display === 'none' || panel.style.display === '') {
        if (isSuperAdmin) showAdminUI();
    } else {
        hideAdminPanel();
    }
}
function showAdminUI() {
    $('admin-panel').style.display = 'block';
    document.body.style.overflow = 'hidden';
    updateAdminStats();
}
function hideAdminPanel() {
    $('admin-panel').style.display = 'none';
    document.body.style.overflow = '';
}
function adminNavigate(section) {
    currentAdminSection = section;
    $$('.admin-section').forEach(el => el.classList.remove('active'));
    const target = $(`admin-${section}`);
    if (target) target.classList.add('active');
    $$('.admin-nav-link').forEach(el => el.classList.remove('active'));
    const link = document.querySelector(`.admin-nav-link[data-admin="${section}"]`);
    if (link) link.classList.add('active');
    const titles = {
        dashboard: '📊 Dashboard',
        categories: '📂 Categories',
        products: '📦 Products',
        orders: '📋 Orders',
        complaints: '📞 Complaints',
        custompages: '📄 Custom Pages',
        theme: '🎨 Theme',
        texts: '✏️ Texts',
        settings: '⚙️ Settings',
        customcode: '🧩 Custom Code'
    };
    $('admin-page-title').textContent = titles[section] || section;
}
document.querySelectorAll('.admin-nav-link').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        adminNavigate(link.dataset.admin);
    });
});
$('admin-view-site-btn').addEventListener('click', () => {
    hideAdminPanel();
    navigateTo('home');
});
$('admin-logout-btn').addEventListener('click', handleLogout);

// ================================================================
// 📊 DASHBOARD STATS
// ================================================================

async function updateAdminStats() {
    const products = await db.collection('products').get();
    const orders = await db.collection('orders').get();
    const pending = await db.collection('orders').where('status', '==', 'pending').get();
    const complaints = await db.collection('complaints').get();
    $('admin-stat-products').textContent = products.size;
    $('admin-stat-orders').textContent = orders.size;
    $('admin-stat-pending').textContent = pending.size;
    $('admin-stat-complaints').textContent = complaints.size;
}

// ================================================================
// 🔄 REAL-TIME LISTENERS
// ================================================================

function listenToCollection(collectionName, containerId, renderFn, orderByField = 'createdAt') {
    const container = $(containerId);
    if (!container) return;
    db.collection(collectionName).orderBy(orderByField, 'desc').onSnapshot(snapshot => {
        const items = [];
        snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
        renderFn(container, items);
        if (isSuperAdmin) updateAdminStats();
    }, error => console.error(`Error listening to ${collectionName}:`, error));
}

// ================================================================
// 📂 CATEGORIES (Public + Admin)
// ================================================================

function renderCategoriesPublic(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No categories.</p>';
        return;
    }
    container.innerHTML = items.map(c => `
        <div class="category-card" onclick="showCategoryProducts('${c.name}')">
            <div class="icon">${c.icon || '📁'}</div>
            <div class="name">${c.name}</div>
        </div>
    `).join('');
    allCategories = items;
}

function renderCategoriesAdmin(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No categories.</p>';
        return;
    }
    container.innerHTML = items.map(c => `
        <div class="admin-list-item">
            <div>${c.icon || '📁'} <strong>${c.name}</strong></div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="editCategory('${c.id}')">✏️</button>
                <button class="btn btn-sm btn-danger" onclick="deleteCategory('${c.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
    // Update dropdowns
    const selects = document.querySelectorAll('#product-category');
    selects.forEach(sel => {
        const currentVal = sel.value;
        sel.innerHTML = '<option value="">-- Select --</option>';
        items.forEach(c => {
            sel.innerHTML += `<option value="${c.name}">${c.icon || '📁'} ${c.name}</option>`;
        });
        if (currentVal) sel.value = currentVal;
    });
}

// ---------- CATEGORY CRUD ----------
function showAddCategoryModal() {
    $('category-modal-title').textContent = 'Add Category';
    $('category-edit-id').value = '';
    $('category-name').value = '';
    $('category-icon').value = '';
    openModal('category-modal');
}
function editCategory(id) {
    db.collection('categories').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('category-modal-title').textContent = 'Edit Category';
            $('category-edit-id').value = id;
            $('category-name').value = data.name || '';
            $('category-icon').value = data.icon || '';
            openModal('category-modal');
        }
    });
}
async function saveCategory() {
    const id = $('category-edit-id').value;
    const name = $('category-name').value.trim();
    const icon = $('category-icon').value.trim();
    if (!name) { alert('Category name required.'); return; }
    const data = { name, icon, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('categories').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('categories').add(data);
        }
        closeModal('category-modal');
    } catch (e) { alert('Error saving category: ' + e.message); }
}
async function deleteCategory(id) {
    if (confirm('Delete this category?')) {
        await db.collection('categories').doc(id).delete();
    }
}

// ================================================================
// 📦 PRODUCTS (Public + Admin)
// ================================================================

function renderProductsPublic(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No products in this category.</p>';
        return;
    }
    container.innerHTML = items.map(p => `
        <div class="product-card glass-card" data-category="${p.category || ''}">
            ${p.image ? `<img src="${p.image}" alt="${p.name}" />` : `<div style="height:150px;display:flex;align-items:center;justify-content:center;background:var(--surface);border-radius:12px;font-size:40px;">📦</div>`}
            <h4>${p.name}</h4>
            <div class="category-badge">${p.category || 'General'}</div>
            <div class="price">₹${p.price}</div>
            <p style="font-size:13px;color:var(--text-muted);margin:6px 0;">${p.description || ''}</p>
            <button class="btn btn-primary btn-sm" onclick="openOrderForm('${p.id}')">🛒 Order Now</button>
        </div>
    `).join('');
}

function renderProductsAdmin(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No products.</p>';
        return;
    }
    container.innerHTML = items.map(p => `
        <div class="admin-list-item">
            <div><strong>${p.name}</strong> (₹${p.price}) <span class="badge">${p.category || 'General'}</span></div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="editProduct('${p.id}')">✏️</button>
                <button class="btn btn-sm btn-danger" onclick="deleteProduct('${p.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
    allProducts = items;
}

// ---------- PRODUCT CRUD ----------
function showAddProductModal() {
    $('product-modal-title').textContent = 'Add Product';
    $('product-edit-id').value = '';
    $('product-name').value = '';
    $('product-category').value = '';
    $('product-price').value = '';
    $('product-desc').value = '';
    $('product-image').value = '';
    openModal('product-modal');
}
function editProduct(id) {
    db.collection('products').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('product-modal-title').textContent = 'Edit Product';
            $('product-edit-id').value = id;
            $('product-name').value = data.name || '';
            $('product-category').value = data.category || '';
            $('product-price').value = data.price || '';
            $('product-desc').value = data.description || '';
            $('product-image').value = data.image || '';
            openModal('product-modal');
        }
    });
}
async function saveProduct() {
    const id = $('product-edit-id').value;
    const name = $('product-name').value.trim();
    const category = $('product-category').value;
    const price = parseFloat($('product-price').value);
    const description = $('product-desc').value.trim();
    const image = $('product-image').value.trim();
    if (!name || !category || !price) {
        alert('Name, Category, and Price required.');
        return;
    }
    const data = { name, category, price, description, image, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('products').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('products').add(data);
        }
        closeModal('product-modal');
    } catch (e) { alert('Error saving product: ' + e.message); }
}
async function deleteProduct(id) {
    if (confirm('Delete this product?')) {
        await db.collection('products').doc(id).delete();
    }
}

// ================================================================
// 🛒 ORDER PLACEMENT (Public)
// ================================================================

function openOrderForm(productId) {
    selectedProductId = productId;
    db.collection('products').doc(productId).get().then(doc => {
        if (doc.exists) {
            const p = doc.data();
            const container = $('order-form-container');
            container.innerHTML = `
                <div class="order-product-info">
                    <h4>${p.name}</h4>
                    <p>Price: ₹${p.price}</p>
                    <p>Category: ${p.category || 'General'}</p>
                </div>
                <div class="form-group"><label>Quantity</label><input type="number" id="order-qty" value="1" min="1"></div>
                <div class="form-group"><label>Full Name</label><input type="text" id="order-name" placeholder="आपका नाम"></div>
                <div class="form-group"><label>Phone</label><input type="text" id="order-phone" placeholder="मोबाइल नंबर"></div>
                <div class="form-group"><label>Email (optional)</label><input type="email" id="order-email" placeholder="ईमेल"></div>
                <div class="form-group"><label>Delivery Address</label><textarea id="order-address" rows="3" placeholder="पता..."></textarea></div>
                <div class="form-group"><label>Google Maps Link (optional)</label><input type="text" id="order-location" placeholder="https://maps.google.com/..."></div>
                <div class="form-group"><label>Distance (km)</label><input type="number" id="order-distance" placeholder="0.5" step="0.1"></div>
                <div class="form-group"><label>Preferred Delivery Time</label>
                    <select id="order-time">
                        <option value="10 min">10 मिनट</option>
                        <option value="20 min">20 मिनट</option>
                        <option value="30 min">30 मिनट</option>
                        <option value="40 min">40 मिनट</option>
                        <option value="60 min">60 मिनट</option>
                    </select>
                </div>
                <div class="form-group"><label>Payment Type</label>
                    <select id="order-payment-type">
                        <option value="cash">Cash on Delivery</option>
                        <option value="credit">उधार (Credit)</option>
                    </select>
                </div>
                <div class="form-group"><label>House Photo (URL)</label><input type="text" id="order-house-photo" placeholder="https://..."></div>
                <div class="form-group"><label>Promo/Scratch Code (optional)</label><input type="text" id="order-promo-code" placeholder="कोड दर्ज करें"></div>
                <div id="order-summary" style="background:var(--surface);padding:12px;border-radius:10px;margin:12px 0;"></div>
                <button class="btn btn-primary" onclick="placeOrder()">📤 Place Order</button>
            `;
            // Add event listeners to update summary
            ['order-qty', 'order-distance', 'order-time'].forEach(id => {
                $(id).addEventListener('change', updateOrderSummary);
                $(id).addEventListener('input', updateOrderSummary);
            });
            updateOrderSummary();
            navigateTo('order');
        }
    });
}

function updateOrderSummary() {
    const qty = parseInt($('order-qty').value) || 1;
    const distance = parseFloat($('order-distance').value) || 0;
    const timeSlot = $('order-time').value;
    // Get base product price
    if (!selectedProductId) return;
    db.collection('products').doc(selectedProductId).get().then(doc => {
        if (doc.exists) {
            const p = doc.data();
            const basePrice = p.price || 0;
            const settings = getSettingsFromDOM();
            const deliveryCharge = calculateDeliveryCharge(distance, settings);
            const urgentCharge = calculateUrgentCharge(timeSlot, settings);
            const extraTimeCharge = calculateExtraTimeCharge(settings);
            const total = (basePrice * qty) + deliveryCharge + urgentCharge + extraTimeCharge;
            const summaryEl = $('order-summary');
            summaryEl.innerHTML = `
                <p><strong>Product:</strong> ${p.name} x ${qty}</p>
                <p><strong>Base Price:</strong> ₹${basePrice * qty}</p>
                <p><strong>Delivery Charge:</strong> ₹${deliveryCharge}</p>
                <p><strong>Urgent Charge (if any):</strong> ₹${urgentCharge}</p>
                <p><strong>Extra Time Charge (if any):</strong> ₹${extraTimeCharge}</p>
                <p style="font-size:18px;font-weight:700;color:var(--primary);"><strong>Total: ₹${total}</strong></p>
            `;
        }
    });
}

function getSettingsFromDOM() {
    return {
        baseCharge: parseFloat($('settings-base-charge')?.value) || 5,
        perKm: parseFloat($('settings-per-km')?.value) || 10,
        freeKm: parseFloat($('settings-free-km')?.value) || 0.5,
        extraStart: parseInt($('settings-extra-start')?.value) || 12,
        extraEnd: parseInt($('settings-extra-end')?.value) || 15,
        extraAmount: parseFloat($('settings-extra-amount')?.value) || 5,
        urgentCharge: parseFloat($('settings-urgent-charge')?.value) || 10
    };
}

function calculateDeliveryCharge(distance, settings) {
    if (distance <= settings.freeKm) return 0;
    return settings.baseCharge + (distance - settings.freeKm) * settings.perKm;
}

function calculateUrgentCharge(timeSlot, settings) {
    const mins = parseInt(timeSlot);
    if (mins <= 20) return settings.urgentCharge;
    return 0;
}

function calculateExtraTimeCharge(settings) {
    const now = new Date();
    const hour = now.getHours();
    if (hour >= settings.extraStart && hour < settings.extraEnd) {
        return settings.extraAmount;
    }
    return 0;
}

async function placeOrder() {
    if (!selectedProductId) { alert('No product selected.'); return; }
    const qty = parseInt($('order-qty').value) || 1;
    const name = $('order-name').value.trim();
    const phone = $('order-phone').value.trim();
    const email = $('order-email').value.trim();
    const address = $('order-address').value.trim();
    const location = $('order-location').value.trim();
    const distance = parseFloat($('order-distance').value) || 0;
    const timeSlot = $('order-time').value;
    const paymentType = $('order-payment-type').value;
    const housePhoto = $('order-house-photo').value.trim();
    const promoCode = $('order-promo-code').value.trim().toUpperCase();

    if (!name || !phone || !address) {
        alert('Name, Phone, and Address required.');
        return;
    }

    try {
        const prodDoc = await db.collection('products').doc(selectedProductId).get();
        if (!prodDoc.exists) { alert('Product not found.'); return; }
        const product = prodDoc.data();
        const settings = getSettingsFromDOM();
        const basePrice = product.price || 0;
        const deliveryCharge = calculateDeliveryCharge(distance, settings);
        const urgentCharge = calculateUrgentCharge(timeSlot, settings);
        const extraTimeCharge = calculateExtraTimeCharge(settings);
        let discount = 0;

        // Check promo code (scratch card)
        if (promoCode) {
            const snap = await db.collection('scratchcodes').where('code', '==', promoCode).where('used', '==', false).get();
            if (!snap.empty) {
                const codeDoc = snap.docs[0];
                const codeData = codeDoc.data();
                discount = codeData.value || 0; // in rupees
                // Mark as used
                await db.collection('scratchcodes').doc(codeDoc.id).update({ used: true, usedBy: currentUser ? currentUser.uid : 'anonymous' });
                // Save to user's used codes
                if (currentUser) {
                    await db.collection('users').doc(currentUser.uid).update({
                        usedScratchCodes: firebase.firestore.FieldValue.arrayUnion({ code: promoCode, usedAt: firebase.firestore.FieldValue.serverTimestamp() })
                    });
                }
            } else {
                alert('Invalid or already used code.');
                return;
            }
        }

        const total = Math.max(0, (basePrice * qty) + deliveryCharge + urgentCharge + extraTimeCharge - discount);
        const deliveryCode = generateDeliveryCode();

        const orderData = {
            productId: selectedProductId,
            productName: product.name,
            quantity: qty,
            price: basePrice,
            totalPrice: total,
            deliveryCharge: deliveryCharge,
            urgentCharge: urgentCharge,
            extraTimeCharge: extraTimeCharge,
            discount: discount,
            paymentType: paymentType,
            name, phone, email, address, location, distance, timeSlot, housePhoto,
            deliveryCode,
            status: 'pending',
            userId: currentUser ? currentUser.uid : 'anonymous',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        await db.collection('orders').add(orderData);
        alert(`✅ Order placed! Delivery Code: ${deliveryCode}\nKeep this code safe. Give it to the delivery person.`);
        navigateTo('myorders');
        // Reset order form
        selectedProductId = null;
    } catch (e) {
        alert('Error placing order: ' + e.message);
    }
}

function generateDeliveryCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// ================================================================
// 📋 MY ORDERS (User)
// ================================================================

function loadUserOrders() {
    if (!currentUser) return;
    listenToCollection('orders', 'orders-container', renderUserOrders);
}

function renderUserOrders(container, items) {
    const userItems = items.filter(o => o.userId === currentUser.uid);
    const filtered = userItems.filter(o => {
        if (currentOrderTab === 'pending') return o.status === 'pending' || o.status === 'approved';
        else return o.status === 'delivered' || o.status === 'cancelled';
    });
    if (!filtered.length) {
        container.innerHTML = `<p class="empty-message">No ${currentOrderTab} orders.</p>`;
        return;
    }
    container.innerHTML = filtered.map(o => `
        <div class="order-item">
            <div><strong>${o.productName || 'Product'}</strong> x ${o.quantity || 1}</div>
            <div>₹${o.totalPrice || 0} | ${o.paymentType || 'cash'}</div>
            <div>Status: <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></div>
            <div style="font-size:13px;color:var(--text-muted);">${o.address || ''}</div>
            <div><strong>Delivery Code:</strong> ${o.deliveryCode || 'N/A'}</div>
            ${o.status === 'pending' ? `<button class="btn btn-sm btn-danger" onclick="cancelOrder('${o.id}')">Cancel</button>` : ''}
            <button class="btn btn-sm btn-outline" onclick="viewOrderUser('${o.id}')">View</button>
        </div>
    `).join('');
}

function viewOrderUser(id) {
    db.collection('orders').doc(id).get().then(doc => {
        if (doc.exists) {
            const o = doc.data();
            alert(`📋 Order Details:\nProduct: ${o.productName}\nQuantity: ${o.quantity}\nTotal: ₹${o.totalPrice}\nStatus: ${o.status}\nDelivery Code: ${o.deliveryCode}\nAddress: ${o.address}`);
        }
    });
}

function showOrderTab(tab) {
    currentOrderTab = tab;
    $$('.order-tabs .btn').forEach(btn => btn.classList.remove('active'));
    const btns = document.querySelectorAll('.order-tabs .btn');
    if (tab === 'pending') btns[0].classList.add('active');
    else btns[1].classList.add('active');
    loadUserOrders();
}

async function cancelOrder(id) {
    if (confirm('Cancel this order?')) {
        await db.collection('orders').doc(id).update({ status: 'cancelled', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }
}

// ================================================================
// 📋 ORDERS (Admin)
// ================================================================

function renderAdminOrders(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No orders.</p>';
        return;
    }
    container.innerHTML = items.map(o => `
        <div class="admin-list-item">
            <div><strong>${o.productName || 'Product'}</strong> x${o.quantity || 1} | ₹${o.totalPrice || 0} | ${o.paymentType || 'cash'} | <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="viewOrderAdmin('${o.id}')">👁️</button>
                <button class="btn btn-sm btn-success" onclick="updateOrderStatus('${o.id}','approved')">✅</button>
                <button class="btn btn-sm btn-danger" onclick="updateOrderStatus('${o.id}','cancelled')">❌</button>
                <button class="btn btn-sm btn-warning" onclick="updateOrderStatus('${o.id}','delivered')">🚚</button>
            </div>
        </div>
    `).join('');
}

function viewOrderAdmin(id) {
    selectedOrderId = id;
    db.collection('orders').doc(id).get().then(doc => {
        if (doc.exists) {
            const o = doc.data();
            $('order-detail-content').innerHTML = `
                <p><strong>Product:</strong> ${o.productName || 'N/A'}</p>
                <p><strong>Quantity:</strong> ${o.quantity || 1}</p>
                <p><strong>Total Price:</strong> ₹${o.totalPrice || 0}</p>
                <p><strong>Payment:</strong> ${o.paymentType || 'cash'}</p>
                <p><strong>Status:</strong> <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></p>
                <p><strong>Name:</strong> ${o.name || ''}</p>
                <p><strong>Phone:</strong> ${o.phone || ''}</p>
                <p><strong>Address:</strong> ${o.address || ''}</p>
                <p><strong>Location:</strong> ${o.location || ''}</p>
                <p><strong>Distance:</strong> ${o.distance || 0} km</p>
                <p><strong>Time Slot:</strong> ${o.timeSlot || ''}</p>
                <p><strong>Delivery Code:</strong> <span style="color:var(--secondary);font-weight:bold;">${o.deliveryCode || 'N/A'}</span></p>
                ${o.housePhoto ? `<p><a href="${o.housePhoto}" target="_blank">View House Photo</a></p>` : ''}
            `;
            $('order-verify-code').value = '';
            openModal('order-modal');
        }
    });
}

async function verifyOrderCode() {
    const code = $('order-verify-code').value.trim().toUpperCase();
    if (!code) { alert('Please enter delivery code from user.'); return; }
    const doc = await db.collection('orders').doc(selectedOrderId).get();
    if (doc.exists) {
        const o = doc.data();
        if (o.deliveryCode === code) {
            alert('✅ Code verified! Delivery approved.');
            await db.collection('orders').doc(selectedOrderId).update({ status: 'delivered', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
            closeModal('order-modal');
            // Give scratch card to user (if not already)
            giveScratchCardToUser(o.userId);
        } else {
            alert('❌ Wrong code! Order cancelled and user flagged.');
            await db.collection('orders').doc(selectedOrderId).update({ status: 'cancelled', banned: true, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
            closeModal('order-modal');
        }
    }
}

async function updateOrderStatus(id, status) {
    if (confirm(`Mark order as ${status}?`)) {
        await db.collection('orders').doc(id).update({ status, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('order-modal');
    }
}

async function updateOrderStatusFromModal(status) {
    if (selectedOrderId) await updateOrderStatus(selectedOrderId, status);
}

// ================================================================
// 🎁 SCRATCH CARD (Give to user on successful delivery)
// ================================================================

async function giveScratchCardToUser(userId) {
    if (!userId) return;
    const value = Math.floor(Math.random() * 50) + 10; // ₹10 to ₹50
    const code = 'SCRATCH' + Math.random().toString(36).substring(2, 8).toUpperCase();
    await db.collection('scratchcodes').add({
        code: code,
        value: value,
        userId: userId,
        used: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    // Also store in user's collection
    await db.collection('users').doc(userId).update({
        scratchCards: firebase.firestore.FieldValue.arrayUnion({ code, value, used: false, createdAt: firebase.firestore.FieldValue.serverTimestamp() })
    });
    console.log(`🎁 Scratch card ${code} (₹${value}) given to user ${userId}`);
}

// ================================================================
// 🎫 REDEEM SCRATCH CARD (User)
// ================================================================

async function redeemScratchCode() {
    const code = $('redeem-code-input').value.trim().toUpperCase();
    if (!code) { alert('Enter a code.'); return; }
    try {
        const snap = await db.collection('scratchcodes').where('code', '==', code).where('used', '==', false).get();
        if (snap.empty) {
            $('redeem-result').innerHTML = '<p style="color:red;">❌ Invalid or already used code.</p>';
            return;
        }
        const doc = snap.docs[0];
        const data = doc.data();
        if (data.userId && data.userId !== currentUser.uid) {
            $('redeem-result').innerHTML = '<p style="color:red;">❌ This code is not for you.</p>';
            return;
        }
        await db.collection('scratchcodes').doc(doc.id).update({ used: true, usedAt: firebase.firestore.FieldValue.serverTimestamp() });
        $('redeem-result').innerHTML = `<p style="color:green;">✅ Code redeemed! You got ₹${data.value} discount on your next order.</p>`;
        // Store in session for order form
        sessionStorage.setItem('scratchCode', code);
        // Also update user
        if (currentUser) {
            await db.collection('users').doc(currentUser.uid).update({
                usedScratchCodes: firebase.firestore.FieldValue.arrayUnion({ code, value: data.value, usedAt: firebase.firestore.FieldValue.serverTimestamp() })
            });
        }
        $('redeem-code-input').value = '';
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

// ================================================================
// 📞 COMPLAINTS (User)
// ================================================================

async function submitComplaint() {
    const name = $('complaint-name').value.trim();
    const phone = $('complaint-phone').value.trim();
    const orderId = $('complaint-orderid').value.trim();
    const description = $('complaint-desc').value.trim();
    const imageUrl = $('complaint-image-url').value.trim();
    if (!name || !phone || !description) {
        alert('Name, Phone, and Description required.');
        return;
    }
    try {
        await db.collection('complaints').add({
            name, phone, orderId, description, imageUrl: imageUrl || '',
            status: 'pending',
            userId: currentUser ? currentUser.uid : 'anonymous',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        alert('✅ Complaint submitted!');
        $('complaint-name').value = '';
        $('complaint-phone').value = '';
        $('complaint-orderid').value = '';
        $('complaint-desc').value = '';
        $('complaint-image-url').value = '';
        navigateTo('home');
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

// ================================================================
// 📞 COMPLAINTS (Admin)
// ================================================================

function renderAdminComplaints(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No complaints.</p>';
        return;
    }
    container.innerHTML = items.map(c => `
        <div class="admin-list-item">
            <div><strong>${c.name || 'Unknown'}</strong> - ${c.phone || ''} | ${c.status || 'pending'}</div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="viewComplaintAdmin('${c.id}')">👁️</button>
                <button class="btn btn-sm btn-success" onclick="resolveComplaint('${c.id}')">✅</button>
                <button class="btn btn-sm btn-danger" onclick="rejectComplaint('${c.id}')">❌</button>
            </div>
        </div>
    `).join('');
}

function viewComplaintAdmin(id) {
    selectedComplaintId = id;
    db.collection('complaints').doc(id).get().then(doc => {
        if (doc.exists) {
            const c = doc.data();
            $('complaint-detail-content').innerHTML = `
                <p><strong>Name:</strong> ${c.name || ''}</p>
                <p><strong>Phone:</strong> ${c.phone || ''}</p>
                <p><strong>Order ID:</strong> ${c.orderId || 'N/A'}</p>
                <p><strong>Description:</strong> ${c.description || ''}</p>
                <p><strong>Status:</strong> ${c.status || 'pending'}</p>
                ${c.imageUrl ? `<p><a href="${c.imageUrl}" target="_blank">View Attachment</a></p>` : ''}
            `;
            openModal('complaint-modal');
        }
    });
}

async function resolveComplaint(id) {
    if (confirm('Mark this complaint as resolved?')) {
        await db.collection('complaints').doc(id).update({ status: 'resolved', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('complaint-modal');
    }
}
async function rejectComplaint(id) {
    if (confirm('Reject this complaint?')) {
        await db.collection('complaints').doc(id).update({ status: 'rejected', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('complaint-modal');
    }
}
async function resolveComplaintFromModal() {
    if (selectedComplaintId) await resolveComplaint(selectedComplaintId);
}
async function rejectComplaintFromModal() {
    if (selectedComplaintId) await rejectComplaint(selectedComplaintId);
}

// ================================================================
// 📄 CUSTOM PAGES (Admin + Public)
// ================================================================

function renderAdminCustomPages(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No custom pages.</p>';
        return;
    }
    container.innerHTML = items.map(p => `
        <div class="admin-list-item">
            <div><strong>${p.title}</strong> (/${p.slug}) ${p.showNav === 'yes' ? '🔗' : ''}</div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="editCustomPage('${p.id}')">✏️</button>
                <button class="btn btn-sm btn-danger" onclick="deleteCustomPage('${p.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
}

function showAddCustomPageModal() {
    $('custompage-modal-title').textContent = 'Add Custom Page';
    $('custompage-edit-id').value = '';
    $('custompage-title').value = '';
    $('custompage-slug').value = '';
    $('custompage-content').value = '';
    $('custompage-show-nav').value = 'yes';
    openModal('custompage-modal');
}

function editCustomPage(id) {
    db.collection('custompages').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('custompage-modal-title').textContent = 'Edit Custom Page';
            $('custompage-edit-id').value = id;
            $('custompage-title').value = data.title || '';
            $('custompage-slug').value = data.slug || '';
            $('custompage-content').value = data.content || '';
            $('custompage-show-nav').value = data.showNav || 'yes';
            openModal('custompage-modal');
        }
    });
}

async function saveCustomPage() {
    const id = $('custompage-edit-id').value;
    const title = $('custompage-title').value.trim();
    const slug = $('custompage-slug').value.trim().toLowerCase().replace(/\s+/g, '-');
    const content = $('custompage-content').value;
    const showNav = $('custompage-show-nav').value;
    if (!title || !slug) { alert('Title and slug required.'); return; }
    const data = { title, slug, content, showNav, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('custompages').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('custompages').add(data);
        }
        closeModal('custompage-modal');
        loadCustomPagesNav();
    } catch (e) { alert('Error saving page: ' + e.message); }
}

async function deleteCustomPage(id) {
    if (confirm('Delete this page?')) {
        await db.collection('custompages').doc(id).delete();
        loadCustomPagesNav();
    }
}

// ================================================================
// 🧭 CUSTOM PAGES NAVIGATION
// ================================================================

async function loadCustomPagesNav() {
    const snap = await db.collection('custompages').where('showNav', '==', 'yes').get();
    const mainNav = document.getElementById('main-nav');
    const mobileNav = document.getElementById('mobile-nav');
    mainNav.querySelectorAll('.nav-link[data-page^="custom-"]').forEach(el => el.remove());
    mobileNav.querySelectorAll('.nav-link[data-page^="custom-"]').forEach(el => el.remove());
    snap.forEach(doc => {
        const p = doc.data();
        const slug = p.slug;
        if (!slug) return;
        const a = document.createElement('a');
        a.href = '#';
        a.dataset.page = `custom-${slug}`;
        a.textContent = p.title || slug;
        a.className = 'nav-link';
        a.addEventListener('click', e => {
            e.preventDefault();
            loadCustomPageContent(slug);
        });
        mainNav.appendChild(a);
        const a2 = a.cloneNode(true);
        mobileNav.appendChild(a2);
    });
}

function loadCustomPageContent(slug) {
    db.collection('custompages').where('slug', '==', slug).get().then(snap => {
        if (!snap.empty) {
            const doc = snap.docs[0];
            const data = doc.data();
            const container = document.getElementById('custom-page-content');
            container.innerHTML = `<div class="page-header"><h2>${data.title}</h2></div><div class="custom-content">${data.content || ''}</div>`;
            $$('.page').forEach(el => el.classList.remove('active'));
            document.getElementById('page-custom').classList.add('active');
            $$('.nav-link').forEach(el => el.classList.remove('active'));
            document.querySelector(`.nav-link[data-page="custom-${slug}"]`)?.classList.add('active');
            closeMobileNav();
            hideAdminPanel();
        } else {
            alert('Page not found.');
        }
    });
}

// ================================================================
// 🎨 THEME CUSTOMIZER
// ================================================================

async function loadThemeSettings() {
    try {
        const doc = await db.collection('settings').doc('theme').get();
        if (doc.exists) {
            const data = doc.data();
            applyTheme(data);
            if (data.primary) $('theme-primary').value = data.primary;
            if (data.secondary) $('theme-secondary').value = data.secondary;
            if (data.background) $('theme-bg').value = data.background;
            if (data.cardStyle) $('theme-card-style').value = data.cardStyle;
            if (data.mode) $('theme-mode').value = data.mode;
            if (data.font) $('theme-font').value = data.font;
        }
    } catch (e) { console.error('Error loading theme:', e); }
}

function applyTheme(data) {
    const root = document.documentElement;
    if (data.primary) root.style.setProperty('--primary', data.primary);
    if (data.secondary) root.style.setProperty('--secondary', data.secondary);
    if (data.background) root.style.setProperty('--bg', data.background);
    if (data.cardStyle) {
        document.body.classList.remove('card-glass', 'card-solid', 'card-outline');
        document.body.classList.add(`card-${data.cardStyle}`);
    }
    if (data.mode) {
        document.body.classList.remove('dark-mode', 'light-mode');
        document.body.classList.add(`${data.mode}-mode`);
    }
    if (data.font) {
        document.body.style.fontFamily = data.font + ', sans-serif';
    }
}

async function saveThemeSettings() {
    const primary = $('theme-primary').value;
    const secondary = $('theme-secondary').value;
    const background = $('theme-bg').value;
    const cardStyle = $('theme-card-style').value;
    const mode = $('theme-mode').value;
    const font = $('theme-font').value;
    const data = { primary, secondary, background, cardStyle, mode, font, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        await db.collection('settings').doc('theme').set(data, { merge: true });
        applyTheme(data);
        alert('Theme saved!');
    } catch (e) { alert('Error saving theme: ' + e.message); }
}

function applyPreset(primary, secondary, bg) {
    document.documentElement.style.setProperty('--primary', primary);
    document.documentElement.style.setProperty('--secondary', secondary);
    document.documentElement.style.setProperty('--bg', bg);
    const data = { primary, secondary, background: bg, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    db.collection('settings').doc('theme').set(data, { merge: true })
        .then(() => {
            $('theme-primary').value = primary;
            $('theme-secondary').value = secondary;
            $('theme-bg').value = bg;
            alert('Preset applied!');
        })
        .catch(e => alert('Error: ' + e.message));
}

// ================================================================
// ✏️ TEXTS EDITOR
// ================================================================

async function loadAllTexts() {
    try {
        const doc = await db.collection('settings').doc('texts').get();
        if (doc.exists) {
            const data = doc.data();
            const fields = ['text-site-title', 'text-site-tagline', 'text-hero-title', 'text-hero-subtitle', 'text-hero-badge', 'text-footer-copyright'];
            fields.forEach(fid => {
                const el = $(fid);
                if (el && data[fid] !== undefined) el.value = data[fid];
            });
            applyTexts(data);
        }
    } catch (e) { console.error('Error loading texts:', e); }
}

function applyTexts(data) {
    if (data['text-site-title']) {
        document.querySelectorAll('.logo-title, .footer-title').forEach(el => el.textContent = data['text-site-title']);
        document.getElementById('site-title').textContent = data['text-site-title'];
    }
    if (data['text-site-tagline']) {
        document.querySelectorAll('.logo-sub').forEach(el => el.textContent = data['text-site-tagline']);
        document.getElementById('site-tagline').textContent = data['text-site-tagline'];
    }
    if (data['text-hero-title']) {
        const h1 = document.querySelector('.hero-title');
        if (h1) h1.innerHTML = data['text-hero-title'];
    }
    if (data['text-hero-subtitle']) {
        const p = document.querySelector('.hero-subtitle');
        if (p) p.textContent = data['text-hero-subtitle'];
    }
    if (data['text-hero-badge']) {
        const badge = document.getElementById('hero-badge');
        if (badge) badge.textContent = data['text-hero-badge'];
    }
    if (data['text-footer-copyright']) {
        document.getElementById('footer-copyright').textContent = data['text-footer-copyright'];
    }
}

async function saveAllTexts() {
    const fields = ['text-site-title', 'text-site-tagline', 'text-hero-title', 'text-hero-subtitle', 'text-hero-badge', 'text-footer-copyright'];
    const data = {};
    fields.forEach(fid => {
        const el = $(fid);
        if (el) data[fid] = el.value;
    });
    try {
        await db.collection('settings').doc('texts').set(data, { merge: true });
        applyTexts(data);
        alert('Texts saved!');
    } catch (e) { alert('Error saving texts: ' + e.message); }
}

// ================================================================
// ⚙️ SETTINGS (Delivery charges, shop status, delivery status)
// ================================================================

async function loadSettings() {
    try {
        const doc = await db.collection('settings').doc('store').get();
        if (doc.exists) {
            const data = doc.data();
            $('settings-base-charge').value = data.baseCharge || 5;
            $('settings-per-km').value = data.perKm || 10;
            $('settings-free-km').value = data.freeKm || 0.5;
            $('settings-extra-start').value = data.extraStart || 12;
            $('settings-extra-end').value = data.extraEnd || 15;
            $('settings-extra-amount').value = data.extraAmount || 5;
            $('settings-urgent-charge').value = data.urgentCharge || 10;
            $('settings-shop-status').value = data.shopStatus || 'open';
            $('settings-shop-message').value = data.shopMessage || 'दुकान बंद है...';
            $('settings-delivery-status').value = data.deliveryStatus || 'Arriving in 10 min';
            $('settings-delivery-progress').value = data.deliveryProgress || 0;
            applyStoreSettings(data);
        }
    } catch (e) { console.error('Error loading settings:', e); }
}

function applyStoreSettings(data) {
    if (data.shopStatus === 'open') {
        document.getElementById('notice-text').textContent = '📢 आज दुकान खुली है – सुबह 10 से रात 8 बजे तक';
    } else {
        document.getElementById('notice-text').textContent = '📢 ' + (data.shopMessage || 'दुकान बंद है...');
    }
    if (data.deliveryStatus) {
        document.getElementById('delivery-status-text').textContent = data.deliveryStatus;
    }
    if (data.deliveryProgress !== undefined) {
        document.getElementById('delivery-progress-bar').style.width = Math.min(100, data.deliveryProgress) + '%';
    }
}

async function saveSettings() {
    const data = {
        baseCharge: parseFloat($('settings-base-charge').value) || 5,
        perKm: parseFloat($('settings-per-km').value) || 10,
        freeKm: parseFloat($('settings-free-km').value) || 0.5,
        extraStart: parseInt($('settings-extra-start').value) || 12,
        extraEnd: parseInt($('settings-extra-end').value) || 15,
        extraAmount: parseFloat($('settings-extra-amount').value) || 5,
        urgentCharge: parseFloat($('settings-urgent-charge').value) || 10,
        shopStatus: $('settings-shop-status').value,
        shopMessage: $('settings-shop-message').value.trim(),
        deliveryStatus: $('settings-delivery-status').value.trim(),
        deliveryProgress: parseInt($('settings-delivery-progress').value) || 0,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    try {
        await db.collection('settings').doc('store').set(data, { merge: true });
        applyStoreSettings(data);
        alert('Settings saved!');
    } catch (e) { alert('Error saving settings: ' + e.message); }
}

// ================================================================
// 🧩 CUSTOM CODE (Head / Footer HTML)
// ================================================================

async function loadCustomCode() {
    try {
        const doc = await db.collection('settings').doc('customcode').get();
        if (doc.exists) {
            const data = doc.data();
            $('custom-head-html').value = data.headHTML || '';
            $('custom-footer-html').value = data.footerHTML || '';
            applyCustomCode(data);
        }
    } catch (e) { console.error('Error loading custom code:', e); }
}

function applyCustomCode(data) {
    // Remove old custom elements
    document.querySelectorAll('.custom-head-element').forEach(el => el.remove());
    document.querySelectorAll('.custom-footer-element').forEach(el => el.remove());
    if (data.headHTML) {
        const div = document.createElement('div');
        div.className = 'custom-head-element';
        div.style.display = 'none';
        div.innerHTML = data.headHTML;
        document.head.appendChild(div);
    }
    if (data.footerHTML) {
        const div = document.createElement('div');
        div.className = 'custom-footer-element';
        div.innerHTML = data.footerHTML;
        document.body.appendChild(div);
    }
}

async function saveCustomCode() {
    const data = {
        headHTML: $('custom-head-html').value,
        footerHTML: $('custom-footer-html').value,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    try {
        await db.collection('settings').doc('customcode').set(data, { merge: true });
        applyCustomCode(data);
        alert('Custom code saved!');
    } catch (e) { alert('Error saving custom code: ' + e.message); }
}

// ================================================================
// 🌐 LANGUAGE TOGGLE
// ================================================================

const translations = {
    hi: {
        site_title: 'Kirana Store',
        site_tagline: 'आपका अपना स्टोर',
        nav_home: '🏠 Home',
        nav_categories: '📂 Categories',
        nav_orders: '📋 My Orders',
        nav_complaint: '📞 Complaint',
        nav_admin: '⚙️ Admin',
        login_btn: 'Login',
        hero_title: 'स्वागत है <span class="gradient-text">आपके स्टोर</span> में',
        hero_subtitle: 'घर बैठे ऑर्डर करें, हम डिलीवर करें',
        browse_categories: '📂 कैटेगरी ब्राउज़ करें',
        categories_title: '📂 कैटेगरी',
        categories_sub: 'एक कैटेगरी चुनें और प्रोडक्ट देखें',
        back_to_categories: '⬅ वापस कैटेगरी',
        order_title: '🛒 ऑर्डर करें',
        order_sub: 'अपनी डिटेल्स भरें और ऑर्डर सबमिट करें',
        my_orders: '📋 मेरे ऑर्डर',
        orders_sub: 'आपके सभी ऑर्डर',
        pending_orders: '⏳ पेंडिंग',
        successful_orders: '✅ सक्सेसफुल',
        complaint_title: '📞 शिकायत दर्ज करें',
        complaint_sub: 'किसी भी समस्या के लिए हमें बताएं',
        complaint_name: 'आपका नाम',
        complaint_phone: 'फोन नंबर',
        complaint_orderid: 'ऑर्डर ID (अगर है)',
        complaint_desc: 'शिकायत विवरण',
        complaint_image_url: 'स्क्रीनशॉट URL (अगर है)',
        submit_complaint: '📤 शिकायत सबमिट करें',
        redeem_title: '🎫 स्क्रैच कार्ड रिडीम करें',
        redeem_sub: 'अपना कोड दर्ज करें और फ्री प्रोडक्ट पाएँ',
        enter_code: 'कोड दर्ज करें',
        redeem_btn: '✅ रिडीम करें',
        footer_title: 'Kirana Store',
        footer_copyright: '© 2026 Kirana Store. All rights reserved.'
    },
    en: {
        site_title: 'Kirana Store',
        site_tagline: 'Your Own Store',
        nav_home: '🏠 Home',
        nav_categories: '📂 Categories',
        nav_orders: '📋 My Orders',
        nav_complaint: '📞 Complaint',
        nav_admin: '⚙️ Admin',
        login_btn: 'Login',
        hero_title: 'Welcome to <span class="gradient-text">Your Store</span>',
        hero_subtitle: 'Order from home, we deliver',
        browse_categories: '📂 Browse Categories',
        categories_title: '📂 Categories',
        categories_sub: 'Choose a category and see products',
        back_to_categories: '⬅ Back to Categories',
        order_title: '🛒 Place Order',
        order_sub: 'Fill your details and submit order',
        my_orders: '📋 My Orders',
        orders_sub: 'All your orders',
        pending_orders: '⏳ Pending',
        successful_orders: '✅ Successful',
        complaint_title: '📞 Submit Complaint',
        complaint_sub: 'Tell us about any issue',
        complaint_name: 'Your Name',
        complaint_phone: 'Phone Number',
        complaint_orderid: 'Order ID (if any)',
        complaint_desc: 'Complaint Description',
        complaint_image_url: 'Screenshot URL (if any)',
        submit_complaint: '📤 Submit Complaint',
        redeem_title: '🎫 Redeem Scratch Card',
        redeem_sub: 'Enter your code and get free product',
        enter_code: 'Enter Code',
        redeem_btn: '✅ Redeem',
        footer_title: 'Kirana Store',
        footer_copyright: '© 2026 Kirana Store. All rights reserved.'
    }
};

let currentLang = 'hi';
function toggleLanguage() {
    currentLang = currentLang === 'hi' ? 'en' : 'hi';
    applyLanguage(currentLang);
    localStorage.setItem('lang', currentLang);
}
function applyLanguage(lang) {
    const t = translations[lang];
    document.querySelectorAll('[data-translate]').forEach(el => {
        const key = el.dataset.translate;
        if (t[key]) {
            if (key === 'hero_title') el.innerHTML = t[key];
            else el.textContent = t[key];
        }
    });
}
const savedLang = localStorage.getItem('lang') || 'hi';
currentLang = savedLang;
applyLanguage(currentLang);
$('lang-toggle').addEventListener('click', toggleLanguage);

// ================================================================
// 🧭 NAVIGATION
// ================================================================

function navigateTo(page) {
    currentPage = page;
    $$('.page').forEach(el => el.classList.remove('active'));
    const target = $(`page-${page}`);
    if (target) target.classList.add('active');
    $$('.nav-link').forEach(el => el.classList.remove('active'));
    const link = document.querySelector(`.nav-link[data-page="${page}"]`);
    if (link) link.classList.add('active');
    closeMobileNav();
    hideAdminPanel();
}

document.querySelectorAll('.nav-link[data-page]').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        navigateTo(link.dataset.page);
    });
});
$('mobile-menu-btn').addEventListener('click', () => {
    $('mobile-nav').classList.toggle('open');
});
function closeMobileNav() {
    $('mobile-nav').classList.remove('open');
}

// ================================================================
// 🔍 CATEGORY -> PRODUCTS VIEW
// ================================================================

function showCategoryProducts(categoryName) {
    currentCategoryForProducts = categoryName;
    navigateTo('products');
    $('products-category-title').textContent = `📦 ${categoryName}`;
    $('products-category-sub').textContent = `सभी ${categoryName} प्रोडक्ट`;
    // Filter products
    const container = $('products-container');
    const items = container.querySelectorAll('.product-card');
    items.forEach(el => {
        const cat = el.dataset.category || '';
        el.style.display = cat === categoryName ? '' : 'none';
    });
}

// ================================================================
// 🎨 MODAL HELPERS
// ================================================================

function openModal(id) {
    const modal = $(id);
    if (modal) modal.style.display = 'flex';
}
function closeModal(id) {
    const modal = $(id);
    if (modal) modal.style.display = 'none';
}
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', e => {
        if (e.target === modal) closeModal(modal.id);
    });
});

// ================================================================
// 🌓 THEME TOGGLE (public)
// ================================================================

$('theme-toggle').addEventListener('click', () => {
    const currentMode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
    const newMode = currentMode === 'dark' ? 'light' : 'dark';
    db.collection('settings').doc('theme').set({ mode: newMode }, { merge: true })
        .then(() => applyTheme({ mode: newMode }))
        .catch(e => console.error('Error toggling theme:', e));
});

// ================================================================
// 🚀 LOAD ALL ADMIN DATA
// ================================================================

function loadAllAdminData() {
    listenToCollection('categories', 'admin-categories-list', renderCategoriesAdmin);
    listenToCollection('products', 'admin-products-list', renderProductsAdmin);
    listenToCollection('orders', 'admin-orders-list', renderAdminOrders);
    listenToCollection('complaints', 'admin-complaints-list', renderAdminComplaints);
    listenToCollection('custompages', 'admin-custompages-list', renderAdminCustomPages);
    // Public listeners
    listenToCollection('categories', 'home-categories', renderCategoriesPublic);
    listenToCollection('categories', 'categories-list', renderCategoriesPublic);
    listenToCollection('products', 'products-container', renderProductsPublic);
    listenToCollection('products', 'home-products', renderProductsPublic); // optional
    loadCustomPagesNav();
    loadSettings();
    loadThemeSettings();
    loadAllTexts();
    loadCustomCode();
    // Also load settings for delivery status
    loadStoreSettings();
}

async function loadStoreSettings() {
    const doc = await db.collection('settings').doc('store').get();
    if (doc.exists) {
        applyStoreSettings(doc.data());
    }
}

// ================================================================
// 🚀 INIT
// ================================================================

// Start listeners for public
listenToCollection('categories', 'home-categories', renderCategoriesPublic);
listenToCollection('categories', 'categories-list', renderCategoriesPublic);
listenToCollection('products', 'products-container', renderProductsPublic);

// Load all settings
loadStoreSettings();
loadSettings();
loadThemeSettings();
loadAllTexts();
loadCustomCode();
loadCustomPagesNav();
loadUserOrders();
if (currentUser) loadUserData();

console.log('✅ Kirana Store script loaded!');