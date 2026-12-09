'use strict';

/*
 * ELG-NEXA V1.4
 * Mobile-friendly interface + Firebase Authentication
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

  const profileTasks = new Map();
  const profileNameHints = new Map();

  // --------------------------------------------------
  // UI HELPERS
  // --------------------------------------------------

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
    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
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

  // --------------------------------------------------
  // GUEST PREVIEW
  // --------------------------------------------------

  function showGuestPreview() {
    showAppShell();

    if ($('accountStatus')) {
      $('accountStatus').innerHTML =
        '<span class="status-dot"></span> GUEST PREVIEW';
    }

    if ($('accountModeBadge')) {
      $('accountModeBadge').textContent = 'GUEST PREVIEW';
    }

    if ($('userAvatar')) {
      $('userAvatar').textContent = 'G';
    }

    $('signOutButton')?.classList.add('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span>✦</span><p><b>You are exploring ELG-NEXA.</b> This is a preview with sample content. Live posting and messaging are not enabled yet.</p>';
    }
  }

  // --------------------------------------------------
  // AUTHENTICATED APP
  // --------------------------------------------------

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
      $('accountModeBadge').textContent = 'ACCOUNT CONNECTED';
    }

    $('signOutButton')?.classList.remove('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span>✦</span><p><b>Welcome to ELG-NEXA.</b> Your account is connected. This feed still contains sample content; live posting and messaging are future features.</p>';
    }
  }

  // --------------------------------------------------
  // AUTHENTICATION DIALOG
  // --------------------------------------------------

  function updateEmailModeUI() {
    const signingUp = authMode === 'signup';

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent = signingUp
        ? 'Join your NEXA space'
        : 'Welcome back';
    }

    $('displayNameField')?.classList.toggle(
      'hidden',
      !signingUp
    );

    $('confirmPasswordField')?.classList.toggle(
      'hidden',
      !signingUp
    );

    $('forgotPasswordButton')?.classList.toggle(
      'hidden',
      signingUp
    );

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
        console.warn(
          'Could not clear the reCAPTCHA widget:',
          error
        );
      }

      recaptchaVerifier = null;
    }

    const container = $('recaptcha-container');

    if (container) {
      container.innerHTML = '';
    }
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

  // --------------------------------------------------
  // FIREBASE READINESS
  // --------------------------------------------------

  function requireFirebase() {
    if (firebaseReady && firebase) {
      return true;
    }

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
      'We could not complete that request. Please try again.';
  }

  // --------------------------------------------------
  // FIRESTORE USER PROFILE
  // --------------------------------------------------

  async function ensureUserProfile(user, preferredName = '') {
    if (!firebaseReady || !firebase || !user?.uid) {
      return null;
    }

    if (profileTasks.has(user.uid)) {
      return profileTasks.get(user.uid);
    }

    const profileTask = (async () => {
      const profileRef = firebase.doc(
        firebase.db,
        'users',
        user.uid
      );

      const existingProfile = await firebase.getDoc(profileRef);

      if (existingProfile.exists()) {
        return existingProfile.data();
      }

      const emailHint = user.email
        ? profileNameHints.get(user.email.toLowerCase()) || ''
        : '';

      const displayName = (
        preferredName ||
        user.displayName ||
        emailHint ||
        user.email?.split('@')[0] ||
        'NEXA Member'
      ).trim();

      const safeBase = displayName
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'member';

      // These fields match the initial Firestore /users rule.
      const profile = {
        displayName: displayName.slice(0, 40),

        username:
          `${safeBase}-${user.uid.slice(0, 6).toLowerCase()}`,

        bio: '',

        photoURL: user.photoURL || '',

        createdAt: firebase.serverTimestamp()
      };

      await firebase.setDoc(profileRef, profile);

      return profile;
    })();

    profileTasks.set(user.uid, profileTask);

    try {
      return await profileTask;
    } finally {
      profileTasks.delete(user.uid);
    }
  }

  async function tryCreateProfile(user, preferredName = '') {
    try {
      await ensureUserProfile(user, preferredName);
      return true;
    } catch (error) {
      console.error(
        'ELG-NEXA profile creation/read failed:',
        error
      );

      showToast(
        'Your account is signed in, but the profile could not be saved. Please check your Firestore rules.'
      );

      return false;
    }
  }

  // --------------------------------------------------
  // EMAIL REGISTRATION AND SIGN-IN
  // --------------------------------------------------

  async function handleEmailAuth(event) {
    event.preventDefault();

    setAuthError('');

    if (!requireFirebase()) return;

    const email = $('emailInput')?.value.trim() || '';
    const password = $('passwordInput')?.value || '';
    const displayName = $('displayNameInput')?.value.trim() || '';
    const confirmPassword = $('confirmPasswordInput')?.value || '';

    const submitButton = $('emailSubmitButton');

    const normalLabel = authMode === 'signup'
      ? 'Create account'
      : 'Sign in';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthError('Enter a valid email address.');
      return;
    }

    if (!password) {
      setAuthError('Enter your password.');
      return;
    }

    if (authMode === 'signup') {
      if (displayName.length < 2) {
        setAuthError(
          'Enter a display name with at least 2 characters.'
        );
        return;
      }

      if (displayName.length > 40) {
        setAuthError(
          'Your display name must be 40 characters or fewer.'
        );
        return;
      }

      if (password.length < 8) {
        setAuthError(
          'Your password must contain at least 8 characters.'
        );
        return;
      }

      if (password !== confirmPassword) {
        setAuthError('The passwords do not match.');
        return;
      }

      profileNameHints.set(email.toLowerCase(), displayName);
    }

    setBusy(
      submitButton,
      true,
      'Please wait…',
      normalLabel
    );

    try {
      let credential;

      if (authMode === 'signup') {
        credential =
          await firebase.createUserWithEmailAndPassword(
            firebase.auth,
            email,
            password
          );

        try {
          await firebase.updateProfile(
            credential.user,
            { displayName }
          );
        } catch (profileUpdateError) {
          console.warn(
            'Auth display name could not be updated:',
            profileUpdateError
          );
        }

        await tryCreateProfile(
          credential.user,
          displayName
        );

        try {
          await firebase.sendEmailVerification(
            credential.user
          );

          showToast(
            'Account created. Check your email for a verification link.'
          );
        } catch (verificationError) {
          console.warn(
            'Email verification email could not be sent:',
            verificationError
          );

          showToast(
            'Account created. Email verification can be requested later.'
          );
        }
      } else {
        credential =
          await firebase.signInWithEmailAndPassword(
            firebase.auth,
            email,
            password
          );

        await tryCreateProfile(credential.user);

        showToast('Welcome back to ELG-NEXA!');
      }

      closeAuthDialog();
      showAuthenticatedApp(credential.user);

    } catch (error) {
      console.error(
        'Email authentication failed:',
        error
      );

      setAuthError(friendlyAuthError(error));

    } finally {
      setBusy(
        submitButton,
        false,
        'Please wait…',
        normalLabel
      );

      if (authMode === 'signup') {
        profileNameHints.delete(email.toLowerCase());
      }
    }
  }

  // --------------------------------------------------
  // GOOGLE SIGN-IN
  // --------------------------------------------------

  async function handleGoogleSignIn() {
    setAuthError('');

    if (!requireFirebase()) return;

    const button = $('googleSignInButton');

    setBusy(
      button,
      true,
      'Connecting…',
      'Continue with Google'
    );

    try {
      const result = await firebase.signInWithPopup(
        firebase.auth,
        firebase.googleProvider
      );

      await tryCreateProfile(result.user);

      closeAuthDialog();
      showAuthenticatedApp(result.user);

      showToast('Google account connected successfully.');

    } catch (error) {
      console.error(
        'Google sign-in failed:',
        error
      );

      const canRedirect = [
        'auth/popup-blocked',
        'auth/operation-not-supported-in-this-environment'
      ].includes(error?.code);

      if (canRedirect) {
        try {
          await firebase.signInWithRedirect(
            firebase.auth,
            firebase.googleProvider
          );

          return;

        } catch (redirectError) {
          console.error(
            'Google redirect sign-in failed:',
            redirectError
          );

          setAuthError(
            friendlyAuthError(redirectError)
          );
        }
      } else {
        setAuthError(friendlyAuthError(error));
      }

    } finally {
      setBusy(
        button,
        false,
        'Connecting…',
        'Continue with Google'
      );
    }
  }

  // --------------------------------------------------
  // PHONE NUMBER SIGN-IN
  // --------------------------------------------------

  async function handleSendPhoneCode() {
    setAuthError('');

    if (!requireFirebase()) return;

    const phone = ($('phoneInput')?.value || '')
      .trim()
      .replace(/[\s()-]/g, '');

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      setAuthError(
        'Enter your number in international format, for example +2348012345678.'
      );
      return;
    }

    const button = $('sendPhoneCodeButton');

    setBusy(
      button,
      true,
      'Preparing verification…',
      'Send verification code'
    );

    try {
      clearPhoneVerifier();

      recaptchaVerifier = new firebase.RecaptchaVerifier(
        firebase.auth,
        'recaptcha-container',
        {
          size: 'normal',

          'expired-callback': () => {
            setAuthError(
              'The security check expired. Complete it again.'
            );
          }
        }
      );

      await recaptchaVerifier.render();

      phoneConfirmation =
        await firebase.signInWithPhoneNumber(
          firebase.auth,
          phone,
          recaptchaVerifier
        );

      $('otpGroup')?.classList.remove('hidden');
      $('otpInput')?.focus();

      showToast('Verification code sent by SMS.');

    } catch (error) {
      console.error(
        'Phone sign-in request failed:',
        error
      );

      setAuthError(friendlyAuthError(error));

      clearPhoneVerifier();
      phoneConfirmation = null;

    } finally {
      setBusy(
        button,
        false,
        'Preparing verification…',
        'Send verification code'
      );
    }
  }

  // --------------------------------------------------
  // VERIFY PHONE CODE
  // --------------------------------------------------

  async function handleVerifyPhoneCode() {
    setAuthError('');

    if (!requireFirebase()) return;

    const code = $('otpInput')?.value.trim() || '';

    if (!phoneConfirmation) {
      setAuthError('Request a verification code first.');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setAuthError('Enter the 6-digit verification code.');
      return;
    }

    const button = $('verifyPhoneCodeButton');

    setBusy(
      button,
      true,
      'Verifying…',
      'Verify and continue'
    );

    try {
      const credential =
        await phoneConfirmation.confirm(code);

      await tryCreateProfile(credential.user);

      closeAuthDialog();
      showAuthenticatedApp(credential.user);

      showToast(
        'Your phone number has been verified.'
      );

    } catch (error) {
      console.error(
        'Phone verification failed:',
        error
      );

      setAuthError(friendlyAuthError(error));

    } finally {
      setBusy(
        button,
        false,
        'Verifying…',
        'Verify and continue'
      );
    }
  }

  // --------------------------------------------------
  // PASSWORD RESET
  // --------------------------------------------------

  async function handlePasswordReset() {
    setAuthError('');

    if (!requireFirebase()) return;

    const email = $('emailInput')?.value.trim() || '';

    if (
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      setAuthError('Enter your email address first.');
      return;
}
