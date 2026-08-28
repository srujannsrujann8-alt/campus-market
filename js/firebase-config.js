/**
 * Campus Market - Firebase Configuration & Initialization
 * Modern Firebase v10 Modular SDK via official gstatic CDN.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Default configuration key storage (Checks window storage or custom config)
const STORAGE_KEY = "campus_market_firebase_config";

export function getStoredFirebaseConfig() {
  const custom = localStorage.getItem(STORAGE_KEY);
  if (custom) {
    try { return JSON.parse(custom); } catch(e) {}
  }
  // Firebase project: campus-market-63576
  return {
    apiKey: "AIzaSyDxM9JOuj0JrVFw1N25tH0s1Nib7IhWSKU",
    authDomain: "campus-market-63576.firebaseapp.com",
    projectId: "campus-market-63576",
    storageBucket: "campus-market-63576.firebasestorage.app",
    messagingSenderId: "268899541402",
    appId: "1:268899541402:web:0fa233247683b788041a23",
    measurementId: "G-2H119WETMY"
  };
}

export function saveFirebaseConfig(cfg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  window.location.reload();
}

// Check if valid non-placeholder config is present
export function isFirebaseConfigured() {
  const cfg = getStoredFirebaseConfig();
  return cfg && cfg.apiKey && !cfg.apiKey.includes("YOUR_FIREBASE");
}

let app = null;
let auth = null;
let db = null;
let isDemoMode = !isFirebaseConfigured();

if (isFirebaseConfigured()) {
  try {
    const firebaseConfig = getStoredFirebaseConfig();
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
    console.log("🔥 Firebase initialized successfully for Campus Market.");
  } catch (err) {
    console.warn("Firebase initialization failed:", err);
    isDemoMode = true;
  }
} else {
  console.info("⚡ Campus Market running in Sandbox/Demo mode. Configure Firebase in the top banner for cloud database.");
}

export { app, auth, db, isDemoMode };
