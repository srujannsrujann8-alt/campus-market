/**
 * Campus Market - Direct Messaging (DM) Inbox & Real-Time Chat System
 */

import { db, isDemoMode } from "./firebase-config.js";
import { currentUser, userProfile } from "./auth.js";
import { 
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

// Local Chat State
export let userConversations = [];
export let activeChat = null;
let activeMessages = [];
let chatsUnsubscribe = null;
let messagesUnsubscribe = null;

const DEMO_CHATS_KEY = "campus_market_demo_chats";
const DEMO_MSGS_PREFIX = "campus_market_demo_msgs_";

/**
 * Generate unique 1-to-1 chatId per pair of users
 * Requirement: chatId = two participants' uids, sorted and joined
 */
export function getChatId(uid1, uid2) {
  const sorted = [uid1, uid2].sort();
  return `${sorted[0]}_${sorted[1]}`;
}

/**
 * Open or create a conversation thread with a seller regarding an item
 */
export async function getOrCreateConversation(sellerId, sellerName, itemTitle, itemId) {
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
    activeChat = chatData;
    return chatData;
  }

  const chatDocRef = doc(db, "chats", chatId);
  const docSnap = await getDoc(chatDocRef);

  if (!docSnap.exists()) {
    await setDoc(chatDocRef, chatData);
  } else {
    // Update latest item title context if already exists
    await updateDoc(chatDocRef, {
      lastItemTitle: itemTitle,
      lastItemId: itemId || ""
    });
  }

  activeChat = { chatId, ...docSnap.exists() ? docSnap.data() : chatData };
  return activeChat;
}

/**
 * Subscribe to all conversations for current user
 */
export function subscribeToUserChats(onChatsUpdate) {
  if (chatsUnsubscribe) chatsUnsubscribe();

  if (!currentUser) {
    userConversations = [];
    onChatsUpdate([]);
    return;
  }

  if (isDemoMode) {
    loadDemoUserChats(onChatsUpdate);
    return;
  }

  try {
    const chatsRef = collection(db, "chats");
    const q = query(
      chatsRef, 
      where("participants", "array-contains", currentUser.uid),
      orderBy("lastMessageTime", "desc")
    );

    chatsUnsubscribe = onSnapshot(q, (snapshot) => {
      userConversations = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      onChatsUpdate(userConversations);
    }, (error) => {
      console.warn("Chats snapshot listener error:", error);
      loadDemoUserChats(onChatsUpdate);
    });
  } catch (err) {
    console.error("Failed to subscribe to chats:", err);
    loadDemoUserChats(onChatsUpdate);
  }
}

/**
 * Subscribe to messages in active chat room
 */
export function subscribeToMessages(chatId, onMessagesUpdate) {
  if (messagesUnsubscribe) messagesUnsubscribe();

  if (isDemoMode) {
    loadDemoMessages(chatId, onMessagesUpdate);
    return;
  }

  try {
    const messagesRef = collection(db, "chats", chatId, "messages");
    const q = query(messagesRef, orderBy("timestamp", "asc"));

    messagesUnsubscribe = onSnapshot(q, (snapshot) => {
      activeMessages = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      
      // Mark as read by current user
      markChatAsRead(chatId);

      onMessagesUpdate(activeMessages);
    });
  } catch (err) {
    console.error("Failed to subscribe to messages:", err);
    loadDemoMessages(chatId, onMessagesUpdate);
  }
}

/**
 * Send a message in a conversation thread
 */
export async function sendMessage(chatId, text) {
  if (!currentUser) throw new Error("Logged in user required");
  if (!text || text.trim() === "") return;

  const msgText = text.trim();
  const timestamp = new Date().toISOString();

  const msgData = {
    senderId: currentUser.uid,
    text: msgText,
    timestamp: timestamp
  };

  if (isDemoMode) {
    // Save to demo messages storage
    let msgs = getDemoMessages(chatId);
    msgs.push({ id: "msg_" + Date.now(), ...msgData });
    saveDemoMessages(chatId, msgs);

    // Update conversation item
    let chats = getDemoChats();
    let chatObj = chats.find(c => c.chatId === chatId);
    if (chatObj) {
      chatObj.lastMessage = msgText;
      chatObj.lastMessageTime = timestamp;
      chatObj.lastSenderId = currentUser.uid;
      chatObj.lastReadBy = [currentUser.uid];
      saveDemoChats(chats);
    }
    return;
  }

  // Real Firestore: 1. Add message subcollection document
  const messagesRef = collection(db, "chats", chatId, "messages");
  await addDoc(messagesRef, msgData);

  // 2. Update chat parent document metadata
  const chatRef = doc(db, "chats", chatId);
  await updateDoc(chatRef, {
    lastMessage: msgText,
    lastMessageTime: timestamp,
    lastSenderId: currentUser.uid,
    lastReadBy: [currentUser.uid]
  });
}

/**
 * Mark chat as read for current user
 */
async function markChatAsRead(chatId) {
  if (isDemoMode || !currentUser) return;
  try {
    const chatRef = doc(db, "chats", chatId);
    const docSnap = await getDoc(chatRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      const readArray = data.lastReadBy || [];
      if (!readArray.includes(currentUser.uid)) {
        await updateDoc(chatRef, {
          lastReadBy: [...readArray, currentUser.uid]
        });
      }
    }
  } catch (e) {}
}

/**
 * UI Renderer: Render Conversations Sidebar List
 */
export function renderChatList(containerEl, badgeEl, conversations, activeChatId, onSelectChat) {
  if (!containerEl) return;

  let unreadTotal = 0;

  if (!conversations || conversations.length === 0) {
    containerEl.innerHTML = `
      <div style="padding:2rem 1rem; text-align:center; color:var(--text-muted);">
        <div style="font-size:2rem; margin-bottom:0.4rem;">💬</div>
        <p>No conversations yet.</p>
        <p style="font-size:0.75rem; margin-top:0.25rem;">Browse items and click "Message Seller" to start a chat!</p>
      </div>
    `;
    if (badgeEl) {
      badgeEl.classList.add('hidden');
    }
    return;
  }

  containerEl.innerHTML = conversations.map(chat => {
    const myUid = currentUser ? currentUser.uid : "";
    const otherUid = chat.participants ? chat.participants.find(id => id !== myUid) : "other";
    const otherName = (chat.participantNames && chat.participantNames[otherUid]) || "Student Peer";
    const isActive = chat.chatId === activeChatId;
    
    // Check unread status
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

  // Attach click events
  containerEl.querySelectorAll('.chat-item').forEach(itemEl => {
    itemEl.addEventListener('click', () => {
      const cId = itemEl.getAttribute('data-chat-id');
      const selected = conversations.find(c => c.chatId === cId);
      if (selected && onSelectChat) {
        onSelectChat(selected);
      }
    });
  });
}

/**
 * UI Renderer: Render Active Chat Messages Thread
 */
export function renderMessagesThread(containerEl, messages) {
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

  // Scroll to bottom
  containerEl.scrollTop = containerEl.scrollHeight;
}

// Helpers
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  const date = new Date(dateStr);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Demo Storage Utilities
function getDemoChats() {
  const saved = localStorage.getItem(DEMO_CHATS_KEY);
  if (saved) {
    try { return JSON.parse(saved); } catch(e) {}
  }
  const defaultChats = [
    {
      chatId: getChatId("demo_user_123", "seller_john"),
      participants: ["demo_user_123", "seller_john"],
      participantNames: {
        "demo_user_123": "Student User",
        "seller_john": "John Doe"
      },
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

function loadDemoUserChats(onChatsUpdate) {
  const chats = getDemoChats().filter(c => currentUser && c.participants.includes(currentUser.uid));
  userConversations = chats;
  onChatsUpdate(chats);
}

function loadDemoMessages(chatId, onMessagesUpdate) {
  const msgs = getDemoMessages(chatId);
  activeMessages = msgs;
  onMessagesUpdate(msgs);
}
