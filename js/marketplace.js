/**
 * Campus Market - Marketplace Listings & Search Engine
 */

import { db, isDemoMode } from "./firebase-config.js";
import { currentUser, userProfile } from "./auth.js";
import { 
  collection, 
  addDoc, 
  updateDoc, 
  doc, 
  onSnapshot, 
  query, 
  orderBy 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Local state for listings
export let allListings = [];
let activeCategory = "All";
let activeSearchQuery = "";
let activeStatusFilter = "available";
let activeItemForDetail = null;
let unsubscribeSnapshot = null;

// Category Placeholder Images / Icons map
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

// Demo Storage Key
const DEMO_ITEMS_KEY = "campus_market_demo_items";

/**
 * Initialize Real-Time Listener for Marketplace Listings
 */
export function initMarketplaceListener(renderCallback) {
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
  }

  if (isDemoMode) {
    loadDemoListings(renderCallback);
    return;
  }

  try {
    const itemsRef = collection(db, "items");
    const q = query(itemsRef, orderBy("createdAt", "desc"));

    unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
      allListings = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      renderCallback(getFilteredListings());
    }, (error) => {
      console.warn("Firestore snapshot listener notice:", error);
      loadDemoListings(renderCallback);
    });
  } catch (err) {
    console.error("Marketplace listener error:", err);
    loadDemoListings(renderCallback);
  }
}

/**
 * Filter items by category, status, and search query
 */
export function getFilteredListings() {
  return allListings.filter(item => {
    // 1. Category Filter
    if (activeCategory !== "All" && item.category !== activeCategory) {
      return false;
    }

    // 2. Status Filter
    if (activeStatusFilter === "available" && item.status === "sold") {
      return false;
    }
    if (activeStatusFilter === "mine" && item.sellerId !== currentUser?.uid) {
      return false;
    }

    // 3. Search Query (Title or Description match)
    if (activeSearchQuery.trim() !== "") {
      const q = activeSearchQuery.toLowerCase();
      const titleMatch = item.title ? item.title.toLowerCase().includes(q) : false;
      const descMatch = item.description ? item.description.toLowerCase().includes(q) : false;
      return titleMatch || descMatch;
    }

    return true;
  });
}

/**
 * Create a new Listing in Firestore
 */
export async function createListing(itemData) {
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
    return fullItem;
  }

  const docRef = await addDoc(collection(db, "items"), newListing);
  return { id: docRef.id, ...newListing };
}

/**
 * Update Status of Listing (Sold / Available)
 */
export async function toggleListingStatus(itemId, newStatus) {
  if (isDemoMode) {
    const demoItems = getSavedDemoItems();
    const item = demoItems.find(i => i.id === itemId);
    if (item) {
      item.status = newStatus;
      saveDemoItems(demoItems);
      allListings = demoItems;
    }
    return;
  }

  const itemRef = doc(db, "items", itemId);
  await updateDoc(itemRef, { status: newStatus });
}

/**
 * Render Market Cards inside container
 */
export function renderListingsGrid(gridElement, countElement, items, onCardClick) {
  if (!gridElement) return;

  if (countElement) {
    countElement.textContent = `Showing ${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  }

  if (items.length === 0) {
    gridElement.innerHTML = `
      <div class="empty-state">
        <div style="font-size:3rem; margin-bottom:0.5rem;">🔍</div>
        <h3>No listings found</h3>
        <p>Try adjusting your search criteria or category filter, or post the first item!</p>
      </div>
    `;
    return;
  }

  gridElement.innerHTML = items.map(item => {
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

  // Add click listeners to card items
  gridElement.querySelectorAll('.listing-card').forEach(card => {
    card.addEventListener('click', () => {
      const itemId = card.getAttribute('data-item-id');
      const targetItem = allListings.find(i => i.id === itemId);
      if (targetItem && onCardClick) {
        onCardClick(targetItem);
      }
    });
  });
}

/**
 * Filter State Controls
 */
export function setActiveCategory(cat) {
  activeCategory = cat;
}

export function setActiveSearch(queryStr) {
  activeSearchQuery = queryStr;
}

export function setActiveStatusFilter(statusStr) {
  activeStatusFilter = statusStr;
}

// Utility: Escape HTML
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Utility: Format Relative Time
function formatRelativeTime(dateStr) {
  if (!dateStr) return 'Recently';
  const date = new Date(dateStr);
  const now = new Date();
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

// Helper for Demo Mode data seeding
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
      description: "Used for 1 semester in Calculus. Comes with charging cable and original sliding plastic cover. Screen has zero scratches.",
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
      description: "Official textbook for CHEM 201/202. Minimal highlighting in chapters 1-3. Solutions manual included for free!",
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
      title: "CS101 Intro to Data Structures Full Handwritten Notes",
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
      title: "Physics II (Electricity & Magnetism) Past 5 Year PYQs + Answer Key",
      category: "Previous Year Question Paper (PYQ)",
      description: "Bound booklet containing solved previous year question papers from 2019-2023. Essential for exam prep.",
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

function loadDemoListings(renderCallback) {
  allListings = getSavedDemoItems();
  renderCallback(getFilteredListings());
}
