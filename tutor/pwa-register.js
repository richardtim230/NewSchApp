// Service-worker registration and update handling.
// updateViaCache: 'none' prevents browsers from reusing a cached service-worker
// script when checking for a new version.
if ('serviceWorker' in navigator) {
  // Keep the app's own worker under /tutor/ so it does not replace
  // OneSignal's root-scoped notification worker.
  const SERVICE_WORKER_URL = '/tutor/service-worker.js';
  let activeRegistration = null;
  let reloadAfterControllerChange = false;

  const registerSW = async () => {
    try {
      const registration = await navigator.serviceWorker.register(
        SERVICE_WORKER_URL,
        { scope: '/tutor/', updateViaCache: 'none' }
      );
      activeRegistration = registration;
      console.log('Service Worker registered successfully:', registration);

      // Check immediately, then periodically and whenever the page returns.
      registration.update().catch(error => {
        console.warn('Service Worker update check failed:', error);
      });

      setInterval(() => {
        registration.update().catch(error => {
          console.warn('Periodic Service Worker update check failed:', error);
        });
      }, 5 * 60 * 1000);

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          registration.update().catch(error => {
            console.warn('Foreground Service Worker update check failed:', error);
          });
        }
      });

      window.addEventListener('pageshow', () => {
        registration.update().catch(() => {});
      });

      // Refresh cached files at most once every 6 hours, while online.
      const REFRESH_EVERY = 6 * 60 * 60 * 1000;
      const refreshCache = () => {
        const worker = registration.active;
        if (!worker || !navigator.onLine || document.hidden) return;
        try {
          const last = Number(localStorage.getItem('sw_last_refresh')) || 0;
          if (Date.now() - last < REFRESH_EVERY) return;
          localStorage.setItem('sw_last_refresh', String(Date.now()));
        } catch (error) {
          // Storage blocked: refresh anyway.
        }
        worker.postMessage({ type: 'REFRESH_CACHE' });
      };
      refreshCache();
      setInterval(refreshCache, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', refreshCache);
      window.addEventListener('online', refreshCache);

      // A previous visit may already have installed an update and left it waiting.
      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdatePrompt(registration);
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (
            newWorker.state === 'installed' &&
            navigator.serviceWorker.controller &&
            registration.waiting
          ) {
            showUpdatePrompt(registration);
          }
        });
      });
    } catch (error) {
      console.error('Service Worker registration failed:', error);
    }
  };

  navigator.serviceWorker.addEventListener('message', event => {
    console.log('Message from service worker:', event.data);
  });

  // Reload exactly once after the newly activated worker takes control.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadAfterControllerChange) {
      reloadAfterControllerChange = false;
      window.location.reload();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerSW, { once: true });
  } else {
    registerSW();
  }
}

function showUpdatePrompt(registration) {
  if (document.getElementById('pwa-update-prompt')) return;

  const updatePrompt = document.createElement('div');
  updatePrompt.id = 'pwa-update-prompt';
  updatePrompt.innerHTML = `
    <div style="
      position: fixed;
      bottom: 80px;
      left: 16px;
      right: 16px;
      background: linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%);
      color: white;
      padding: 16px;
      border-radius: 12px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.2);
      z-index: 9999;
      font-family: 'Inter', sans-serif;
      animation: slideUp 0.3s ease-out;
    ">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <div style="flex:1;">
          <p style="margin:0;font-weight:600;font-size:14px;">App Update Available</p>
          <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">A new version is ready. Update to get the latest features.</p>
        </div>
        <button id="pwa-update-btn" style="
          background:white;color:#2563eb;border:none;padding:8px 16px;
          border-radius:6px;font-weight:600;font-size:12px;cursor:pointer;
          white-space:nowrap;
        ">Update</button>
      </div>
    </div>
    <style>
      @keyframes slideUp {
        from { transform:translateY(120%); opacity:0; }
        to { transform:translateY(0); opacity:1; }
      }
    </style>
  `;

  document.body.appendChild(updatePrompt);

  document.getElementById('pwa-update-btn').addEventListener('click', async () => {
    const btn = document.getElementById('pwa-update-btn');
    const waitingWorker = registration.waiting;

    if (!waitingWorker) {
      btn.textContent = 'Checking...';
      btn.disabled = true;
      try {
        await registration.update();
      } catch (error) {
        console.warn('Could not check for an update:', error);
      }
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        btn.textContent = 'Updating...';
        reloadAfterControllerChange = true;
      } else {
        btn.disabled = false;
        btn.textContent = 'Update';
        const message = updatePrompt.querySelector('p:nth-child(2)');
        if (message) message.textContent = 'The update is not ready yet. Please try again shortly.';
      }
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Updating...';
    reloadAfterControllerChange = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  });
}

let deferredPrompt;
let installPromptShown = false;

function showInstallBanner() {
  const banner = document.createElement('div');
  banner.id = 'pwa-install-banner';
  banner.innerHTML = `
    <div style="
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      background: linear-gradient(135deg, #f59e0b 0%, #f97316 100%);
      color: white;
      padding: 16px;
      z-index: 998;
      font-family: 'Inter', sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      animation: slideDown 0.3s ease-out;
    ">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px;">
        <div style="flex: 1;">
          <p style="margin: 0; font-weight: 600; font-size: 14px;">📱 Get OAU Community Hub</p>
          <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.95;">Install our app for quick access</p>
        </div>
        <div style="display: flex; gap: 8px;">
          <button id="pwa-install-btn" style="
            background: white;
            color: #f59e0b;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 12px;
            cursor: pointer;
            white-space: nowrap;
            transition: all 0.2s;
          " onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
            Install
          </button>
          <button id="pwa-dismiss-btn" style="
            background: rgba(255,255,255,0.2);
            color: white;
            border: none;
            padding: 8px 16px;
            border-radius: 6px;
            font-weight: 600;
            font-size: 12px;
            cursor: pointer;
            transition: all 0.2s;
          " onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">
            Later
          </button>
        </div>
      </div>
    </div>
    <style>
      @keyframes slideDown {
        from {
          transform: translateY(-100%);
          opacity: 0;
        }
        to {
          transform: translateY(0);
          opacity: 1;
        }
      }
    </style>
  `;

  document.body.insertBefore(banner, document.body.firstChild);

  document.getElementById('pwa-install-btn').addEventListener('click', () => {
    console.log('Install button clicked');
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(choiceResult => {
        if (choiceResult.outcome === 'accepted') {
          console.log('User accepted installation');
        } else {
          console.log('User dismissed installation');
        }
        deferredPrompt = null;
        banner.remove();
      });
    }
  });

  document.getElementById('pwa-dismiss-btn').addEventListener('click', () => {
    console.log('Install banner dismissed');
    banner.remove();
    installPromptShown = true;
  });
}

// Prompt shows instantly when the browser fires beforeinstallprompt
window.addEventListener('beforeinstallprompt', e => {
  console.log('beforeinstallprompt fired');
  e.preventDefault();
  deferredPrompt = e;
  
  if (!installPromptShown) {
    showInstallBanner();
    installPromptShown = true;
  }
});

window.addEventListener('appinstalled', () => {
  console.log('PWA was installed');
  installPromptShown = true;
  deferredPrompt = null;
  const banner = document.getElementById('pwa-install-banner');
  if (banner) banner.remove();
});

// Expose a global helper so pages can manually trigger the saved install prompt
window.promptPWAInstall = async function promptPWAInstall() {
  if (!deferredPrompt) {
    return null;
  }

  try {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;

    // Remove banner if present
    const banner = document.getElementById('pwa-install-banner');
    if (banner) banner.remove();

    return choice; // { outcome: 'accepted' | 'dismissed', platform: ... }
  } catch (err) {
    console.error('promptPWAInstall error', err);
    return null;
  }
};

class PWAWindowManager {
  constructor() {
    this.isStandalone = window.navigator.standalone === true || 
                       window.matchMedia('(display-mode: standalone)').matches;
    this.windowStack = [];
    this.currentWindowId = this.generateId();
    this.isNavigating = false;
    
    console.log('PWA Standalone Mode:', this.isStandalone);
    console.log('Display Mode:', window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser');
    
    if (this.isStandalone) {
      this.init();
    }
  }

  generateId() {
    return `window_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  init() {
    sessionStorage.setItem('pwa_window_id', this.currentWindowId);
    this.windowStack.push(this.currentWindowId);
    
    sessionStorage.setItem('pwa_window_stack', JSON.stringify(this.windowStack));
    
    console.log('PWA Window initialized:', this.currentWindowId);

    this.handleBackButton();
    
    this.handleLinkNavigation();
    
    this.monitorVisibility();
  }

  handleBackButton() {
    window.addEventListener('popstate', (event) => {
      console.log('Popstate event triggered');
      
      if (history.length > 1) {
        history.back();
      } else {
        window.location.href = '/tutor/splash.html';
      }
    });

    document.addEventListener('backbutton', (event) => {
      event.preventDefault();
      if (history.length > 1) {
        history.back();
      } else if (window.cordova) {
        navigator.app.exitApp();
      }
    });
  }

  handleLinkNavigation() {
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      
      if (!link) return;

      const href = link.getAttribute('href');
      const target = link.getAttribute('target');
      const dataPrevent = link.getAttribute('data-prevent-pwa');
      
      if (dataPrevent === 'true') {
        return;
      }

      if (this.isNavigating) {
        console.log('Navigation in progress, skipping');
        event.preventDefault();
        return;
      }

      if (href === '#' || (href && href.startsWith('#'))) {
        return;
      }

      if (href && (href.startsWith('mailto:') || href.startsWith('tel:'))) {
        return;
      }

      if (href && href.startsWith('http')) {
        if (target === '_blank') {
          event.preventDefault();
          window.open(href, '_self');
        }
        return;
      }

      if (href && !href.startsWith('http')) {
        event.preventDefault();
        
        const absolutePath = this.resolveAbsolutePath(href);
        
        if (absolutePath !== window.location.pathname) {
          this.navigateTo(absolutePath);
        }
        return;
      }

    }, true);
  }

  resolveAbsolutePath(url) {
    if (url.startsWith('/')) {
      return url;
    }

    const currentPath = window.location.pathname;
    const parts = currentPath.split('/').filter(p => p);
    parts.pop();

    const urlParts = url.split('/');
    for (const part of urlParts) {
      if (part === '..') {
        parts.pop();
      } else if (part !== '.' && part !== '') {
        parts.push(part);
      }
    }

    return '/' + parts.join('/');
  }

  monitorVisibility() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        console.log('PWA app hidden');
      } else {
        console.log('PWA app visible');
        this.notifyServiceWorker('APP_VISIBLE');
      }
    });
  }

  notifyServiceWorker(action) {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: action,
        timestamp: Date.now()
      });
    }
  }

  navigateTo(url) {
    if (!url || this.isNavigating) {
      return;
    }

    console.log('PWA navigating to:', url);
    this.isNavigating = true;

    window.location.href = url;

    setTimeout(() => {
      this.isNavigating = false;
    }, 2000);
  }

  goBack() {
    if (history.length > 1) {
      history.back();
    } else {
      window.location.href = '/tutor/splash.html';
    }
  }

  closeApp() {
    if (confirm('Close OAU ExamCompass?')) {
      sessionStorage.removeItem('pwa_window_id');
      sessionStorage.removeItem('pwa_window_stack');
      
      if (window.cordova) {
        navigator.app.exitApp();
      } else {
        window.close();
      }
    }
  }
}

const pwaWindowManager = new PWAWindowManager();

window.PWAWindowManager = PWAWindowManager;
window.pwaWindowManager = pwaWindowManager;
