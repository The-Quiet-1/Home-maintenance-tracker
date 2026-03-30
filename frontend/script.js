// ✅ CHANGE: API_BASE_URL changed from 'http://localhost:5000/api' to '/api'
//
// WHY: When the browser loads this script, 'localhost' means the USER'S OWN
//      COMPUTER — not the EC2 server. So every API call was failing silently
//      because port 5000 doesn't exist on the user's laptop.
//
//      Using '/api' (a relative URL) tells the browser to send requests to the
//      same server that served the webpage. Nginx then proxies /api/ to
//      localhost:5000 on the server side. This works regardless of IP address
//      or domain name — no hardcoding needed.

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
                <span>Welcome, ${currentUser.name}</span>
                <button class="btn btn-outline" onclick="logout()">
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

function showSection(sectionId) {
    sections.forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionId).classList.add('active');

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
            <div class="value">$${totalAmount.toFixed(2)}</div>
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
                <span><i class="fas fa-dollar-sign"></i> Est: $${parseFloat(task.estimated_cost).toFixed(2)}</span>
            </div>
        </div>
    `).join('');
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
            <td>$${parseFloat(bill.amount).toFixed(2)}</td>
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
        notes:       document.getElementById('billNotes').value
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
                <span><i class="fas fa-dollar-sign"></i> Est: $${parseFloat(task.estimated_cost).toFixed(2)}</span>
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
            <td>$${parseFloat(item.average_amount).toFixed(2)}</td>
            <td>$${parseFloat(item.min_amount).toFixed(2)}</td>
            <td>$${parseFloat(item.max_amount).toFixed(2)}</td>
            <td>${item.total_bills}</td>
        </tr>
    `).join('');
}

// Chart Functions
function loadUtilityChart(bills) {
    const ctx = document.getElementById('utilityChart').getContext('2d');
    if (utilityChartInstance) utilityChartInstance.destroy();

    const types   = ['electricity', 'water', 'gas', 'other'];
    const amounts = types.map(type =>
        bills.filter(b => b.type === type)
             .reduce((s, b) => s + Number(b.amount), 0)
    );

    utilityChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels:   types.map(t => t.toUpperCase()),
            datasets: [{
                data:            amounts,
                backgroundColor: ['#4361ee', '#4cc9f0', '#f72585', '#7209b7']
            }]
        }
    });
}

function loadMaintenanceChart(tasks) {
    const ctx = document.getElementById('maintenanceChart').getContext('2d');
    if (maintenanceChartInstance) maintenanceChartInstance.destroy();

    const counts = {
        pending:   tasks.filter(t => t.status === 'pending').length,
        completed: tasks.filter(t => t.status === 'completed').length,
        overdue:   tasks.filter(t => t.status === 'overdue').length
    };

    maintenanceChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels:   ['Pending', 'Completed', 'Overdue'],
            datasets: [{
                data:            [counts.pending, counts.completed, counts.overdue],
                backgroundColor: ['#f72585', '#4cc9f0', '#ef476f']
            }]
        },
        options: { scales: { y: { beginAtZero: true } } }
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
