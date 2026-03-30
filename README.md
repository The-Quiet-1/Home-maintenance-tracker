# 🏠 Home Maintenance & Utility Tracker

> Track your home utility bills, maintenance tasks, and analyze costs over time.

---

## ⚙️ What You Need Before Starting

| Tool | Version | Download |
|------|---------|----------|
| Node.js | v20+ | https://nodejs.org |
| MySQL | v8+ | https://dev.mysql.com/downloads |

---

## 🖥️ Run Locally

### Step 1 — Setup Database

```bash
sudo mysql
```

```sql
CREATE DATABASE home_tracker;
CREATE USER 'homeuser'@'localhost' IDENTIFIED BY 'StrongPassword123!';
GRANT ALL PRIVILEGES ON home_tracker.* TO 'homeuser'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

### Step 2 — Configure Environment

```bash
cd backend
cp .env.example .env
nano .env
```

Fill in these values:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=homeuser
DB_PASSWORD=StrongPassword123!
DB_NAME=home_tracker
JWT_SECRET=any_long_random_string_here
JWT_EXPIRES_IN=7d
```

> 💡 `JWT_SECRET` can be anything random — example: `myapp_secret_key_abc123xyz789`

---

### Step 3 — Install & Initialize

```bash
npm install
node database/init.js
```

✅ You should see:
```
Creating database "home_tracker" if it does not exist…
Creating tables…
All tables created successfully.
Demo user ready → email: demo@example.com  password: demo1234
Database initialisation complete.
```

---

### Step 4 — Start the Server

```bash
npm run dev
```

✅ You should see:
```
🚀  Server running on http://localhost:5000
✅  MySQL connected successfully
```

---

### Step 5 — Open the App

Open `frontend/index.html` in your browser and login with:

```
Email:    demo@example.com
Password: demo1234
```

---

## ☁️ Deploy on AWS EC2

### Step 1 — Launch EC2 Instance

1. Go to **AWS Console → EC2 → Launch Instance**
2. Select **Ubuntu 24.04 LTS**
3. Select **t2.micro** (free tier)
4. Create a new **Key Pair** and download the `.pem` file
5. In **Security Group**, open these ports:

   | Port | Purpose |
   |------|---------|
   | 22   | SSH     |
   | 80   | HTTP    |
   | 443  | HTTPS   |

6. Click **Launch** and note your **Public IP**

---

### Step 2 — Connect to Your Server

```bash
# Mac / Linux only — fix key permission first
chmod 400 your-key.pem

# Connect
ssh -i your-key.pem ubuntu@YOUR_EC2_IP
```

---

### Step 3 — Install Everything

Copy and paste this entire block — it installs Node.js, MySQL, Nginx, and PM2:

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs mysql-server nginx
sudo npm install -g pm2
```

---

### Step 4 — Secure and Setup MySQL

```bash
sudo mysql_secure_installation
```

Then open MySQL and create the database:

```bash
sudo mysql
```

```sql
CREATE DATABASE home_tracker;
CREATE USER 'homeuser'@'localhost' IDENTIFIED BY 'StrongPassword123!';
GRANT ALL PRIVILEGES ON home_tracker.* TO 'homeuser'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

### Step 5 — Upload Your Project

Run this from your **local machine** (not EC2):

```bash
scp -i your-key.pem -r ./home-tracker ubuntu@YOUR_EC2_IP:/home/ubuntu/
```

---

### Step 6 — Fix Folder Permissions

> ⚠️ **Do not skip this step.** Without it Nginx cannot read your files and will return a 500 error.

```bash
sudo chmod 755 /home/ubuntu
sudo chmod 755 /home/ubuntu/home-tracker
sudo chmod -R 755 /home/ubuntu/home-tracker/frontend
```

---

### Step 7 — Configure Environment

```bash
cd /home/ubuntu/home-tracker/backend
cp .env.example .env
nano .env
```

Fill in these values:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=homeuser
DB_PASSWORD=StrongPassword123!
DB_NAME=home_tracker
JWT_SECRET=any_long_random_string_here
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://YOUR_EC2_IP
```

Save and exit: `Ctrl + X` → `Y` → `Enter`

---

### Step 8 — Install Packages & Initialize DB

```bash
npm install
node database/init.js
```

---

### Step 9 — Fix API URL

> ⚠️ **Do not skip this step.** Without it login and register will fail with "Network error".

```bash
sed -i "s|http://localhost:5000/api|/api|g" /home/ubuntu/home-tracker/frontend/script.js
```

Verify it worked:

```bash
grep "API_BASE_URL" /home/ubuntu/home-tracker/frontend/script.js
# Must show: const API_BASE_URL = '/api';
```

---

### Step 10 — Start the Backend

```bash
pm2 start server.js --name "home-tracker"
pm2 startup && pm2 save
```

Verify it is running:

```bash
pm2 status
# home-tracker should show: online
```

---

### Step 11 — Configure Nginx

```bash
sudo nano /etc/nginx/sites-available/home-tracker
```

Paste this (replace `YOUR_EC2_IP` with your actual IP):

```nginx
server {
    listen 80;
    server_name YOUR_EC2_IP;

    root /home/ubuntu/home-tracker/frontend;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Save and exit: `Ctrl + X` → `Y` → `Enter`

```bash
sudo ln -s /etc/nginx/sites-available/home-tracker /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

---

### Step 12 — Open in Browser 🎉

Visit `http://YOUR_EC2_IP` and login with:

```
Email:    demo@example.com
Password: demo1234
```

---

## 🔴 Something Not Working?

| Problem | Fix |
|---------|-----|
| 500 error on page load | Run the `chmod 755` commands in Step 6 |
| "Network error" on login | Run the `sed` command in Step 9 |
| PM2 shows `errored` | Run `pm2 logs home-tracker` to see why |
| MySQL not connecting | Run `sudo systemctl start mysql` |
| Blank page | Hard refresh browser: `Ctrl + Shift + R` |

---

## 🔧 Handy Commands

```bash
pm2 status                              # Is the backend running?
pm2 logs home-tracker                   # View backend logs
pm2 restart home-tracker                # Restart backend

sudo systemctl reload nginx             # Reload Nginx
sudo tail -f /var/log/nginx/error.log   # Nginx errors

sudo systemctl status mysql             # Is MySQL running?
```
