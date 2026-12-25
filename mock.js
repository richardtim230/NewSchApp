// ====== HELPER: ROBUST URL PARAMETER EXTRACTION ======
function getQueryParam(name) {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.has(name)) return urlParams.get(name);

        // Fallback: Check hash or query parameters inside hash
        const hash = window.location.hash;
        if (hash.includes('?')) {
            const hashParams = new URLSearchParams(hash.substring(hash.indexOf('?')));
            if (hashParams.has(name)) return hashParams.get(name);
        }

        // Fallback: Regex extraction directly from window.location.href
        const regex = new RegExp('[?&]' + name + '=([^&#]*)', 'i');
        const match = regex.exec(window.location.href);
        return match ? decodeURIComponent(match[1]) : null;
    } catch (e) {
        console.warn('Error reading URL parameters:', e);
        return null;
    }
}

// Immediate capture of referral code from URL into localStorage
(function() {
    const ref = getQueryParam('ref');
    if (ref) {
        try {
            localStorage.setItem('pendingReferral', ref);
        } catch (e) {
            console.warn('LocalStorage error:', e);
        }
    }
})();

// ====== REDIRECT HELPER ======
function handleAuthSuccess(defaultUrl = "loader") {
    const redirectTo = getQueryParam("redirect") || sessionStorage.getItem("authRedirect");
    sessionStorage.removeItem("authRedirect");

    if (redirectTo) {
        try {
            const target = new URL(redirectTo, window.location.origin);
            const isSameOrigin = target.origin === window.location.origin;
            // Department portals use one verified subdomain, e.g. oau.examguard.com.ng.
            // Do not allow arbitrary external hosts or nested lookalike domains.
            const isDepartmentPortal = target.protocol === "https:" &&
                /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.examguard\.com\.ng$/i.test(target.hostname);
            if (isSameOrigin || isDepartmentPortal) {
                window.location.replace(target.href);
                return;
            }
        } catch (error) {
            console.warn("Ignoring invalid post-login redirect:", error);
        }
    }
    window.location.href = defaultUrl;
}

const institutionSelect = document.getElementById('reg-institution');
const facultySelect = document.getElementById('reg-faculty');
const deptSelect = document.getElementById('reg-department');
let institutionList = [];
let facultyList = [];
let departmentList = [];
const ACADEMIC_API_BASE = 'https://examguide-3g7h.onrender.com/api';

function showSelectSpinner(selectElem, text = "Loading...") {
    if (!selectElem) return;
    selectElem.innerHTML = `<option value="" disabled selected>${text} &#x21bb;</option>`;
    selectElem.disabled = true;
}

function resetSelect(selectElem, label, disabled = true) {
    if (!selectElem) return;
    selectElem.innerHTML = `<option value="">${label}</option>`;
    selectElem.disabled = disabled;
}

async function fetchInstitutions(selectElem = institutionSelect) {
    if (!selectElem) return [];
    showSelectSpinner(selectElem, 'Loading institutions');
    try {
        const response = await fetch(`${ACADEMIC_API_BASE}/institutions`);
        if (!response.ok) throw new Error('Institution request failed');
        const institutions = await response.json();
        if (!Array.isArray(institutions)) throw new Error('Invalid institution response');
        institutionList = institutions;
        selectElem.innerHTML = '<option value="">Select Institution</option>';
        institutions.forEach(institution => {
            const option = document.createElement('option');
            // Institution schema serializes MongoDB _id as `id` in its JSON response.
            // Keep _id as a fallback for environments that return the raw MongoDB field.
            const institutionId = institution.id || institution._id;
            if (!institutionId) return;
            option.value = institutionId;
            option.textContent = institution.name + (institution.abbreviation ? ` (${institution.abbreviation})` : '');
            selectElem.appendChild(option);
        });
        selectElem.disabled = false;
        return institutions;
    } catch (error) {
        console.error('Institution loading error:', error);
        selectElem.innerHTML = '<option value="" disabled selected>Unable to load institutions</option>';
        selectElem.disabled = true;
        return [];
    }
}

async function fetchFaculties(institutionId, selectElem = facultySelect) {
    if (!selectElem) return [];
    facultyList = [];
    resetSelect(selectElem, institutionId ? 'Loading faculties...' : 'Select institution first', true);
    if (!institutionId) return [];
    try {
        const response = await fetch(`${ACADEMIC_API_BASE}/faculties?institution=${encodeURIComponent(institutionId)}`);
        if (!response.ok) {
            const errorBody = await response.json().catch(() => ({}));
            throw new Error(errorBody.message || `Faculty request failed (${response.status})`);
        }
        const faculties = await response.json();
        if (!Array.isArray(faculties)) throw new Error('Invalid faculty response');
        facultyList = faculties;
        selectElem.innerHTML = '<option value="">Select Faculty</option>';
        faculties.forEach(faculty => {
            const option = document.createElement('option');
            option.value = faculty._id;
            option.textContent = faculty.name;
            selectElem.appendChild(option);
        });
        selectElem.disabled = false;
        if (!faculties.length) selectElem.innerHTML = '<option value="">No faculties available for this institution</option>';
        return faculties;
    } catch (error) {
        console.error('Faculty loading error:', {
            institutionId,
            endpoint: `${ACADEMIC_API_BASE}/faculties?institution=${encodeURIComponent(institutionId)}`,
            error
        });
        selectElem.innerHTML = '<option value="" disabled selected>Unable to load faculties — please retry</option>';
        selectElem.disabled = true;
        return [];
    }
}

async function fetchDepartments(institutionId, facultyId, selectElem = deptSelect) {
    if (!selectElem) return [];
    departmentList = [];
    resetSelect(selectElem, facultyId ? 'Loading departments...' : 'Select faculty first', true);
    if (!institutionId || !facultyId) return [];
    try {
        const query = new URLSearchParams({ institution: institutionId, faculty: facultyId });
        const response = await fetch(`${ACADEMIC_API_BASE}/departments?${query.toString()}`);
        if (!response.ok) throw new Error('Department request failed');
        const departments = await response.json();
        if (!Array.isArray(departments)) throw new Error('Invalid department response');
        departmentList = departments;
        selectElem.innerHTML = '<option value="">Select Department</option>';
        departments.forEach(department => {
            const option = document.createElement('option');
            option.value = department._id;
            option.textContent = department.name;
            selectElem.appendChild(option);
        });
        selectElem.disabled = false;
        if (!departments.length) selectElem.innerHTML = '<option value="">No departments available for this faculty</option>';
        return departments;
    } catch (error) {
        console.error('Department loading error:', error);
        selectElem.innerHTML = '<option value="" disabled selected>Unable to load departments</option>';
        selectElem.disabled = true;
        return [];
    }
}

if (institutionSelect) {
    institutionSelect.addEventListener('change', async function() {
        resetSelect(facultySelect, 'Loading faculties...', true);
        resetSelect(deptSelect, 'Select faculty first', true);
        await fetchFaculties(this.value);
    });
}
if (facultySelect) {
    facultySelect.addEventListener('change', function() {
        fetchDepartments(institutionSelect?.value, this.value);
    });
}

// ====== Tab switching and DOM initialization ======
const tabBtns = document.querySelectorAll('.tab-btn');
const forms = {
    login: document.getElementById('loginForm'),
    register: document.getElementById('registerForm')
};
const messageBox = document.getElementById('messageBox');

function initApp() {
    fetchInstitutions();
    resetSelect(facultySelect, "Select institution first", true);
    resetSelect(deptSelect, "Select faculty first", true);

    const urlRef = getQueryParam('ref');
    const tabParam = getQueryParam('tab');

    // Store in localStorage if URL contains ref
    if (urlRef) {
        try {
            localStorage.setItem('pendingReferral', urlRef);
        } catch (e) {}
    }

    // Auto-fill and lock referral input
    try {
        const refInput = document.getElementById('reg-referral');
        const pendingRef = urlRef || localStorage.getItem('pendingReferral');

        if (refInput && pendingRef) {
            refInput.value = pendingRef;
            if (urlRef) {
                refInput.readOnly = true;
                refInput.setAttribute('readonly', 'readonly');
                refInput.setAttribute('title', 'Referral code locked from link');
                refInput.classList.add('locked-referral');
            } else {
                refInput.readOnly = false;
                refInput.removeAttribute('readonly');
                refInput.removeAttribute('title');
                refInput.classList.remove('locked-referral');
            }
        }
    } catch (e) {
        console.warn('Could not auto-fill referral input:', e);
    }

    // Switch tab to 'register' if tab=register OR if referral code present in URL
    if (tabParam === 'register' || urlRef) {
        tabBtns.forEach(b => b.classList.remove('active'));
        if (forms.login) forms.login.classList.remove('active');
        if (forms.register) forms.register.classList.add('active');
        tabBtns.forEach(btn => { if (btn.dataset.tab === 'register') btn.classList.add('active'); });
        if (messageBox) messageBox.innerHTML = '';
    } else if (tabParam === 'login') {
        tabBtns.forEach(b => b.classList.remove('active'));
        if (forms.register) forms.register.classList.remove('active');
        if (forms.login) forms.login.classList.add('active');
        tabBtns.forEach(btn => { if (btn.dataset.tab === 'login') btn.classList.add('active'); });
        if (messageBox) messageBox.innerHTML = '';
    }
}

// Failsafe execution check for DOM loading
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        for (const k in forms) {
            if (forms[k]) forms[k].classList.remove('active');
        }
        if (forms[btn.dataset.tab]) forms[btn.dataset.tab].classList.add('active');
        if (messageBox) messageBox.innerHTML = '';

        if (btn.dataset.tab === 'register' && forms.register) {
            forms.register.style.display = '';
        }
    });
});

// ====== Password visibility toggle ======
document.querySelectorAll('.toggle-visibility').forEach(span => {
    span.addEventListener('click', function() {
        const input = document.getElementById(this.dataset.target);
        if (input) {
            if (input.type === 'password') {
                input.type = 'text';
                this.innerHTML = '<i class="bi bi-eye-slash"></i>';
            } else {
                input.type = 'password';
                this.innerHTML = '<i class="bi bi-eye"></i>';
            }
        }
    });
});

/* ====== UNIVERSAL MODAL SYSTEM ====== */
const modalBackdrop = document.getElementById('modalBackdrop');
const customModal = document.getElementById('customModal');
const modalContent = document.getElementById('modalContent');
const closeModalBtn = document.getElementById('closeModalBtn');

function openModal(contentHtml, allowClose = false) {
    if (!modalContent || !modalBackdrop) return;
    modalContent.innerHTML = contentHtml;
    modalBackdrop.classList.add('show');
    if (closeModalBtn) {
        closeModalBtn.style.display = allowClose ? 'block' : 'none';
    }
}
function closeModal() {
    if (modalBackdrop) modalBackdrop.classList.remove('show');
    if (modalContent) modalContent.innerHTML = '';
}
if (closeModalBtn) closeModalBtn.onclick = closeModal;
if (modalBackdrop) {
    modalBackdrop.addEventListener('click', function(e){
        if(e.target === modalBackdrop && closeModalBtn && closeModalBtn.style.display === 'block') closeModal();
    });
}

function showLoadingModal(message="Please wait...", subMsg="Processing your request...") {
    openModal(`
        <div class="modal-spinner spinner"></div>
        <div class="modal-title">${message}</div>
        <div class="modal-message">${subMsg}</div>
    `);
}
function showStatusModal(type, title, msg, allowClose=true) {
    let icon = type === "success"
        ? '<span class="modal-status-icon success"><i class="bi bi-check-circle-fill"></i></span>'
        : '<span class="modal-status-icon error"><i class="bi bi-x-circle-fill"></i></span>';
    openModal(`
        ${icon}
        <div class="modal-title">${title}</div>
        <div class="modal-message">${msg}</div>
    `, allowClose);
}
function showConfirmationModal(detailsObj, onConfirm, onCancel) {
    let detailsHtml = Object.entries(detailsObj).map(([k,v])=>
        `<dt>${k}:</dt><dd>${v}</dd>`
    ).join('');
    openModal(`
        <div class="modal-title">Are the information correct?</div>
        <dl class="modal-details">${detailsHtml}</dl>
        <div class="modal-actions">
            <button class="modal-btn secondary" id="modalCancelBtn">Cancel</button>
            <button class="modal-btn" id="modalConfirmBtn">Proceed</button>
        </div>
    `, true);
    document.getElementById('modalCancelBtn').onclick = function(){closeModal(); if(onCancel) onCancel();};
    document.getElementById('modalConfirmBtn').onclick = function(){closeModal(); if(onConfirm) onConfirm();};
}

// Helper: Validate username
function validateUsername(username) {
    return username.trim().length > 0;
}

// Spinner helpers
const loginBtn = document.getElementById('loginBtn');
const loginBtnText = document.getElementById('loginBtnText');
const loginSpinner = document.getElementById('loginSpinner');
async function setLoginLoading(isLoading) {
    if (!loginBtn) return;
    if (isLoading) {
        loginBtn.setAttribute("disabled", "disabled");
        if (loginSpinner) loginSpinner.style.display = "inline-block";
        if (loginBtnText) loginBtnText.style.display = "none";
    } else {
        loginBtn.removeAttribute("disabled");
        if (loginSpinner) loginSpinner.style.display = "none";
        if (loginBtnText) loginBtnText.style.display = "inline";
    }
}
const registerBtn = document.getElementById('registerBtn');
const registerBtnText = document.getElementById('registerBtnText');
const registerSpinner = document.getElementById('registerSpinner');
async function setRegLoading(isLoading) {
    if (!registerBtn) return;
    if (isLoading) {
        registerBtn.setAttribute("disabled", "disabled");
        if (registerSpinner) registerSpinner.style.display = "inline-block";
        if (registerBtnText) registerBtnText.style.display = "none";
    } else {
        registerBtn.removeAttribute("disabled");
        if (registerSpinner) registerSpinner.style.display = "none";
        if (registerBtnText) registerBtnText.style.display = "inline";
    }
}

// Notify the OneSignal integration after a real account is saved locally.
// push-notifications.js listens for this event and calls OneSignal.login(userId).
function notifyOneSignalAuthChanged(user) {
    const userId = user?._id || user?.id || user?.userId;
    if (!userId || String(userId).startsWith("guest_")) return;
    try {
        window.dispatchEvent(new Event("examguard:auth-changed"));
    } catch (error) {
        console.warn("Could not notify OneSignal about login:", error);
    }
}

// ====== LOGIN HANDLING ======
if (forms.login) {
    forms.login.addEventListener('submit', async function(e) {
        e.preventDefault();
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;
        if (!validateUsername(username) || !password) {
            showStatusModal("error","Login Error","Both fields are required!");
            return;
        }
        showLoadingModal("Logging in...","Please wait while we log you in.");
        await setLoginLoading(true);

        try {
            let loginResponse = await fetch("https://examguide-3g7h.onrender.com/api/auth/login", {
                method: "POST",
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({username, password})
            });
            let loginData = await loginResponse.json();

            if (loginResponse.ok) {
                localStorage.setItem('student_jwt_token', loginData.token);
                localStorage.setItem('token', loginData.token);

                if (loginData.user) {
                    localStorage.setItem('studentData', JSON.stringify(loginData.user));
                    notifyOneSignalAuthChanged(loginData.user);
                }

                try {
                    let profileResp = await fetch("https://examguide-3g7h.onrender.com/api/auth/me", {
                        headers: {
                            'Authorization': 'Bearer ' + loginData.token
                        }
                    });

                    let profileData = await profileResp.json();

                    if (profileResp.ok && profileData.user) {
                        const user = profileData.user;
                        localStorage.setItem('studentData', JSON.stringify(user));
                        notifyOneSignalAuthChanged(user);

                        const role = user.role;
                        let roleMsg = "Welcome!";

                        switch (role) {
                            case 'superadmin': roleMsg = "Welcome, Superadmin!"; break;
                            case 'admin': roleMsg = "Welcome, Admin!"; break;
                            case 'tutor': roleMsg = "Welcome, User!"; break;
                            case 'uploader': roleMsg = "Welcome, Uploader!"; break;
                            case 'pq-uploader': roleMsg = "Welcome, PQ-Uploader!"; break;
                            case 'blogger': roleMsg = "Welcome, Blogger!"; break;
                            default: roleMsg = "Welcome, Student!";
                        }

                        showStatusModal("success", "Login Successful", roleMsg, false);

                        setTimeout(() => {
                            const defaultTarget = role === 'superadmin' ? "supaadmin.html" : "s-dashboard";
                            handleAuthSuccess(defaultTarget);
                        }, 1300);

                        await setLoginLoading(false);
                        return;
                    }
                } catch (err) {
                    console.error(err);
                    showStatusModal("success", "Login Successful", "You have been logged in!", false);
                    setTimeout(() => {
                        handleAuthSuccess("s-dashboard");
                    }, 1200);
                }

                await setLoginLoading(false);
                return;
            }
            showStatusModal("error","Login Failed",loginData.message || "Login failed");
        } catch (err) {
            showStatusModal("error","Network Error","Network or server error. Please try again.");
        }
        await setLoginLoading(false);
    });
}

// ====== REGISTRATION HANDLING (with confirmation modal) ======
if (forms.register) {
    forms.register.addEventListener('submit', async function(e) {
        e.preventDefault();

        const fullName = document.getElementById('reg-fullname').value.trim();
        const username = document.getElementById('reg-username').value.trim();
        const password = document.getElementById('reg-password').value;
        const email = document.getElementById('reg-email').value.trim();
        const facultyId = document.getElementById('reg-faculty').value;
        const departmentId = document.getElementById('reg-department').value;
        const level = document.getElementById('reg-level').value;
        const phone = document.getElementById('reg-phone').value.trim();

        const institutionId = document.getElementById('reg-institution')?.value || "";
        const userType = document.getElementById('reg-user-type') ? document.getElementById('reg-user-type').value : "student";

        const manualReferral = document.getElementById('reg-referral')?.value.trim() || "";
        const profilePic = document.getElementById('reg-profile-pic')?.files[0] || null;

        const facultyText = facultyId
            ? document.querySelector(`#reg-faculty option[value="${facultyId}"]`)?.textContent || ""
            : "";

        const departmentText = departmentId
            ? document.querySelector(`#reg-department option[value="${departmentId}"]`)?.textContent || ""
            : "";

        const institutionText = institutionSelect?.selectedOptions[0]?.textContent || "";

        const userTypeText = userType
            ? (document.querySelector(`#reg-user-type option[value="${userType}"]`)?.textContent || userType)
            : "";

        if (
            !fullName ||
            !username ||
            !password ||
            !email ||
            !institutionId ||
            !facultyId ||
            !departmentId ||
            !level ||
            !phone ||
            !userType
        ) {
            showStatusModal("error", "Registration Error", "All required fields must be completed.");
            return;
        }

        const urlRef = getQueryParam('ref');
        const referralCode = urlRef || localStorage.getItem('pendingReferral') || manualReferral || "";

        showConfirmationModal({
            "Full Name": fullName,
            "Username": username,
            "Email": email,
            "Institution": institutionText,
            "Faculty": facultyText,
            "Department": departmentText,
            "Account Type": userTypeText,
            "Level": level,
            "Phone": phone,
            ...(referralCode ? { "Referral ID": referralCode } : {}),
            ...(profilePic ? { "Profile Picture": profilePic.name } : {})
        }, async function proceedReg() {

            showLoadingModal("Registering...", "Please wait while we create your account.");
            await setRegLoading(true);

            try {
                const formData = new FormData();
                formData.append("fullname", fullName);
                formData.append("username", username);
                formData.append("password", password);
                formData.append("email", email);
                formData.append("faculty", facultyId);
                formData.append("department", departmentId);
                formData.append("level", level);
                formData.append("phone", phone);

                if (institutionId) formData.append("institution", institutionId);
                if (userType) formData.append("userType", userType);
                if (referralCode) formData.append("ref", referralCode);
                if (profilePic) formData.append("profilePic", profilePic);

                const registerResponse = await fetch("https://examguide-3g7h.onrender.com/api/auth/register", {
                    method: "POST",
                    body: formData
                });

                const result = await registerResponse.json();
                await setRegLoading(false);

                if (registerResponse.ok) {
                    localStorage.removeItem("pendingReferral");
                    showStatusModal("success", "Registration Successful", result.message || "Account created successfully.", false);

                    // Some registration responses issue a token immediately. If so,
                    // finish authentication and return to the originating department.
                    if (result.token) {
                        localStorage.setItem('student_jwt_token', result.token);
                        localStorage.setItem('token', result.token);
                        if (result.user) {
                            localStorage.setItem('studentData', JSON.stringify(result.user));
                            notifyOneSignalAuthChanged(result.user);
                        }
                        setTimeout(() => handleAuthSuccess('s-dashboard'), 1300);
                    } else {
                        // Attempt an immediate sign-in so registration can return to
                        // the department website without requiring a second form submit.
                        let signedIn = false;
                        try {
                            const autoLoginResponse = await fetch("https://examguide-3g7h.onrender.com/api/auth/login", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ username, password })
                            });
                            const autoLoginData = await autoLoginResponse.json().catch(() => ({}));
                            if (autoLoginResponse.ok && autoLoginData.token) {
                                localStorage.setItem('student_jwt_token', autoLoginData.token);
                                localStorage.setItem('token', autoLoginData.token);
                                if (autoLoginData.user) {
                                    localStorage.setItem('studentData', JSON.stringify(autoLoginData.user));
                                    notifyOneSignalAuthChanged(autoLoginData.user);
                                }
                                signedIn = true;
                            }
                        } catch (autoLoginError) {
                            console.warn("Automatic sign-in after registration was unavailable:", autoLoginError);
                        }
                        if (signedIn) {
                            setTimeout(() => handleAuthSuccess('s-dashboard'), 1300);
                        } else {
                            // If verification or backend policy requires a manual login,
                            // keep the redirect query intact for that next login attempt.
                            setTimeout(() => {
                                closeModal();
                                if (forms.login && forms.register) {
                                    forms.login.classList.add('active');
                                    forms.register.classList.remove('active');
                                }
                                const loginTabBtn = document.querySelector('[data-tab="login"]');
                                if (loginTabBtn) loginTabBtn.click();
                            }, 1800);
                        }
                    }
                } else {
                    showStatusModal("error", "Registration Failed", result.message || "Could not register.");
                }
            } catch (err) {
                console.error(err);
                await setRegLoading(false);
                showStatusModal("error", "Network Error", "Could not connect to server.");
            }
        });
    });
}

// ====== Guest login ======
(function setupGuestLogin() {
    const guestBtn = document.createElement('button');
    guestBtn.type = 'button';
    guestBtn.id = 'guestLoginBtn';
    guestBtn.textContent = 'Continue as Guest';
    guestBtn.className = 'btn-primary';
    guestBtn.style.background = '#fff';
    guestBtn.style.color = 'var(--primary)';
    guestBtn.style.border = '1.5px solid rgba(39,110,241,0.12)';
    guestBtn.style.marginTop = '8px';

    const loginBtnElem = document.getElementById('loginBtn');
    if (loginBtnElem && loginBtnElem.parentNode) {
        loginBtnElem.parentNode.insertBefore(guestBtn, loginBtnElem.nextSibling);
    }

    guestBtn.addEventListener('click', function () {
        const guestUser = {
            _id: 'guest_' + Date.now(),
            username: 'guest',
            fullname: 'Guest User',
            email: '',
            role: 'guest',
            referralCode: '',
            creditPoints: 0,
            verified: false,
            createdAt: new Date().toISOString()
        };

        localStorage.setItem('student_jwt_token', 'guest_token');
        localStorage.setItem('token', 'guest_token');
        localStorage.setItem('studentData', JSON.stringify(guestUser));

        showStatusModal('success', 'Guest Login', 'You are now signed in as a guest. Some features may be limited.', false);

        setTimeout(() => {
            try { closeModal(); } catch (e) {}
            handleAuthSuccess('loader');
        }, 1200);
    });
})();

// ====== GOOGLE LOGIN & REGISTRATION ======
// Keep Google's official Identity Services button (renderButton). Do not replace
// it with a custom imitation button: Google renders and assigns the button UI.
const GOOGLE_CLIENT_ID = document.querySelector('meta[name="google-client-id"]')?.content?.trim() || "";
const GOOGLE_AUTH_ENDPOINT = "https://examguide-3g7h.onrender.com/api/auth/google";
const GOOGLE_API_BASE = "https://examguide-3g7h.onrender.com/api";
let googleSignInInitialized = false;
let googleSignInBusy = false;
let googleAuthIntent = "login";
let googlePendingCredential = "";

function loadGoogleIdentityServices() {
    return new Promise((resolve, reject) => {
        if (window.google?.accounts?.id) return resolve();
        const existingScript = document.querySelector('script[data-google-identity="true"], script[src*="accounts.google.com/gsi/client"]');
        if (!existingScript) {
            const script = document.createElement("script");
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.defer = true;
            script.dataset.googleIdentity = "true";
            script.onerror = () => reject(new Error("Google sign-in could not be loaded."));
            document.head.appendChild(script);
        }
        const startedAt = Date.now();
        const poll = setInterval(() => {
            if (window.google?.accounts?.id) {
                clearInterval(poll);
                resolve();
            } else if (Date.now() - startedAt > 12000) {
                clearInterval(poll);
                reject(new Error("Google sign-in is taking too long to load. Please try again."));
            }
        }, 150);
    });
}

function googleEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
}

async function googleRequestRegistrationProfile(credential, googleProfile = {}) {
    // Ask the backend first. It verifies the Google credential and checks whether
    // this email already has an ExamCompass account before showing the form.
    const payload = {
        credential,
        mode: "register",
        intent: "register",
        ref: getQueryParam("ref") || localStorage.getItem("pendingReferral") || ""
    };
    const response = await fetch(GOOGLE_AUTH_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.token) return completeGoogleSignIn(result, "register");
    if (result.code !== "GOOGLE_PROFILE_REQUIRED") {
        throw new Error(result.message || "Google registration could not be started.");
    }
    googlePendingCredential = credential;
    const profile = result.googleUser || {};
    await showGoogleRegistrationModal(
        result.email || profile.email || googleProfile.email || "",
        profile.name || googleProfile.name || "",
        profile.picture || googleProfile.picture || ""
    );
}

function getGoogleCredentialProfile(credential) {
    try {
        const payload = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const decoded = decodeURIComponent(atob(payload).split("").map(ch => "%" + ch.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
        const claims = JSON.parse(decoded);
        return { email: claims.email || "", name: claims.name || "", picture: claims.picture || "" };
    } catch (_) {
        return { email: "", name: "" };
    }
}

async function showGoogleRegistrationModal(googleEmail = "", suggestedName = "", googlePicture = "") {
    const avatar = googlePicture
        ? `<img class="google-reg-avatar" src="${googleEscape(googlePicture)}" alt="Google profile picture" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
        : `<div class="google-reg-avatar-fallback"><i class="bi bi-person-fill"></i></div>`;
    openModal(`
        <div class="google-registration-shell">
            <div class="google-reg-heading">
                <div class="google-reg-brand">${avatar}<span><strong>Welcome to ExamCompass</strong><small>One last step to get started</small></span></div>
                <h2 id="modalTitle">Complete your registration</h2>
                <p>Your Google account has been verified. Confirm your details and complete the remaining information below.</p>
                <div class="google-reg-verified"><i class="bi bi-shield-check"></i> Google email verified</div>
            </div>
            <form id="googleRegistrationForm" class="google-registration-form">
                <div class="google-reg-section-title">Personal information</div>
                <div class="form-group">
                    <label for="googleRegFullname">Full Name</label>
                    <input id="googleRegFullname" name="fullname" type="text" value="${googleEscape(suggestedName)}" required autocomplete="name" placeholder="Your full name">
                </div>
                <div class="form-group">
                    <label for="googleRegEmail">Email Address</label>
                    <input id="googleRegEmail" type="email" value="${googleEscape(googleEmail)}" readonly autocomplete="email">
                </div>
                <div class="google-reg-section-title">Academic information</div>
                <div class="form-group">
                    <label for="googleRegInstitution">Institution</label>
                    <select id="googleRegInstitution" required><option value="">Loading institutions...</option></select>
                </div>
                <div class="form-group">
                    <label for="googleRegFaculty">Faculty</label>
                    <select id="googleRegFaculty" required disabled><option value="">Select institution first</option></select>
                </div>
                <div class="form-group">
                    <label for="googleRegDepartment">Department</label>
                    <select id="googleRegDepartment" required disabled><option value="">Select faculty first</option></select>
                </div>
                <div class="google-reg-grid">
                    <div class="form-group">
                        <label for="googleRegUserType">Account Type</label>
                        <select id="googleRegUserType" required>
                            <option value="">Select Account Type</option>
                            <option value="student">Student</option>
                            <option value="post_utme">Post-UTME Applicant</option>
                            <option value="alumni">Alumni</option>
                            <option value="staff">Staff</option>
                            <option value="guest">Guest</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="googleRegLevel">Level</label>
                        <select id="googleRegLevel" required>
                            <option value="">Select Level</option>
                            <option value="Post UTME">POST UTME</option>
                            <option value="100">100</option><option value="200">200</option>
                            <option value="300">300</option><option value="400">400</option>
                        </select>
                    </div>
                </div>
                <div class="google-reg-section-title">Contact and referral</div>
                <div class="form-group">
                    <label for="googleRegPhone">Phone Number</label>
                    <input id="googleRegPhone" type="tel" required pattern="[0-9]{11,14}" maxlength="14" inputmode="numeric" placeholder="08012345678" autocomplete="tel">
                </div>
                <div class="form-group">
                    <label for="googleRegReferral">Referral ID <span>(Optional)</span></label>
                    <input id="googleRegReferral" type="text" value="${googleEscape(getQueryParam("ref") || localStorage.getItem("pendingReferral") || "")}" placeholder="Enter referral ID">
                </div>
                <div class="google-reg-actions">
                    <button type="button" class="google-reg-cancel" id="googleRegCancel">Cancel</button>
                    <button type="submit" class="google-reg-submit" id="googleRegSubmit"><span>Complete Registration</span><i class="bi bi-arrow-right"></i></button>
                </div>
                <div class="google-reg-secure-note"><i class="bi bi-lock-fill"></i> Your information is submitted securely.</div>
            </form>
        </div>
    `, true);

    const institutionEl = document.getElementById("googleRegInstitution");
    const facultyEl = document.getElementById("googleRegFaculty");
    const departmentEl = document.getElementById("googleRegDepartment");
    await fetchInstitutions(institutionEl);
    resetSelect(facultyEl, "Select institution first", true);
    resetSelect(departmentEl, "Select faculty first", true);

    institutionEl.addEventListener("change", async () => {
        resetSelect(facultyEl, "Loading faculties...", true);
        resetSelect(departmentEl, "Select faculty first", true);
        await fetchFaculties(institutionEl.value, facultyEl);
    });
    facultyEl.addEventListener("change", async () => {
        await fetchDepartments(institutionEl.value, facultyEl.value, departmentEl);
    });

    document.getElementById("googleRegCancel").addEventListener("click", () => {
        googlePendingCredential = "";
        closeModal();
    });

    document.getElementById("googleRegistrationForm").addEventListener("submit", async event => {
        event.preventDefault();
        const submit = document.getElementById("googleRegSubmit");
        const details = {
            fullname: document.getElementById("googleRegFullname").value.trim(),
            faculty: facultyEl.value,
            department: departmentEl.value,
            institution: institutionEl.value,
            userType: document.getElementById("googleRegUserType").value,
            level: document.getElementById("googleRegLevel").value,
            phone: document.getElementById("googleRegPhone").value.trim(),
            ref: document.getElementById("googleRegReferral").value.trim()
        };
        if (!details.fullname || !details.institution || !details.faculty || !details.department || !details.userType || !details.level || !details.phone) {
            showStatusModal("error", "Missing Information", "Please complete all required registration fields.", true);
            return;
        }
        if (!/^[0-9]{11,14}$/.test(details.phone)) {
            showStatusModal("error", "Invalid Phone Number", "Enter a valid phone number using 11 to 14 digits.", true);
            return;
        }
        if (!googlePendingCredential) {
            showStatusModal("error", "Session Expired", "Please restart Google registration.", true);
            return;
        }

        submit.disabled = true;
        submit.innerHTML = '<span class="google-reg-button-spinner"></span> Creating account...';
        try {
            const response = await fetch(GOOGLE_AUTH_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ credential: googlePendingCredential, mode: "register", intent: "register", ...details })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.token) throw new Error(result.message || "Your account could not be created.");
            googlePendingCredential = "";
            localStorage.removeItem("pendingReferral");
            await completeGoogleSignIn(result, "register");
        } catch (error) {
            console.error("Google registration submission error:", error);
            closeModal();
            showStatusModal("error", "Registration Failed", error.message || "Please try again.", true);
            // Keep the verified credential so the user can reopen/retry if the server rejected a transient request.
            submit.disabled = false;
        }
    });
}

async function completeGoogleSignIn(result, requestedAction) {
    if (!result?.token) throw new Error("The server did not return a login token.");
    localStorage.setItem("student_jwt_token", result.token);
    localStorage.setItem("token", result.token);
    localStorage.removeItem("pendingReferral");

    let user = result.user || {};
    try {
        const profileResponse = await fetch(`${GOOGLE_API_BASE}/auth/me`, {
            headers: { "Authorization": "Bearer " + result.token }
        });
        const profileResult = await profileResponse.json();
        if (profileResponse.ok && profileResult.user) user = profileResult.user;
    } catch (profileError) {
        console.warn("Could not refresh Google user profile:", profileError);
    }
    localStorage.setItem("studentData", JSON.stringify(user));
    notifyOneSignalAuthChanged(user);
    const role = user.role || "student";
    const isNew = !!result.isNewUser;
    showStatusModal(
        "success",
        isNew ? "Registration Successful" : (requestedAction === "register" ? "Account Already Exists" : "Login Successful"),
        isNew
            ? "Your ExamGuard account has been created successfully."
            : (requestedAction === "register"
                ? "An account with this Google email already exists. You have been signed in."
                : "You have been signed in successfully."),
        false
    );
    setTimeout(() => {
        handleAuthSuccess(role === "superadmin" ? "supaadmin.html" : "s-dashboard");
    }, 1300);
}

async function finishGoogleAuthentication(credential) {
    if (googleSignInBusy) return;
    googleSignInBusy = true;
    const requestedAction = googleAuthIntent === "register" ? "register" : "login";
    if (requestedAction === "register") {
        const googleProfile = getGoogleCredentialProfile(credential);
        showLoadingModal("Checking your Google account...", "Verifying your email and checking your ExamCompass registration.");
        try {
            await googleRequestRegistrationProfile(credential, googleProfile);
        } catch (error) {
            console.error("Google registration pre-check error:", error);
            showStatusModal("error", "Google Registration", error.message || "Please try again.", true);
        } finally {
            googleSignInBusy = false;
        }
        return;
    }
    showLoadingModal("Signing in with Google...", "Verifying your Google account securely.");
    try {
        const referralCode = getQueryParam("ref") || localStorage.getItem("pendingReferral") || "";
        const response = await fetch(GOOGLE_AUTH_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                credential,
                mode: requestedAction,
                intent: requestedAction,
                ref: referralCode
            })
        });
        const result = await response.json().catch(() => ({}));

        if (response.ok && result.token) {
            await completeGoogleSignIn(result, requestedAction);
            return;
        }
        if (requestedAction === "register" && result.code === "GOOGLE_PROFILE_REQUIRED") {
            closeModal();
            await showGoogleRegistrationModal(result.email || result.googleUser?.email || "");
            return;
        }
        throw new Error(result.message || "Google sign-in could not be completed.");
    } catch (error) {
        console.error("Google authentication error:", error);
        showStatusModal("error", "Google Sign-In Failed", error.message || "Please try again.", true);
    } finally {
        googleSignInBusy = false;
    }
}

async function initializeGoogleSignInButtons() {
    if (!GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID.includes("YOUR_GOOGLE_CLIENT_ID")) {
        console.error("Google Client ID is missing from the page meta tag.");
        document.querySelectorAll(".google-signin-container").forEach(container => {
            container.textContent = "Google Sign-In is not configured";
        });
        return;
    }
    try {
        await loadGoogleIdentityServices();
        if (!googleSignInInitialized) {
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: response => {
                    if (response?.credential) finishGoogleAuthentication(response.credential);
                    else showStatusModal("error", "Google Sign-In Failed", "Google did not return a valid sign-in credential.", true);
                },
                auto_select: false,
                cancel_on_tap_outside: true,
                use_fedcm_for_prompt: true
            });
            googleSignInInitialized = true;
        }

        document.querySelectorAll(".google-signin-container").forEach(container => {
            if (container.dataset.googleRendered === "true") return;
            container.innerHTML = "";
            const width = Math.floor(container.getBoundingClientRect().width || 240);
            window.google.accounts.id.renderButton(container, {
                type: "standard",
                theme: "outline",
                size: "large",
                text: "continue_with",
                shape: "rectangular",
                logo_alignment: "left",
                width: Math.max(180, Math.min(width, 400)),
                click_listener: () => {
                    googleAuthIntent = container.dataset.googleAction === "register" ? "register" : "login";
                }
            });
            container.dataset.googleRendered = "true";
        });
    } catch (error) {
        console.error("Google Sign-In initialization error:", error);
        document.querySelectorAll(".google-signin-container").forEach(container => {
            container.textContent = "Google Sign-In could not load. Refresh and try again.";
        });
    }
}

initializeGoogleSignInButtons();

document.querySelectorAll(".social-btn.facebook").forEach((btn) => {
    btn.addEventListener("click", () => {
        showStatusModal("error", "Facebook Login", "Facebook login has not been configured yet.", true);
    });
});

// --- PWA Detection & Configuration ---
const isPWA = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
if (isPWA) {
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.classList.add("pwa-mobile");
}

// ====== SAVED ACCOUNT CONFIRMATION ======
// Validate any stored session with the API before showing the account chooser.
(function setupSavedAccountConfirmation() {
    const screen = document.getElementById('savedAccountScreen');
    const layout = document.querySelector('.layout');
    const continueBtn = document.getElementById('continueSavedAccount');
    const logoutBtn = document.getElementById('logoutSavedAccount');
    const nameEl = document.getElementById('savedAccountName');
    const emailEl = document.getElementById('savedAccountEmail');
    const continueNameEl = document.getElementById('continueSavedAccountName');
    const avatarEl = document.getElementById('savedAccountAvatar');
    if (!screen || !layout) {
        document.body.classList.remove('session-checking');
        return;
    }

    let verifiedUser = null;
    let destination = 's-dashboard';

    function showLoginPage(message) {
        screen.classList.remove('is-visible');
        layout.style.display = '';
        document.body.classList.remove('session-checking');
        if (message) {
            const box = document.getElementById('messageBox');
            if (box) box.innerHTML = `<div class="alert alert-info" role="status">${escapeAccountText(message)}</div>`;
        }
    }

    function escapeAccountText(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
        }[ch]));
    }

    function renderAccount(user) {
        verifiedUser = user || {};
        const fullName = verifiedUser.fullname || verifiedUser.fullName || verifiedUser.name || verifiedUser.username || 'ExamCompass Student';
        const email = verifiedUser.email || verifiedUser.username || 'Signed in account';
        const role = String(verifiedUser.role || verifiedUser.userType || 'student').toLowerCase();
        destination = role === 'superadmin' ? 'supaadmin.html' : 's-dashboard';
        nameEl.textContent = fullName;
        emailEl.textContent = email;
        continueNameEl.textContent = fullName.split(/\s+/)[0] || 'Student';
        const initials = fullName.trim().split(/\s+/).slice(0,2).map(part => part.charAt(0)).join('').toUpperCase() || 'EC';
        const photo = verifiedUser.profilePic || verifiedUser.profilePicture || verifiedUser.avatar || verifiedUser.photo || verifiedUser.image || '';
        if (photo && typeof photo === 'string') {
            const img = document.createElement('img');
            img.alt = '';
            img.referrerPolicy = 'no-referrer';
            img.src = photo;
            img.onerror = () => { avatarEl.textContent = initials; };
            avatarEl.textContent = '';
            avatarEl.appendChild(img);
        } else {
            avatarEl.textContent = initials;
        }
        layout.style.display = 'none';
        screen.classList.add('is-visible');
        document.body.classList.remove('session-checking');
    }

    async function validateStoredSession() {
        let token = '';
        let cachedUser = null;
        try {
            token = localStorage.getItem('student_jwt_token') || localStorage.getItem('token') || '';
            const rawUser = localStorage.getItem('studentData');
            if (rawUser) cachedUser = JSON.parse(rawUser);
        } catch (error) {
            console.warn('Could not read saved account data:', error);
        }
        if (!token) {
            showLoginPage();
            return;
        }
        // Guest mode is a locally-created limited session, not an API JWT.
        if (token === 'guest_token' && cachedUser) {
            renderAccount(cachedUser);
            return;
        }
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 10000);
            const response = await fetch('https://examguide-3g7h.onrender.com/api/auth/me', {
                headers: { 'Authorization': 'Bearer ' + token },
                cache: 'no-store',
                signal: controller.signal
            });
            clearTimeout(timeout);
            if (response.status === 401 || response.status === 403) {
                localStorage.removeItem('student_jwt_token');
                localStorage.removeItem('token');
                localStorage.removeItem('studentData');
                showLoginPage('Your previous session has expired. Please log in again.');
                return;
            }
            if (!response.ok) throw new Error('Session verification failed');
            const result = await response.json();
            const user = result.user || result.data?.user || result;
            if (!user || typeof user !== 'object' || !(user._id || user.id || user.username || user.email || user.fullname || user.fullName)) {
                throw new Error('The server did not return a valid account profile');
            }
            localStorage.setItem('studentData', JSON.stringify(user));
            verifiedUser = user;
            renderAccount(user);
        } catch (error) {
            console.warn('Saved session could not be verified:', error);
            // Do not trust a stale local profile as proof of an active session.
            showLoginPage('We could not verify your saved session. Please log in to continue.');
        }
    }

    if (continueBtn) {
        continueBtn.addEventListener('click', () => {
            if (!verifiedUser) return;
            continueBtn.disabled = true;
            continueBtn.textContent = 'Continuing...';
            try { notifyOneSignalAuthChanged(verifiedUser); } catch (error) {}
            // The saved-account Continue action always opens the student dashboard.
            window.location.replace('https://examguard.com.ng/s-dashboard');
        });
    }
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('student_jwt_token');
            localStorage.removeItem('token');
            localStorage.removeItem('studentData');
            try { window.dispatchEvent(new Event('examguard:auth-changed')); } catch (error) {}
            verifiedUser = null;
            screen.classList.remove('is-visible');
            showLoginPage();
            const loginTab = document.querySelector('[data-tab="login"]');
            if (loginTab) loginTab.click();
        });
    }

    validateStoredSession();
})();
