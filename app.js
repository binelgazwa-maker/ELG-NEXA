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

  const feedArea = document.querySelector('.feed-area');
  const storiesSection = document.querySelector('.stories-section');
  const appView = document.getElementById('appView');

  if (!feedArea || !appView) return;

  let sectionView = document.getElementById('sectionView');

  if (!sectionView) {
    sectionView = document.createElement('section');
    sectionView.id = 'sectionView';
    sectionView.className = 'section-view hidden';

    const bottomNav = appView.querySelector('.bottom-nav');

    appView.insertBefore(sectionView, bottomNav);
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  function activateButton(section) {
    document.querySelectorAll(
      '.nav-button[data-section]'
    ).forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.section === section
      );
    });
  }

  function showHome() {
    sectionView.classList.add('hidden');
    feedArea.classList.remove('hidden');

    storiesSection?.classList.remove('hidden');

    activateButton('Home');
    window.scrollTo(0, 0);
  }

  function renderConnect() {

    sectionView.innerHTML = `
      <div class="section-heading">
        <span class="section-kicker">BUILD YOUR NETWORK</span>
        <h1>Discover people</h1>
        <p>Meet interesting people and grow your connections.</p>
      </div>

      <div class="people-grid">

        ${[
          ['A', 'Amina Yusuf', 'Creative designer'],
          ['D', 'David James', 'Technology enthusiast'],
          ['Z', 'Zainab Musa', 'Content creator'],
          ['K', 'Kingsley Paul', 'Business professional']
        ].map(person => `
          <article class="discovery-card">
            <div class="discovery-avatar">${person[0]}</div>
            <h3>${person[1]}</h3>
            <p>${person[2]}</p>
            <button class="section-action" type="button">
              Connect
            </button>
          </article>
        `).join('')}

      </div>
    `;

    sectionView.querySelectorAll('.section-action')
      .forEach(button => {
        button.addEventListener('click', () => {
          showToast('Connection requests will be enabled in a later update.');
        });
      });
  }

  function renderCommunities() {

    sectionView.innerHTML = `
      <div class="section-heading">
        <span class="section-kicker">FIND YOUR PEOPLE</span>
        <h1>Communities</h1>
        <p>Explore groups built around your interests.</p>
      </div>

      <div class="community-grid">

        <article class="community-card">
          <span class="community-icon">💻</span>
          <h3>Technology Hub</h3>
          <p>Technology, software and innovation.</p>
          <button class="section-action" type="button">Explore</button>
        </article>

        <article class="community-card">
          <span class="community-icon">🎨</span>
          <h3>Creative Minds</h3>
          <p>Design, photography and creativity.</p>
          <button class="section-action" type="button">Explore</button>
        </article>

        <article class="community-card">
          <span class="community-icon">🚀</span>
          <h3>Entrepreneurs</h3>
          <p>Ideas, projects and business development.</p>
          <button class="section-action" type="button">Explore</button>
        </article>

        <article class="community-card">
          <span class="community-icon">📚</span>
          <h3>Learning Space</h3>
          <p>Knowledge, education and collaboration.</p>
          <button class="section-action" type="button">Explore</button>
        </article>

      </div>
    `;

    sectionView.querySelectorAll('.section-action')
      .forEach(button => {
        button.addEventListener('click', () => {
          showToast('Community membership will be activated in a later update.');
        });
      });
  }

  async function renderProfile() {

    const user = firebase?.auth?.currentUser;

    if (!user) {
      sectionView.innerHTML = `
        <div class="section-heading">
          <h1>Your profile</h1>
          <p>Please sign in to view your profile.</p>
        </div>
      `;
      return;
    }

    sectionView.innerHTML = `
      <div class="section-heading">
        <span class="section-kicker">YOUR PERSONAL SPACE</span>
        <h1>My Profile</h1>
      </div>
      <div class="profile-loading">Loading your profile...</div>
    `;

    try {

      const profile = await ensureUserProfile(user);

      const name = escapeHTML(
        profile?.displayName || user.displayName || 'NEXA Member'
      );

      const username = escapeHTML(
        profile?.username || 'member'
      );

      const bio = escapeHTML(
        profile?.bio || 'Welcome to my ELG-NEXA profile.'
      );

      const email = escapeHTML(
        user.email || user.phoneNumber || ''
      );

      const initial = escapeHTML(
        name.charAt(0).toUpperCase()
      );

      sectionView.innerHTML = `
        <div class="section-heading">
          <span class="section-kicker">YOUR PERSONAL SPACE</span>
          <h1>My Profile</h1>
        </div>

        <article class="profile-card">

          <div class="profile-cover"></div>

          <div class="profile-information">

            <div class="profile-avatar">
              ${initial}
            </div>

            <h2>${name}</h2>

            <p class="profile-username">@${username}</p>

            <p class="profile-bio">${bio}</p>

            <p class="profile-email">${email}</p>

            <button
              type="button"
              class="section-action"
              id="editProfileButton"
            >
              Edit Profile
            </button>

          </div>

        </article>

        <section
          id="profileEditor"
          class="profile-editor hidden"
        >

          <h2>Edit your profile</h2>

          <form id="profileEditForm">

            <label>
              Display name
              <input
                id="editDisplayName"
                maxlength="40"
                value="${name}"
                required
              >
            </label>

            <label>
              Username
              <input
                id="editUsername"
                maxlength="20"
                value="${username}"
                required
              >
            </label>

            <label>
              Biography
              <textarea
                id="editBio"
                maxlength="160"
                rows="4"
              >${bio}</textarea>
            </label>

            <button
              class="section-action"
              type="submit"
            >
              Save Changes
            </button>

          </form>

        </section>
      `;

      document.getElementById('editProfileButton')
        ?.addEventListener('click', () => {

          document.getElementById('profileEditor')
            ?.classList.toggle('hidden');

        });

      document.getElementById('profileEditForm')
        ?.addEventListener('submit', async event => {

          event.preventDefault();

          const newName = document.getElementById(
            'editDisplayName'
          ).value.trim();

          const newUsername = document.getElementById(
            'editUsername'
          ).value.trim().replace(/^@/, '').toLowerCase();

          const newBio = document.getElementById(
            'editBio'
          ).value.trim();

          if (newName.length < 2) {
            return showToast('Display name must contain at least 2 characters.');
          }

          if (!/^[a-z0-9_]{3,20}$/.test(newUsername)) {
            return showToast('Username must be 3–20 characters using letters, numbers or underscores.');
          }

          try {

            const profileRef = firebase.doc(
              firebase.db,
              'users',
              user.uid
            );

            await firebase.updateDoc(profileRef, {
              displayName: newName,
              username: newUsername,
              bio: newBio
            });

            await firebase.updateProfile(user, {
              displayName: newName
            });

            showToast('Your profile has been updated!');

            await renderProfile();

          } catch (error) {

            console.error('Profile update error:', error);

            showToast('Could not save your profile. Check your Firestore rules.');

          }

        });

    } catch (error) {

      console.error('Profile loading error:', error);

      sectionView.innerHTML = `
        <div class="section-heading">
          <h1>My Profile</h1>
          <p>Your profile could not be loaded. Please try again.</p>
        </div>
      `;

    }
  }

  async function showSection(section) {

    feedArea.classList.add('hidden');
    sectionView.classList.remove('hidden');

    storiesSection?.classList.add('hidden');

    activateButton(section);

    window.scrollTo(0, 0);

    if (section === 'Connect' || section === 'Discover') {
      renderConnect();
    }

    else if (section === 'Communities') {
      renderCommunities();
    }

    else if (section === 'Profile') {
      await renderProfile();
    }

  }

  document.querySelectorAll(
    '.nav-button[data-section]'
  ).forEach(button => {

    button.addEventListener('click', () => {

      const section = button.dataset.section;

      if (section === 'Home') {
        showHome();
      } else {
        showSection(section);
      }

    });

  });

}
