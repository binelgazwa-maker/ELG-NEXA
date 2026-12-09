ELG-NEXA V1.1 — FIREBASE AUTHENTICATION FOUNDATION

Files:
- index.html   Welcome page, guest preview and authentication interface
- styles.css   Responsive premium-futuristic design and authentication styles
- app.js       Firebase Authentication and initial Firestore profile creation

FIREBASE SERVICES USED:
- Firebase Authentication: Email/Password, Google and Phone/SMS
- Cloud Firestore: creates a basic user profile at users/{uid}

IMPORTANT SETUP BEFORE TESTING:
1. In Firebase Console > Authentication > Settings > Authorized domains,
   add the exact host name used by your deployed site (without https:// or a path).
   For GitHub Pages, this is usually your account's username.github.io domain.
2. Confirm Email/Password and Google providers are enabled.
3. In Authentication > Settings > SMS region policy, allow the countries
   where you intend to test phone verification. Firebase may default to no regions.
4. For phone sign-in, the browser domain must be authorized and the visible
   reCAPTCHA must complete before Firebase sends an SMS.
5. Publish the Firestore rules that permit authenticated users to create their
   own /users/{uid} profile with only: displayName, username, bio, photoURL,
   createdAt. The current app writes only those fields.
6. Deploy all three files together to the repository root.

CURRENTLY IMPLEMENTED:
- Email/password account creation and sign-in
- Google sign-in with popup and popup-blocked redirect fallback
- Phone number sign-in using reCAPTCHA and a verification code
- Password reset email
- Email verification message after email/password account creation
- Automatic initial Firestore user profile creation
- Persistent sign-in and sign-out

NOT YET IMPLEMENTED:
- Live posts, comments, likes, direct messages, follows, communities,
  creator/business tools, image uploads, moderation and reporting.
  The feed remains a sample preview. Do not treat it as a finished social platform.

SECURITY:
- Never put Firebase Admin SDK service-account credentials in this website.
- Never ask users to share passwords or SMS verification codes.
- Before public launch, add appropriate privacy, abuse-reporting, blocking,
  moderation, age-appropriate safety and data-deletion processes.
