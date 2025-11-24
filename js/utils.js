function getDeviceId() {
  let deviceId = localStorage.getItem('deviceId');
  if (!deviceId) {
    deviceId = 'device_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    localStorage.setItem('deviceId', deviceId);
  }
  return deviceId;
}

function getCurrentUser() {
  const userStr = localStorage.getItem('currentUser');
  return userStr ? JSON.parse(userStr) : null;
}

function setCurrentUser(user) {
  localStorage.setItem('currentUser', JSON.stringify(user));
}

function logout() {
  localStorage.removeItem('currentUser');
  window.location.href = 'index.html';
}

async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function formatTimestamp(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  
  return date.toLocaleDateString();
}

function parseContent(content) {
  let parsed = content;
  
  parsed = parsed.replace(/#(\w+)/g, '<span class="hashtag" onclick="searchHashtag(\'$1\')">#$1</span>');
  
  parsed = parsed.replace(/@(\w+)/g, '<span class="mention" onclick="viewUserProfile(\'$1\')">@$1</span>');
  
  return parsed;
}

function searchHashtag(tag) {
  window.location.href = `index.html?hashtag=${encodeURIComponent(tag)}`;
}

function viewUserProfile(username) {
  window.location.href = `profile.html?username=${encodeURIComponent(username)}`;
}

function showToast(message, type = 'info') {
  const toastContainer = document.getElementById('toastContainer') || createToastContainer();
  
  const toast = document.createElement('div');
  toast.className = `alert alert-${type} alert-dismissible fade show`;
  toast.style.cssText = 'position: fixed; top: 80px; right: 20px; z-index: 9999; min-width: 300px;';
  toast.innerHTML = `
    ${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
  `;
  
  toastContainer.appendChild(toast);
  
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function createToastContainer() {
  const container = document.createElement('div');
  container.id = 'toastContainer';
  document.body.appendChild(container);
  return container;
}

async function shareLink(url, title) {
  if (navigator.share) {
    try {
      await navigator.share({
        title: title,
        url: url
      });
    } catch (err) {
      copyToClipboard(url);
    }
  } else {
    copyToClipboard(url);
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Link copied to clipboard!', 'success');
  }).catch(() => {
    showToast('Failed to copy link', 'danger');
  });
}

function sanitizeInput(input) {
  const div = document.createElement('div');
  div.textContent = input;
  return div.innerHTML;
}

async function detectHarmfulContent(text) {
  const harmfulPatterns = [
    /\b(kill|murder|suicide|harm yourself)\b/i,
    /\b(racist|sexist|homophobic)\b/i,
    /\b(threat|terroris[mt])\b/i,
    /\b(drugs|cocaine|heroin)\b/i
  ];
  
  for (const pattern of harmfulPatterns) {
    if (pattern.test(text)) {
      return true;
    }
  }
  
  return false;
}

function getFilterDateRange(filter) {
  const now = new Date();
  let startDate;
  
  switch(filter) {
    case 'today':
      startDate = new Date(now.setHours(0, 0, 0, 0));
      break;
    case 'week':
      startDate = new Date(now.setDate(now.getDate() - 7));
      break;
    case 'month':
      startDate = new Date(now.setMonth(now.getMonth() - 1));
      break;
    case 'year':
      startDate = new Date(now.setFullYear(now.getFullYear() - 1));
      break;
    default:
      startDate = new Date(0);
  }
  
  return startDate.toISOString();
}

window.getDeviceId = getDeviceId;
window.getCurrentUser = getCurrentUser;
window.setCurrentUser = setCurrentUser;
window.logout = logout;
window.hashPassword = hashPassword;
window.formatTimestamp = formatTimestamp;
window.parseContent = parseContent;
window.searchHashtag = searchHashtag;
window.viewUserProfile = viewUserProfile;
window.showToast = showToast;
window.shareLink = shareLink;
window.copyToClipboard = copyToClipboard;
window.sanitizeInput = sanitizeInput;
window.detectHarmfulContent = detectHarmfulContent;
window.getFilterDateRange = getFilterDateRange;
