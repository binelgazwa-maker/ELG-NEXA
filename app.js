'use strict';

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  RecaptchaVerifier,
  signInWithPhoneNumber
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';


// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyANkwWgjZIQaxXkqpsBbcAIBi4yf0PdKJ8",
  authDomain: "elg-nexa.firebaseapp.com",
  projectId: "elg-nexa",
  storageBucket: "elg-nexa.firebasestorage.app",
  messagingSenderId: "467095787502",
  appId: "1:467095787502:web:b9e13159c1c3a328e620ff",
  measurementId: "G-LLRBZD8Z9L"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account'
});

auth.languageCode = 'en';


// ==========================================
// 2. HTML ELEMENTS
// ==========================================

const welcomeView = document.getElementById('welcomeView');
const appView = document.getElementById('appView');
const authDialog = document.getElementById('authDialog');
const
