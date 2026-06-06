/**
 * frontend/src/auth.js
 * Authentication handling for NexaStore
 */

(function () {
    'use strict';

    const AUTH_API = {
        check: '/backend/check-auth.php',
        login: '/backend/login.php',
        register: '/backend/register.php',
        logout: '/backend/logout.php',
        adminCheck: '/backend/admin-check.php'
    };

    let currentUser = null;

    function escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

    function showToast(message, type = 'info', duration = 3000) {
        const toastContainer = document.getElementById('toastContainer');
        if (!toastContainer) return;

        const iconMap = {
            success: 'bi-check-circle-fill',
            error: 'bi-exclamation-circle-fill',
            info: 'bi-info-circle-fill'
        };

        const toast = document.createElement('div');
        toast.className = `toast-item ${type}`;
        toast.innerHTML = `<i class="bi ${iconMap[type] || iconMap.info}"></i> ${escapeHtml(message)}`;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }

    async function apiCall(url, method = 'GET', data = null) {
        const options = {
            method: method,
            credentials: 'include',   // ← add this
            headers: {
                'Content-Type': 'application/json'
            }
        };

        if (data) {
            options.body = JSON.stringify(data);
        }

        const response = await fetch(url, options);
        return await response.json();
    }

    async function checkAuthStatus() {
        try {
            const result = await apiCall(AUTH_API.check);
            console.log("DEBUG: Result from server:", result); // ADD THIS
            if (result.logged_in && result.data) {
                currentUser = result.data;
                updateUIForLoggedInUser();
                return true;
            } else {
                currentUser = null;
                updateUIForLoggedOutUser();
                return false;
            }
        } catch (error) {
            console.error('DEBUG: Auth check failed:', error); // ADD THIS
            currentUser = null;
            updateUIForLoggedOutUser();
            return false;
        }
    }

    function updateUIForLoggedInUser() {
        const userNameSpan = document.getElementById('userNameDisplay');
        const guestMenu = document.getElementById('guestMenu');
        const userMenuLoggedIn = document.getElementById('userMenuLoggedIn');
        const userInfoDropdown = document.getElementById('userInfoDropdown');
        const adminTabItem = document.getElementById('adminTabItem');

        if (userNameSpan) {
            userNameSpan.textContent = currentUser.username;
        }

        if (guestMenu) guestMenu.style.display = 'none';
        if (userMenuLoggedIn) {
            userMenuLoggedIn.style.display = 'block';
            if (userInfoDropdown) {
                userInfoDropdown.innerHTML = `
                    <div style="padding: 0.5rem 1rem;">
                        <div style="font-weight: 700; color: var(--text-primary);">${escapeHtml(currentUser.username)}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(currentUser.email)}</div>
                        <div style="font-size: 0.7rem; margin-top: 0.25rem;">
                            <span style="background: ${currentUser.role === 'admin' ? 'var(--pink-soft)' : '#e4f7ef'}; padding: 0.15rem 0.5rem; border-radius: 20px;">
                                ${currentUser.role === 'admin' ? '👑 Admin' : '👤 User'}
                            </span>
                        </div>
                    </div>
                `;
            }
        }

        // Show admin tab ONLY if user is admin
        if (adminTabItem) {
            if (currentUser.role === 'admin') {
                adminTabItem.style.display = 'block';
            } else {
                adminTabItem.style.display = 'none';
                // If admin tab is active, switch back to shop tab
                const adminTab = document.getElementById('admin-tab');
                if (adminTab && adminTab.classList.contains('active')) {
                    const shopTab = document.getElementById('shop-tab');
                    if (shopTab) {
                        shopTab.click();
                    }
                }
            }
        }
    }

    function updateUIForLoggedOutUser() {
        const userNameSpan = document.getElementById('userNameDisplay');
        const guestMenu = document.getElementById('guestMenu');
        const userMenuLoggedIn = document.getElementById('userMenuLoggedIn');
        const adminTabItem = document.getElementById('adminTabItem');

        if (userNameSpan) {
            userNameSpan.textContent = 'Account';
        }

        if (guestMenu) guestMenu.style.display = 'flex';
        if (userMenuLoggedIn) userMenuLoggedIn.style.display = 'none';
        if (adminTabItem) adminTabItem.style.display = 'none';
    }

    async function login(email, password) {
        try {
            const result = await apiCall(AUTH_API.login, 'POST', { email, password });

            if (result.success) {
                currentUser = result.data;
                updateUIForLoggedInUser();
                showToast('Login successful! Welcome back, ' + currentUser.username, 'success');
                return { success: true, data: currentUser };
            } else {
                showToast(result.message || 'Login failed', 'error');
                return { success: false, error: result.message };
            }
        } catch (error) {
            showToast('Network error. Please try again.', 'error');
            return { success: false, error: error.message };
        }
    }

    async function register(username, email, password) {
        try {
            const result = await apiCall(AUTH_API.register, 'POST', { username, email, password });

            if (result.success) {
                currentUser = result.data;
                updateUIForLoggedInUser();
                showToast('Registration successful! Welcome to NexaStore!', 'success');
                return { success: true, data: currentUser };
            } else {
                showToast(result.message || 'Registration failed', 'error');
                return { success: false, error: result.message };
            }
        } catch (error) {
            showToast('Network error. Please try again.', 'error');
            return { success: false, error: error.message };
        }
    }

    async function logout() {
        try {
            await apiCall(AUTH_API.logout, 'POST');
            currentUser = null;
            updateUIForLoggedOutUser();
            showToast('Logged out successfully', 'info');
            return { success: true };
        } catch (error) {
            console.error('Logout error:', error);
            return { success: false };
        }
    }

    function setupAuthEventListeners() {
        // Login form
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = document.getElementById('loginEmail').value;
                const password = document.getElementById('loginPassword').value;
                const submitBtn = document.getElementById('loginSubmitBtn');
                const feedback = document.getElementById('loginFeedback');

                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span class="spinner-pink" style="width:16px;height:16px;"></span> Logging in...';

                const result = await login(email, password);

                if (result.success) {
                    const modal = bootstrap.Modal.getInstance(document.getElementById('loginModal'));
                    if (modal) modal.hide();
                    loginForm.reset();
                    if (feedback) feedback.style.display = 'none';
                } else {
                    if (feedback) {
                        feedback.style.display = 'block';
                        feedback.className = 'form-feedback error';
                        feedback.textContent = result.error;
                    }
                }

                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> Login';
            });
        }

        // Register form
        const registerForm = document.getElementById('registerForm');
        if (registerForm) {
            registerForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const username = document.getElementById('regUsername').value;
                const email = document.getElementById('regEmail').value;
                const password = document.getElementById('regPassword').value;
                const submitBtn = document.getElementById('registerSubmitBtn');
                const feedback = document.getElementById('registerFeedback');

                if (password.length < 6) {
                    if (feedback) {
                        feedback.style.display = 'block';
                        feedback.className = 'form-feedback error';
                        feedback.textContent = 'Password must be at least 6 characters';
                    }
                    return;
                }

                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span class="spinner-pink" style="width:16px;height:16px;"></span> Creating account...';

                const result = await register(username, email, password);

                if (result.success) {
                    const modal = bootstrap.Modal.getInstance(document.getElementById('registerModal'));
                    if (modal) modal.hide();
                    registerForm.reset();
                    if (feedback) feedback.style.display = 'none';
                } else {
                    if (feedback) {
                        feedback.style.display = 'block';
                        feedback.className = 'form-feedback error';
                        feedback.textContent = result.error;
                    }
                }

                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="bi bi-person-plus"></i> Register';
            });
        }

        // Logout button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                await logout();
            });
        }

        // User dropdown toggle
        const userBtn = document.getElementById('userBtn');
        const userDropdown = document.getElementById('userDropdown');
        if (userBtn && userDropdown) {
            userBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isVisible = userDropdown.style.display === 'block';
                userDropdown.style.display = isVisible ? 'none' : 'block';
            });

            document.addEventListener('click', () => {
                userDropdown.style.display = 'none';
            });

            userDropdown.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }
    }

    // Initialize auth on page load
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            setupAuthEventListeners();
            checkAuthStatus();
        });
    } else {
        setupAuthEventListeners();
        checkAuthStatus();
    }

    // Export for use in app.js
    window.auth = {
        checkAuthStatus,
        login,
        register,
        logout,
        getCurrentUser: () => currentUser,
        isAdmin: () => currentUser && currentUser.role === 'admin'
    };
})();