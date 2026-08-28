# Campus Market 🎓

A responsive student marketplace website built with HTML, CSS, JavaScript, Firebase Authentication, and Cloud Firestore real-time storage & direct messaging (DMs).

---

## 📁 Created Files & File Locations

All project files have been created directly in your project root folder:

```text
c:\Users\sruja\OneDrive\Desktop\New folder\
├── index.html            # Main HTML page (Auth Gate, Marketplace, DM Inbox, Modals)
├── styles.css            # Custom Design System (Student Notebook/Index card theme, Responsive)
├── firestore.rules       # Firebase Firestore Security Rules for Data Privacy
├── README.md             # Project Documentation & Usage Guide
└── js/
    ├── firebase-config.js # Firebase initialization (Modular SDK v10) & Setup Config
    ├── auth.js           # Authentication (Sign Up, Log In, Password Reset, Profile Doc)
    ├── marketplace.js    # Real-time Marketplace grid, search, categories, seller status
    ├── chat.js           # Real-time 1-on-1 DM inbox, chatId algorithm, messages stream
    └── app.js            # App Controller, Router views, Notification toasts
```

---

## 🚀 How to Run the Website

### Option 1: Double-click to Open directly in Browser (Fastest)
Simply double-click `index.html` or drag `index.html` into Google Chrome, Microsoft Edge, or Firefox. The site includes modern ES modules and gstatic Firebase CDN imports.

### Option 2: Live Local Server (Recommended for local dev)
If you use VS Code, Python, Node, or npx:
- **VS Code**: Install the "Live Server" extension, right-click `index.html`, and click **Open with Live Server**.
- **Python**: Run `python -m http.server 8000` in PowerShell in this directory, then open `http://localhost:8000`.
- **Node/npx**: Run `npx serve .` in PowerShell.

---

## 💡 What You Need to Do Next

1. **Test in Demo/Sandbox Mode**:
   - Out of the box, the app runs with an instant **Sandbox/Demo Mode** with sample listings and mock messaging so you can test all features immediately without configuring Firebase first!

2. **Connect to Your Own Live Firebase Console (Optional / Production)**:
   - Go to [Firebase Console](https://console.firebase.google.com/).
   - Click **Add Project** and name it (e.g. `campus-market`).
   - Enable **Authentication** -> **Email/Password**.
   - Enable **Cloud Firestore Database** (start in production mode).
   - Go to **Project Settings** -> **General** -> **Your apps** -> Click **Web (`</>`)**.
   - Copy your Firebase config object and paste it into `js/firebase-config.js` or click the **Configure Firebase** button on the website's login page!

3. **Deploy Security Rules**:
   - In your Firebase Console, navigate to **Firestore Database** -> **Rules**.
   - Copy the contents of `firestore.rules` created in this folder and paste them into the Firebase Rules editor.
   - Click **Publish**.

---

## 🎨 Design System & Features Included

- **Student Notebook & Index Card Theme**: Warm paper background (`#FAF7F2`), deep ink-navy text (`#162130`), highlighter-yellow accent (`#FFDE59`), stamped price tags, and category chips.
- **Authentication Gate**: Login/Sign-Up forms with College name, email, password, and profile creation in `users/{uid}`. Password reset flow included.
- **Real-time Marketplace**: Instant updates via Firestore `onSnapshot` listeners for listings. Categories include *Notes*, *Calculator*, *Textbook*, *PYQ*, and *Other*.
- **Search & Filter**: Live free-text search across titles/descriptions, category filtering, and status filtering (*Available* vs *Sold*).
- **Direct Messaging (DMs)**: "Message Seller" button creates a single unique 1-to-1 conversation thread per pair of users (`chatId = sorted(uid1, uid2).join('_')`).
- **2-Pane Inbox**: Conversation list with last message previews, item titles, and active chat window. Automatically collapses into a single pane with a **← Back to Inbox** button on mobile devices.
- **Log Out Control**: Accessible from every page in the navigation bar once logged in.
