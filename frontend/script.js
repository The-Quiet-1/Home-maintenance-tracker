// ✅ CHANGE: API_BASE_URL changed from 'http://localhost:5000/api' to '/api'
//
// WHY: When the browser loads this script, 'localhost' means the USER'S OWN
//      COMPUTER — not the EC2 server. So every API call was failing silently
//      because port 5000 doesn't exist on the user's laptop.
//
//      Using '/api' (a relative URL) tells the browser to send requests to the
//      same Express server that serves the webpage and handles /api requests.
//      This works regardless of IP address or domain name — no hardcoding needed.

let utilityChartInstance = null;
let maintenanceChartInstance = null;
let yearlyChartInstance = null;
let trendChartInstance = null;

// ✅ CHANGE: was 'http://localhost:5000/api'
const API_BASE_URL = '/api';

// State Management
let currentUser = null;
let authToken = localStorage.getItem('authToken');

// DOM Elements
const sections = document.querySelectorAll('.section');
const userSection = document.getElementById('userSection');
const authModal = document.getElementById('authModal');
const billModal = document.getElementById('billModal');
const maintenanceModal = document.getElementById('maintenanceModal');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    checkAuthStatus();
    setupEventListeners();
});

// Authentication Functions
function checkAuthStatus() {
    if (authToken) {
        fetchUserProfile();
    } else {
        showAuthModal();
    }
}

async function fetchUserProfile() {
    try {
        const response = await fetch(`${API_BASE_URL}/auth/profile`, {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.ok) {
            const data = await response.json();
            currentUser = data.user;
            updateUserUI();
        } else {
            localStorage.removeItem('authToken');
            authToken = null;
            showAuthModal();
        }
    } catch (error) {
        console.error('Error fetching user profile:', error);
        showNotification('Failed to load user profile', 'error');
    }
}

function updateUserUI() {
    if (currentUser) {
        userSection.innerHTML = `
            <div class="user-info">
                <span class="user-welcome">Welcome, ${currentUser.name}</span>
                <a href="#profile" class="nav-link nav-profile-link" data-section="profile" onclick="showSection('profile'); return false;">
                    <i class="fas fa-user-circle"></i> Profile
                </a>
                <button class="btn btn-outline user-logout" onclick="logout()">
                    <i class="fas fa-sign-out-alt"></i> Logout
                </button>
            </div>
        `;
        loadDashboardData();
    } else {
        userSection.innerHTML = `
            <button class="btn btn-outline" onclick="showAuthModal()">
                <i class="fas fa-sign-in-alt"></i> Login
            </button>
        `;
    }
}

// Authentication Modal
function showAuthModal() {
    authModal.style.display = 'flex';
    showAuthTab('login');
}

function closeAuthModal() {
    authModal.style.display = 'none';
}

function showAuthTab(tabName) {
    document.querySelectorAll('.auth-form').forEach(form => {
        form.classList.remove('active');
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    document.getElementById(`${tabName}Form`).classList.add('active');
    document.querySelector(`[onclick="showAuthTab('${tabName}')"]`).classList.add('active');
}

// Login Form
document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (response.ok) {
            authToken = data.token;
            localStorage.setItem('authToken', authToken);
            currentUser = data.user;
            updateUserUI();
            closeAuthModal();
            showNotification('Login successful!', 'success');
            loadDashboardData();
        } else {
            showNotification(data.message || 'Login failed', 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        showNotification('Network error. Please try again.', 'error');
    }
});

// Registration Form
document.getElementById('registerForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const name = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;

    try {
        const response = await fetch(`${API_BASE_URL}/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name, email, password })
        });

        const data = await response.json();

        if (response.ok) {
            showNotification('Registration successful! Please login.', 'success');
            showAuthTab('login');
            document.getElementById('loginEmail').value = email;
        } else {
            showNotification(data.message || 'Registration failed', 'error');
        }
    } catch (error) {
        console.error('Registration error:', error);
        showNotification('Network error. Please try again.', 'error');
    }
});

function logout() {
    localStorage.removeItem('authToken');
    showNotification('Logged out successfully', 'success');
    location.reload();
}

// Navigation
function toggleNav() {
    const navMenu = document.getElementById('navMenu');
    navMenu.classList.toggle('active');
}


function renderProfileSection() {
    const user = currentUser || {};
    const name = user.name || user.fullName || user.username || "HomeCare user";
    const email = user.email || "Not provided";
    const id = user.id ?? user.userId ?? user.user_id ?? "Not available";
    const signedIn = Boolean(authToken && currentUser);

    const setText = (elementId, value) => {
        const element = document.getElementById(elementId);
        if (element) element.textContent = value;
    };

    setText("profileDisplayName", signedIn ? name : "You're not signed in");
    setText("profileDisplayEmail", signedIn ? email : "Log in to view your account");
    setText("profileName", signedIn ? name : "—");
    setText("profileEmail", signedIn ? email : "—");
    setText("profileId", signedIn ? String(id) : "—");
    setText("profileAvatar", signedIn ? name.trim().charAt(0).toUpperCase() : "U");

    const note = document.getElementById("profileLoginNote");
    if (note) note.hidden = signedIn;

    const logoutButton = document.getElementById("profileLogoutBtn");
    if (logoutButton) logoutButton.hidden = !signedIn;
}

function showSection(sectionId) {
    if (sectionId === "profile") renderProfileSection();

    sections.forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionId).classList.add('active');
    document.querySelectorAll('.nav-link[data-section]').forEach(link => {
        link.classList.toggle('active', link.dataset.section === sectionId);
        if (link.dataset.section === sectionId) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });

    switch(sectionId) {
        case 'dashboard':
            loadDashboardData();
            break;
        case 'bills':
            loadBills();
            break;
        case 'maintenance':
            loadMaintenanceTasks();
            break;
        case 'analysis':
            loadAnalysis();
            break;
        case 'ai':
            document.getElementById('aiInput')?.focus();
            break;
    }

    const navMenu = document.getElementById('navMenu');
    navMenu.classList.remove('active');
}

// Dashboard Functions
async function loadDashboardData() {
    if (!authToken) return;

    try {
        const billsResponse = await fetch(`${API_BASE_URL}/bills`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        const tasksResponse = await fetch(`${API_BASE_URL}/maintenance`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        const remindersResponse = await fetch(`${API_BASE_URL}/maintenance/reminders/upcoming`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (billsResponse.ok && tasksResponse.ok && remindersResponse.ok) {
            const bills     = await billsResponse.json();
            const tasks     = await tasksResponse.json();
            const reminders = await remindersResponse.json();

            updateDashboardStats(bills.data, tasks.data);
            updateRemindersList(reminders.data);
            loadUtilityChart(bills.data);
            loadMaintenanceChart(tasks.data);
            await loadBillDocuments();
        }
    } catch (error) {
        console.error('Error loading dashboard data:', error);
    }
}

function updateDashboardStats(bills, tasks) {
    const statsContainer = document.getElementById('dashboardStats');

    const totalBills    = bills.length;
    const totalAmount   = bills.reduce((sum, bill) => sum + parseFloat(bill.amount), 0);
    const pendingTasks  = tasks.filter(task => task.status === 'pending').length;
    const overdueTasks  = tasks.filter(task => task.status === 'overdue').length;

    statsContainer.innerHTML = `
        <div class="stat-card">
            <i class="fas fa-file-invoice-dollar"></i>
            <h3>Total Bills</h3>
            <div class="value">${totalBills}</div>
            <div class="trend up">All time</div>
        </div>
        <div class="stat-card">
            <i class="fas fa-money-bill-wave"></i>
            <h3>Total Amount</h3>
            <div class="value">₹${totalAmount.toFixed(2)}</div>
            <div class="trend down">All bills</div>
        </div>
        <div class="stat-card">
            <i class="fas fa-tools"></i>
            <h3>Pending Tasks</h3>
            <div class="value">${pendingTasks}</div>
            <div class="trend ${pendingTasks > 5 ? 'down' : 'up'}">${pendingTasks > 5 ? 'High' : 'Low'}</div>
        </div>
        <div class="stat-card">
            <i class="fas fa-exclamation-triangle"></i>
            <h3>Overdue Tasks</h3>
            <div class="value">${overdueTasks}</div>
            <div class="trend ${overdueTasks > 0 ? 'down' : 'up'}">${overdueTasks > 0 ? 'Need attention' : 'All good'}</div>
        </div>
    `;
}

function updateRemindersList(reminders) {
    const container = document.getElementById('remindersList');

    if (reminders.length === 0) {
        container.innerHTML = '<p class="text-center">No upcoming reminders</p>';
        return;
    }

    container.innerHTML = reminders.map(task => `
        <div class="task-card ${task.priority} ${task.status}">
            <div class="task-header">
                <h4 class="task-title">${task.title}</h4>
                <span class="status-badge ${task.priority}">${task.priority}</span>
            </div>
            <p class="task-description">${task.description}</p>
            <div class="task-meta">
                <span><i class="far fa-calendar"></i> Due: ${new Date(task.due_date).toLocaleDateString()}</span>
                <span><i class="fas fa-indian-rupee-sign"></i> Est: ₹${parseFloat(task.estimated_cost).toFixed(2)}</span>
            </div>
        </div>
    `).join('');
}

// AI bill upload and extraction
const billUploadInput = document.getElementById('billUploadFile');
if (billUploadInput) {
    billUploadInput.addEventListener('change', () => {
        document.getElementById('billUploadFileName').textContent = billUploadInput.files[0]?.name || 'Choose a bill file';
    });
}

const billUploadForm = document.getElementById('billUploadForm');
if (billUploadForm) {
    billUploadForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!authToken) return showAuthModal();
        const file = billUploadInput.files[0];
        if (!file) return showNotification('Choose a bill file first.', 'error');
        const progress = document.getElementById('billUploadProgress');
        const button = document.getElementById('billUploadButton');
        const result = document.getElementById('billAnalysisResult');
        const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.type)) return showNotification('Upload a PDF, JPG, PNG, or WEBP file.', 'error');
        if (file.size > 10 * 1024 * 1024) return showNotification('Maximum file size is 10 MB.', 'error');
        const formData = new FormData();
        formData.append('billFile', file);
        button.disabled = true;
        progress.hidden = false;
        progress.textContent = 'AI is reading your bill… This may take a few seconds.';
        result.innerHTML = '';
        try {
            const response = await fetch(`${API_BASE_URL}/bills/analyze-upload`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${authToken}` },
                body: formData
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(payload.message || 'Bill analysis failed.');
            renderBillAnalysisResult(payload);
            showNotification(payload.needsReview ? 'Bill analyzed; some fields need review.' : 'Bill analyzed and saved.', payload.needsReview ? 'error' : 'success');
            await Promise.all([loadDashboardData(), loadBills()]);
            billUploadForm.reset();
            document.getElementById('billUploadFileName').textContent = 'Choose a bill file';
        } catch (error) {
            result.innerHTML = `<div class="bill-result-error"><i class="fas fa-circle-exclamation"></i> ${aiEscape(error.message)}</div>`;
            showNotification(error.message || 'Bill analysis failed.', 'error');
        } finally {
            button.disabled = false;
            progress.hidden = true;
        }
    });
}

function renderBillAnalysisResult(payload) {
    const target = document.getElementById('billAnalysisResult');
    const item = payload.extracted || {};
    const money = item.amount == null ? 'Not found' : `${aiEscape(item.currency || '₹')} ${Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const date = value => value ? aiEscape(value) : 'Not found';
    target.innerHTML = `
      <div class="bill-result-card ${payload.needsReview ? 'needs-review' : 'saved'}">
        <div class="bill-result-title"><i class="fas ${payload.needsReview ? 'fa-clipboard-check' : 'fa-circle-check'}"></i><div><strong>${payload.needsReview ? 'Analysis complete — review needed' : 'Bill saved successfully'}</strong><span>${aiEscape(payload.document?.filename || 'Uploaded bill')} · ${aiEscape(item.confidence || 'unknown')} confidence</span></div></div>
        <div class="bill-extracted-grid">
          <div><span>Category</span><strong>${aiEscape(item.type || 'other')}</strong></div>
          <div><span>Amount</span><strong>${money}</strong></div>
          <div><span>Due date</span><strong>${date(item.dueDate)}</strong></div>
          <div><span>Billing period</span><strong>${date(item.periodStart)} – ${date(item.periodEnd)}</strong></div>
          <div><span>Provider</span><strong>${aiEscape(item.provider || 'Not found')}</strong></div>
          <div><span>Payment status</span><strong>${item.isPaid === true ? 'Paid' : item.isPaid === false ? 'Unpaid' : 'Not found'}</strong></div>
        </div>
        <p>${aiEscape(payload.message || '')} Please verify AI-extracted values against the original bill.</p>
        ${payload.needsReview ? '<button type="button" class="btn btn-outline" onclick="completeBillFromAnalysis()">Complete bill manually</button>' : '<button type="button" class="btn btn-outline" onclick="showSection(\'bills\')">View in Bills</button>'}
      </div>`;
    window.lastBillAnalysis = item;
    window.lastBillDocumentId = payload.document?.id || null;
}

function completeBillFromAnalysis() {
    const item = window.lastBillAnalysis || {};
    showBillForm();
    if (item.type) document.getElementById('billType').value = item.type;
    if (item.amount != null && Number.isFinite(Number(item.amount))) document.getElementById('billAmount').value = item.amount;
    document.getElementById('billDueDate').value = item.dueDate || '';
    document.getElementById('billPeriodStart').value = item.periodStart || '';
    document.getElementById('billPeriodEnd').value = item.periodEnd || '';
    if (item.isPaid != null) document.getElementById('billPaid').checked = item.isPaid === true;
    document.getElementById('billNotes').value = [item.provider ? `Provider: ${item.provider}` : '', item.invoiceNumber ? `Invoice: ${item.invoiceNumber}` : '', item.notes || 'Imported from AI bill analysis; verify all values.'].filter(Boolean).join(' | ');
}

async function loadBillDocuments() {
    const target = document.getElementById('billDocumentsList');
    if (!target || !authToken) return;
    try {
        const response = await fetch(`${API_BASE_URL}/bills/documents`, { headers: { 'Authorization': `Bearer ${authToken}` } });
        if (!response.ok) return;
        const payload = await response.json();
        const documents = payload.data || [];
        if (!documents.length) {
            target.innerHTML = '<p class="muted">No bill documents analyzed yet. Upload your first bill above.</p>';
            return;
        }
        target.innerHTML = documents.map(doc => {
            const extracted = doc.extracted || {};
            const saved = doc.status === 'saved';
            return `<div class="bill-document-row"><span class="bill-document-file"><i class="fas fa-file-invoice"></i></span><div class="bill-document-info"><strong>${aiEscape(doc.original_filename)}</strong><span>${aiEscape(extracted.type || 'Unclassified')} · ${extracted.amount == null ? 'Amount not found' : `${aiEscape(extracted.currency || '₹')} ${Number(extracted.amount).toLocaleString()}`} · ${new Date(doc.created_at).toLocaleDateString()}</span></div><span class="bill-document-status ${saved ? 'saved' : 'review'}">${saved ? 'Added to Bills' : 'Needs review'}</span></div>`;
        }).join('');
    } catch (error) {
        console.error('Failed to load analyzed bill documents:', error);
    }
}

// Bill Management
async function loadBills() {
    if (!authToken) return;

    const typeFilter  = document.getElementById('billFilter').value;
    const monthFilter = document.getElementById('billMonth').value;

    let url = `${API_BASE_URL}/bills`;
    if (typeFilter || monthFilter) {
        const params = new URLSearchParams();
        if (typeFilter) params.append('type', typeFilter);
        if (monthFilter) {
            const [year, month] = monthFilter.split('-');
            params.append('year', year);
            params.append('month', month);
        }
        url += `?${params.toString()}`;
    }

    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            const data = await response.json();
            updateBillsTable(data.data);
        }
    } catch (error) {
        console.error('Error loading bills:', error);
        showNotification('Failed to load bills', 'error');
    }
}

function updateBillsTable(bills) {
    const tableBody = document.getElementById('billsTable');

    if (bills.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="6" class="text-center">No bills found</td></tr>`;
        return;
    }

    tableBody.innerHTML = bills.map(bill => `
        <tr>
            <td>
                <i class="fas fa-${getBillIcon(bill.type)}"></i>
                ${bill.type.charAt(0).toUpperCase() + bill.type.slice(1)}
            </td>
            <td>₹${parseFloat(bill.amount).toFixed(2)}</td>
            <td>${new Date(bill.due_date).toLocaleDateString()}</td>
            <td>${new Date(bill.period_start).toLocaleDateString()} - ${new Date(bill.period_end).toLocaleDateString()}</td>
            <td>
                <span class="status-badge ${bill.is_paid ? 'status-paid' : 'status-unpaid'}">
                    ${bill.is_paid ? 'Paid' : 'Unpaid'}
                </span>
            </td>
            <td>
                <button class="btn btn-sm" onclick="editBill(${bill.id})">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteBill(${bill.id})">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function getBillIcon(type) {
    const icons = {
        electricity: 'bolt',
        water:       'tint',
        gas:         'fire',
        other:       'file-invoice'
    };
    return icons[type] || 'file-invoice';
}

function showBillForm(billId = null) {
    if (!authToken) { showAuthModal(); return; }

    const modal = document.getElementById('billModal');
    const title = document.getElementById('billModalTitle');
    const form  = document.getElementById('billForm');

    if (billId) {
        title.textContent = 'Edit Bill';
        loadBillData(billId);
    } else {
        title.textContent = 'Add New Bill';
        form.reset();
        document.getElementById('billId').value = '';
        document.getElementById('billDueDate').valueAsDate    = new Date();
        document.getElementById('billPeriodStart').valueAsDate = new Date();
        document.getElementById('billPeriodEnd').valueAsDate   = new Date();
    }

    modal.style.display = 'flex';
}

async function loadBillData(billId) {
    try {
        const response = await fetch(`${API_BASE_URL}/bills/${billId}`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            const data = await response.json();
            const bill = data.data;

            document.getElementById('billId').value          = bill.id;
            document.getElementById('billType').value        = bill.type;
            document.getElementById('billAmount').value      = bill.amount;
            document.getElementById('billDueDate').value     = bill.due_date.split('T')[0];
            document.getElementById('billPeriodStart').value = bill.period_start.split('T')[0];
            document.getElementById('billPeriodEnd').value   = bill.period_end.split('T')[0];
            document.getElementById('billPaid').checked      = bill.is_paid;
            document.getElementById('billNotes').value       = bill.notes || '';
        }
    } catch (error) {
        console.error('Error loading bill data:', error);
        showNotification('Failed to load bill data', 'error');
    }
}

function editBill(id) { showBillForm(id); }

function closeBillModal() {
    document.getElementById('billModal').style.display = 'none';
}

document.getElementById('billForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const billId   = document.getElementById('billId').value;
    const billData = {
        type:        document.getElementById('billType').value,
        amount:      parseFloat(document.getElementById('billAmount').value),
        dueDate:     document.getElementById('billDueDate').value,
        periodStart: document.getElementById('billPeriodStart').value,
        periodEnd:   document.getElementById('billPeriodEnd').value,
        isPaid:      document.getElementById('billPaid').checked,
        notes:       document.getElementById('billNotes').value,
        ...( !billId && window.lastBillDocumentId
            ? { documentId: window.lastBillDocumentId }
            : {} )
    };

    const url    = billId ? `${API_BASE_URL}/bills/${billId}` : `${API_BASE_URL}/bills`;
    const method = billId ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(billData)
        });

        if (response.ok) {
            closeBillModal();
            showNotification(`Bill ${billId ? 'updated' : 'added'} successfully`, 'success');
            loadBills();
            loadDashboardData();
            if (!billId && window.lastBillDocumentId) {
                window.lastBillDocumentId = null;
                await loadBillDocuments();
                const result = document.getElementById('billAnalysisResult');
                if (result) {
                    result.innerHTML = '<div class="bill-result-card saved"><div class="bill-result-title"><i class="fas fa-circle-check"></i><div><strong>Bill saved successfully</strong><span>The reviewed bill has been added to Bills.</span></div></div><button type="button" class="btn btn-outline" onclick="showSection(\'bills\')">View in Bills</button></div>';
                }
            }
        } else {
            const data = await response.json();
            showNotification(data.message || 'Failed to save bill', 'error');
        }
    } catch (error) {
        console.error('Error saving bill:', error);
        showNotification('Network error. Please try again.', 'error');
    }
});

async function deleteBill(billId) {
    if (!confirm('Are you sure you want to delete this bill?')) return;

    try {
        const response = await fetch(`${API_BASE_URL}/bills/${billId}`, {
            method:  'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            showNotification('Bill deleted successfully', 'success');
            loadBills();
            loadDashboardData();
        }
    } catch (error) {
        console.error('Error deleting bill:', error);
        showNotification('Failed to delete bill', 'error');
    }
}

// Maintenance Tasks
async function loadMaintenanceTasks() {
    if (!authToken) return;

    const statusFilter = document.getElementById('maintenanceFilter').value;
    let url = `${API_BASE_URL}/maintenance`;
    if (statusFilter) url += `?status=${statusFilter}`;

    try {
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            const data = await response.json();
            updateTasksGrid(data.data);
        }
    } catch (error) {
        console.error('Error loading maintenance tasks:', error);
        showNotification('Failed to load tasks', 'error');
    }
}

function updateTasksGrid(tasks) {
    const container = document.getElementById('tasksContainer');

    if (tasks.length === 0) {
        container.innerHTML = '<p class="text-center">No maintenance tasks found</p>';
        return;
    }

    container.innerHTML = tasks.map(task => `
        <div class="task-card ${task.priority} ${task.status}">
            <div class="task-header">
                <h4 class="task-title">${task.title}</h4>
                <span class="status-badge ${task.priority}">${task.priority}</span>
            </div>
            <p class="task-description">${task.description}</p>
            <div class="task-meta">
                <span><i class="far fa-calendar"></i> Due: ${new Date(task.due_date).toLocaleDateString()}</span>
                <span><i class="fas fa-indian-rupee-sign"></i> Est: ₹${parseFloat(task.estimated_cost).toFixed(2)}</span>
            </div>
            <div class="task-actions mt-20">
                <button class="btn btn-sm" onclick="editMaintenanceTask(${task.id})">
                    <i class="fas fa-edit"></i> Edit
                </button>
                ${task.status === 'pending' ? `
                    <button class="btn btn-sm btn-success" onclick="markTaskComplete(${task.id})">
                        <i class="fas fa-check"></i> Complete
                    </button>
                ` : ''}
                <button class="btn btn-sm btn-danger" onclick="deleteMaintenanceTask(${task.id})">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
    `).join('');
}

function showMaintenanceForm(taskId = null) {
    if (!authToken) { showAuthModal(); return; }

    const modal = document.getElementById('maintenanceModal');
    const title = document.getElementById('maintenanceModalTitle');
    const form  = document.getElementById('maintenanceForm');

    if (taskId) {
        title.textContent = 'Edit Maintenance Task';
        loadMaintenanceData(taskId);
    } else {
        title.textContent = 'Add Maintenance Task';
        form.reset();
        document.getElementById('taskId').value        = '';
        document.getElementById('taskDueDate').valueAsDate = new Date();
        document.getElementById('taskPriority').value  = 'medium';
        document.getElementById('taskStatus').value    = 'pending';
        document.getElementById('taskCategory').value  = 'general';
    }

    modal.style.display = 'flex';
}

async function loadMaintenanceData(taskId) {
    try {
        const response = await fetch(`${API_BASE_URL}/maintenance/${taskId}`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            const data = await response.json();
            const task = data.data;

            document.getElementById('taskId').value            = task.id;
            document.getElementById('taskTitle').value         = task.title;
            document.getElementById('taskDescription').value   = task.description;
            document.getElementById('taskDueDate').value       = task.due_date.split('T')[0];
            document.getElementById('taskPriority').value      = task.priority;
            document.getElementById('taskCategory').value      = task.category;
            document.getElementById('taskEstimatedCost').value = task.estimated_cost;
            document.getElementById('taskStatus').value        = task.status;
            document.getElementById('taskNotes').value         = task.notes || '';
        }
    } catch (error) {
        console.error('Error loading maintenance data:', error);
        showNotification('Failed to load task data', 'error');
    }
}

function editMaintenanceTask(id) { showMaintenanceForm(id); }

function closeMaintenanceModal() {
    document.getElementById('maintenanceModal').style.display = 'none';
}

document.getElementById('maintenanceForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const taskId   = document.getElementById('taskId').value;
    const taskData = {
        title:         document.getElementById('taskTitle').value,
        description:   document.getElementById('taskDescription').value,
        dueDate:       document.getElementById('taskDueDate').value,
        priority:      document.getElementById('taskPriority').value,
        category:      document.getElementById('taskCategory').value,
        estimatedCost: parseFloat(document.getElementById('taskEstimatedCost').value) || 0,
        status:        document.getElementById('taskStatus').value,
        notes:         document.getElementById('taskNotes').value
    };

    const url    = taskId ? `${API_BASE_URL}/maintenance/${taskId}` : `${API_BASE_URL}/maintenance`;
    const method = taskId ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method,
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify(taskData)
        });

        if (response.ok) {
            closeMaintenanceModal();
            showNotification(`Task ${taskId ? 'updated' : 'added'} successfully`, 'success');
            loadMaintenanceTasks();
            loadDashboardData();
        } else {
            const data = await response.json();
            showNotification(data.message || 'Failed to save task', 'error');
        }
    } catch (error) {
        console.error('Error saving task:', error);
        showNotification('Network error. Please try again.', 'error');
    }
});

async function markTaskComplete(taskId) {
    const actualCost = prompt('Enter actual cost (optional):', '0');

    try {
        const response = await fetch(`${API_BASE_URL}/maintenance/${taskId}/complete`, {
            method:  'PATCH',
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ actualCost: parseFloat(actualCost) || 0 })
        });

        if (response.ok) {
            showNotification('Task marked as completed', 'success');
            loadMaintenanceTasks();
            loadDashboardData();
        }
    } catch (error) {
        console.error('Error completing task:', error);
        showNotification('Failed to mark task as complete', 'error');
    }
}

async function deleteMaintenanceTask(taskId) {
    if (!confirm('Are you sure you want to delete this task?')) return;

    try {
        const response = await fetch(`${API_BASE_URL}/maintenance/${taskId}`, {
            method:  'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });

        if (response.ok) {
            showNotification('Task deleted successfully', 'success');
            loadMaintenanceTasks();
            loadDashboardData();
        }
    } catch (error) {
        console.error('Error deleting task:', error);
        showNotification('Failed to delete task', 'error');
    }
}

// Analysis Functions
async function loadAnalysis() {
    if (!authToken) return;

    const year = document.getElementById('analysisYear').value;

    try {
        const [monthlyResponse, comparisonResponse, yearlyResponse] = await Promise.all([
            fetch(`${API_BASE_URL}/bills/analysis/monthly?year=${year}`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            }),
            fetch(`${API_BASE_URL}/bills/analysis/utilities`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            }),
            fetch(`${API_BASE_URL}/bills/analysis/year/${year}`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            })
        ]);

        if (monthlyResponse.ok && comparisonResponse.ok && yearlyResponse.ok) {
            const monthlyData    = await monthlyResponse.json();
            const comparisonData = await comparisonResponse.json();
            const yearlyData     = await yearlyResponse.json();

            updateComparisonTable(comparisonData.data);
            loadYearlyChart(yearlyData.data);
            loadTrendChart(monthlyData.data);
        }
    } catch (error) {
        console.error('Error loading analysis data:', error);
        showNotification('Failed to load analysis data', 'error');
    }
}

function updateComparisonTable(data) {
    const tableBody = document.getElementById('comparisonTable');

    tableBody.innerHTML = data.map(item => `
        <tr>
            <td>${item.type.charAt(0).toUpperCase() + item.type.slice(1)}</td>
            <td>₹${parseFloat(item.average_amount).toFixed(2)}</td>
            <td>₹${parseFloat(item.min_amount).toFixed(2)}</td>
            <td>₹${parseFloat(item.max_amount).toFixed(2)}</td>
            <td>${item.total_bills}</td>
        </tr>
    `).join('');
}

// Chart Functions
function loadUtilityChart(bills) {
    const canvas = document.getElementById('utilityChart');
    const ctx = canvas.getContext('2d');

    if (utilityChartInstance) utilityChartInstance.destroy();

    const types = ['electricity', 'water', 'gas', 'other'];
    const amounts = types.map(type =>
        bills.filter(b => b.type === type)
             .reduce((sum, b) => sum + Number(b.amount), 0)
    );

    const total = amounts.reduce((sum, amount) => sum + amount, 0);

    utilityChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: types.map(type => type.toUpperCase()),
            datasets: [{
                label: 'Utility Costs',
                data: amounts,
                backgroundColor: ['#4361ee', '#4cc9f0', '#f72585', '#7209b7'],
                borderColor: '#ffffff',
                borderWidth: 2,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '48%',
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        boxWidth: 28,
                        padding: 12,
                        usePointStyle: false
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return ` ${context.label}: ₹${Number(context.raw).toFixed(2)}`;
                        }
                    }
                }
            }
        },
        plugins: [{
            id: 'utilityCenterText',
            afterDraw(chart) {
                const { ctx, chartArea } = chart;
                if (!chartArea) return;

                const x = (chartArea.left + chartArea.right) / 2;
                const y = (chartArea.top + chartArea.bottom) / 2;

                ctx.save();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#24352e';
                ctx.font = '600 22px Arial';
                ctx.fillText(
                    `₹${total.toFixed(2)}`,
                    x,
                    y - 9
                );
                ctx.fillStyle = '#7b8580';
                ctx.font = '13px Arial';
                ctx.fillText('Total', x, y + 16);
                ctx.restore();
            }
        }]
    });
}

function loadMaintenanceChart(tasks) {
    const canvas = document.getElementById('maintenanceChart');
    const ctx = canvas.getContext('2d');

    if (maintenanceChartInstance) maintenanceChartInstance.destroy();

    const counts = {
        pending: tasks.filter(t => t.status === 'pending').length,
        completed: tasks.filter(t => t.status === 'completed').length,
        overdue: tasks.filter(t => t.status === 'overdue').length
    };

    maintenanceChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Pending', 'Completed', 'Overdue'],
            datasets: [{
                label: 'Tasks',
                data: [counts.pending, counts.completed, counts.overdue],
                backgroundColor: ['#f72585', '#4cc9f0', '#ef476f'],
                borderRadius: 6,
                maxBarThickness: 90
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: context => ` Tasks: ${context.raw}`
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });
}

function loadYearlyChart(data) {
    const ctx = document.getElementById('yearlyChart').getContext('2d');
    if (yearlyChartInstance) yearlyChartInstance.destroy();

    const types  = [...new Set(data.map(d => d.type))];
    const months = [...Array(12)].map((_, i) => i + 1);

    yearlyChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels:   ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
            datasets: types.map((type, i) => ({
                label:       type.toUpperCase(),
                data:        months.map(m =>
                    (data.find(d => d.type === type && Number(d.month) === m)?.monthly_total) || 0
                ),
                borderColor: ['#4361ee', '#4cc9f0', '#f72585', '#7209b7'][i],
                fill:        false
            }))
        }
    });
}

function loadTrendChart(data) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    if (trendChartInstance) trendChartInstance.destroy();

    trendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels:   data.map(d => `M${d.month}`),
            datasets: [{
                label:       'Monthly Total',
                data:        data.map(d => d.total_amount),
                borderColor: '#4361ee',
                fill:        true
            }]
        }
    });
}

// Notification
function showNotification(message, type = 'info') {
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">&times;</button>
    `;

    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        background: ${type === 'success' ? '#4cc9f0' : type === 'error' ? '#ef476f' : '#4361ee'};
        color: white;
        border-radius: var(--border-radius);
        box-shadow: var(--box-shadow);
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 15px;
        animation: slideInRight 0.3s ease;
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
        if (notification.parentElement) notification.remove();
    }, 5000);
}

const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to   { transform: translateX(0);   opacity: 1; }
    }
`;
document.head.appendChild(style);

function setupEventListeners() {
    window.onclick = function(event) {
        if (event.target === authModal)        closeAuthModal();
        if (event.target === billModal)        closeBillModal();
        if (event.target === maintenanceModal) closeMaintenanceModal();
    };

    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') {
            closeAuthModal();
            closeBillModal();
            closeMaintenanceModal();
        }
    });
}

showSection('dashboard');


// HomeCare AI
function aiEscape(value) {
  return String(value ?? "")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}

function renderAIText(text) {
  const normalized = String(text || "")
    .replace(/\\\r?\n/g, "\n")
    .replace(/\\([*#_])/g, "$1")
    .replace(/\r\n?/g, "\n");

  const inline = (value) => aiEscape(value)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

  return normalized.split("\n").map((rawLine) => {
    const line = rawLine.trim();
    if (!line) return '<div class="hc-ai-spacer"></div>';
    if (/^[-*_]{3,}$/.test(line)) return "";

    if (/^#{1,3}\s+/.test(line)) {
      return '<div class="hc-ai-heading">' +
        inline(line.replace(/^#{1,3}\s+/, "")) + '</div>';
    }

    const bullet = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bullet) {
      const mark = /^\d+\./.test(line) ? "•" : "✓";
      return '<div class="hc-ai-bullet"><span class="hc-ai-bullet-mark">' +
        mark + '</span><span>' + inline(bullet[1]) + '</span></div>';
    }

    return '<p class="hc-ai-paragraph">' + inline(line) + '</p>';
  }).join("");
}

function appendAIMessage(text, role = "assistant", loading = false) {
  const box = document.getElementById("aiMessages");
  if (!box) return null;
  const el = document.createElement("div");
  el.className = `ai-message ${role}`;
  if (role === "assistant") {
    el.innerHTML = loading
      ? `<div class="hc-ai-card"><div class="hc-ai-top"><span class="hc-ai-avatar"><i class="fas fa-house"></i></span><span><strong>HomeCare AI</strong><small> Responding…</small></span></div><div class="hc-ai-content"><span class="hc-ai-dots"><i></i><i></i><i></i></span></div></div>`
      : `<div class="hc-ai-card"><div class="hc-ai-top"><span class="hc-ai-avatar"><i class="fas fa-house"></i></span><span><strong>HomeCare AI</strong><small> Personalized home insights</small></span></div><div class="hc-ai-content">${renderAIText(text)}</div><div class="hc-ai-footer">Based on your saved home data</div></div>`;
  } else {
    el.textContent = String(text || "");
  }
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}

function updateAIStreamingMessage(el, text, done = false) {
  if (!el) return;
  el.innerHTML = `<div class="hc-ai-card"><div class="hc-ai-top"><span class="hc-ai-avatar"><i class="fas fa-house"></i></span><span><strong>HomeCare AI</strong><small>${done ? " Personalized home insights" : " Responding…"}</small></span></div><div class="hc-ai-content">${renderAIText(text)}</div>${done ? '<div class="hc-ai-footer">Based on your saved home data</div>' : ""}</div>`;
  const box = document.getElementById("aiMessages");
  if (box) box.scrollTop = box.scrollHeight;
}

async function askAI(q) {
  if (!authToken) { if (typeof showAuthModal === "function") showAuthModal(); return; }
  const message = String(q || "").trim();
  if (!message) return;

  appendAIMessage(message, "user");
  const aiEl = appendAIMessage("", "assistant", true);

  try {
    const response = await fetch(`${API_BASE_URL}/ai/chat-stream`, {
      method: "POST",
      headers: { "Content-Type":"application/json", "Authorization":`Bearer ${authToken}` },
      body: JSON.stringify({ message })
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || "AI request failed.");
    }

    if (!response.body) throw new Error("Streaming is not supported by this browser.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let answer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";

      for (const eventText of events) {
        const line = eventText.split("\n").find((line) => line.startsWith("data:"));
        if (!line) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        let event;
        try { event = JSON.parse(raw); } catch { continue; }
        if (event.text) {
          answer += event.text;
          updateAIStreamingMessage(aiEl, answer, false);
        }
        if (event.message) throw new Error(event.message);
      }
    }

    if (!answer.trim()) throw new Error("Gemini returned an empty response.");
    updateAIStreamingMessage(aiEl, answer, true);
  } catch (error) {
    if (aiEl) aiEl.remove();
    appendAIMessage(`I couldn't answer that right now: ${error.message}`, "assistant");
  }
}

async function askSuggestedAI(q) {
  const input = document.getElementById("aiInput");
  if (input) input.value = "";
  await askAI(q);
}



async function getAIBrief() {
  if (!authToken) { if (typeof showAuthModal === "function") showAuthModal(); return; }
  const box = document.getElementById("aiBrief");
  if (!box) return;
  box.style.display = "block";
  box.innerHTML = `<div class="hc-ai-card"><div class="hc-ai-top"><span class="hc-ai-avatar"><i class="fas fa-house"></i></span><span><strong>HomeCare AI</strong><small> Preparing your weekly brief…</small></span></div><div class="hc-ai-content"><span class="hc-ai-dots"><i></i><i></i><i></i></span></div></div>`;
  try {
    const response = await fetch(`${API_BASE_URL}/ai/brief`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${authToken}` }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "AI brief failed.");
    const answer = typeof data.answer === "string" ? data.answer : JSON.stringify(data.answer || "");
    box.innerHTML = `<div class="hc-ai-card"><div class="hc-ai-top"><span class="hc-ai-avatar"><i class="fas fa-house"></i></span><span><strong>HomeCare AI</strong><small> Weekly home brief</small></span></div><div class="hc-ai-content">${renderAIText(answer)}</div><div class="hc-ai-footer">Based on your saved home data</div></div>`;
  } catch (error) {
    box.innerHTML = `<div class="hc-ai-card"><div class="hc-ai-content"><strong>⚠️</strong> ${aiEscape(error.message)}</div></div>`;
  }
}

window.askAI = askAI;
window.askSuggestedAI = askSuggestedAI;
window.getAIBrief = getAIBrief;

const aiForm = document.getElementById("aiForm");
if (aiForm) {
  aiForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("aiInput");
    if (!input) return;
    const value = input.value.trim();
    if (!value) return;
    input.value = "";
    await askAI(value);
  });
}


/* Recently analyzed bills: visibility toggle */
function initBillDocumentsToggle() {
    const button = document.getElementById('toggleBillDocuments');
    const list = document.getElementById('billDocumentsList');
    const text = document.getElementById('billDocumentsToggleText');
    const icon = document.getElementById('billDocumentsToggleIcon');

    if (!button || !list || !text || !icon || button.dataset.toggleReady) return;
    button.dataset.toggleReady = 'true';

    button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') === 'true';
        list.hidden = expanded;
        button.setAttribute('aria-expanded', String(!expanded));
        text.textContent = expanded ? 'Show bills' : 'Hide bills';
        icon.className = expanded
            ? 'fas fa-chevron-down'
            : 'fas fa-chevron-up';
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBillDocumentsToggle);
} else {
    initBillDocumentsToggle();
}
