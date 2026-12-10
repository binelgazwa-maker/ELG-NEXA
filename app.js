'use strict';

/*
 * ELG-NEXA V1.5
 * Account-first welcome gate + Firebase Authentication
 *
 * Features:
 * - Create Account and Sign In welcome buttons
 * - Email/password registration and sign-in
 * - Google sign-in
 * - Phone number verification
 * - Password reset
 * - Email verification
 * - Automatic Firestore user-profile creation
 * - Persistent login sessions
 * - Sign-out functionality
 * - Working navigation and preview interactions
 */

(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (selector) =>
    Array.from(document.querySelectorAll(selector));

  const welcomeView = $('welcomeView');
  const appView = $('appView');
  const authDialog = $('authDialog');
  const authError = $('authError');

  const emailAuthPane = $('emailAuthPane');
  const phoneAuthPane = $('phoneAuthPane');

  const emailTabButton = $('emailTabButton');
  const phoneTabButton = $('phoneTabButton');

  const toast = $('toast');

  let toastTimer = null;
  let authMode = 'signup';

  let firebaseReady = false;
  let firebaseLoadError = null;
  let firebase = null;

  let recaptchaVerifier = null;
  let phoneConfirmation = null;

  let authObserverStarted = false;

  const profileTasks = new Map();
  const profileNameHints = new Map();

  // ------------------------------------------------------------
  // NOTIFICATIONS
  // ------------------------------------------------------------

  function showToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add('show');

    window.clearTimeout(toastTimer);

    toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
    }, 3400);
  }

  function setAuthError(message = '') {
    if (authError) {
      authError.textContent = message;
    }
  }

  function setBusy(button, busy, busyText, normalText) {
    if (!button) return;

    button.disabled = Boolean(busy);
    button.textContent = busy ? busyText : normalText;

    button.setAttribute(
      'aria-busy',
      busy ? 'true' : 'false'
    );
  }

  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  }

  // ------------------------------------------------------------
  // PAGE NAVIGATION
  // ------------------------------------------------------------

  function showAppShell() {
    welcomeView?.classList.add('hidden');
    appView?.classList.remove('hidden');

    scrollToTop();
  }

  function showWelcomeScreen() {
    appView?.classList.add('hidden');
    welcomeView?.classList.remove('hidden');

    scrollToTop();
  }

  // ------------------------------------------------------------
  // AUTHENTICATED USER INTERFACE
  // ------------------------------------------------------------

  function showAuthenticatedApp(user) {
    showAppShell();

    const label =
      user?.displayName ||
      user?.email ||
      user?.phoneNumber ||
      'NEXA Member';

    if ($('userAvatar')) {
      $('userAvatar').textContent =
        (label.trim()[0] || 'N').toUpperCase();
    }

    if ($('accountStatus')) {
      $('accountStatus').innerHTML =
        '<span class="status-dot"></span> SIGNED IN';
    }

    if ($('accountModeBadge')) {
      $('accountModeBadge').textContent =
        'ACCOUNT CONNECTED';
    }

    $('signOutButton')?.classList.remove('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span>✦</span><p><b>Welcome to ELG-NEXA.</b> Your account is connected. This feed still contains sample content; live posting and messaging are future features.</p>';
    }
  }

  // ------------------------------------------------------------
  // AUTHENTICATION FORM
  // ------------------------------------------------------------

  function updateEmailModeUI() {
    const signingUp = authMode === 'signup';

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent =
        signingUp
          ? 'Join your NEXA space'
         
