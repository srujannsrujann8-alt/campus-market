/**
 * Campus Market - Authentication & User Profile Management
 */

import { auth, db, isDemoMode } from "./firebase-config.js";
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Current active user state
export let currentUser = null;
export let userProfile = null;
let authListeners = [];

// Demo Local Storage Key for Auth
const DEMO_USER_KEY = "campus_market_demo_user";

/**
 * Register a listener when auth state updates
 */
export function onAuthUpdate(callback) {
  authListeners.push(callback);
}

function notifyAuthListeners(user, profile) {
  authListeners.forEach(cb => cb(user, profile));
}

/**
 * Sign Up new user with email + password and store profile in Firestore
 */
export async function registerUser(email, password, name, college) {
  if (isDemoMode) {
    const mockUid = "demo_user_" + Math.random().toString(36).substr(2, 9);
    const mockUser = { uid: mockUid, email };
    const mockProf = { name, college, email, createdAt: new Date().toISOString() };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ user: mockUser, profile: mockProf }));
    currentUser = mockUser;
    userProfile = mockProf;
    notifyAuthListeners(currentUser, userProfile);
    return { user: mockUser, profile: mockProf };
  }

  // Real Firebase Auth
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;

  // Create profile document in Firestore: users/{uid}
  const profileData = {
    name: name,
    college: college,
    email: email,
    createdAt: new Date().toISOString()
  };

  await setDoc(doc(db, "users", user.uid), profileData);
  
  currentUser = user;
  userProfile = profileData;
  notifyAuthListeners(currentUser, userProfile);
  return { user, profile: profileData };
}

/**
 * Log In existing user
 */
export async function loginUser(email, password) {
  if (isDemoMode) {
    // In demo mode, fetch saved demo profile or create standard demo user
    const existing = localStorage.getItem(DEMO_USER_KEY);
    let mockUser, mockProf;
    if (existing) {
      const parsed = JSON.parse(existing);
      mockUser = parsed.user;
      mockProf = parsed.profile;
    } else {
      mockUser = { uid: "demo_user_123", email };
      mockProf = { name: email.split("@")[0] || "Student", college: "State University", email, createdAt: new Date().toISOString() };
    }
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ user: mockUser, profile: mockProf }));
    currentUser = mockUser;
    userProfile = mockProf;
    notifyAuthListeners(currentUser, userProfile);
    return { user: mockUser, profile: mockProf };
  }

  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;

  // Fetch Firestore profile
  const userDocRef = doc(db, "users", user.uid);
  const docSnap = await getDoc(userDocRef);
  
  let profile = docSnap.exists() ? docSnap.data() : { name: user.email.split("@")[0], college: "Campus", email: user.email };
  
  currentUser = user;
  userProfile = profile;
  notifyAuthListeners(currentUser, userProfile);
  return { user, profile };
}

/**
 * Send password reset email
 */
export async function resetPassword(email) {
  if (isDemoMode) {
    return true;
  }
  await sendPasswordResetEmail(auth, email);
  return true;
}

/**
 * Log Out user
 */
export async function logoutUser() {
  if (isDemoMode) {
    localStorage.removeItem(DEMO_USER_KEY);
    currentUser = null;
    userProfile = null;
    notifyAuthListeners(null, null);
    return;
  }

  await signOut(auth);
  currentUser = null;
  userProfile = null;
  notifyAuthListeners(null, null);
}

/**
 * Initialize Firebase Auth listener
 */
export function initAuthListener() {
  if (isDemoMode) {
    const existing = localStorage.getItem(DEMO_USER_KEY);
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        currentUser = parsed.user;
        userProfile = parsed.profile;
        notifyAuthListeners(currentUser, userProfile);
      } catch (e) {
        notifyAuthListeners(null, null);
      }
    } else {
      notifyAuthListeners(null, null);
    }
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      try {
        const docSnap = await getDoc(doc(db, "users", user.uid));
        userProfile = docSnap.exists() ? docSnap.data() : { name: user.email.split("@")[0], college: "Campus", email: user.email };
      } catch (e) {
        userProfile = { name: user.email.split("@")[0], college: "Campus", email: user.email };
      }
      notifyAuthListeners(currentUser, userProfile);
    } else {
      currentUser = null;
      userProfile = null;
      notifyAuthListeners(null, null);
    }
  });
}
