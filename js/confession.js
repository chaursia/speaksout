let client;
let currentUser;

document.addEventListener('DOMContentLoaded', async () => {
  client = initSupabase();
  currentUser = getCurrentUser();
  
  const urlParams = new URLSearchParams(window.location.search);
  const confessionId = urlParams.get('id');
  
  if (confessionId) {
    await loadConfession(confessionId);
  } else {
    showToast('Confession not found', 'danger');
    window.location.href = 'index.html';
  }
});

async function loadConfession(confessionId) {
  try {
    const { data: confession, error } = await client
      .from('confessions')
      .select('*, users(id, name, username, university, avatar)')
      .eq('id', confessionId)
      .single();
    
    if (error || !confession) {
      showToast('Confession not found', 'danger');
      setTimeout(() => window.location.href = 'index.html', 1500);
      return;
    }
    
    displayConfession(confession);
  } catch (error) {
    console.error('Error loading confession:', error);
    showToast('Error loading confession', 'danger');
  }
}

function displayConfession(confession) {
  const isOwner = currentUser && currentUser.id === confession.user_id;
  
  const html = `
    <div class="confession-card">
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
      </div>
      <div class="confession-content" style="font-size: 1.1rem; line-height: 1.8;">
        ${parseContent(confession.content)}
      </div>
      <div class="confession-actions">
        <button class="action-btn" onclick="toggleLike('${confession.id}', this)">
          <i class="bi bi-heart"></i>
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
  
  document.getElementById('confessionDetail').innerHTML = html;
}

async function toggleLike(confessionId, button) {
  if (!currentUser) {
    showToast('Please login to like confessions', 'warning');
    return;
  }
  
  try {
    const { data: existingLike } = await client
      .from('likes')
      .select()
      .eq('user_id', currentUser.id)
      .eq('confession_id', confessionId)
      .single();
    
    if (existingLike) {
      await client.from('likes').delete().eq('id', existingLike.id);
      await client.rpc('decrement_likes', { confession_id: confessionId });
      button.classList.remove('liked');
      button.querySelector('i').classList.replace('bi-heart-fill', 'bi-heart');
    } else {
      await client.from('likes').insert([{
        user_id: currentUser.id,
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
  if (!currentUser) {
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

window.toggleLike = toggleLike;
window.shareConfession = shareConfession;
window.reportConfession = reportConfession;
