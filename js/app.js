/**
 * Campus Market - Complete Web Application Engine
 * Bundled for seamless local file:// and http:// execution without CORS module blocking.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  addDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

/* ==========================================================================
   1. FIREBASE INITIALIZATION & STATE
   ========================================================================== */
const STORAGE_CONFIG_KEY = "campus_market_firebase_config";
const DEMO_USER_KEY = "campus_market_demo_user";
const DEMO_ITEMS_KEY = "campus_market_demo_items";
const DEMO_CHATS_KEY = "campus_market_demo_chats";
const DEMO_MSGS_PREFIX = "campus_market_demo_msgs_";

function getStoredFirebaseConfig() {
  const custom = localStorage.getItem(STORAGE_CONFIG_KEY);
  if (custom) {
    try { return JSON.parse(custom); } catch(e) {}
  }
  return {
    apiKey: "YOUR_FIREBASE_API_KEY",
    authDomain: "campus-market-app.firebaseapp.com",
    projectId: "campus-market-app",
    storageBucket: "campus-market-app.appspot.com",
    messagingSenderId: "123456789012",
    appId: "1:123456789012:web:abcdef123456"
  };
}

function isFirebaseConfigured() {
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
    console.log("🔥 Firebase Cloud Connected.");
  } catch (err) {
    console.warn("Firebase initialization warning:", err);
    isDemoMode = true;
  }
} else {
  console.info("⚡ Campus Market running in Sandbox/Demo mode.");
}

// Global Application State
let currentUser = null;
let userProfile = null;
let currentView = "auth";
let allListings = [];
let activeCategory = "All";
let activeSearchQuery = "";
let activeStatusFilter = "available";
let selectedDetailItem = null;
let currentActiveChatId = null;
let userConversations = [];

let unsubscribeMarketplace = null;
let unsubscribeChats = null;
let unsubscribeMessages = null;

// Category Resources
const CATEGORY_PLACEHOLDERS = {
  "Notes": "https://images.unsplash.com/photo-1517842645767-c639042777db?w=600&auto=format&fit=crop&q=80",
  "Calculator": "https://images.unsplash.com/photo-1611125832047-1d7ad1e8e48b?w=600&auto=format&fit=crop&q=80",
  "Textbook": "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80",
  "Previous Year Question Paper (PYQ)": "https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=600&auto=format&fit=crop&q=80",
  "Other": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&auto=format&fit=crop&q=80"
};

const CATEGORY_EMOJIS = {
  "Notes": "📝",
  "Calculator": "🧮",
  "Textbook": "📚",
  "Previous Year Question Paper (PYQ)": "📄",
  "Other": "📦"
};

/* ==========================================================================
   2. AUTHENTICATION MODULE
   ========================================================================== */
async function registerUser(email, password, name, college) {
  if (isDemoMode) {
    const mockUid = "demo_user_" + Math.random().toString(36).substring(2, 9);
    const mockUser = { uid: mockUid, email };
    const mockProf = { name, college, email, createdAt: new Date().toISOString() };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ user: mockUser, profile: mockProf }));
    currentUser = mockUser;
    userProfile = mockProf;
    onAuthStateChangedHandler(currentUser, userProfile);
    return { user: mockUser, profile: mockProf };
  }

  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;
  const profileData = { name, college, email, createdAt: new Date().toISOString() };

  await setDoc(doc(db, "users", user.uid), profileData);
  currentUser = user;
  userProfile = profileData;
  onAuthStateChangedHandler(currentUser, userProfile);
  return { user, profile: profileData };
}

async function loginUser(email, password) {
  if (isDemoMode) {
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
    onAuthStateChangedHandler(currentUser, userProfile);
    return { user: mockUser, profile: mockProf };
  }

  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;
  const docSnap = await getDoc(doc(db, "users", user.uid));
  const profile = docSnap.exists() ? docSnap.data() : { name: user.email.split("@")[0], college: "Campus", email: user.email };

  currentUser = user;
  userProfile = profile;
  onAuthStateChangedHandler(currentUser, userProfile);
  return { user, profile };
}

async function resetPassword(email) {
  if (isDemoMode) return true;
  await sendPasswordResetEmail(auth, email);
  return true;
}

async function logoutUser() {
  if (isDemoMode) {
    localStorage.removeItem(DEMO_USER_KEY);
    currentUser = null;
    userProfile = null;
    onAuthStateChangedHandler(null, null);
    return;
  }

  await signOut(auth);
  currentUser = null;
  userProfile = null;
  onAuthStateChangedHandler(null, null);
}

function initAuth() {
  if (isDemoMode) {
    const existing = localStorage.getItem(DEMO_USER_KEY);
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        currentUser = parsed.user;
        userProfile = parsed.profile;
        onAuthStateChangedHandler(currentUser, userProfile);
      } catch (e) {
        onAuthStateChangedHandler(null, null);
      }
    } else {
      onAuthStateChangedHandler(null, null);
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
      onAuthStateChangedHandler(currentUser, userProfile);
    } else {
      currentUser = null;
      userProfile = null;
      onAuthStateChangedHandler(null, null);
    }
  });
}

function onAuthStateChangedHandler(user, profile) {
  if (user) {
    updateUserNavChip(profile || user);
    showNav(true);
    if (currentView === "auth") {
      navigateTo("marketplace");
    }
    initMarketplaceListener();
    subscribeToUserChats();
  } else {
    showNav(false);
    navigateTo("auth");
  }
}

/* ==========================================================================
   3. MARKETPLACE MODULE
   ========================================================================== */
function initMarketplaceListener() {
  if (unsubscribeMarketplace) unsubscribeMarketplace();

  if (isDemoMode) {
    loadDemoListings();
    return;
  }

  try {
    const itemsRef = collection(db, "items");
    const q = query(itemsRef, orderBy("createdAt", "desc"));

    unsubscribeMarketplace = onSnapshot(q, (snapshot) => {
      allListings = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      renderListings();
    }, (err) => {
      console.warn("Firestore marketplace listener fallback:", err);
      loadDemoListings();
    });
  } catch (err) {
    loadDemoListings();
  }
}

function getFilteredListings() {
  return allListings.filter(item => {
    if (activeCategory !== "All" && item.category !== activeCategory) return false;
    if (activeStatusFilter === "available" && item.status === "sold") return false;
    if (activeStatusFilter === "mine" && item.sellerId !== currentUser?.uid) return false;

    if (activeSearchQuery.trim() !== "") {
      const q = activeSearchQuery.toLowerCase();
      const titleMatch = item.title ? item.title.toLowerCase().includes(q) : false;
      const descMatch = item.description ? item.description.toLowerCase().includes(q) : false;
      return titleMatch || descMatch;
    }
    return true;
  });
}

async function createListing(itemData) {
  if (!currentUser) throw new Error("You must be logged in to post an item.");

  const newListing = {
    title: itemData.title.trim(),
    category: itemData.category,
    description: itemData.description.trim(),
    price: parseFloat(itemData.price) || 0,
    sellerId: currentUser.uid,
    sellerName: userProfile ? userProfile.name : (currentUser.email.split("@")[0]),
    sellerCollege: userProfile ? userProfile.college : "Campus Peer",
    status: "available",
    imageUrl: itemData.imageUrl ? itemData.imageUrl.trim() : (CATEGORY_PLACEHOLDERS[itemData.category] || CATEGORY_PLACEHOLDERS["Other"]),
    createdAt: new Date().toISOString()
  };

  if (isDemoMode) {
    const demoItems = getSavedDemoItems();
    const mockId = "item_" + Date.now();
    const fullItem = { id: mockId, ...newListing };
    demoItems.unshift(fullItem);
    saveDemoItems(demoItems);
    allListings = demoItems;
    renderListings();
    return fullItem;
  }

  const docRef = await addDoc(collection(db, "items"), newListing);
  return { id: docRef.id, ...newListing };
}

async function toggleListingStatus(itemId, newStatus) {
  if (isDemoMode) {
    const demoItems = getSavedDemoItems();
    const item = demoItems.find(i => i.id === itemId);
    if (item) {
      item.status = newStatus;
      saveDemoItems(demoItems);
      allListings = demoItems;
      renderListings();
    }
    return;
  }

  const itemRef = doc(db, "items", itemId);
  await updateDoc(itemRef, { status: newStatus });
}

function renderListings() {
  const gridEl = document.getElementById("listings-grid");
  const countEl = document.getElementById("results-count-text");
  if (!gridEl) return;

  const items = getFilteredListings();

  if (countEl) {
    countEl.textContent = `Showing ${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  }

  if (items.length === 0) {
    gridEl.innerHTML = `
      <div class="empty-state">
        <div style="font-size:3rem; margin-bottom:0.5rem;">🔍</div>
        <h3>No listings found</h3>
        <p>Try adjusting your search criteria or category filter, or post the first item!</p>
      </div>
    `;
    return;
  }

  gridEl.innerHTML = items.map(item => {
    const isSold = item.status === "sold";
    const formattedPrice = item.price === 0 ? "FREE" : `$${item.price.toFixed(2)}`;
    const categoryEmoji = CATEGORY_EMOJIS[item.category] || "📦";
    const postTime = formatRelativeTime(item.createdAt);

    return `
      <div class="listing-card ${isSold ? 'sold-card' : ''}" data-item-id="${item.id}">
        <div class="card-tag-row">
          <span class="category-badge">${categoryEmoji} ${escapeHtml(item.category)}</span>
          <span class="status-pill ${isSold ? 'sold' : 'available'}">${isSold ? 'SOLD' : 'AVAILABLE'}</span>
        </div>

        <div class="card-media">
          <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" class="card-img" onerror="this.src='https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80'">
          <div class="stamped-price">${formattedPrice}</div>
        </div>

        <div class="card-body">
          <h3 class="card-title">${escapeHtml(item.title)}</h3>
          <p class="card-desc">${escapeHtml(item.description)}</p>
          
          <div class="card-footer">
            <span class="seller-link">👤 ${escapeHtml(item.sellerName)}</span>
            <span class="card-time">${postTime}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  gridEl.querySelectorAll('.listing-card').forEach(card => {
    card.addEventListener('click', () => {
      const itemId = card.getAttribute('data-item-id');
      const targetItem = allListings.find(i => i.id === itemId);
      if (targetItem) openItemDetailModal(targetItem);
    });
  });
}

/* ==========================================================================
   4. CHAT / DM INBOX MODULE
   ========================================================================== */
function getChatId(uid1, uid2) {
  const sorted = [uid1, uid2].sort();
  return `${sorted[0]}_${sorted[1]}`;
}

async function getOrCreateConversation(sellerId, sellerName, itemTitle, itemId) {
  if (!currentUser) throw new Error("You must be logged in to send messages.");
  if (currentUser.uid === sellerId) throw new Error("You cannot message yourself.");

  const chatId = getChatId(currentUser.uid, sellerId);
  const myName = userProfile ? userProfile.name : (currentUser.email.split("@")[0]);

  const chatData = {
    chatId: chatId,
    participants: [currentUser.uid, sellerId],
    participantNames: {
      [currentUser.uid]: myName,
      [sellerId]: sellerName || "Seller"
    },
    lastMessage: `Inquired about: ${itemTitle}`,
    lastMessageTime: new Date().toISOString(),
    lastSenderId: currentUser.uid,
    lastReadBy: [currentUser.uid],
    lastItemTitle: itemTitle,
    lastItemId: itemId || ""
  };

  if (isDemoMode) {
    let chats = getDemoChats();
    let existing = chats.find(c => c.chatId === chatId);
    if (!existing) {
      chats.unshift(chatData);
      saveDemoChats(chats);
    }
    return chatData;
  }

  const chatDocRef = doc(db, "chats", chatId);
  const docSnap = await getDoc(chatDocRef);

  if (!docSnap.exists()) {
    await setDoc(chatDocRef, chatData);
  } else {
    await updateDoc(chatDocRef, {
      lastItemTitle: itemTitle,
      lastItemId: itemId || ""
    });
  }

  return { chatId, ...docSnap.exists() ? docSnap.data() : chatData };
}

function subscribeToUserChats() {
  if (unsubscribeChats) unsubscribeChats();
  if (!currentUser) return;

  if (isDemoMode) {
    loadDemoUserChats();
    return;
  }

  try {
    const chatsRef = collection(db, "chats");
    const q = query(
      chatsRef, 
      where("participants", "array-contains", currentUser.uid),
      orderBy("lastMessageTime", "desc")
    );

    unsubscribeChats = onSnapshot(q, (snapshot) => {
      userConversations = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      renderChatList();
    }, (err) => {
      loadDemoUserChats();
    });
  } catch (err) {
    loadDemoUserChats();
  }
}

function subscribeToMessages(chatId) {
  if (unsubscribeMessages) unsubscribeMessages();

  if (isDemoMode) {
    loadDemoMessages(chatId);
    return;
  }

  try {
    const messagesRef = collection(db, "chats", chatId, "messages");
    const q = query(messagesRef, orderBy("timestamp", "asc"));

    unsubscribeMessages = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      renderMessagesThread(msgs);
    });
  } catch (err) {
    loadDemoMessages(chatId);
  }
}

async function sendMessage(chatId, text) {
  if (!currentUser) throw new Error("Logged in user required");
  if (!text || !text.trim()) return;

  const msgText = text.trim();
  const timestamp = new Date().toISOString();
  const msgData = { senderId: currentUser.uid, text: msgText, timestamp };

  if (isDemoMode) {
    let msgs = getDemoMessages(chatId);
    msgs.push({ id: "msg_" + Date.now(), ...msgData });
    saveDemoMessages(chatId, msgs);

    let chats = getDemoChats();
    let chatObj = chats.find(c => c.chatId === chatId);
    if (chatObj) {
      chatObj.lastMessage = msgText;
      chatObj.lastMessageTime = timestamp;
      chatObj.lastSenderId = currentUser.uid;
      chatObj.lastReadBy = [currentUser.uid];
      saveDemoChats(chats);
    }
    renderMessagesThread(msgs);
    subscribeToUserChats();
    return;
  }

  await addDoc(collection(db, "chats", chatId, "messages"), msgData);
  await updateDoc(doc(db, "chats", chatId), {
    lastMessage: msgText,
    lastMessageTime: timestamp,
    lastSenderId: currentUser.uid,
    lastReadBy: [currentUser.uid]
  });
}

function renderChatList() {
  const containerEl = document.getElementById("chat-list");
  const badgeEl = document.getElementById("unread-badge");
  const countBadgeEl = document.getElementById("conversation-count-badge");
  if (!containerEl) return;

  let unreadTotal = 0;

  if (!userConversations || userConversations.length === 0) {
    containerEl.innerHTML = `
      <div style="padding:2rem 1rem; text-align:center; color:var(--text-muted);">
        <div style="font-size:2rem; margin-bottom:0.4rem;">💬</div>
        <p>No conversations yet.</p>
        <p style="font-size:0.75rem; margin-top:0.25rem;">Browse items and click "Message Seller" to start a chat!</p>
      </div>
    `;
    if (countBadgeEl) countBadgeEl.textContent = "0 chats";
    if (badgeEl) badgeEl.classList.add('hidden');
    return;
  }

  if (countBadgeEl) {
    countBadgeEl.textContent = `${userConversations.length} ${userConversations.length === 1 ? 'chat' : 'chats'}`;
  }

  containerEl.innerHTML = userConversations.map(chat => {
    const myUid = currentUser ? currentUser.uid : "";
    const otherUid = chat.participants ? chat.participants.find(id => id !== myUid) : "other";
    const otherName = (chat.participantNames && chat.participantNames[otherUid]) || "Student Peer";
    const isActive = chat.chatId === currentActiveChatId;
    const isUnread = chat.lastSenderId !== myUid && (!chat.lastReadBy || !chat.lastReadBy.includes(myUid));
    if (isUnread) unreadTotal++;

    const avatarInitial = (otherName.charAt(0) || "S").toUpperCase();
    const timeFormatted = formatMessageTime(chat.lastMessageTime);

    return `
      <div class="chat-item ${isActive ? 'active' : ''} ${isUnread ? 'unread' : ''}" data-chat-id="${chat.chatId}">
        <div class="user-avatar">${avatarInitial}</div>
        <div class="chat-item-meta">
          <div class="chat-item-top">
            <span class="chat-item-name">${escapeHtml(otherName)}</span>
            <span class="chat-item-time">${timeFormatted}</span>
          </div>
          <div class="chat-item-subject">Re: ${escapeHtml(chat.lastItemTitle || 'Item')}</div>
          <div class="chat-item-preview">${escapeHtml(chat.lastMessage || '')}</div>
        </div>
      </div>
    `;
  }).join('');

  if (badgeEl) {
    if (unreadTotal > 0) {
      badgeEl.textContent = unreadTotal;
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }

  containerEl.querySelectorAll('.chat-item').forEach(itemEl => {
    itemEl.addEventListener('click', () => {
      const cId = itemEl.getAttribute('data-chat-id');
      const selected = userConversations.find(c => c.chatId === cId);
      if (selected) selectConversation(selected);
    });
  });
}

function selectConversation(conversation) {
  currentActiveChatId = conversation.chatId;

  document.getElementById("no-chat-selected").classList.add("hidden");
  document.getElementById("active-chat-window").classList.remove("hidden");

  const sidebar = document.getElementById("inbox-sidebar");
  const chatMain = document.getElementById("chat-main");
  if (window.innerWidth <= 768) {
    sidebar.classList.add("mobile-hidden");
    chatMain.classList.remove("mobile-hidden");
  }

  const myUid = currentUser ? currentUser.uid : "";
  const otherUid = conversation.participants ? conversation.participants.find(id => id !== myUid) : "other";
  const otherName = (conversation.participantNames && conversation.participantNames[otherUid]) || "Seller";

  document.getElementById("chat-other-avatar").textContent = (otherName.charAt(0) || "S").toUpperCase();
  document.getElementById("chat-other-name").textContent = otherName;
  document.getElementById("chat-item-context").textContent = `Re: ${conversation.lastItemTitle || 'Item'}`;

  subscribeToMessages(conversation.chatId);
  renderChatList();
}

function renderMessagesThread(messages) {
  const containerEl = document.getElementById("messages-thread");
  if (!containerEl) return;

  if (!messages || messages.length === 0) {
    containerEl.innerHTML = `
      <div style="text-align:center; color:var(--text-muted); margin:auto;">
        <p>This is the start of your direct conversation.</p>
        <p style="font-size:0.75rem;">Send a friendly greeting to start chatting!</p>
      </div>
    `;
    return;
  }

  const myUid = currentUser ? currentUser.uid : "";

  containerEl.innerHTML = messages.map(msg => {
    const isSentByMe = msg.senderId === myUid;
    const timeStr = formatShortTime(msg.timestamp);

    return `
      <div class="msg-bubble ${isSentByMe ? 'sent' : 'received'}">
        <div class="msg-text">${escapeHtml(msg.text)}</div>
        <span class="msg-timestamp">${timeStr}</span>
      </div>
    `;
  }).join('');

  containerEl.scrollTop = containerEl.scrollHeight;
}

/* ==========================================================================
   5. ROUTER, MODALS & EVENT LISTENERS
   ========================================================================== */
function navigateTo(viewName) {
  currentView = viewName;
  const authView = document.getElementById("auth-view");
  const marketView = document.getElementById("marketplace-view");
  const msgsView = document.getElementById("messages-view");
  const navMarketBtn = document.getElementById("nav-marketplace-btn");
  const navMsgsBtn = document.getElementById("nav-messages-btn");

  authView.classList.add("hidden");
  marketView.classList.add("hidden");
  msgsView.classList.add("hidden");

  navMarketBtn.classList.remove("active");
  navMsgsBtn.classList.remove("active");

  if (viewName === "auth") {
    authView.classList.remove("hidden");
  } else if (viewName === "marketplace") {
    marketView.classList.remove("hidden");
    navMarketBtn.classList.add("active");
  } else if (viewName === "messages") {
    msgsView.classList.remove("hidden");
    navMsgsBtn.classList.add("active");
  }
}

function showNav(visible) {
  const mainNav = document.getElementById("main-nav");
  if (visible) mainNav.classList.remove("hidden");
  else mainNav.classList.add("hidden");
}

function updateUserNavChip(profile) {
  const nameEl = document.getElementById("user-display-name");
  const collegeEl = document.getElementById("user-display-college");
  const avatarEl = document.getElementById("user-avatar-initials");

  const name = profile.name || profile.email || "Student";
  const college = profile.college || "Campus";

  nameEl.textContent = name;
  collegeEl.textContent = college;
  avatarEl.textContent = (name.charAt(0) || "U").toUpperCase();
}

function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.remove("hidden");
}

function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.add("hidden");
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "toast-error" : type === "success" ? "toast-success" : ""}`;
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function openItemDetailModal(item) {
  selectedDetailItem = item;
  document.getElementById("detail-category-badge").textContent = item.category;
  document.getElementById("detail-image").src = item.imageUrl;
  document.getElementById("detail-price-tag").textContent = item.price === 0 ? "FREE" : `$${item.price.toFixed(2)}`;
  document.getElementById("detail-title").textContent = item.title;
  document.getElementById("detail-seller-avatar").textContent = (item.sellerName ? item.sellerName.charAt(0) : "S").toUpperCase();
  document.getElementById("detail-seller-name").textContent = item.sellerName || "Campus Peer";
  document.getElementById("detail-status-badge").textContent = item.status === "sold" ? "Status: SOLD" : "Status: Available";
  document.getElementById("detail-description").textContent = item.description;
  document.getElementById("detail-post-date").textContent = `Posted on ${new Date(item.createdAt).toLocaleDateString()} by ${item.sellerName}`;

  const actionsContainer = document.getElementById("detail-actions-container");
  actionsContainer.innerHTML = "";

  const isMyListing = currentUser && currentUser.uid === item.sellerId;
  if (isMyListing) {
    const isSold = item.status === "sold";
    const toggleBtn = document.createElement("button");
    toggleBtn.className = isSold ? "btn btn-accent btn-block" : "btn btn-outline btn-block";
    toggleBtn.textContent = isSold ? "Mark as Available Again" : "Mark as Sold";
    toggleBtn.addEventListener("click", async () => {
      try {
        await toggleListingStatus(item.id, isSold ? "available" : "sold");
        showToast(isSold ? "Listing available again!" : "Listing marked as sold!", "success");
        closeModal("item-detail-modal");
      } catch (err) {
        showToast("Could not update status.", "error");
      }
    });
    actionsContainer.appendChild(toggleBtn);
  } else {
    const msgBtn = document.createElement("button");
    msgBtn.className = "btn btn-accent btn-block";
    msgBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
      Message Seller
    `;
    msgBtn.addEventListener("click", async () => {
      closeModal("item-detail-modal");
      try {
        const conversation = await getOrCreateConversation(item.sellerId, item.sellerName, item.title, item.id);
        navigateTo("messages");
        selectConversation(conversation);
      } catch (err) {
        showToast(err.message, "error");
      }
    });
    actionsContainer.appendChild(msgBtn);
  }

  openModal("item-detail-modal");
}

function setupEvents() {
  document.getElementById("brand-logo").addEventListener("click", () => {
    if (currentUser) navigateTo("marketplace");
  });

  document.getElementById("nav-marketplace-btn").addEventListener("click", () => navigateTo("marketplace"));
  document.getElementById("nav-messages-btn").addEventListener("click", () => navigateTo("messages"));
  document.getElementById("logout-btn").addEventListener("click", async () => {
    await logoutUser();
    showToast("Logged out successfully.", "success");
  });

  document.getElementById("open-sell-modal-btn").addEventListener("click", () => openModal("sell-item-modal"));

  // Auth Tabs & Forms
  const tabLogin = document.getElementById("tab-login-btn");
  const tabSignup = document.getElementById("tab-signup-btn");
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");

  tabLogin.addEventListener("click", () => {
    tabLogin.classList.add("active");
    tabSignup.classList.remove("active");
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
  });

  tabSignup.addEventListener("click", () => {
    tabSignup.classList.add("active");
    tabLogin.classList.remove("active");
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const btn = document.getElementById("login-submit-btn");

    try {
      btn.disabled = true;
      btn.textContent = "Authenticating...";
      await loginUser(email, password);
      showToast("Welcome back to Campus Market!", "success");
    } catch (err) {
      showToast(getAuthErrorMessage(err), "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Log In to Campus Market";
    }
  });

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const college = document.getElementById("signup-college").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;
    const confirmPassword = document.getElementById("signup-confirm-password") ? document.getElementById("signup-confirm-password").value : password;
    const btn = document.getElementById("signup-submit-btn");

    const specialCharRegex = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/;
    if (!specialCharRegex.test(password)) {
      showToast("Password must contain at least one special character (e.g. @, #, $, !).", "error");
      return;
    }

    if (password !== confirmPassword) {
      showToast("Passwords do not match. Please enter identical passwords.", "error");
      return;
    }

    try {
      btn.disabled = true;
      btn.textContent = "Creating Account...";
      await registerUser(email, password, name, college);
      showToast("Account created successfully!", "success");
    } catch (err) {
      showToast(getAuthErrorMessage(err), "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Create Student Account";
    }
  });

  document.getElementById("forgot-password-link").addEventListener("click", (e) => {
    e.preventDefault();
    openModal("reset-password-modal");
  });

  document.getElementById("reset-password-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("reset-email").value.trim();
    try {
      await resetPassword(email);
      showToast("Password reset link sent to your email!", "success");
      closeModal("reset-password-modal");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // Search & Filter Listeners
  const searchInput = document.getElementById("search-input");
  const clearSearchBtn = document.getElementById("clear-search-btn");

  searchInput.addEventListener("input", (e) => {
    activeSearchQuery = e.target.value;
    if (activeSearchQuery.trim()) clearSearchBtn.classList.remove("hidden");
    else clearSearchBtn.classList.add("hidden");
    renderListings();
  });

  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    activeSearchQuery = "";
    clearSearchBtn.classList.add("hidden");
    renderListings();
  });

  const chipsContainer = document.getElementById("category-chips");
  chipsContainer.addEventListener("click", (e) => {
    if (e.target.classList.contains("chip")) {
      chipsContainer.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      e.target.classList.add("active");
      activeCategory = e.target.getAttribute("data-category");
      renderListings();
    }
  });

  document.getElementById("status-filter-select").addEventListener("change", (e) => {
    activeStatusFilter = e.target.value;
    renderListings();
  });

  // Post Item Form
  document.getElementById("sell-item-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("item-title").value;
    const category = document.getElementById("item-category").value;
    const price = document.getElementById("item-price").value;
    const description = document.getElementById("item-description").value;
    const imageUrl = document.getElementById("item-image-url").value;
    const btn = document.getElementById("submit-item-btn");

    try {
      btn.disabled = true;
      btn.textContent = "Publishing...";
      await createListing({ title, category, price, description, imageUrl });
      showToast("Item listed on Campus Market!", "success");
      document.getElementById("sell-item-form").reset();
      closeModal("sell-item-modal");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Publish Listing";
    }
  });

  // Messaging Events
  document.getElementById("mobile-back-to-inbox-btn").addEventListener("click", () => {
    document.getElementById("inbox-sidebar").classList.remove("mobile-hidden");
    document.getElementById("chat-main").classList.add("mobile-hidden");
  });

  document.getElementById("send-message-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inputEl = document.getElementById("message-input");
    const msgText = inputEl.value;
    if (!currentActiveChatId || !msgText.trim()) return;

    try {
      inputEl.value = "";
      await sendMessage(currentActiveChatId, msgText);
    } catch (err) {
      showToast("Failed to send message", "error");
    }
  });

  // Close Modal Buttons
  document.querySelectorAll("[data-close-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
      closeModal(btn.getAttribute("data-close-modal"));
    });
  });

  // Firebase Config Setup
  document.getElementById("firebase-config-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const apiKey = document.getElementById("cfg-apiKey").value.trim();
    const authDomain = document.getElementById("cfg-authDomain").value.trim();
    const projectId = document.getElementById("cfg-projectId").value.trim();

    localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify({
      apiKey, authDomain, projectId,
      storageBucket: `${projectId}.appspot.com`,
      messagingSenderId: "123456789012",
      appId: `1:123456789012:web:custom`
    }));
    window.location.reload();
  });

  document.getElementById("open-config-modal-btn").addEventListener("click", () => openModal("firebase-config-modal"));
  document.getElementById("cfg-use-demo-btn").addEventListener("click", () => {
    localStorage.removeItem(STORAGE_CONFIG_KEY);
    window.location.reload();
  });

  setupBanner();
}

function setupBanner() {
  const bannerText = document.getElementById("firebase-status-text");
  if (!bannerText) return;
  if (isFirebaseConfigured()) {
    bannerText.textContent = "Connected to Live Cloud Firestore.";
  } else {
    bannerText.textContent = "Running in Sandbox/Demo mode. Click 'Configure Firebase' to enter your keys.";
  }
}

/* ==========================================================================
   6. UTILITIES & DEMO STORAGE SEEDING
   ========================================================================== */
function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return 'Recently';
  const date = new Date(dateStr);
  const diffSec = Math.floor((new Date() - date) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function formatMessageTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatShortTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getAuthErrorMessage(err) {
  if (!err || !err.code) return err.message || "Authentication failed.";
  switch (err.code) {
    case "auth/email-already-in-use": return "An account with this email already exists.";
    case "auth/invalid-email": return "Please enter a valid campus email address.";
    case "auth/weak-password": return "Password must be at least 6 characters long.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential": return "Invalid email or password.";
    default: return err.message;
  }
}

function getSavedDemoItems() {
  const saved = localStorage.getItem(DEMO_ITEMS_KEY);
  if (saved) {
    try { return JSON.parse(saved); } catch(e) {}
  }
  const sampleItems = [
    {
      id: "item_1",
      title: "TI-84 Plus CE Graphing Calculator (Mint Condition)",
      category: "Calculator",
      description: "Used for 1 semester in Calculus. Comes with charging cable and original sliding plastic cover.",
      price: 65,
      sellerId: "seller_john",
      sellerName: "John Doe",
      sellerCollege: "Engineering Dept",
      status: "available",
      imageUrl: CATEGORY_PLACEHOLDERS["Calculator"],
      createdAt: new Date(Date.now() - 3600000 * 4).toISOString()
    },
    {
      id: "item_2",
      title: "Organic Chemistry 8th Edition - Wade (Hardcover)",
      category: "Textbook",
      description: "Official textbook for CHEM 201/202. Minimal highlighting in chapters 1-3. Solutions manual included!",
      price: 45,
      sellerId: "seller_sarah",
      sellerName: "Sarah Jenkins",
      sellerCollege: "Pre-Med College",
      status: "available",
      imageUrl: CATEGORY_PLACEHOLDERS["Textbook"],
      createdAt: new Date(Date.now() - 3600000 * 18).toISOString()
    },
    {
      id: "item_3",
      title: "CS101 Intro to Data Structures Handwritten Notes",
      category: "Notes",
      description: "Complete lecture summaries, algorithm diagrams, Big-O cheat sheets, and midterm review guides.",
      price: 0,
      sellerId: "seller_alex",
      sellerName: "Alex Rivera",
      sellerCollege: "Computer Science",
      status: "available",
      imageUrl: CATEGORY_PLACEHOLDERS["Notes"],
      createdAt: new Date(Date.now() - 3600000 * 26).toISOString()
    },
    {
      id: "item_4",
      title: "Physics II Past 5 Year PYQs + Solved Answer Key",
      category: "Previous Year Question Paper (PYQ)",
      description: "Bound booklet containing solved previous year question papers from 2019-2023.",
      price: 10,
      sellerId: "seller_john",
      sellerName: "John Doe",
      sellerCollege: "Engineering Dept",
      status: "available",
      imageUrl: CATEGORY_PLACEHOLDERS["Previous Year Question Paper (PYQ)"],
      createdAt: new Date(Date.now() - 3600000 * 48).toISOString()
    }
  ];
  localStorage.setItem(DEMO_ITEMS_KEY, JSON.stringify(sampleItems));
  return sampleItems;
}

function saveDemoItems(items) {
  localStorage.setItem(DEMO_ITEMS_KEY, JSON.stringify(items));
}

function loadDemoListings() {
  allListings = getSavedDemoItems();
  renderListings();
}

function getDemoChats() {
  const saved = localStorage.getItem(DEMO_CHATS_KEY);
  if (saved) {
    try { return JSON.parse(saved); } catch(e) {}
  }
  const defaultChats = [
    {
      chatId: getChatId("demo_user_123", "seller_john"),
      participants: ["demo_user_123", "seller_john"],
      participantNames: { "demo_user_123": "Student User", "seller_john": "John Doe" },
      lastMessage: "Hi John, is the TI-84 calculator still available for pickup?",
      lastMessageTime: new Date(Date.now() - 1800000).toISOString(),
      lastSenderId: "demo_user_123",
      lastReadBy: ["demo_user_123"],
      lastItemTitle: "TI-84 Plus CE Graphing Calculator"
    }
  ];
  localStorage.setItem(DEMO_CHATS_KEY, JSON.stringify(defaultChats));
  return defaultChats;
}

function saveDemoChats(chats) {
  localStorage.setItem(DEMO_CHATS_KEY, JSON.stringify(chats));
}

function loadDemoUserChats() {
  userConversations = getDemoChats().filter(c => currentUser && c.participants.includes(currentUser.uid));
  renderChatList();
}

function getDemoMessages(chatId) {
  const saved = localStorage.getItem(DEMO_MSGS_PREFIX + chatId);
  if (saved) {
    try { return JSON.parse(saved); } catch(e) {}
  }
  const defaults = [
    {
      id: "msg_demo_1",
      senderId: "demo_user_123",
      text: "Hi John, is the TI-84 calculator still available for pickup?",
      timestamp: new Date(Date.now() - 1800000).toISOString()
    }
  ];
  localStorage.setItem(DEMO_MSGS_PREFIX + chatId, JSON.stringify(defaults));
  return defaults;
}

function saveDemoMessages(chatId, msgs) {
  localStorage.setItem(DEMO_MSGS_PREFIX + chatId, JSON.stringify(msgs));
}

function loadDemoMessages(chatId) {
  renderMessagesThread(getDemoMessages(chatId));
}

/* ==========================================================================
   7. INITIALIZATION ON DOM READY
   ========================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  setupEvents();
  initAuth();
});
