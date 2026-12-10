'use strict';

/*
 * ELG-NEXA V1.5 — Account-first welcome gate + Firebase Authentication
 *
 * Included:
 * - Welcome screen with Create Account and Sign In options
 * - Email/password registration and sign-in
 * - Google sign-in (popup with redirect fallback)
 * - Phone-number sign-in with reCAPTCHA and SMS verification
 * - Password reset and email-verification message
 * - Firestore user-profile creation
 * - Persistent Firebase login state and sign-out
 *
 * The feed interactions are still previews. Live posts, comments, likes,
 * messaging, communities and profile editing are not implemented here.
 */

(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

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

  // Prevent two parts of the page from creating the same profile at once.
  const profileTasks = new Map();
  const profileNameHints = new Map();

  // ------------------------------------------------------------
  // Small UI helpers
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
    if (authError) authError.textContent = message;
  }

  function setBusy(button, busy, busyText, normalText) {
    if (!button) return;
    button.disabled = Boolean(busy);
    button.textContent = busy ? busyText : normalText;
    button.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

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
  // Welcome and authenticated app
  // ------------------------------------------------------------

  function showAuthenticatedApp(user) {
    showAppShell();

    const label =
      user?.displayName || user?.email || user?.phoneNumber || 'NEXA Member';

    if ($('userAvatar')) {
      $('userAvatar').textContent = (label.trim()[0] || 'N').toUpperCase();
    }

    if ($('accountStatus')) {
      $('accountStatus').innerHTML =
        '<span class="status-dot"></span> SIGNED IN';
    }

    if ($('accountModeBadge')) {
      $('accountModeBadge').textContent = 'ACCOUNT CONNECTED';
    }

    $('signOutButton')?.classList.remove('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span>✦</span><p><b>Welcome to ELG-NEXA.</b> Your account is connected. This feed still contains sample content; live posting and messaging are future features.</p>';
    }
  }

  // ------------------------------------------------------------
  // Authentication dialog
  // ------------------------------------------------------------

  function updateEmailModeUI() {
    const signingUp = authMode === 'signup';

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent = signingUp
        ? 'Join your NEXA space'
        : 'Welcome back';
    }

    $('displayNameField')?.classList.toggle('hidden', !signingUp);
    $('confirmPasswordField')?.classList.toggle('hidden', !signingUp);
    $('forgotPasswordButton')?.classList.toggle('hidden', signingUp);

    if ($('emailSubmitButton')) {
      $('emailSubmitButton').textContent = signingUp
        ? 'Create account'
        : 'Sign in';
    }

    if ($('modeSwitchText')) {
      $('modeSwitchText').textContent = signingUp
        ? 'Already have an account?'
        : 'New to ELG-NEXA?';
    }

    if ($('modeSwitchButton')) {
      $('modeSwitchButton').textContent = signingUp
        ? 'Sign in'
        : 'Create account';
    }

    if ($('passwordInput')) {
      $('passwordInput').autocomplete = signingUp
        ? 'new-password'
        : 'current-password';
    }
  }

  function setEmailMode() {
    emailAuthPane?.classList.remove('hidden');
    phoneAuthPane?.classList.add('hidden');

    emailTabButton?.classList.add('active');
    phoneTabButton?.classList.remove('active');

    emailTabButton?.setAttribute('aria-selected', 'true');
    phoneTabButton?.setAttribute('aria-selected', 'false');

    updateEmailModeUI();
    setAuthError('');
  }

  function setPhoneMode() {
    emailAuthPane?.classList.add('hidden');
    phoneAuthPane?.classList.remove('hidden');

    emailTabButton?.classList.remove('active');
    phoneTabButton?.classList.add('active');

    emailTabButton?.setAttribute('aria-selected', 'false');
    phoneTabButton?.setAttribute('aria-selected', 'true');

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent = 'Sign in with phone';
    }

    setAuthError('');
  }

  function openAuthDialog(mode = 'signup') {
    authMode = mode === 'signin' ? 'signin' : 'signup';
    setAuthError('');

    if (!authDialog) {
      showToast('The sign-in panel is missing from index.html.');
      return;
    }

    authDialog.classList.remove('hidden');
    setEmailMode();
    updateEmailModeUI();
    $('emailInput')?.focus();

    if (firebaseLoadError) {
      setAuthError(
        'Account services could not connect. Check your internet connection and refresh the page.'
      );
    }
  }

  function clearPhoneVerifier() {
    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
      } catch (error) {
        console.warn('Could not clear the reCAPTCHA widget:', error);
      }

      recaptchaVerifier = null;
    }

    const container = $('recaptcha-container');
    if (container) container.innerHTML = '';
  }

  function closeAuthDialog() {
    authDialog?.classList.add('hidden');
    setAuthError('');
    clearPhoneVerifier();
    phoneConfirmation = null;
    $('otpGroup')?.classList.add('hidden');

    if ($('otpInput')) {
      $('otpInput').value = '';
    }
  }

  // ------------------------------------------------------------
  // Firebase readiness and readable errors
  // ------------------------------------------------------------

  function requireFirebase() {
    if (firebaseReady && firebase) return true;

    setAuthError(
      'Firebase is still connecting. Check your internet connection and refresh the page.'
    );

    return false;
  }

  function friendlyAuthError(error) {
    const code = error?.code || '';

    const messages = {
      'auth/email-already-in-use':
        'That email already has an account. Try signing in instead.',

      'auth/invalid-email':
        'Enter a valid email address.',

      'auth/weak-password':
        'Choose a stronger password with at least 8 characters.',

      'auth/user-not-found':
        'No account was found with those details.',

      'auth/wrong-password':
        'The password is incorrect. Try again or reset it.',

      'auth/invalid-credential':
        'The email or password is incorrect.',

      'auth/too-many-requests':
        'Too many attempts. Please try again later.',

      'auth/popup-closed-by-user':
        'The Google sign-in window was closed.',

      'auth/popup-blocked':
        'The browser blocked the Google sign-in window. Allow pop-ups or try again.',

      'auth/unauthorized-domain':
        'Add this website domain to Firebase Authentication authorized domains.',

      'auth/operation-not-allowed':
        'This sign-in method is not enabled in Firebase.',

      'auth/invalid-phone-number':
        'Enter a valid international number, for example +2348012345678.',

      'auth/missing-phone-number':
        'Enter your phone number first.',

      'auth/invalid-verification-code':
        'The verification code is incorrect.',

      'auth/code-expired':
        'The verification code has expired. Request a new one.',

      'auth/captcha-check-failed':
        'The security check failed. Complete it again.',

      'auth/quota-exceeded':
        'The SMS limit has been reached. Try again later.',

      'auth/network-request-failed':
        'Network error. Check your internet connection.',

      'auth/operation-not-supported-in-this-environment':
        'This sign-in method is not supported in this browser. Try another browser.'
    };

    return messages[code] ||
      'We could not
