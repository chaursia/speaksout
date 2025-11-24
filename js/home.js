let client;
let currentFilter = 'all';
let currentPage = 0;
const PAGE_SIZE = 10;
let isLoading = false;
let hasMore = true;
let observer = null;

document.addEventListener('DOMContentLoaded', async () => {
  client = initSupabase();
  await checkDatabaseTables();
  
  checkAuth();
  loadStats();
  loadLeaderboard();
  loadTrendingHashtags();
  loadConfessions();
  loadTrendingConfessions();
  setupInfiniteScroll();
  
  const confessionText = document.getElementById('confessionText');
  const postButton = document.getElementById('postButton');
  
  confessionText.addEventListener('input', () => {
    if (confessionText.value.trim()) {
      postButton.classList.remove('d-none');
    } else {
      postButton.classList.add('d-none');
    }
  });
});

function setupInfiniteScroll() {
  const sentinel = document.getElementById('scrollSentinel');
  if (!sentinel) return;
  
  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !isLoading && hasMore) {
          loadMoreConfessions();
        }
      });
    },
    {
      root: null,
      rootMargin: '100px',
      threshold: 0.1
    }
  );
  
  observer.observe(sentinel);
}

function checkAuth() {
  const user = getCurrentUser();
  const authButtons = document.getElementById('authButtons');
  const profileDropdown = document.getElementById('profileDropdown');
  const userProfileCard = document.getElementById('userProfileCard');
  const confessionInputSection = document.getElementById('confessionInputSection');
  
  if (user) {
    authButtons.classList.add('d-none');
    profileDropdown.classList.remove('d-none');
    userProfileCard.classList.remove('d-none');
    
    document.getElementById('navAvatar').src = `assets/avatars/${user.avatar}`;
    document.getElementById('userAvatar').src = `assets/avatars/${user.avatar}`;
    document.getElementById('userName').textContent = user.name;
    document.getElementById('userUsername').textContent = `@${user.username}`;
    document.getElementById('userUniversity').textContent = user.university;
  } else {
    authButtons.classList.remove('d-none');
    profileDropdown.classList.add('d-none');
    confessionInputSection.innerHTML = '<p class="text-center text-muted">Please <a href="login.html">login</a> to post confessions</p>';
  }
}

async function loadStats() {
  if (!client) return;
  
  try {
    const { count: totalConfessions } = await client.from('confessions').select('*', { count: 'exact', head: true });
    const { count: totalUsers } = await client.from('users').select('*', { count: 'exact', head: true });
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { count: activeToday } = await client
      .from('confessions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', today.toISOString());
    
    document.getElementById('totalConfessions').textContent = totalConfessions || 0;
    document.getElementById('totalUsers').textContent = totalUsers || 0;
    document.getElementById('activeToday').textContent = activeToday || 0;
  } catch (error) {
    console.error('Error loading stats:', error);
  }
}

async function loadLeaderboard() {
  if (!client) return;
  
  try {
    const { data: confessions } = await client
      .from('confessions')
      .select('*, users(university)')
      .order('created_at', { ascending: false });
    
    if (!confessions) return;
    
    const universityCount = {};
    confessions.forEach(confession => {
      const uni = confession.users?.university || 'Unknown';
      universityCount[uni] = (universityCount[uni] || 0) + 1;
    });
    
    const sorted = Object.entries(universityCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    
    const leaderboardHtml = sorted.map(([uni, count], index) => `
      <div class="trending-item">
        <div class="d-flex justify-content-between align-items-center">
          <div>
            <span class="badge bg-primary me-2">#${index + 1}</span>
            <strong>${uni}</strong>
          </div>
          <span class="text-muted">${count}</span>
        </div>
      </div>
    `).join('');
    
    document.getElementById('leaderboardList').innerHTML = leaderboardHtml || '<p class="text-muted">No data yet</p>';
  } catch (error) {
    console.error('Error loading leaderboard:', error);
  }
}

async function loadTrendingHashtags() {
  if (!client) return;
  
  try {
    const { data: confessions } = await client
      .from('confessions')
      .select('content')
      .order('created_at', { ascending: false })
      .limit(100);
    
    if (!confessions) return;
    
    const hashtagCount = {};
    confessions.forEach(confession => {
      const hashtags = confession.content.match(/#\w+/g) || [];
      hashtags.forEach(tag => {
        hashtagCount[tag] = (hashtagCount[tag] || 0) + 1;
      });
    });
    
    const sorted = Object.entries(hashtagCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    
    const hashtagsHtml = sorted.map(([tag, count]) => `
      <div class="trending-item" onclick="searchHashtag('${tag.substring(1)}')">
        <div class="trending-hashtag">${tag}</div>
        <div class="trending-count">${count} confessions</div>
      </div>
    `).join('');
    
    document.getElementById('trendingHashtags').innerHTML = hashtagsHtml || '<p class="text-muted">No trending hashtags</p>';
  } catch (error) {
    console.error('Error loading trending hashtags:', error);
  }
}

async function loadConfessions() {
  if (!client || isLoading) return;
  
  isLoading = true;
  const loadingIndicator = document.getElementById('loadingIndicator');
  if (currentPage > 0 && loadingIndicator) {
    loadingIndicator.style.display = 'block';
  }
  
  const urlParams = new URLSearchParams(window.location.search);
  const hashtag = urlParams.get('hashtag');
  
  try {
    let query = client
      .from('confessions')
      .select('*, users(id, name, username, university, avatar)')
      .order('created_at', { ascending: false })
      .range(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE - 1);
    
    if (currentFilter !== 'all') {
      const startDate = getFilterDateRange(currentFilter);
      query = query.gte('created_at', startDate);
    }
    
    const { data: confessions, error } = await query;
    
    if (error) throw error;
    
    const rawConfessions = confessions || [];
    
    if (rawConfessions.length < PAGE_SIZE) {
      hasMore = false;
      if (observer && document.getElementById('scrollSentinel')) {
        observer.unobserve(document.getElementById('scrollSentinel'));
      }
    }
    
    let filteredConfessions = rawConfessions;
    
    if (hashtag) {
      filteredConfessions = rawConfessions.filter(c => 
        c.content.includes(`#${hashtag}`)
      );
    }
    
    const feedHtml = filteredConfessions.map(confession => createConfessionCard(confession)).join('');
    
    if (currentPage === 0) {
      document.getElementById('confessionsFeed').innerHTML = feedHtml || '<p class="text-center text-muted">No confessions yet. Be the first to share!</p>';
    } else {
      document.getElementById('confessionsFeed').innerHTML += feedHtml;
    }
  } catch (error) {
    console.error('Error loading confessions:', error);
    showToast('Error loading confessions', 'danger');
  } finally {
    isLoading = false;
    if (loadingIndicator) {
      loadingIndicator.style.display = 'none';
    }
  }
}

async function loadTrendingConfessions() {
  if (!client) return;
  
  try {
    const { data: confessions } = await client
      .from('confessions')
      .select('*, users(name, username, avatar)')
      .order('likes', { ascending: false })
      .limit(5);
    
    if (!confessions || confessions.length === 0) {
      document.getElementById('trendingList').innerHTML = '<p class="text-muted">No trending confessions</p>';
      return;
    }
    
    const trendingHtml = confessions.map(confession => `
      <div class="trending-item" onclick="window.location.href='confession.html?id=${confession.id}'">
        <div class="d-flex align-items-center gap-2 mb-2">
          <img src="assets/avatars/${confession.users.avatar}" class="rounded-circle" width="30" height="30">
          <strong>${confession.users.name}</strong>
        </div>
        <p class="text-muted small mb-1">${confession.content.substring(0, 100)}...</p>
        <small class="text-muted">❤️ ${confession.likes} likes</small>
      </div>
    `).join('');
    
    document.getElementById('trendingList').innerHTML = trendingHtml;
  } catch (error) {
    console.error('Error loading trending:', error);
  }
}

function createConfessionCard(confession) {
  const user = getCurrentUser();
  const isLiked = false;
  const isOwner = user && user.id === confession.user_id;
  
  return `
    <div class="confession-card" data-confession-id="${confession.id}">
      <div class="confession-header">
        <img src="assets/avatars/${confession.users.avatar}" class="confession-avatar" alt="${confession.users.name}">
        <div class="confession-user-info">
          <div class="confession-username">
            <a href="profile.html?username=${confession.users.username}" style="text-decoration: none; color: inherit;">
              ${confession.users.name}
            </a>
          </div>
          <div class="confession-meta">
            ${confession.users.university} • ${formatTimestamp(confession.created_at)}
          </div>
        </div>
        ${isOwner ? `
          <div class="dropdown">
            <button class="btn btn-sm" data-bs-toggle="dropdown">
              <i class="bi bi-three-dots"></i>
            </button>
            <ul class="dropdown-menu">
              <li><a class="dropdown-item" onclick="editConfession('${confession.id}')"><i class="bi bi-pencil"></i> Edit</a></li>
              <li><a class="dropdown-item text-danger" onclick="deleteConfession('${confession.id}')"><i class="bi bi-trash"></i> Delete</a></li>
            </ul>
          </div>
        ` : ''}
      </div>
      <div class="confession-content">${parseContent(confession.content)}</div>
      <div class="confession-actions">
        <button class="action-btn ${isLiked ? 'liked' : ''}" onclick="toggleLike('${confession.id}', this)">
          <i class="bi ${isLiked ? 'bi-heart-fill' : 'bi-heart'}"></i>
          <span>${confession.likes || 0}</span>
        </button>
        <button class="action-btn" onclick="shareConfession('${confession.id}')">
          <i class="bi bi-share"></i>
          Share
        </button>
        <button class="action-btn" onclick="reportConfession('${confession.id}')">
          <i class="bi bi-flag"></i>
          Report
        </button>
      </div>
    </div>
  `;
}

async function postConfession() {
  const user = getCurrentUser();
  if (!user) {
    showToast('Please login to post confessions', 'warning');
    return;
  }
  
  const content = document.getElementById('confessionText').value.trim();
  if (!content) {
    showToast('Please write something', 'warning');
    return;
  }
  
  const isHarmful = await detectHarmfulContent(content);
  if (isHarmful) {
    showToast('Your confession contains inappropriate content', 'danger');
    return;
  }
  
  try {
    const { data, error } = await client
      .from('confessions')
      .insert([{
        user_id: user.id,
        content: sanitizeInput(content),
        likes: 0,
        reports: 0
      }])
      .select();
    
    if (error) throw error;
    
    showToast('Confession posted successfully!', 'success');
    document.getElementById('confessionText').value = '';
    document.getElementById('postButton').classList.add('d-none');
    
    currentPage = 0;
    hasMore = true;
    
    const sentinel = document.getElementById('scrollSentinel');
    if (observer && sentinel) {
      observer.observe(sentinel);
    }
    
    await loadConfessions();
    await loadStats();
  } catch (error) {
    console.error('Error posting confession:', error);
    showToast('Error posting confession', 'danger');
  }
}

async function toggleLike(confessionId, button) {
  const user = getCurrentUser();
  if (!user) {
    showToast('Please login to like confessions', 'warning');
    return;
  }
  
  try {
    const { data: existingLike } = await client
      .from('likes')
      .select()
      .eq('user_id', user.id)
      .eq('confession_id', confessionId)
      .single();
    
    if (existingLike) {
      await client.from('likes').delete().eq('id', existingLike.id);
      await client.rpc('decrement_likes', { confession_id: confessionId });
      button.classList.remove('liked');
      button.querySelector('i').classList.replace('bi-heart-fill', 'bi-heart');
    } else {
      await client.from('likes').insert([{
        user_id: user.id,
        confession_id: confessionId
      }]);
      await client.rpc('increment_likes', { confession_id: confessionId });
      button.classList.add('liked');
      button.querySelector('i').classList.replace('bi-heart', 'bi-heart-fill');
    }
    
    const span = button.querySelector('span');
    const currentLikes = parseInt(span.textContent);
    span.textContent = existingLike ? currentLikes - 1 : currentLikes + 1;
  } catch (error) {
    console.error('Error toggling like:', error);
  }
}

async function shareConfession(confessionId) {
  const url = `${window.location.origin}/confession.html?id=${confessionId}`;
  await shareLink(url, 'Check out this confession on SpeakOut');
}

async function reportConfession(confessionId) {
  const user = getCurrentUser();
  if (!user) {
    showToast('Please login to report confessions', 'warning');
    return;
  }
  
  if (confirm('Are you sure you want to report this confession?')) {
    try {
      await client.rpc('increment_reports', { confession_id: confessionId });
      showToast('Confession reported. Thank you for keeping our community safe.', 'success');
    } catch (error) {
      console.error('Error reporting confession:', error);
      showToast('Error reporting confession', 'danger');
    }
  }
}

async function editConfession(confessionId) {
  const newContent = prompt('Edit your confession:');
  if (newContent && newContent.trim()) {
    try {
      await client
        .from('confessions')
        .update({ content: sanitizeInput(newContent.trim()) })
        .eq('id', confessionId);
      
      showToast('Confession updated!', 'success');
      currentPage = 0;
      await loadConfessions();
    } catch (error) {
      console.error('Error editing confession:', error);
      showToast('Error updating confession', 'danger');
    }
  }
}

async function deleteConfession(confessionId) {
  if (confirm('Are you sure you want to delete this confession?')) {
    try {
      await client.from('confessions').delete().eq('id', confessionId);
      showToast('Confession deleted', 'success');
      currentPage = 0;
      await loadConfessions();
    } catch (error) {
      console.error('Error deleting confession:', error);
      showToast('Error deleting confession', 'danger');
    }
  }
}

function filterConfessions() {
  currentFilter = document.getElementById('filterSelect').value;
  currentPage = 0;
  hasMore = true;
  document.getElementById('confessionsFeed').innerHTML = '';
  
  const sentinel = document.getElementById('scrollSentinel');
  if (observer && sentinel) {
    observer.observe(sentinel);
  }
  
  loadConfessions();
}

function loadMoreConfessions() {
  if (!isLoading && hasMore) {
    currentPage++;
    loadConfessions();
  }
}

function shareMyProfile() {
  const user = getCurrentUser();
  if (!user) return;
  
  const url = `${window.location.origin}/profile.html?username=${user.username}`;
  shareLink(url, `Check out my profile on SpeakOut - ${user.name}`);
}

window.postConfession = postConfession;
window.toggleLike = toggleLike;
window.shareConfession = shareConfession;
window.reportConfession = reportConfession;
window.editConfession = editConfession;
window.deleteConfession = deleteConfession;
window.filterConfessions = filterConfessions;
window.shareMyProfile = shareMyProfile;
