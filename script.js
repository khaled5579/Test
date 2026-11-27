/**
 * TempMail - Disposable Email Client
 * Pure vanilla JavaScript implementation
 */

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
    API_BASE: 'https://api.mail.tm',
    REFRESH_INTERVAL: 5000, // 5 seconds
    MESSAGE_EXPIRY_MINUTES: 60,
    STORAGE_KEYS: {
        ACCOUNT: 'tempmail_account',
        TOKEN: 'tempmail_token',
        THEME: 'tempmail_theme'
    }
};

// ============================================
// API ADAPTER (Easy to swap)
// ============================================
const ApiAdapter = {
    /**
     * Create a new account
     * @returns {Promise<Object>} Account object with id and address
     */
    async createAccount() {
        const response = await fetch(`${CONFIG.API_BASE}/accounts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                address: `temp${Math.random().toString(36).substring(7)}@mail.tm`,
                password: Math.random().toString(36).substring(2, 15)
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to create account: ${response.status}`);
        }

        return response.json();
    },

    /**
     * Get authentication token
     * @param {string} accountId - Account ID
     * @param {string} password - Account password
     * @returns {Promise<Object>} Token object
     */
    async getToken(accountId, password) {
        const response = await fetch(`${CONFIG.API_BASE}/accounts/${accountId}/token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                address: `${accountId}@mail.tm`,
                password: password
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to get token: ${response.status}`);
        }

        return response.json();
    },

    /**
     * Get list of messages
     * @param {string} token - Auth token
     * @returns {Promise<Array>} Array of messages
     */
    async getMessages(token) {
        const response = await fetch(`${CONFIG.API_BASE}/messages`, {
            headers: {
                'Authorization': `Bearer ${token}`,
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to get messages: ${response.status}`);
        }

        return response.json();
    },

    /**
     * Get single message details
     * @param {string} messageId - Message ID
     * @param {string} token - Auth token
     * @returns {Promise<Object>} Message object
     */
    async getMessage(messageId, token) {
        const response = await fetch(`${CONFIG.API_BASE}/messages/${messageId}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to get message: ${response.status}`);
        }

        return response.json();
    },

    /**
     * Delete account
     * @param {string} accountId - Account ID
     * @param {string} token - Auth token
     * @returns {Promise<void>}
     */
    async deleteAccount(accountId, token) {
        const response = await fetch(`${CONFIG.API_BASE}/accounts/${accountId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
            }
        });

        if (!response.ok && response.status !== 204) {
            throw new Error(`Failed to delete account: ${response.status}`);
        }
    }
};

// ============================================
// STORAGE MANAGER
// ============================================
const StorageManager = {
    /**
     * Save account data to localStorage
     * @param {Object} account - Account object
     * @param {string} token - Auth token
     */
    saveAccount(account, token) {
        localStorage.setItem(CONFIG.STORAGE_KEYS.ACCOUNT, JSON.stringify(account));
        localStorage.setItem(CONFIG.STORAGE_KEYS.TOKEN, token);
    },

    /**
     * Load account data from localStorage
     * @returns {Object|null} Account data or null
     */
    loadAccount() {
        const account = localStorage.getItem(CONFIG.STORAGE_KEYS.ACCOUNT);
        const token = localStorage.getItem(CONFIG.STORAGE_KEYS.TOKEN);
        
        if (account && token) {
            return {
                account: JSON.parse(account),
                token: token
            };
        }
        
        return null;
    },

    /**
     * Clear account data
     */
    clearAccount() {
        localStorage.removeItem(CONFIG.STORAGE_KEYS.ACCOUNT);
        localStorage.removeItem(CONFIG.STORAGE_KEYS.TOKEN);
    },

    /**
     * Save theme preference
     * @param {string} theme - 'light' or 'dark'
     */
    saveTheme(theme) {
        localStorage.setItem(CONFIG.STORAGE_KEYS.THEME, theme);
    },

    /**
     * Load theme preference
     * @returns {string} Theme preference
     */
    loadTheme() {
        return localStorage.getItem(CONFIG.STORAGE_KEYS.THEME) || 'light';
    }
};

// ============================================
// UI MANAGER
// ============================================
const UiManager = {
    /**
     * Show toast notification
     * @param {string} message - Message to display
     * @param {string} type - 'success', 'error', 'info'
     */
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    /**
     * Update email address display
     * @param {string} address - Email address
     */
    updateAddress(address) {
        document.getElementById('email-address').textContent = address;
    },

    /**
     * Copy address to clipboard
     * @param {string} address - Email address
     */
    copyAddress(address) {
        navigator.clipboard.writeText(address).then(() => {
            this.showToast('Address copied to clipboard!', 'success');
        }).catch(() => {
            this.showToast('Failed to copy address', 'error');
        });
    },

    /**
     * Update refresh status
     * @param {boolean} loading - Whether loading
     * @param {string} message - Status message
     */
    updateRefreshStatus(loading, message) {
        const spinner = document.querySelector('.spinner');
        const statusText = document.getElementById('status-text');
        
        if (loading) {
            spinner.classList.remove('hidden');
            statusText.textContent = message || 'Checking...';
        } else {
            spinner.classList.add('hidden');
            statusText.textContent = message || 'Up to date';
        }
    },

    /**
     * Render message list
     * @param {Array} messages - Array of messages
     */
    renderMessageList(messages) {
        const messageList = document.getElementById('message-list');
        
        if (messages.length === 0) {
            messageList.innerHTML = `
                <div class="empty-state">
                    <p>No messages yet. Wait for emails to arrive.</p>
                </div>
            `;
            return;
        }

        messageList.innerHTML = messages.map(msg => `
            <div class="message-item ${msg.unread ? 'unread' : ''}" data-id="${msg.id}">
                <div class="message-header">
                    <div>
                        <span class="message-sender">${this.escapeHtml(msg.from.name || msg.from.address)}</span>
                        ${msg.unread ? '<span class="badge">NEW</span>' : ''}
                    </div>
                    <span class="message-time">${this.formatDate(msg.date)}</span>
                </div>
                <div class="message-subject">${this.escapeHtml(msg.subject)}</div>
            </div>
        `).join('');

        // Add click listeners
        document.querySelectorAll('.message-item').forEach(item => {
            item.addEventListener('click', () => {
                const messageId = item.dataset.id;
                App.openMessage(messageId);
            });
        });
    },

    /**
     * Open message modal
     * @param {Object} message - Message object
     */
    openMessageModal(message) {
        const modal = document.getElementById('message-modal');
        const subject = document.getElementById('modal-subject');
        const from = document.getElementById('modal-from');
        const date = document.getElementById('modal-date');
        const body = document.getElementById('message-body');
        const otpContainer = document.getElementById('otp-container');
        const otpCode = document.getElementById('otp-code');

        subject.textContent = message.subject || 'No Subject';
        from.textContent = `From: ${message.from.name || message.from.address}`;
        date.textContent = `Date: ${this.formatDate(message.date)}`;
        
        // Render message body safely
        body.innerHTML = this.sanitizeHtml(message.text || message.html || 'No content');
        
        // Check for OTP
        const otp = this.extractOtp(message.text || '');
        if (otp) {
            otpCode.textContent = otp;
            otpContainer.classList.remove('hidden');
        } else {
            otpContainer.classList.add('hidden');
        }

        modal.classList.remove('hidden');
    },

    /**
     * Close message modal
     */
    closeModal() {
        document.getElementById('message-modal').classList.add('hidden');
    },

    /**
     * Set theme
     * @param {string} theme - 'light' or 'dark'
     */
    setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        StorageManager.saveTheme(theme);
    },

    /**
     * Toggle theme
     */
    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        this.setTheme(newTheme);
    },

    /**
     * Escape HTML special characters
     * @param {string} text - Text to escape
     * @returns {string} Escaped text
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    /**
     * Sanitize HTML content
     * @param {string} html - HTML string
     * @returns {string} Sanitized HTML
     */
    sanitizeHtml(html) {
        const div = document.createElement('div');
        div.innerHTML = html;
        
        // Remove script, style, iframe, and on* attributes
        const elements = div.querySelectorAll('script, style, iframe, [on*]');
        elements.forEach(el => el.remove());
        
        return div.innerHTML;
    },

    /**
     * Format date for display
     * @param {string} dateStr - Date string
     * @returns {string} Formatted date
     */
    formatDate(dateStr) {
        const date = new Date(dateStr);
        return date.toLocaleString();
    },

    /**
     * Extract OTP code from text
     * @param {string} text - Text to search
     * @returns {string|null} OTP code or null
     */
    extractOtp(text) {
        // Match 4-8 digit codes, optionally with dashes
        const otpRegex = /\b(\d{4,8})(?:-\d{4,8})?\b/g;
        const matches = text.match(otpRegex);
        
        if (matches) {
            // Return the first match that looks like an OTP (not a date or time)
            for (const match of matches) {
                const digits = match.replace(/-/g, '');
                if (digits.length >= 4 && digits.length <= 8) {
                    return match;
                }
            }
        }
        
        return null;
    }
};

// ============================================
// MAIN APPLICATION
// ============================================
const App = {
    account: null,
    token: null,
    refreshInterval: null,
    lastMessageCount: 0,

    /**
     * Initialize the application
     */
    async init() {
        // Load theme
        const theme = StorageManager.loadTheme();
        UiManager.setTheme(theme);

        // Try to load existing account
        const saved = StorageManager.loadAccount();
        
        if (saved) {
            this.account = saved.account;
            this.token = saved.token;
            
            // Verify token is still valid
            try {
                await this.verifyToken();
                UiManager.updateAddress(this.account.address);
                this.startAutoRefresh();
            } catch (error) {
                console.log('Token expired, creating new account');
                await this.createAndSaveAccount();
            }
        } else {
            // Create new account
            await this.createAndSaveAccount();
        }

        // Setup event listeners
        this.setupEventListeners();
    },

    /**
     * Create and save new account
     */
    async createAndSaveAccount() {
        try {
            const account = await ApiAdapter.createAccount();
            const tokenData = await ApiAdapter.getToken(account.id, account.password);
            
            this.account = account;
            this.token = tokenData.token;
            
            StorageManager.saveAccount(account, this.token);
            UiManager.updateAddress(account.address);
            
            UiManager.showToast('New address created!', 'success');
            this.startAutoRefresh();
        } catch (error) {
            console.error('Failed to create account:', error);
            UiManager.showToast('Failed to create address', 'error');
        }
    },

    /**
     * Verify token is still valid
     */
    async verifyToken() {
        const messages = await ApiAdapter.getMessages(this.token);
        return messages;
    },

    /**
     * Start automatic refresh
     */
    startAutoRefresh() {
        // Clear existing interval
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
        }

        // Fetch messages immediately
        this.fetchMessages();

        // Set up periodic refresh
        this.refreshInterval = setInterval(() => {
            if (!document.hidden) {
                this.fetchMessages();
            }
        }, CONFIG.REFRESH_INTERVAL);
    },

    /**
     * Stop automatic refresh
     */
    stopAutoRefresh() {
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
            this.refreshInterval = null;
        }
    },

    /**
     * Fetch messages from API
     */
    async fetchMessages() {
        if (!this.token) return;

        UiManager.updateRefreshStatus(true, 'Checking...');

        try {
            const messages = await ApiAdapter.getMessages(this.token);
            
            // Filter out old messages
            const now = new Date();
            const filteredMessages = messages.filter(msg => {
                const msgDate = new Date(msg.date);
                const diffMinutes = (now - msgDate) / (1000 * 60);
                return diffMinutes < CONFIG.MESSAGE_EXPIRY_MINUTES;
            });

            // Sort by date (newest first)
            filteredMessages.sort((a, b) => new Date(b.date) - new Date(a.date));

            // Check for new messages
            if (filteredMessages.length > this.lastMessageCount) {
                UiManager.showToast('New message received!', 'success');
                // Play notification sound if available
                this.playNotificationSound();
            }

            this.lastMessageCount = filteredMessages.length;
            UiManager.renderMessageList(filteredMessages);
            UiManager.updateRefreshStatus(false, `Last check: ${new Date().toLocaleTimeString()}`);

        } catch (error) {
            console.error('Failed to fetch messages:', error);
            UiManager.updateRefreshStatus(false, 'Error checking messages');
            
            // Handle specific errors
            if (error.message.includes('401')) {
                UiManager.showToast('Session expired, refreshing...', 'error');
                await this.createAndSaveAccount();
            } else if (error.message.includes('429')) {
                UiManager.showToast('Rate limit reached, waiting...', 'error');
            }
        }
    },

    /**
     * Open message detail
     * @param {string} messageId - Message ID
     */
    async openMessage(messageId) {
        try {
            const message = await ApiAdapter.getMessage(messageId, this.token);
            UiManager.openMessageModal(message);
        } catch (error) {
            console.error('Failed to load message:', error);
            UiManager.showToast('Failed to load message', 'error');
        }
    },

    /**
     * Create new address
     */
    async createNewAddress() {
        this.stopAutoRefresh();
        await this.createAndSaveAccount();
    },

    /**
     * Delete inbox
     */
    async deleteInbox() {
        if (!confirm('Are you sure you want to delete your inbox? This cannot be undone.')) {
            return;
        }

        try {
            await ApiAdapter.deleteAccount(this.account.id, this.token);
            StorageManager.clearAccount();
            this.account = null;
            this.token = null;
            this.lastMessageCount = 0;
            
            UiManager.updateAddress('Loading...');
            UiManager.renderMessageList([]);
            
            await this.createAndSaveAccount();
            UiManager.showToast('Inbox deleted and new address created', 'success');
        } catch (error) {
            console.error('Failed to delete inbox:', error);
            UiManager.showToast('Failed to delete inbox', 'error');
        }
    },

    /**
     * Setup event listeners
     */
    setupEventListeners() {
        // Copy address button
        document.getElementById('copy-btn').addEventListener('click', () => {
            if (this.account) {
                UiManager.copyAddress(this.account.address);
            }
        });

        // New address button
        document.getElementById('new-address-btn').addEventListener('click', () => {
            this.createNewAddress();
        });

        // Delete inbox button
        document.getElementById('delete-btn').addEventListener('click', () => {
            this.deleteInbox();
        });

        // Close modal button
        document.getElementById('close-modal').addEventListener('click', () => {
            UiManager.closeModal();
        });

        // Copy OTP button
        document.getElementById('copy-otp-btn').addEventListener('click', () => {
            const otpCode = document.getElementById('otp-code').textContent;
            navigator.clipboard.writeText(otpCode).then(() => {
                UiManager.showToast('OTP copied to clipboard!', 'success');
            });
        });

        // Close modal when clicking outside
        document.getElementById('message-modal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('message-modal')) {
                UiManager.closeModal();
            }
        });

        // Pause refresh when tab is hidden
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.stopAutoRefresh();
            } else {
                this.startAutoRefresh();
            }
        });

        // Handle online/offline state
        window.addEventListener('online', () => {
            UiManager.updateRefreshStatus(false, 'Back online');
            this.fetchMessages();
        });

        window.addEventListener('offline', () => {
            UiManager.updateRefreshStatus(false, 'Offline');
        });
    },

    /**
     * Play notification sound
     */
    playNotificationSound() {
        // Simple beep sound using Web Audio API
        try {
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            
            oscillator.frequency.value = 800;
            oscillator.type = 'sine';
            
            gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
            
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.1);
        } catch (error) {
            // Silently fail if audio isn't supported
        }
    }
};

// Start the application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
