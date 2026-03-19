# 💫 Limerence v3 — Setup Guide

## What's New in v3
- ✅ **Real auth** — username/password properly validated; wrong credentials blocked
- ✅ **Invite link system** — generate unique links, share anywhere
- ✅ **EmailJS notifications** — crush details emailed to you when someone creates an invite
- ✅ **Quest Mode / Direct Mode** — crush picks their experience on arrival
- ✅ **Image upload + persistence** — messages saved across sessions

---

## ⚡ Quick Start (no setup needed)

Open `index.html` in a browser. Everything works except email notifications (see below).

---

## 📧 EmailJS Setup (for email notifications)

When a user creates an invite for their crush, you want the crush's details emailed to your account so you can manually send the invite link via @limerence_reveals on Instagram.

### Step-by-step:

**1. Create a free EmailJS account**
Go to → https://emailjs.com and sign up (free tier: 200 emails/month)

**2. Add a Gmail service**
- Dashboard → Email Services → Add New Service → Gmail
- Connect your Gmail account
- Note your **Service ID** (e.g. `service_abc123`)

**3. Create an email template**
- Dashboard → Email Templates → Create New Template
- Set **To Email**: `{{to_email}}`
- Set **Subject**: `💌 New Limerence Invite — {{crush_name}}`
- Set **Body**:
```
New invite created on Limerence!

From: {{from_user}}
Crush's name: {{crush_name}}
Crush's Instagram: {{crush_instagram}}
Secret note: {{secret_note}}
Mode selected: {{mode}}
Invite link: {{invite_link}}
Sent at: {{sent_at}}

---
Send the invite link to the crush's Instagram DM using @limerence_reveals.
```
- Note your **Template ID** (e.g. `template_xyz789`)

**4. Get your Public Key**
- Dashboard → Account → API Keys
- Copy your **Public Key**

**5. Fill in `main.js`**

Open `main.js` and replace the top section:

```javascript
const EMAILJS_CONFIG = {
  publicKey:  'YOUR_EMAILJS_PUBLIC_KEY',   // ← paste here
  serviceId:  'YOUR_SERVICE_ID',            // ← paste here
  templateId: 'YOUR_TEMPLATE_ID',           // ← paste here
  adminEmail: 'your.email@gmail.com',       // ← your email
};
```

That's it. Now every time someone generates an invite, you'll get an email with the crush's name, Instagram handle, the invite link, and the mode they selected. You then manually DM the crush via @limerence_reveals.

---

## 🔗 How the Invite System Works

1. **Sender** goes to 💌 Invite Crush panel
2. Fills in crush's name, optional Instagram handle, optional secret note
3. Picks a mode: Quest / Direct / Let Them Choose
4. Clicks **Generate My Secret Link** — gets a unique URL like:
   `file:///path/to/index.html?invite=xk92mpabc`
   (or `https://yourdomain.com?invite=xk92mpabc` if hosted)
5. EmailJS sends the details to your email
6. You DM the crush via @limerence_reveals: *"Someone left a secret message for you 💌 [link]"*
7. Crush clicks the link → sees the beautiful invite landing page
8. Picks Quest or Direct mode → creates account → matched with sender

---

## 🔐 Auth System

Passwords are hashed (simple hash — good for local use). Stored in `localStorage` per device.

**Login will fail if:**
- Username doesn't exist → *"No account found with that username."*
- Password is wrong → *"Incorrect password. Try again."*
- Username has invalid characters → blocked at registration

**Password rules:**
- Minimum 6 characters
- Username: 2–20 characters, letters/numbers/underscore only

---

## 🌐 Hosting (to get shareable links)

Currently runs as a local HTML file. For real shareable links:

1. Upload all 5 files to any static host:
   - **Netlify** (free): drag-and-drop your folder at netlify.com/drop
   - **GitHub Pages** (free): push to a repo, enable Pages
   - **Vercel** (free): `npx vercel` in the folder

2. Your invite links become: `https://yoursite.netlify.app?invite=CODE`
3. These work in Instagram DMs, WhatsApp, anywhere

---

## 📁 Files

| File | Purpose |
|------|---------|
| `index.html` | Full app HTML |
| `style.css` | All styling |
| `animation.css` | All animations |
| `main.js` | App logic, auth, invite system, EmailJS |
| `README.md` | This file |
