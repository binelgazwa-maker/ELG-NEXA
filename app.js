'use strict';

/*
 * ELG-NEXA V1.6
 * Complete Firebase Authentication and Application Interface
 *
 * Features:
 * 1. Create Account
 * 2. Sign In
 * 3. Email and password authentication
 * 4. Google authentication
 * 5. Phone number authentication
 * 6. SMS verification
 * 7. Password reset
 * 8. Email verification
 * 9. Firestore user profiles
 * 10. Persistent login sessions
 * 11. Sign out
 * 12. Social navigation
 * 13. Preview feed interactions
 */

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const $$ = (selector) => Array.from(
    document.querySelectorAll(selector)
  );

  // --------------------------------------------------
  // APPLICATION ELEMENTS
  // --------------------------------------------------

  const welcomeView = $('welcomeView');
  const appView = $('appView');
  const authDialog = $('authDialog');
  const authError = $('authError');

  const emailAuthPane = $('emailAuthPane');
  const phoneAuthPane = $('phoneAuthPane');

  const emailTabButton = $('emailTabButton');
  const phoneTabButton = $('phoneTabButton');

  const toast = $('toast');

  // --------------------------------------------------
  // APPLICATION STATE
  // --------------------------------------------------

  let toastTimer = null;
  let authMode = 'signup';

  let firebase = null;
  let firebaseReady = false;
  let firebaseLoadError = null;

  let recaptchaVerifier = null;
  let phoneConfirmation = null;

  let authObserverStarted = false;

  const profileTasks = new Map();
  const profileNameHints = new Map();

  // --------------------------------------------------
  // NOTIFICATIONS
  // --------------------------------------------------

  function showToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add('show');

    window.clearTimeout(toastTimer);

    toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
    }, 3500);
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

  function requireFirebase() {
    if (firebaseReady && firebase) {
      return true;
    }

    setAuthError(
      'Account services are still connecting. Check your internet connection and refresh the page.'
    );

    return false;
  }

  // --------------------------------------------------
  // WELCOME GATE
  // --------------------------------------------------

  function openAuthDialog(mode = 'signup') {

    authMode = mode === 'signin'
      ? 'signin'
      : 'signup';

    setAuthError('');

    if (!authDialog) {
      showToast(
        'The account panel is missing from index.html.'
      );

      return;
    }

    authDialog.classList.remove('hidden');

    setEmailMode();

    updateEmailModeUI();

    window.setTimeout(() => {
      $('emailInput')?.focus();
    }, 50);

    if (firebaseLoadError) {
      setAuthError(
        'Firebase could not connect. Check your connection and reload the page.'
      );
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
  // EMAIL AUTHENTICATION INTERFACE
  // --------------------------------------------------

  function updateEmailModeUI() {

    const isSignup = authMode === 'signup';

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent =
        isSignup
          ? 'Join your NEXA space'
          : 'Welcome back';
    }

    $('displayNameField')?.classList.toggle(
      'hidden',
      !isSignup
    );

    $('confirmPasswordField')?.classList.toggle(
      'hidden',
      !isSignup
    );

    $('forgotPasswordButton')?.classList.toggle(
      'hidden',
      isSignup
    );

    if ($('emailSubmitButton')) {
      $('emailSubmitButton').textContent =
        isSignup
          ? 'Create account'
          : 'Sign in';
    }

    if ($('modeSwitchText')) {
      $('modeSwitchText').textContent =
        isSignup
          ? 'Already have an account?'
          : 'New to ELG-NEXA?';
    }

    if ($('modeSwitchButton')) {
      $('modeSwitchButton').textContent =
        isSignup
          ? 'Sign in'
          : 'Create account';
    }

    if ($('passwordInput')) {
      $('passwordInput').autocomplete =
        isSignup
          ? 'new-password'
          : 'current-password';
    }
  }

  function setEmailMode() {

    emailAuthPane?.classList.remove('hidden');
    phoneAuthPane?.classList.add('hidden');

    emailTabButton?.classList.add('active');
    phoneTabButton?.classList.remove('active');

    emailTabButton?.setAttribute(
      'aria-selected',
      'true'
    );

    phoneTabButton?.setAttribute(
      'aria-selected',
      'false'
    );

    updateEmailModeUI();

    setAuthError('');
  }

  function setPhoneMode() {

    emailAuthPane?.classList.add('hidden');
    phoneAuthPane?.classList.remove('hidden');

    emailTabButton?.classList.remove('active');
    phoneTabButton?.classList.add('active');

    emailTabButton?.setAttribute(
      'aria-selected',
      'false'
    );

    phoneTabButton?.setAttribute(
      'aria-selected',
      'true'
    );

    if ($('authDialogTitle')) {
      $('authDialogTitle').textContent =
        'Continue with phone';
    }

    setAuthError('');
  }

  // --------------------------------------------------
  // PHONE RECAPTCHA
  // --------------------------------------------------

  function clearPhoneVerifier() {

    if (recaptchaVerifier) {

      try {
        recaptchaVerifier.clear();

      } catch (error) {
        console.warn(
          'Could not clear reCAPTCHA:',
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

  // --------------------------------------------------
  // FIREBASE ERROR MESSAGES
  // --------------------------------------------------

  function friendlyAuthError(error) {

    const code = error?.code || '';

    const messages = {

      'auth/email-already-in-use':
        'That email already has an account. Please sign in.',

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
        'Your browser blocked the Google sign-in window.',

      'auth/unauthorized-domain':
        'Add this website domain to Firebase Authentication authorized domains.',

      'auth/operation-not-allowed':
        'This sign-in method is not enabled in Firebase.',

      'auth/invalid-phone-number':
        'Enter a valid international phone number, e.g. +2348012345678.',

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
        'This sign-in method is not supported in this browser.'

    };

    return messages[code] ||
      'We could not complete that request. Please try again.';
  }

  // --------------------------------------------------
  // FIRESTORE USER PROFILES
  // --------------------------------------------------

  async function ensureUserProfile(
    user,
    preferredName = ''
  ) {

    if (
      !firebaseReady ||
      !firebase ||
      !user?.uid
    ) {
      return null;
    }

    if (profileTasks.has(user.uid)) {
      return profileTasks.get(user.uid);
    }

    const task = (async () => {

      const profileRef = firebase.doc(
        firebase.db,
        'users',
        user.uid
      );

      const currentProfile =
        await firebase.getDoc(profileRef);

      if (currentProfile.exists()) {
        return currentProfile.data();
      }

      const hintedName = user.email
        ? profileNameHints.get(
            user.email.toLowerCase()
          ) || ''
        : '';

      const displayName = (
        preferredName ||
        user.displayName ||
        hintedName ||
        user.email?.split('@')[0] ||
        'NEXA Member'
      ).trim().slice(0, 40);

      const usernameBase = displayName
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'member';

      // Matches the initial Firestore security rules.
      const profile = {

        displayName,

        username:
          `${usernameBase}-${user.uid.slice(0, 6).toLowerCase()}`,

        bio: '',

        photoURL: user.photoURL || '',

        createdAt: firebase.serverTimestamp()

      };

      await firebase.setDoc(
        profileRef,
        profile
      );

      return profile;

    })();

    profileTasks.set(user.uid, task);

    try {
      return await task;

    } finally {
      profileTasks.delete(user.uid);
    }
  }

  async function tryCreateProfile(
    user,
    preferredName = ''
  ) {

    try {

      await ensureUserProfile(
        user,
        preferredName
      );

      return true;

    } catch (error) {

      console.error(
        'ELG-NEXA profile creation failed:',
        error
      );

      showToast(
        'Your account is signed in, but the profile could not be saved. Please check your Firestore rules.'
      );

      return false;
    }
  }

  // --------------------------------------------------
  // SIGNED-IN APPLICATION SCREEN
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
      $('accountModeBadge').textContent =
        'ACCOUNT CONNECTED';
    }

    $('signOutButton')?.classList.remove('hidden');

    if ($('feedNotice')) {
      $('feedNotice').innerHTML =
        '<span>✦</span><p><b>Welcome to ELG-NEXA.</b> Your account is connected. This feed still contains sample content; live posting and messaging are future features.</p>';
    }
  }

  // --------------------------------------------------
  // EMAIL REGISTRATION AND SIGN IN
  // --------------------------------------------------

  async function handleEmailAuth(event) {

    event.preventDefault();

    setAuthError('');

    if (!requireFirebase()) return;

    const email =
      $('emailInput')?.value.trim() || '';

    const password =
      $('passwordInput')?.value || '';

    const displayName =
      $('displayNameInput')?.value.trim() || '';

    const confirmPassword =
      $('confirmPasswordInput')?.value || '';

    const submitButton =
      $('emailSubmitButton');

    const normalLabel =
      authMode === 'signup'
        ? 'Create account'
        : 'Sign in';

    if (
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      setAuthError('Enter a valid email address.');
      return;
    }

    if (!password) {
      setAuthError('Enter your password.');
      return;
    }

    // Registration validation.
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
        setAuthError(
          'The passwords do not match.'
        );
        return;
      }

      profileNameHints.set(
        email.toLowerCase(),
        displayName
      );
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

        // Update Firebase account display name.
        try {

          await firebase.updateProfile(
            credential.user,
            { displayName }
          );

        } catch (profileError) {

          console.warn(
            'Could not update Firebase display name:',
            profileError
          );
        }

        // Create Firestore profile.
        await tryCreateProfile(
          credential.user,
          displayName
        );

        // Send email verification.
        try {

          await firebase.sendEmailVerification(
            credential.user
          );

          showToast(
            'Account created. Check your email for verification.'
          );

        } catch (verificationError) {

          console.warn(
            'Email verification could not be sent:',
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

        await tryCreateProfile(
          credential.user
        );

        showToast(
          'Welcome back to ELG-NEXA!'
        );
      }

      closeAuthDialog();

      showAuthenticatedApp(
        credential.user
      );

    } catch (error) {

      console.error(
        'Email authentication failed:',
        error
      );

      setAuthError(
        friendlyAuthError(error)
      );

    } finally {

      setBusy(
        submitButton,
        false,
        'Please wait…',
        normalLabel
      );

      if (authMode === 'signup') {
        profileNameHints.delete(
          email.toLowerCase()
        );
      }
    }
  }

  // --------------------------------------------------
  // GOOGLE SIGN-IN
  // --------------------------------------------------

  async function handleGoogleSignIn() {

    setAuthError('');

    if (!requireFirebase()) return;

    const button =
      $('googleSignInButton');

    setBusy(
      button,
      true,
      'Connecting…',
      'Continue with Google'
    );

    try {

      const result =
        await firebase.signInWithPopup(
          firebase.auth,
          firebase.googleProvider
        );

      await tryCreateProfile(
        result.user
      );

      closeAuthDialog();

      showAuthenticatedApp(
        result.user
      );

      showToast(
        'Google account connected successfully.'
      );

    } catch (error) {

      console.error(
        'Google sign-in failed:',
        error
      );

      const shouldRedirect = [
        'auth/popup-blocked',
        'auth/operation-not-supported-in-this-environment'
      ].includes(error?.code);

      if (shouldRedirect) {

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

        setAuthError(
          friendlyAuthError(error)
        );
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
  // PHONE NUMBER AUTHENTICATION
  // --------------------------------------------------

  async function handleSendPhoneCode() {

    setAuthError('');

    if (!requireFirebase()) return;

    const phone =
      ($('phoneInput')?.value || '')
        .trim()
        .replace(/[\s()-]/g, '');

    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {

      setAuthError(
        'Enter your phone number in international format, e.g. +2348012345678.'
      );

      return;
    }

    const button =
      $('sendPhoneCodeButton');

    setBusy(
      button,
      true,
      'Preparing verification…',
      'Send verification code'
    );

    try {

      clearPhoneVerifier();

      recaptchaVerifier =
        new firebase.RecaptchaVerifier(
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

      showToast(
        'Verification code sent by SMS.'
      );

    } catch (error) {

      console.error(
        'Phone sign-in request failed:',
        error
      );

      setAuthError(
        friendlyAuthError(error)
      );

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
  // VERIFY PHONE NUMBER
  // --------------------------------------------------

  async function handleVerifyPhoneCode() {

    setAuthError('');

    if (!requireFirebase()) return;

    const code =
      $('otpInput')?.value.trim() || '';

    if (!phoneConfirmation) {
      setAuthError(
        'Request a verification code first.'
      );
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setAuthError(
        'Enter the 6-digit verification code.'
      );
      return;
    }

    const button =
      $('verifyPhoneCodeButton');

    setBusy(
      button,
      true,
      'Verifying…',
      'Verify and continue'
    );

    try {

      const credential =
        await phoneConfirmation.confirm(code);

      await tryCreateProfile(
        credential.user
      );

      closeAuthDialog();

      showAuthenticatedApp(
        credential.user
      );

      showToast(
        'Your phone number has been verified.'
      );

    } catch (error) {

      console.error(
        'Phone verification failed:',
        error
      );

      setAuthError(
        friendlyAuthError(error)
      );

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

    const email =
      $('emailInput')?.value.trim() || '';

    if (
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {

      setAuthError(
        'Enter your email address first.'
      );

      return;
    }

    const button =
      $('forgotPasswordButton');

    if (button) {
      button.disabled = true;
    }

    try {

      await firebase.sendPasswordResetEmail(
        firebase.auth,
        email
      );

      showToast(
        'If an account exists for that email, password reset instructions have been sent.'
      );

    } catch (error) {

      console.error(
        'Password reset failed:',
        error
      );

      setAuthError(
        friendlyAuthError(error)
      );

    } finally {

      if (button) {
        button.disabled = false;
      }
    }
  }

  // --------------------------------------------------
  // SOCIAL NAVIGATION
  // --------------------------------------------------

  function bindNavigation() {

    const descriptions = {

      Home: 'For you',

      Discover: 'Discover ideas and people',

      Communities: 'Communities to explore',

      Creators: 'Creative voices',

      Business: 'Business connections'

    };

    $$('.nav-item[data-section]').forEach((button) => {

      button.addEventListener('click', () => {

        $$('.nav-item[data-section]').forEach((item) => {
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

        showToast(
          `${section} selected. More features are coming soon.`
        );
      });
    });
  }

  // --------------------------------------------------
  // FEED PREVIEW INTERACTIONS
  // --------------------------------------------------

  function bindPreviewInteractions() {

    $$('.like-button').forEach((button) => {

      button.addEventListener('click', () => {

        const liked =
          button.classList.toggle('liked');

        button.innerHTML = liked
          ? '♥ <span>Liked</span>'
          : '♡ <span>Like</span>';

        showToast(
          liked
            ? 'Added to your preview likes.'
            : 'Like removed from preview.'
        );
      });
    });

    $$('.comment-button, .share-button, .more-button')
      .forEach((button) => {

        button.addEventListener('click', () => {

          showToast(
            'This action is a preview. Live interactions are not connected yet.'
          );
        });
      });

    $('composerButton')?.addEventListener(
      'click',
      () => {
        showToast(
          'Live post publishing is not connected yet.'
        );
      }
    );

    $('sharePreviewButton')?.addEventListener(
      'click',
      () => {
        showToast(
          'This is sample content. Live publishing is not enabled yet.'
        );
      }
    );
  }

  // --------------------------------------------------
  // BUTTON EVENT LISTENERS
  // --------------------------------------------------

  function bindUiEvents() {

    // Create Account and Sign In welcome buttons.
    $$('[data-auth]').forEach((button) => {

      button.addEventListener('click', () => {

        openAuthDialog(
          button.dataset.auth
        );

      });
    });

    // Close authentication panel.
    $('authCloseButton')?.addEventListener(
      'click',
      closeAuthDialog
    );

    authDialog?.addEventListener(
      'click',
      (event) => {

        if (event.target === authDialog) {
          closeAuthDialog();
        }

      }
    );

    document.addEventListener(
      'keydown',
      (event) => {

        if (
          event.key === 'Escape' &&
          authDialog &&
          !authDialog.classList.contains('hidden')
        ) {
          closeAuthDialog();
        }

      }
    );

    // Authentication tabs.
    emailTabButton?.addEventListener(
      'click',
      setEmailMode
    );

    phoneTabButton?.addEventListener(
      'click',
      setPhoneMode
    );

    // Switch between registration and sign-in.
    $('modeSwitchButton')?.addEventListener(
      'click',
      () => {

        authMode =
          authMode === 'signup'
            ? 'signin'
            : 'signup';

        setEmailMode();

      }
    );

    // Email authentication.
    $('emailAuthForm')?.addEventListener(
      'submit',
      handleEmailAuth
    );

    // Google authentication.
    $('googleSignInButton')?.addEventListener(
      'click',
      handleGoogleSignIn
    );

    // Phone authentication.
    $('sendPhoneCodeButton')?.addEventListener(
      'click',
      handleSendPhoneCode
    );

    $('verifyPhoneCodeButton')?.addEventListener(
      'click',
      handleVerifyPhoneCode
    );

    // Password reset.
    $('forgotPasswordButton')?.addEventListener(
      'click',
      handlePasswordReset
    );

    // Back button.
    $('backButton')?.addEventListener(
      'click',
      showWelcomeScreen
    );

    // Sign out.
    $('signOutButton')?.addEventListener(
      'click',
      async () => {

        if (!requireFirebase()) return;

        try {

          await firebase.signOut(
            firebase.auth
          );

          closeAuthDialog();

          showWelcomeScreen();

          showToast(
            'You have been signed out.'
          );

        } catch (error) {

          console.error(
            'Sign-out failed:',
            error
          );

          showToast(
            friendlyAuthError(error)
          );
        }
      }
    );

    bindNavigation();

    bindPreviewInteractions();
  }

  // --------------------------------------------------
  // FIREBASE CONFIGURATION
  // --------------------------------------------------

  async function initializeFirebase() {

    const firebaseConfig = {

      apiKey: 'AIzaSyANkwWgjZIQaxXkqpsBbcAIBi4yf0PdKJ8',

      authDomain: 'elg-nexa.firebaseapp.com',

      projectId: 'elg-nexa',

      storageBucket: 'elg-nexa.firebasestorage.app',

      messagingSenderId: '467095787502',

      appId: '1:467095787502:web:b9e13159c1c3a328e620ff',

      measurementId: 'G-LLRBZD8Z9L'

    };

    try {

      const [
        appSdk,
        authSdk,
        firestoreSdk
      ] = await Promise.all([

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

      // Initialize Firebase.
      const app =
        appSdk.initializeApp(firebaseConfig);

      const auth =
        authSdk.getAuth(app);

      const db =
        firestoreSdk.getFirestore(app);

      const googleProvider =
        new authSdk.GoogleAuthProvider();

      googleProvider.setCustomParameters({
        prompt: 'select_account'
      });

      auth.languageCode = 'en';

      // Store Firebase functions.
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

      firebaseReady = true;

      // Remember the user's session.
      try {

        await firebase.setPersistence(
          auth,
          firebase.browserLocalPersistence
        );

      } catch (persistenceError) {

        console.warn(
          'Could not set browser-local persistence:',
          persistenceError
        );
      }

      // Complete Google redirect authentication.
      try {

        const redirectResult =
          await firebase.getRedirectResult(auth);

        if (redirectResult?.user) {

          await tryCreateProfile(
            redirectResult.user
          );

          closeAuthDialog();

          showAuthenticatedApp(
            redirectResult.user
          );
        }

      } catch (redirectError) {

        console.warn(
          'Google redirect sign-in result:',
          redirectError
        );
      }

      // Restore existing logged-in sessions.
      if (!authObserverStarted) {

        authObserverStarted = true;

        firebase.onAuthStateChanged(
          auth,
          async (user) => {

            if (!user) return;

            await tryCreateProfile(user);

            showAuthenticatedApp(user);

          }
        );
      }

      console.info(
        'ELG-NEXA Firebase initialized successfully.'
      );

    } catch (error) {

      firebaseLoadError = error;

      console.error(
        'ELG-NEXA Firebase initialization failed:',
        error
      );

      showToast(
        'Account services could not connect. Check your internet connection and reload.'
      );
    }
  }

  // --------------------------------------------------
  // START ELG-NEXA
  // --------------------------------------------------

  // Register interface buttons first.
  bindUiEvents();

  // Connect Firebase after the interface is ready.
  initializeFirebase();

})();
