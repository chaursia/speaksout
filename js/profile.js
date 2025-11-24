let client;
let currentUser;
let profileUser;

document.addEventListener('DOMContentLoaded', async () => {
  client = initSupabase();
  currentUser = getCurrentUser();
  
  const urlParams = new URLSearchParams(window.location.search);
  const username = urlParams.get('username');
  
  if (username) {
    await loadUserProfile(username);
  } else if (currentUser) {
    await loadUserProfile(currentUser.username);
  } else {
    showToast('Please login to view profiles', 'warning');
    window.location.href = 'login.html';
  }
  
  updateNavbar();
});

function updateNavbar() {
  if (currentUser) {
    document.getElementById('navAvatar').src = `assets/avatars/${currentUser.avatar}`;
  }
}

async function loadUserProfile(username) {
  try {
    const { data: user, error } = await client
      .from('users')
      .select('*')
      .eq('username', username)
      .single();
    
    if (error || !user) {
      showToast('User not found', 'danger');
      return;
    }
    
    profileUser = user;
    displayProfile(user);
    await loadUserConfessions(user.id);
  } catch (error) {
    console.error('Error loading profile:', error);
    showToast('Error loading profile', 'danger');
  }
}

function displayProfile(user) {
  document.getElementById('profileAvatar').src = `assets/avatars/${user.avatar}`;
  document.getElementById('profileName').textContent = user.name;
  document.getElementById('profileUniversity').textContent = user.university;
  document.getElementById('profileBio').textContent = user.bio || 'No bio yet';
  
  const socialLinksDiv = document.getElementById('socialLinks');
  socialLinksDiv.innerHTML = '';
  
  if (user.instagram) {
    socialLinksDiv.innerHTML += `<a href="https://instagram.com/${user.instagram}" target="_blank" class="btn btn-sm btn-outline-primary"><i class="bi bi-instagram"></i></a>`;
  }
  if (user.whatsapp) {
    socialLinksDiv.innerHTML += `<a href="https://wa.me/${user.whatsapp}" target="_blank" class="btn btn-sm btn-outline-success"><i class="bi bi-whatsapp"></i></a>`;
  }
  if (user.arattai) {
    socialLinksDiv.innerHTML += `<a href="#" class="btn btn-sm btn-outline-info"><i class="bi bi-chat"></i> Arattai</a>`;
  }
  
  const isOwnProfile = currentUser && currentUser.id === user.id;
  if (!isOwnProfile) {
    document.getElementById('editBtn').classList.add('d-none');
  } else {
    document.getElementById('messageBtn').classList.add('d-none');
  }
}

async function loadUserConfessions(userId) {
  try {
    const { data: confessions, error } = await client
      .from('confessions')
      .select('*, users(name, username, university, avatar)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    
    const confessionsHtml = confessions && confessions.length > 0
      ? confessions.map(confession => createConfessionCard(confession)).join('')
      : '<p class="text-center text-muted">No confessions yet</p>';
    
    document.getElementById('userConfessions').innerHTML = confessionsHtml;
  } catch (error) {
    console.error('Error loading confessions:', error);
  }
}

function createConfessionCard(confession) {
  const isOwner = currentUser && currentUser.id === confession.user_id;
  
  return `
    <div class="confession-card">
      <div class="confession-header">
        <img src="assets/avatars/${confession.users.avatar}" class="confession-avatar" alt="${confession.users.name}">
        <div class="confession-user-info">
          <div class="confession-username">${confession.users.name}</div>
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
              <li><a class="dropdown-item" onclick="editConfession('${confession.id}', '${confession.content.replace(/'/g, "\\'")}')"><i class="bi bi-pencil"></i> Edit</a></li>
              <li><a class="dropdown-item text-danger" onclick="deleteConfession('${confession.id}')"><i class="bi bi-trash"></i> Delete</a></li>
            </ul>
          </div>
        ` : ''}
      </div>
      <div class="confession-content">${parseContent(confession.content)}</div>
      <div class="confession-actions">
        <button class="action-btn">
          <i class="bi bi-heart"></i>
          <span>${confession.likes || 0}</span>
        </button>
        <button class="action-btn" onclick="shareConfession('${confession.id}')">
          <i class="bi bi-share"></i>
          Share
        </button>
      </div>
    </div>
  `;
}

function toggleEditMode() {
  const editCard = document.getElementById('editCard');
  editCard.classList.toggle('d-none');
  
  if (!editCard.classList.contains('d-none')) {
    document.getElementById('editName').value = profileUser.name;
    document.getElementById('editUniversity').value = profileUser.university;
    document.getElementById('editBio').value = profileUser.bio || '';
    document.getElementById('editInstagram').value = profileUser.instagram || '';
    document.getElementById('editWhatsapp').value = profileUser.whatsapp || '';
    document.getElementById('editArattai').value = profileUser.arattai || '';
    
    document.querySelectorAll('.avatar-option').forEach(el => {
      if (el.dataset.avatar === profileUser.avatar) {
        el.classList.add('selected');
      } else {
        el.classList.remove('selected');
      }
    });
  }
}

async function saveProfile(event) {
  event.preventDefault();
  
  const name = document.getElementById('editName').value.trim();
  const university = document.getElementById('editUniversity').value.trim();
  const bio = document.getElementById('editBio').value.trim();
  const instagram = document.getElementById('editInstagram').value.trim();
  const whatsapp = document.getElementById('editWhatsapp').value.trim();
  const arattai = document.getElementById('editArattai').value.trim();
  const avatar = document.querySelector('.avatar-option.selected')?.dataset.avatar || profileUser.avatar;
  
  try {
    const { error } = await client
      .from('users')
      .update({
        name,
        university,
        bio,
        instagram,
        whatsapp,
        arattai,
        avatar
      })
      .eq('id', currentUser.id);
    
    if (error) throw error;
    
    const updatedUser = {
      ...currentUser,
      name,
      university,
      bio,
      instagram,
      whatsapp,
      arattai,
      avatar
    };
    setCurrentUser(updatedUser);
    
    showToast('Profile updated successfully!', 'success');
    toggleEditMode();
    await loadUserProfile(currentUser.username);
  } catch (error) {
    console.error('Error updating profile:', error);
    showToast('Error updating profile', 'danger');
  }
}

function selectAvatar(element) {
  document.querySelectorAll('.avatar-option').forEach(el => {
    el.classList.remove('selected');
  });
  element.classList.add('selected');
}

function shareProfile() {
  const url = `${window.location.origin}/profile.html?username=${profileUser.username}`;
  shareLink(url, `Check out ${profileUser.name}'s profile on SpeakOut`);
}

function startChat() {
  if (!currentUser) {
    showToast('Please login to send messages', 'warning');
    return;
  }
  window.location.href = `chat.html?user=${profileUser.username}`;
}

async function shareConfession(confessionId) {
  const url = `${window.location.origin}/confession.html?id=${confessionId}`;
  await shareLink(url, 'Check out this confession on SpeakOut');
}

async function editConfession(confessionId, currentContent) {
  const newContent = prompt('Edit your confession:', currentContent);
  if (newContent && newContent.trim()) {
    try {
      await client
        .from('confessions')
        .update({ content: sanitizeInput(newContent.trim()) })
        .eq('id', confessionId);
      
      showToast('Confession updated!', 'success');
      await loadUserConfessions(currentUser.id);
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
      await loadUserConfessions(currentUser.id);
    } catch (error) {
      console.error('Error deleting confession:', error);
      showToast('Error deleting confession', 'danger');
    }
  }
}

window.toggleEditMode = toggleEditMode;
window.saveProfile = saveProfile;
window.selectAvatar = selectAvatar;
window.shareProfile = shareProfile;
window.startChat = startChat;
window.shareConfession = shareConfession;
window.editConfession = editConfession;
window.deleteConfession = deleteConfession;
