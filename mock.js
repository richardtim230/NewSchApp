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
        window.location.href = decodeURIComponent(redirectTo);
    } else {
        window.location.href = defaultUrl;
    }
}

const facultySelect = document.getElementById('reg-faculty');
const deptSelect = document.getElementById('reg-department');
let facultyList = [];
let departmentList = [];

// Helper: show a loading spinner inside a <select>
function showSelectSpinner(selectElem, text = "Loading...") {
    if (!selectElem) return;
    selectElem.innerHTML = `<option value="" disabled selected>${text} &#x21bb;</option>`;
    selectElem.disabled = true;
}

// Fetch faculties on page load
async function fetchFaculties() {
    if (!facultySelect) return;
    showSelectSpinner(facultySelect, "Loading faculties");
    facultyList = [];
    try {
        const res = await fetch('https://examguide.onrender.com/api/faculties');
        facultyList = await res.json();
        facultySelect.innerHTML = `<option value="">Select Faculty</option>`;
        facultyList.forEach(fac => {
            const opt = document.createElement("option");
            opt.value = fac._id;
            opt.textContent = fac.name;
            facultySelect.appendChild(opt);
        });
        facultySelect.disabled = false;
    } catch (err) {
        facultySelect.innerHTML = `<option value="" disabled selected>Error loading faculties</option>`;
        facultySelect.disabled = true;
    }
}

async function fetchDepartments(facultyId) {
    if (!deptSelect) return;
    showSelectSpinner(deptSelect, "Loading departments");
    departmentList = [];
    if (!facultyId) {
        deptSelect.innerHTML = `<option value="">Select Department</option>`;
        deptSelect.disabled = true;
        return;
    }
    try {
        const res = await fetch(`https://examguide.onrender.com/api/departments?faculty=${facultyId}`);
        departmentList = await res.json();
        deptSelect.innerHTML = `<option value="">Select Department</option>`;
        departmentList.forEach(dept => {
            const opt = document.createElement("option");
            opt.value = dept._id;
            opt.textContent = dept.name;
            deptSelect.appendChild(opt);
        });
        deptSelect.disabled = false;
    } catch (err) {
        deptSelect.innerHTML = `<option value="" disabled selected>Error loading departments</option>`;
        deptSelect.disabled = true;
    }
}

if (facultySelect) {
    facultySelect.addEventListener('change', function() {
        fetchDepartments(this.value);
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
    fetchFaculties();
    if (deptSelect) {
        showSelectSpinner(deptSelect, "Select faculty first");
        deptSelect.disabled = true;
    }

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
            let loginResponse = await fetch("https://examguide.onrender.com/api/auth/login", {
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
                }

                try {
                    let profileResp = await fetch("https://examguide.onrender.com/api/auth/me", {
                        headers: {
                            'Authorization': 'Bearer ' + loginData.token
                        }
                    });

                    let profileData = await profileResp.json();

                    if (profileResp.ok && profileData.user) {
                        const user = profileData.user;
                        localStorage.setItem('studentData', JSON.stringify(user));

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

        const institutionId = document.getElementById('reg-institution') ? document.getElementById('reg-institution').value : "OAU";
        const userType = document.getElementById('reg-user-type') ? document.getElementById('reg-user-type').value : "student";

        const manualReferral = document.getElementById('reg-referral')?.value.trim() || "";
        const profilePic = document.getElementById('reg-profile-pic')?.files[0] || null;

        const facultyText = facultyId
            ? document.querySelector(`#reg-faculty option[value="${facultyId}"]`)?.textContent || ""
            : "";

        const departmentText = departmentId
            ? document.querySelector(`#reg-department option[value="${departmentId}"]`)?.textContent || ""
            : "";

        const institutionText = institutionId || "OAU";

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

                const registerResponse = await fetch("https://examguide.onrender.com/api/auth/register", {
                    method: "POST",
                    body: formData
                });

                const result = await registerResponse.json();
                await setRegLoading(false);

                if (registerResponse.ok) {
                    localStorage.removeItem("pendingReferral");
                    showStatusModal("success", "Registration Successful", result.message || "Account created successfully.", false);

                    setTimeout(() => {
                        closeModal();
                        if (forms.login && forms.register) {
                            forms.login.classList.add('active');
                            forms.register.classList.remove('active');
                        }
                        const loginTabBtn = document.querySelector('[data-tab="login"]');
                        if (loginTabBtn) loginTabBtn.click();
                    }, 1800);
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
const GOOGLE_CLIENT_ID = document.querySelector('meta[name="google-client-id"]')?.content?.trim() || "";
const GOOGLE_AUTH_ENDPOINT = "https://examguide.onrender.com/api/auth/google";
let googleSignInInitialized = false;
let googleSignInBusy = false;
// Updated on every click so the one-time Google callback never keeps a stale tab mode.
let googleRequestedMode = 'login';

function loadGoogleIdentityServices() {
    return new Promise((resolve, reject) => {
        if (window.google?.accounts?.id) return resolve();
        const existingScript = document.querySelector('script[data-google-identity="true"]');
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

// Decode only for pre-filling the modal. The backend still verifies the ID token.
function getGoogleProfileFromCredential(credential) {
    try {
        const payload = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(decodeURIComponent(Array.from(atob(payload), c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
    } catch (e) {
        return {};
    }
}

function buildGoogleRegistrationModal(profile, credential, referralCode) {
    const fullName = String(profile.name || '').replace(/[<>"']/g, '');
    const email = String(profile.email || '').replace(/[<>"']/g, '');
    const facultyOptions = facultySelect ? facultySelect.innerHTML : '<option value="">Select Faculty</option>';
    const levelOptions = document.getElementById('reg-level')?.innerHTML || '<option value="">Select Level</option>';
    const userTypeOptions = document.getElementById('reg-user-type')?.innerHTML || '<option value="student">Student</option>';

    openModal(`
        <div class="modal-title">Complete Your Registration</div>
        <div class="modal-message" style="margin-bottom:16px">Your Google email is not linked to an ExamGuard account yet. Complete these details and we'll create your account automatically.</div>
        <form id="googleRegistrationForm" style="text-align:left;max-height:62vh;overflow-y:auto;padding:2px 4px">
            <div class="form-group"><label>Full Name</label><input id="googleRegFullname" type="text" value="${fullName}" required autocomplete="name" style="width:100%"></div>
            <div class="form-group"><label>Google Email</label><input type="email" value="${email}" readonly style="width:100%;background:#f4f6f8"></div>
            <div class="form-group"><label>Faculty</label><select id="googleRegFaculty" required style="width:100%">${facultyOptions}</select></div>
            <div class="form-group"><label>Department</label><select id="googleRegDepartment" required disabled style="width:100%"><option value="">Select Faculty First</option></select></div>
            <div class="form-group"><label>Account Type</label><select id="googleRegUserType" required style="width:100%">${userTypeOptions}</select></div>
            <div class="form-group"><label>Level</label><select id="googleRegLevel" required style="width:100%">${levelOptions}</select></div>
            <div class="form-group"><label>Phone Number</label><input id="googleRegPhone" type="tel" inputmode="numeric" pattern="[0-9]{11,14}" required placeholder="e.g. 08012345678" style="width:100%"></div>
            <div class="form-group"><label>Referral ID (Optional)</label><input id="googleRegReferral" type="text" value="${String(referralCode || '').replace(/[<>"']/g, '')}" style="width:100%"></div>
            <div class="modal-actions" style="position:sticky;bottom:0;background:#fff;padding-top:12px">
                <button type="button" class="modal-btn secondary" id="googleRegCancel">Cancel</button>
                <button type="submit" class="modal-btn" id="googleRegSubmit">Create Account</button>
            </div>
        </form>
    `, true);

    const modalFaculty = document.getElementById('googleRegFaculty');
    const modalDepartment = document.getElementById('googleRegDepartment');
    // If Google was clicked before the page's faculty request completed, load
    // the options directly into this modal instead of showing an empty select.
    if (modalFaculty && modalFaculty.options.length <= 1) {
        modalFaculty.innerHTML = '<option value="">Loading faculties...</option>';
        fetch('https://examguide.onrender.com/api/faculties')
            .then(response => { if (!response.ok) throw new Error('Could not load faculties'); return response.json(); })
            .then(faculties => {
                modalFaculty.innerHTML = '<option value="">Select Faculty</option>';
                faculties.forEach(fac => {
                    const option = document.createElement('option');
                    option.value = fac._id;
                    option.textContent = fac.name;
                    modalFaculty.appendChild(option);
                });
            })
            .catch(() => { modalFaculty.innerHTML = '<option value="">Unable to load faculties</option>'; });
    }
    modalFaculty?.addEventListener('change', async () => {
        modalDepartment.innerHTML = '<option value="">Loading departments...</option>';
        modalDepartment.disabled = true;
        try {
            const response = await fetch(`https://examguide.onrender.com/api/departments?faculty=${encodeURIComponent(modalFaculty.value)}`);
            if (!response.ok) throw new Error('Could not load departments');
            const departments = await response.json();
            modalDepartment.innerHTML = '<option value="">Select Department</option>';
            departments.forEach(dept => {
                const option = document.createElement('option');
                option.value = dept._id;
                option.textContent = dept.name;
                modalDepartment.appendChild(option);
            });
            modalDepartment.disabled = false;
        } catch (error) {
            modalDepartment.innerHTML = '<option value="">Unable to load departments - select faculty again</option>';
            modalDepartment.disabled = true;
        }
    });

    document.getElementById('googleRegCancel').onclick = () => closeModal();
    document.getElementById('googleRegistrationForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const submit = document.getElementById('googleRegSubmit');
        const details = {
            fullname: document.getElementById('googleRegFullname').value.trim(),
            faculty: modalFaculty.value,
            department: modalDepartment.value,
            userType: document.getElementById('googleRegUserType').value || 'student',
            level: document.getElementById('googleRegLevel').value,
            phone: document.getElementById('googleRegPhone').value.trim(),
            institution: document.getElementById('reg-institution')?.value || 'OAU',
            ref: document.getElementById('googleRegReferral').value.trim() || referralCode || ''
        };
        if (!details.fullname || !details.faculty || !details.department || !details.level || !details.phone) {
            showStatusModal('error', 'Required Information', 'Please complete all required fields before continuing.');
            return;
        }
        submit.disabled = true;
        submit.textContent = 'Creating Account...';
        try {
            const response = await fetch(GOOGLE_AUTH_ENDPOINT, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ credential, mode: 'register', ...details })
            });
            const result = await response.json();
            if (!response.ok || !result.token) throw new Error(result.message || 'Google registration could not be completed.');
            await completeGoogleSignIn(result);
        } catch (error) {
            submit.disabled = false;
            submit.textContent = 'Create Account';
            showStatusModal('error', 'Registration Failed', error.message || 'Please try again.');
        }
    });
}

async function completeGoogleSignIn(result) {
    localStorage.setItem('student_jwt_token', result.token);
    localStorage.setItem('token', result.token);
    if (result.user) localStorage.setItem('studentData', JSON.stringify(result.user));
    localStorage.removeItem('pendingReferral');

    let user = result.user || {};
    try {
        const profileResponse = await fetch('https://examguide.onrender.com/api/auth/me', {
            credentials: 'include',
            headers: { 'Authorization': 'Bearer ' + result.token }
        });
        const profileResult = await profileResponse.json();
        if (profileResponse.ok && profileResult.user) user = profileResult.user;
    } catch (profileError) {
        console.warn('Could not refresh Google user profile:', profileError);
    }
    localStorage.setItem('studentData', JSON.stringify(user));
    const role = user.role || 'student';
    showStatusModal('success', result.isNewUser ? 'Registration Successful' : 'Login Successful', result.isNewUser ? 'Your ExamGuard account has been created successfully.' : 'You have been signed in successfully.', false);
    setTimeout(() => {
        const defaultTarget = role === 'superadmin' ? 'supaadmin.html' : 's-dashboard';
        handleAuthSuccess(defaultTarget);
    }, 1300);
}

async function finishGoogleAuthentication(credential, requestedMode) {
    if (googleSignInBusy) return;
    googleSignInBusy = true;
    showLoadingModal(requestedMode === 'register' ? 'Preparing your registration...' : 'Signing in with Google...', 'Verifying your Google account securely.');
    try {
        const referralCode = getQueryParam('ref') || localStorage.getItem('pendingReferral') || '';
        const response = await fetch(GOOGLE_AUTH_ENDPOINT, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential, mode: requestedMode, ref: referralCode })
        });
        const result = await response.json();

        if (response.ok && result.token) {
            await completeGoogleSignIn(result);
            return;
        }

        // In Register mode, a missing account is deliberately handled as registration.
        // The API responds with this code when it needs the academic profile fields.
        if (result.code === 'GOOGLE_PROFILE_REQUIRED') {
            closeModal();
            const profile = getGoogleProfileFromCredential(credential);
            buildGoogleRegistrationModal(profile, credential, referralCode);
            return;
        }
        throw new Error(result.message || 'Google sign-in could not be completed.');
    } catch (error) {
        console.error('Google authentication error:', error);
        showStatusModal('error', requestedMode === 'register' ? 'Google Registration Failed' : 'Google Sign-In Failed', error.message || 'Please try again.', true);
    } finally {
        googleSignInBusy = false;
    }
}

async function startGoogleAuthentication() {
    if (!GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID.includes('YOUR_GOOGLE_CLIENT_ID')) {
        showStatusModal('error', 'Google Sign-In Not Configured', 'The Google Client ID has not been added to this page yet. Please contact the site administrator.', true);
        return;
    }
    // Capture the active tab before opening Google's account selector.
    googleRequestedMode = forms.register?.classList.contains('active') ? 'register' : 'login';
    try {
        await loadGoogleIdentityServices();
        if (!googleSignInInitialized) {
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: (response) => {
                    if (response?.credential) finishGoogleAuthentication(response.credential, googleRequestedMode);
                    else showStatusModal('error', 'Google Sign-In Failed', 'Google did not return a valid sign-in credential.', true);
                },
                auto_select: false,
                cancel_on_tap_outside: true
            });
            googleSignInInitialized = true;
        }
        window.google.accounts.id.prompt((notification) => {
            if (notification.isNotDisplayed?.() || notification.isSkippedMoment?.()) {
                const reason = notification.getNotDisplayedReason?.() || notification.getSkippedReason?.() || '';
                console.warn('Google prompt was not displayed:', reason);
                if (!googleSignInBusy) showStatusModal('error', 'Google Sign-In Unavailable', 'Google\'s account picker could not be opened. Check that this website is authorized in your Google OAuth settings, then try again.', true);
            }
        });
    } catch (error) {
        console.error(error);
        showStatusModal('error', 'Google Sign-In Unavailable', error.message || 'Could not load Google sign-in.', true);
    }
}

document.querySelectorAll('.social-btn.google').forEach(btn => btn.addEventListener('click', startGoogleAuthentication));
document.querySelectorAll('.social-btn.facebook').forEach(btn => btn.addEventListener('click', () => {
    showStatusModal('error', 'Facebook Login', 'Facebook login has not been configured yet.', true);
}));

// --- PWA Detection & Configuration ---
const isPWA = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
if (isPWA) {
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.classList.add("pwa-mobile");
}
