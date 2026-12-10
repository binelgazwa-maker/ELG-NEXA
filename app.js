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
  let
