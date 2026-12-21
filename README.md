# 🏠 HomeCare AI — Smart Home Maintenance & Utility Tracker

<p align="center">
  <img src="https://img.shields.io/badge/HomeCare_AI-Smart_Home_Management-2563EB?style=for-the-badge" alt="HomeCare AI"/>
  <img src="https://img.shields.io/badge/Node.js-24.21%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=for-the-badge" alt="Gemini AI"/>
  <img src="https://img.shields.io/badge/Database-SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite"/>
</p>

<p align="center">
  <b>🤖 An AI-powered platform for smarter household management.</b>
</p>

<p align="center">
  Manage utility bills, track maintenance, analyze expenses, and get intelligent AI assistance in one place.
</p>

<p align="center">
  <a href="#-features">✨ Features</a> •
  <a href="#-tech-stack">🛠️ Tech Stack</a> •
  <a href="#-installation">🚀 Installation</a> •
  <a href="#-security">🔒 Security</a>
</p>

---

## ✨ Features

- 📊 **Dashboard** — Monitor household expenses and activities.
- 💡 **Utility Bills** — Manage bills, payments, and due dates.
- 🔧 **Maintenance** — Organize tasks and maintenance schedules.
- 🤖 **AI Bill Analysis** — Extract bill information using Gemini AI.
- 💬 **AI Assistant** — Get intelligent household management assistance.
- 🔐 **Authentication** — Secure login and user-specific records.

---

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| 🎨 Frontend | HTML5 · CSS3 · JavaScript |
| ⚙️ Backend | Node.js · Express.js |
| 🗄️ Database | SQLite |
| 🤖 AI | Google Gemini API |
| 🔐 Authentication | JWT · bcryptjs |
| 📄 File Upload | Multer |
| 🛡️ Security | Helmet · CORS |

---

# 🚀 Installation

## 📋 Prerequisites

| Requirement | Version |
|---|---|
| Node.js | 24.21.0+ |
| npm | Included with Node.js |
| Gemini API Key | Required for AI features |

- [Download Node.js](https://nodejs.org/)
- [Get Gemini API Key](https://aistudio.google.com/apikey)

## 01 · 📥 Clone Repository

```bash
git clone https://github.com/The-Quiet-1/Home-maintenance-tracker.git
cd Home-maintenance-tracker
```

## 02 · 📦 Install Dependencies

```bash
cd backend
npm install
```

## 03 · 🔐 Configure Environment

Create `.env` from `.env.example`.

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

Configure:

```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash
JWT_SECRET=your_secure_random_secret
JWT_EXPIRES_IN=7d
```

## 04 · ▶️ Start Application

```bash
npm start
```

Development mode:

```bash
npm run dev
```

## 05 · 🌐 Open in Browser

<p align="center">
  🎉 <b>HomeCare AI is ready!</b><br/>
  <a href="http://localhost:5000">http://localhost:5000</a>
</p>

Register an account or log in.

---

## 🏗️ Architecture

```text
        👤 User
           │
           ▼
    🎨 Frontend
           │
           ▼
    ⚙️ Express API
           │
     ┌─────┴─────┐
     ▼           ▼
  🗄️ SQLite   🤖 Gemini AI
     │           │
     └─────┬─────┘
           ▼
      📊 Response
```

---

## 🔒 Security

- JWT-based authentication.
- Password hashing with bcryptjs.
- User-specific data protection.
- Helmet security headers and CORS.
- Secure environment variable management.
- Uploaded documents stored in SQLite.
- AI-powered document analysis.

**Never commit `.env`, API keys, database files, or private documents.**

---

## 📁 Project Structure

```text
HomeCareAI/
├── backend/
│   ├── database/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
├── .gitignore
└── README.md
```

---

## 🔮 Future Improvements

- ☁️ Cloud deployment and backup.
- 📱 Enhanced mobile experience.
- 🔔 Automated bill reminders.
- 📊 Advanced expense analytics.
- 🤖 Smarter AI recommendations.

---

<p align="center">
  ⭐ <b>Like this project? Give it a star!</b>
</p>

<p align="center">
  <a href="https://github.com/The-Quiet-1">
    <img src="https://img.shields.io/badge/GitHub-The--Quiet--1-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Profile"/>
  </a>
</p>

<p align="center">
  <b>🏠 Manage your home smarter with HomeCare AI.</b>
</p>