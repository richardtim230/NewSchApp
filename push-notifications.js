/* ExamGuard PWA push integration. Public app ID only; REST API keys stay on the backend. */
(function () {
  "use strict";
  const HOST_CONFIG = {
    "www.examguard.com.ng": {
      appId: "85c1ffaa-abcf-4acb-be6b-79bde698bdc0"
    },
    "examguard.com.ng": {
      appId: "85c1ffaa-abcf-4acb-be6b-79bde698bdc0"
    },
    "oau.examgaurd.com.ng": {
      appId: "39326914-3a29-4a39-ace7-a9ae2545c93c",
      safariWebId: "web.onesignal.auto.6836a56b-23bd-4172-b38f-daf17d70b8cc"
    }
  };
  const hostConfig = HOST_CONFIG[window.location.hostname.toLowerCase()];
  if (!hostConfig) {
    console.warn("[ExamGuard Push] No OneSignal app is configured for this domain:", window.location.hostname);
    return;
  }
  const SDK_URL = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
  const TOKEN_KEYS = ["examguard_token", "token", "student_jwt_token", "authToken"];
  const USER_KEYS = ["examguard_user", "user", "student", "currentUser"];
  let oneSignalReady = false;
  let oneSignalUserId = null;
  let initializationPromise = null;

  function waitForWorkerActivation(registration, timeoutMs = 12000) {
    if (registration.active) return Promise.resolve(registration);

    return new Promise((resolve, reject) => {
      const worker = registration.installing || registration.waiting;
      if (!worker) {
        reject(new Error('OneSignal service worker did not start installing.'));
        return;
      }

      const timeout = setTimeout(() => {
        worker.removeEventListener('statechange', onStateChange);
        reject(new Error('Timed out waiting for OneSignal service worker activation.'));
      }, timeoutMs);

      function onStateChange() {
        if (worker.state === 'activated' || registration.active) {
          clearTimeout(timeout);
          worker.removeEventListener('statechange', onStateChange);
          resolve(registration);
        } else if (worker.state === 'redundant') {
          clearTimeout(timeout);
          worker.removeEventListener('statechange', onStateChange);
          reject(new Error('OneSignal service worker became redundant.'));
        }
      }

      worker.addEventListener('statechange', onStateChange);
      onStateChange();
    });
  }

  async function registerOneSignalWorker() {
    if (!('serviceWorker' in navigator)) {
      throw new Error('This browser does not support service workers.');
    }

    const registration = await navigator.serviceWorker.register(
      '/OneSignalSDKWorker.js',
      { scope: '/', updateViaCache: 'none' }
    );

    await waitForWorkerActivation(registration);
    console.info('[ExamGuard Push] OneSignal service worker ready:', registration.scope);
    return registration;
  }

  function readValue(key) {
    try { return localStorage.getItem(key) || sessionStorage.getItem(key) || ""; }
    catch (_) { return ""; }
  }

  function decodeJwt(token) {
    try {
      const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(decodeURIComponent(atob(part).split("").map(c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")));
    } catch (_) { return {}; }
  }

  function getUserId() {
    for (const key of USER_KEYS) {
      const raw = readValue(key);
      if (!raw) continue;
      try {
        const user = JSON.parse(raw);
        const id = user?._id || user?.id || user?.userId;
        if (id) return String(id);
      } catch (_) {}
    }
    for (const key of TOKEN_KEYS) {
      const token = readValue(key);
      if (!token) continue;
      const claims = decodeJwt(token);
      const id = claims.id || claims._id || claims.userId || claims.sub;
      if (id) return String(id);
    }
    return null;
  }

  function ensureSdk() {
    if (window.OneSignalDeferred) return;
    window.OneSignalDeferred = [];
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.defer = true;
    document.head.appendChild(script);
  }

  function showPrompt(OneSignal) {
    if (!document.body || !OneSignal.Notifications || !OneSignal.User?.PushSubscription) return;
    if (OneSignal.Notifications.permissionNative === "denied") return;
    const dismissedUntil = Number(readValue("examguard_push_prompt_dismissed") || 0);
    if (dismissedUntil > Date.now()) return;
    if (document.getElementById("examguardPushPrompt")) return;

    const box = document.createElement("aside");
    box.id = "examguardPushPrompt";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Enable notifications");
    box.innerHTML = `
      <div class="eg-push-copy"><strong>Stay updated</strong><span>Get important ExamGuard alerts on this device.</span></div>
      <button type="button" class="eg-push-enable">Enable</button>
      <button type="button" class="eg-push-close" aria-label="Dismiss">×</button>`;
    Object.assign(box.style, { position:"fixed", right:"16px", bottom:"18px", zIndex:"2147483000", display:"flex", alignItems:"center", gap:"12px", maxWidth:"min(420px, calc(100vw - 32px))", padding:"14px 14px 14px 16px", borderRadius:"16px", background:"#102f55", color:"#fff", boxShadow:"0 12px 35px rgba(15,23,42,.28)", font:"14px/1.4 system-ui,sans-serif" });
    const copy = box.querySelector(".eg-push-copy");
    Object.assign(copy.style,{display:"flex",flexDirection:"column",gap:"3px",flex:"1"});
    copy.querySelector("span").style.color="#dbeafe";
    const enable = box.querySelector(".eg-push-enable");
    Object.assign(enable.style,{border:0,borderRadius:"10px",padding:"9px 13px",background:"#fff",color:"#102f55",fontWeight:"700",cursor:"pointer"});
    const close = box.querySelector(".eg-push-close");
    Object.assign(close.style,{border:0,background:"transparent",color:"#fff",fontSize:"22px",cursor:"pointer",lineHeight:1});
    close.addEventListener("click",()=>{ try{localStorage.setItem("examguard_push_prompt_dismissed",String(Date.now()+7*86400000));}catch(_){} box.remove(); });
    enable.addEventListener("click",async()=>{
      enable.disabled=true; enable.textContent="Enabling…";
      try {
        if (OneSignal.Notifications.permissionNative === "default") {
          await OneSignal.Notifications.requestPermission();
        }
        if (OneSignal.Notifications.permission) await OneSignal.User.PushSubscription.optIn();
        box.remove();
      } catch (error) {
        console.warn("Push permission request failed:",error);
        enable.disabled=false; enable.textContent="Try again";
      }
    });
    document.body.appendChild(box);
  }

  async function initializeOneSignal(OneSignal) {
    if (initializationPromise) return initializationPromise;

    initializationPromise = (async () => {
      try {
        await registerOneSignalWorker();

        const oneSignalOptions = {
          appId: hostConfig.appId,
          serviceWorkerPath: '/OneSignalSDKWorker.js',
          serviceWorkerParam: { scope: '/' },
          notifyButton: { enable: false }
        };

        // This Safari Web ID belongs to the OAU OneSignal app only.
        if (hostConfig.safariWebId) {
          oneSignalOptions.safari_web_id = hostConfig.safariWebId;
        }

        await OneSignal.init(oneSignalOptions);
        oneSignalReady = true;

        await syncOneSignalUser(OneSignal);

        if (oneSignalUserId && OneSignal.User?.PushSubscription?.optedIn !== true) {
          const display = () => showPrompt(OneSignal);
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', display, { once: true });
          } else {
            display();
          }
        }

        OneSignal.User?.PushSubscription?.addEventListener?.('change', change => {
          window.dispatchEvent(new CustomEvent('examguard:push-subscription-change', { detail: change }));
        });

        window.ExamGuardPush = {
          ready: () => oneSignalReady,
          enable: async () => {
            if (!oneSignalUserId) {
              await syncOneSignalUser(OneSignal);
            }
            if (!oneSignalUserId) {
              throw new Error('Please sign in before enabling notifications.');
            }
            await OneSignal.Notifications.requestPermission();
            if (OneSignal.Notifications.permission) {
              await OneSignal.User.PushSubscription.optIn();
            }
            return !!OneSignal.User.PushSubscription.optedIn;
          },
          disable: async () => {
            await OneSignal.User.PushSubscription.optOut();
            return true;
          },
          logout: async () => {
            await OneSignal.logout();
            oneSignalUserId = null;
            return true;
          },
          syncUser: async () => syncOneSignalUser(OneSignal),
          status: () => ({
            supported: OneSignal.Notifications.isPushSupported(),
            permission: OneSignal.Notifications.permissionNative,
            subscribed: !!OneSignal.User.PushSubscription.optedIn,
            userId: oneSignalUserId
          })
        };

        console.info('[ExamGuard Push] OneSignal initialized successfully.');
      } catch (error) {
        oneSignalReady = false;
        initializationPromise = null;
        console.error('[ExamGuard Push] Initialization failed:', error);
      }
    })();

    return initializationPromise;
  }

  async function syncOneSignalUser(OneSignal) {
    const userId = getUserId();

    if (!userId) {
      console.info('[ExamGuard Push] No signed-in user ID found yet.');
      return null;
    }

    if (userId !== oneSignalUserId) {
      await OneSignal.login(userId);
      oneSignalUserId = userId;
      console.info('[ExamGuard Push] OneSignal user linked:', userId);
    }

    return oneSignalUserId;
  }

  ensureSdk();
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(initializeOneSignal);

  // Re-check identity when another tab updates the login/session storage.
  window.addEventListener('storage', () => {
    if (oneSignalReady && window.OneSignal) {
      syncOneSignalUser(window.OneSignal).catch(error => {
        console.warn('[ExamGuard Push] Could not refresh OneSignal user:', error);
      });
    }
  });

  // Pages can dispatch this after completing an in-page login:
  // window.dispatchEvent(new Event('examguard:auth-changed'));
  window.addEventListener('examguard:auth-changed', () => {
    if (oneSignalReady && window.OneSignal) {
      syncOneSignalUser(window.OneSignal).catch(error => {
        console.warn('[ExamGuard Push] Could not link signed-in user:', error);
      });
    }
  });
})();
