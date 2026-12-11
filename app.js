'use strict';

/* ELG-NEXA V2.0 — Premium Mobile App + Firebase Authentication */

(() => {
  const $ = (id) => document.getElementById(id);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const welcomeView = $('welcomeView');
  const appView = $('appView');
  const authDialog = $('authDialog');
  const authError = $('authError');
  const emailPane = $('emailAuthPane');
  const phonePane = $('phoneAuthPane');
  const emailTab = $('emailTabButton');
  const phoneTab = $('phoneTabButton');
  const toast = $('toast');

  let authMode = 'signup';
  let firebase = null;
  let firebaseReady = false;
  let recaptchaVerifier = null;
  let phoneConfirmation = null;
  let toastTimer = null;

  const profileTasks = new Map();
  const signupNames = new Map();

  const firebaseConfig = {
    apiKey: "AIzaSyANkwWgjZIQaxXkqpsBbcAIBi4yf0PdKJ8", 
    authDomain: 'elg-nexa.firebaseapp.com',
    projectId: 'elg-nexa',
    storageBucket: 'elg-nexa.firebasestorage.app',
    messagingSenderId: '467095787502',
    appId: '1:467095787502:web:b9e13159c1c3a328e620ff',
    measurementId: 'G-LLRBZD8Z9L'
  };

  // =========================================
  // NOTIFICATIONS
  // =========================================

  function showToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3200);
  }

  function setError(message = '') {
    if (authError) {
      authError.textContent = message;
    }
  }

  function setBusy(button, busy, busyText, normalText) {
    if (!button) return;

    button.disabled = Boolean(busy);
    button.textContent = busy ? busyText : normalText;

    button.setAttribute('aria-busy', String(Boolean(busy)));
  }

  // =========================================
  // SCREEN MANAGEMENT
  // =========================================

  function showApp() {
    welcomeView?.classList.add('hidden');
    appView?.classList.remove('hidden');

    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  }

  function showWelcome() {
    appView?.classList.add('hidden');
    welcomeView?.classList.remove('hidden');

    window.scrollTo({
      top: 0,
      behavior: 'instant'
    });
  }

  function showUser(user) {
    showApp();

    const label =
      user.displayName ||
      user.email ||
      user.phoneNumber ||
      'NEXA Member';

    const initial = (label.trim()[0] || 'N').toUpperCase();

    if ($('userAvatar')) {
      $('userAvatar').textContent = initial;
    }

    if ($('composerAvatar')) {
      $('composerAvatar').textContent = initial;
    }

    if ($('accountStatus')) {
      $('accountStatus').innerHTML =
        '<i class="online-dot"></i> YOUR NEXA SPACE';
    }

    if ($('accountModeBadge')) {
      $('accountModeBadge').textContent = 'ACCOUNT ACTIVE';
    }

    $('signOutButton')?.classList.remove('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span class="notice-star">✦</span>' +
        '<p><strong>Welcome to ELG-NEXA.</strong> ' +
        'Your account is connected. Explore the community preview below.</p>';
    }
  }

  // =========================================
  // AUTHENTICATION WINDOW
  // =========================================

  function updateAuthMode() {
    const creating = authMode === 'signup';

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent =
        creating ? 'Join your NEXA space' : 'Welcome back';
    }

    $('displayNameField')?.classList.toggle('hidden', !creating);
    $('confirmPasswordField')?.classList.toggle('hidden', !creating);
    $('forgotPasswordButton')?.classList.toggle('hidden', creating);

    if ($('emailSubmitButton')) {
      $('emailSubmitButton').textContent =
        creating ? 'Create account' : 'Sign in';
    }

    if ($('modeSwitchText')) {
      $('modeSwitchText').textContent =
        creating
          ? 'Already have an account?'
          : 'New to ELG-NEXA?';
    }

    if ($('modeSwitchButton')) {
      $('modeSwitchButton').textContent =
        creating ? 'Sign in' : 'Create account';
    }

    if ($('passwordInput')) {
      $('passwordInput').autocomplete =
        creating ? 'new-password' : 'current-password';
    }
  }

  function setEmailMode() {
    emailPane?.classList.remove('hidden');
    phonePane?.classList.add('hidden');

    emailTab?.classList.add('active');
    phoneTab?.classList.remove('active');

    emailTab?.setAttribute('aria-selected', 'true');
    phoneTab?.setAttribute('aria-selected', 'false');

    updateAuthMode();
    setError('');
  }

  function setPhoneMode() {
    emailPane?.classList.add('hidden');
    phonePane?.classList.remove('hidden');

    emailTab?.classList.remove('active');
    phoneTab?.classList.add('active');

    emailTab?.setAttribute('aria-selected', 'false');
    phoneTab?.setAttribute('aria-selected', 'true');

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent = 'Continue with phone';
    }

    setError('');
  }

  function openAuth(mode) {
    authMode = mode === 'signin' ? 'signin' : 'signup';

    setError('');

    authDialog?.classList.remove('hidden');

    setEmailMode();

    setTimeout(() => {
      $('emailInput')?.focus();
    }, 50);

    if (!firebaseReady) {
      setError('Connecting to secure account services…');
    }
  }

  function clearRecaptcha() {
    if (recaptchaVerifier) {
      try {
        recaptchaVerifier.clear();
      } catch (error) {
        console.warn('reCAPTCHA cleanup:', error);
      }

      recaptchaVerifier = null;
    }

    const box = $('recaptcha-container');

    if (box) {
      box.innerHTML = '';
    }
  }

  function closeAuth() {
    authDialog?.classList.add('hidden');

    setError('');
    clearRecaptcha();

    phoneConfirmation = null;

    $('otpGroup')?.classList.add('hidden');

    if ($('otpInput')) {
      $('otpInput').value = '';
    }
  }

  // =========================================
  // FIREBASE ERROR MESSAGES
  // =========================================

  function authErrorText(error) {
    const messages = {
      'auth/email-already-in-use':
        'That email already has an account. Please sign in.',

      'auth/invalid-email':
        'Enter a valid email address.',

      'auth/weak-password':
        'Use a password with at least 8 characters.',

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
        'Your browser blocked the Google sign-in window.',

      'auth/unauthorized-domain':
        'Add this website domain in Firebase Authentication settings.',

      'auth/operation-not-allowed':
        'This sign-in method is not enabled in Firebase.',

      'auth/invalid-phone-number':
        'Enter a valid international phone number, e.g. +2348012345678.',

      'auth/invalid-verification-code':
        'The verification code is incorrect.',

      'auth/code-expired':
        'The verification code expired. Request another code.',

      'auth/captcha-check-failed':
        'The security check failed. Please try again.',

      'auth/quota-exceeded':
        'The SMS limit has been reached. Try again later.',

      'auth/network-request-failed':
        'Network error. Check your internet connection.'
    };

    return (
      messages[error?.code] ||
      error?.message ||
      'We could not complete that request. Please try again.'
    );
  }

  // =========================================
  // USER PROFILE CREATION
  // =========================================

  async function ensureProfile(user, preferredName = '') {
    if (!firebase || !user?.uid) return null;

    if (profileTasks.has(user.uid)) {
      return profileTasks.get(user.uid);
    }

    const task = (async () => {
      const ref = firebase.doc(firebase.db, 'users', user.uid);

      const existing = await firebase.getDoc(ref);

      if (existing.exists()) {
        return existing.data();
      }

      const remembered = user.email
        ? signupNames.get(user.email.toLowerCase()) || ''
        : '';

      const displayName = (
        preferredName ||
        user.displayName ||
        remembered ||
        user.email?.split('@')[0] ||
        'NEXA Member'
      ).trim().slice(0, 40);

      const base = displayName
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'member';

      const profile = {
        displayName,
        username: base + '-' + user.uid.slice(0, 6).toLowerCase(),
        bio: '',
        photoURL: user.photoURL || '',
        createdAt: firebase.serverTimestamp()
      };

      await firebase.setDoc(ref, profile);

      return profile;
    })();

    profileTasks.set(user.uid, task);

    try {
      return await task;
    } finally {
      profileTasks.delete(user.uid);
    }
  }

  // =========================================
  // EMAIL REGISTRATION AND LOGIN
  // =========================================

  async function handleEmailAuth(event) {
    event.preventDefault();

    setError('');

    if (!firebaseReady) {
      return setError(
        'Account services are still connecting. Refresh and try again.'
      );
    }

    const email = $('emailInput')?.value.trim() || '';
    const password = $('passwordInput')?.value || '';
    const displayName = $('displayNameInput')?.value.trim() || '';
    const confirmPassword = $('confirmPasswordInput')?.value || '';

    const button = $('emailSubmitButton');

    const normalLabel =
      authMode === 'signup' ? 'Create account' : 'Sign in';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError('Enter a valid email address.');
    }

    if (!password) {
      return setError('Enter your password.');
    }

    if (authMode === 'signup') {
      if (displayName.length < 2 || displayName.length > 40) {
        return setError(
          'Your display name must be 2–40 characters.'
        );
      }

      if (password.length < 8) {
        return setError(
          'Use a password with at least 8 characters.'
        );
      }

      if (password !== confirmPassword) {
        return setError('The passwords do not match.');
      }

      signupNames.set(email.toLowerCase(), displayName);
    }

    setBusy(button, true, 'Please wait…', normalLabel);

    try {
      let result;

      if (authMode === 'signup') {
        result = await firebase.createUserWithEmailAndPassword(
          firebase.auth,
          email,
          password
        );

        try {
          await firebase.updateProfile(result.user, {
            displayName
          });
        } catch (error) {
          console.warn('Auth display name update:', error);
        }

        await ensureProfile(result.user, displayName);

        try {
          await firebase.sendEmailVerification(result.user);

          showToast(
            'Account created. Check your email for verification.'
          );
        } catch (error) {
          console.warn('Verification email could not be sent:', error);

          showToast(
            'Account created. Email verification can be requested later.'
          );
        }
      } else {
        result = await firebase.signInWithEmailAndPassword(
          firebase.auth,
          email,
          password
        );

        await ensureProfile(result.user);

        showToast('Welcome back to ELG-NEXA!');
      }

      closeAuth();
      showUser(result.user);

    } catch (error) {
      console.error('Email authentication:', error);

      setError(authErrorText(error));

    } finally {
      setBusy(button, false, 'Please wait…', normalLabel);

      signupNames.delete(email.toLowerCase());
    }
  }

  // =========================================
  // GOOGLE SIGN-IN
  // =========================================

  async function handleGoogleSignIn() {
    setError('');

    if (!firebaseReady) {
      return setError(
        'Account services are still connecting. Refresh and try again.'
      );
    }

    const button = $('googleSignInButton');

    setBusy(
      button,
      true,
      'Connecting…',
      'G Continue with Google'
    );

    try {
      const result = await firebase.signInWithPopup(
        firebase.auth,
        firebase.googleProvider
      );

      await ensureProfile(result.user);

      closeAuth();
      showUser(result.user);

      showToast('Google account connected successfully.');

    } catch (error) {
      console.error('Google sign-in:', error);

      if (
        [
          'auth/popup-blocked',
          'auth/operation-not-supported-in-this-environment'
        ].includes(error?.code)
      ) {
        try {
          await firebase.signInWithRedirect(
            firebase.auth,
            firebase.googleProvider
          );

          return;

        } catch (redirectError) {
          setError(authErrorText(redirectError));
        }
      } else {
        setError(authErrorText(error));
      }

    } finally {
      setBusy(
        button,
        false,
        'Connecting…',
        'G Continue with Google'
      );
    }
  }

  // =========================================
  // PHONE NUMBER AUTHENTICATION
  // =========================================

  async function sendPhoneCode() {
    setError('');

    if (!firebaseReady) {
      return setError(
        'Account services are still connecting. Refresh and try again.'
      );
    }

    const phone = ($('phoneInput')?.value || '')
      .trim()
      .replace(/[\s()-]/g, '');

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      return setError(
        'Enter your number in international format, e.g. +2348012345678.'
      );
    }

    const button = $('sendPhoneCodeButton');

    setBusy(
      button,
      true,
      'Preparing verification…',
      'Send verification code'
    );

    try {
      clearRecaptcha();

      recaptchaVerifier = new firebase.RecaptchaVerifier(
        firebase.auth,
        'recaptcha-container',
        {
          size: 'normal',

          'expired-callback': () => {
            setError(
              'The security check expired. Complete it again.'
            );
          }
        }
      );

      await recaptchaVerifier.render();

      phoneConfirmation = await firebase.signInWithPhoneNumber(
        firebase.auth,
        phone,
        recaptchaVerifier
      );

      $('otpGroup')?.classList.remove('hidden');

      $('otpInput')?.focus();

      showToast('Verification code sent by SMS.');

    } catch (error) {
      console.error('Phone auth:', error);

      setError(authErrorText(error));

      clearRecaptcha();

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

  async function verifyPhoneCode() {
    setError('');

    if (!phoneConfirmation) {
      return setError('Request a verification code first.');
    }

    const code = $('otpInput')?.value.trim() || '';

    if (!/^\d{6}$/.test(code)) {
      return setError('Enter the 6-digit verification code.');
    }

    const button = $('verifyPhoneCodeButton');

    setBusy(
      button,
      true,
      'Verifying…',
      'Verify and continue'
    );

    try {
      const result = await phoneConfirmation.confirm(code);

      await ensureProfile(result.user);

      closeAuth();
      showUser(result.user);

      showToast('Your phone number has been verified.');

    } catch (error) {
      console.error('Phone code verification:', error);

      setError(authErrorText(error));

    } finally {
      setBusy(
        button,
        false,
        'Verifying…',
        'Verify and continue'
      );
    }
  }

  // =========================================
  // PASSWORD RESET
  // =========================================

  async function resetPassword() {
    setError('');

    if (!firebaseReady) {
      return setError(
        'Account services are still connecting.'
      );
    }

    const email = $('emailInput')?.value.trim() || '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setError(
        'Enter your email address first.'
      );
    }

    const button = $('forgotPasswordButton');

    if (button) {
      button.disabled = true;
    }

    try {
      await firebase.sendPasswordResetEmail(
        firebase.auth,
        email
      );

      showToast(
        'If an account exists for that email, reset instructions have been sent.'
      );

    } catch (error) {
      setError(authErrorText(error));

    } finally {
      if (button) {
        button.disabled = false;
      }
    }
  }

  // =========================================
  // APP NAVIGATION
  // =========================================

  function bindNavigation() {
    const descriptions = {
      Home: 'For you',
      Discover: 'Find people and ideas',
      Communities: 'Your communities',
      Profile: 'Your profile'
    };

    $$('.nav-button[data-section]').forEach((button) => {
      button.addEventListener('click', () => {
        $$('.nav-button[data-section]').forEach((item) => {
          item.classList.remove('active');
        });

        button.classList.add('active');

        const section = button.dataset.section;

        if ($('feedTitle')) {
          $('feedTitle').textContent = section;
        }

        if ($('feedSubtitle')) {
          $('feedSubtitle').textContent =
            descriptions[section] || section;
        }

        if (section === 'Profile') {
          showToast(
            'Your full profile page is the next development milestone.'
          );
        } else if (section !== 'Home') {
          showToast(
            section + ' is being prepared for ELG-NEXA.'
          );
        }
      });
    });
  }

  // =========================================
  // SOCIAL INTERFACE PREVIEW ACTIONS
  // =========================================

  function bindPreviewActions() {

    // Like buttons
    $$('.like-button').forEach((button) => {
      button.addEventListener('click', () => {
        const liked = button.classList.toggle('liked');

        button.innerHTML = liked
          ? '♥ <span>Liked</span>'
          : '♡ <span>Like</span>';

        showToast(
          liked
            ? 'Like added to this preview.'
            : 'Like removed from this preview.'
        );
      });
    });

    // Comments, shares and post menus
    $$('.comment-button, .share-button, .more-button')
      .forEach((button) => {
        button.addEventListener('click', () => {
          showToast(
            'This is a preview. Live interactions are coming in a later update.'
          );
        });
      });

    // Create buttons
    $('composerButton')?.addEventListener('click', () => {
      showToast(
        'Post creation will be activated in a later update.'
      );
    });

    $('createPostButton')?.addEventListener('click', () => {
      showToast(
        'Post creation will be activated in a later update.'
      );
    });

    $('bottomCreateButton')?.addEventListener('click', () => {
      showToast(
        'Post creation will be activated in a later update.'
      );
    });

    // Stories
    $('createStoryButton')?.addEventListener('click', () => {
      showToast(
        'Stories are part of a future ELG-NEXA update.'
      );
    });

    $$('[data-story]').forEach((button) => {
      button.addEventListener('click', () => {
        showToast(
          button.dataset.story + ' story preview is coming soon.'
        );
      });
    });

    // Notifications
    $('notificationButton')?.addEventListener('click', () => {
      showToast(
        'Notifications will appear here in a future update.'
      );
    });

    // Profile shortcut
    $('profileHeaderButton')?.addEventListener('click', () => {
      document
        .querySelector('[data-section="Profile"]')
        ?.click();
    });

    // Search
    $('globalSearch')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        showToast(
          'Search will be connected to people, posts and communities in a later update.'
        );
      }
    });
  }

  // =========================================
  // EVENT LISTENERS
  // =========================================

  function bindEvents() {

    // Welcome screen authentication buttons
    $$('[data-auth]').forEach((button) => {
      button.addEventListener('click', () => {
        openAuth(button.dataset.auth);
      });
    });

    // Close authentication window
    $('authCloseButton')?.addEventListener('click', closeAuth);

    authDialog?.addEventListener('click', (event) => {
      if (event.target === authDialog) {
        closeAuth();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (
        event.key === 'Escape' &&
        authDialog &&
        !authDialog.classList.contains('hidden')
      ) {
        closeAuth();
      }
    });

    // Authentication tabs
    emailTab?.addEventListener('click', setEmailMode);
    phoneTab?.addEventListener('click', setPhoneMode);

    // Switch between registration and login
    $('modeSwitchButton')?.addEventListener('click', () => {
      authMode =
        authMode === 'signup' ? 'signin' : 'signup';

      setEmailMode();
    });

    // Email
    $('emailAuthForm')?.addEventListener(
      'submit',
      handleEmailAuth
    );

    // Google
    $('googleSignInButton')?.addEventListener(
      'click',
      handleGoogleSignIn
    );

    // Phone
    $('sendPhoneCodeButton')?.addEventListener(
      'click',
      sendPhoneCode
    );

    $('verifyPhoneCodeButton')?.addEventListener(
      'click',
      verifyPhoneCode
    );

    // Password reset
    $('forgotPasswordButton')?.addEventListener(
      'click',
      resetPassword
    );

    // Sign out
    $('signOutButton')?.addEventListener(
      'click',
      async () => {
        if (!firebaseReady) return;

        try {
          await firebase.signOut(firebase.auth);

          closeAuth();
          showWelcome();

          showToast('You have been signed out.');

        } catch (error) {
          console.error('Sign out:', error);

          showToast(authErrorText(error));
        }
      }
    );

    bindNavigation();
    bindPreviewActions();
  }

  // =========================================
  // FIREBASE INITIALIZATION
  // =========================================

  async function initializeFirebase() {
    try {

      const [appSdk, authSdk, firestoreSdk] =
        await Promise.all([
          import(
            'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'
          ),

          import(
            'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'
          ),

          import(
            'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js'
          )
        ]);

      const app = appSdk.initializeApp(firebaseConfig);

      const auth = authSdk.getAuth(app);

      const db = firestoreSdk.getFirestore(app);

      const googleProvider =
        new authSdk.GoogleAuthProvider();

      googleProvider.setCustomParameters({
        prompt: 'select_account'
      });

      auth.languageCode = 'en';

      firebase = {
        auth,
        db,
        googleProvider,

        RecaptchaVerifier:
          authSdk.RecaptchaVerifier,

        createUserWithEmailAndPassword:
          authSdk.createUserWithEmailAndPassword,

        signInWithEmailAndPassword:
          authSdk.signInWithEmailAndPassword,

        signInWithPopup:
          authSdk.signInWithPopup,

        signInWithRedirect:
          authSdk.signInWithRedirect,

        getRedirectResult:
          authSdk.getRedirectResult,

        signOut:
          authSdk.signOut,

        sendPasswordResetEmail:
          authSdk.sendPasswordResetEmail,

        sendEmailVerification:
          authSdk.sendEmailVerification,

        updateProfile:
          authSdk.updateProfile,

        signInWithPhoneNumber:
          authSdk.signInWithPhoneNumber,

        setPersistence:
          authSdk.setPersistence,

        browserLocalPersistence:
          authSdk.browserLocalPersistence,

        onAuthStateChanged:
          authSdk.onAuthStateChanged,

        doc:
          firestoreSdk.doc,

        getDoc:
          firestoreSdk.getDoc,

        setDoc:
          firestoreSdk.setDoc,

        serverTimestamp:
          firestoreSdk.serverTimestamp
      };

      // Keep users signed in on their device
      try {
        await firebase.setPersistence(
          auth,
          firebase.browserLocalPersistence
        );

      } catch (error) {
        console.warn(
          'Session persistence setting:',
          error
        );
      }

      // Handle Google redirect login
      try {
        const redirect =
          await firebase.getRedirectResult(auth);

        if (redirect?.user) {
          await ensureProfile(redirect.user);

          closeAuth();
          showUser(redirect.user);
        }

      } catch (error) {
        console.warn(
          'Google redirect result:',
          error
        );
      }

      firebaseReady = true;

      // Monitor authentication state
      firebase.onAuthStateChanged(
        auth,
        async (user) => {

          if (!user) return;

          try {
            await ensureProfile(user);

          } catch (error) {
            console.error(
              'User profile creation/read:',
              error
            );

            showToast(
              'Signed in, but profile storage needs attention. Check Firestore rules.'
            );
          }

          showUser(user);
        }
      );

      console.info(
        'ELG-NEXA Firebase connected.'
      );

    } catch (error) {
      console.error(
        'ELG-NEXA Firebase initialization failed:',
        error
      );

      showToast(
        'Account services could not connect. Check your internet connection and reload.'
      );
    }
  }

  // =========================================
  // START ELG-NEXA
  // =========================================

  bindEvents();

  initializeFirebase();

})();
