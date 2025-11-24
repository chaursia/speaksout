let client;
let currentUser;
let selectedUser = null;
let messageSubscription = null;

document.addEventListener('DOMContentLoaded', async () => {
  client = initSupabase();
  currentUser = getCurrentUser();
  
  if (!currentUser) {
    showToast('Please login to use chat', 'warning');
    setTimeout(() => window.location.href = 'login.html', 1500);
    return;
  }
  
  document.getElementById('navAvatar').src = `assets/avatars/${currentUser.avatar}`;
  
  const urlParams = new URLSearchParams(window.location.search);
  const username = urlParams.get('user');
  
  await loadChatUsers();
  
  if (username) {
    const { data: user } = await client
      .from('users')
      .select('*')
      .eq('username', username)
      .single();
    
    if (user) {
      selectUser(user);
    }
  }
});

async function loadChatUsers() {
  try {
    const { data: messages } = await client
      .from('messages')
      .select('*, from_user:users!messages_from_user_id_fkey(id, name, username, avatar), to_user:users!messages_to_user_id_fkey(id, name, username, avatar)')
      .or(`from_user_id.eq.${currentUser.id},to_user_id.eq.${currentUser.id}`)
      .order('created_at', { ascending: false });
    
    if (!messages || messages.length === 0) {
      document.getElementById('chatUsersList').innerHTML = '<p class="text-center text-muted p-3">No conversations yet</p>';
      return;
    }
    
    const userMap = new Map();
    messages.forEach(msg => {
      const otherUser = msg.from_user_id === currentUser.id ? msg.to_user : msg.from_user;
      if (otherUser && !userMap.has(otherUser.id)) {
        userMap.set(otherUser.id, otherUser);
      }
    });
    
    const usersHtml = Array.from(userMap.values()).map(user => `
      <div class="chat-user-item" onclick='selectUserById("${user.id}")'>
        <img src="assets/avatars/${user.avatar}" class="rounded-circle" width="40" height="40">
        <div>
          <strong>${user.name}</strong>
          <div class="text-muted small">@${user.username}</div>
        </div>
      </div>
    `).join('');
    
    document.getElementById('chatUsersList').innerHTML = usersHtml;
  } catch (error) {
    console.error('Error loading chat users:', error);
  }
}

async function searchUsers() {
  const query = document.getElementById('searchUsers').value.trim();
  
  if (!query) {
    await loadChatUsers();
    return;
  }
  
  try {
    const { data: users } = await client
      .from('users')
      .select('*')
      .ilike('username', `%${query}%`)
      .neq('id', currentUser.id)
      .limit(10);
    
    if (!users || users.length === 0) {
      document.getElementById('chatUsersList').innerHTML = '<p class="text-center text-muted p-3">No users found</p>';
      return;
    }
    
    const usersHtml = users.map(user => `
      <div class="chat-user-item" onclick='selectUserById("${user.id}")'>
        <img src="assets/avatars/${user.avatar}" class="rounded-circle" width="40" height="40">
        <div>
          <strong>${user.name}</strong>
          <div class="text-muted small">@${user.username}</div>
        </div>
      </div>
    `).join('');
    
    document.getElementById('chatUsersList').innerHTML = usersHtml;
  } catch (error) {
    console.error('Error searching users:', error);
  }
}

async function selectUserById(userId) {
  try {
    const { data: user } = await client
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    
    if (user) {
      selectUser(user);
    }
  } catch (error) {
    console.error('Error selecting user:', error);
  }
}

async function selectUser(user) {
  selectedUser = user;
  
  document.querySelectorAll('.chat-user-item').forEach(el => {
    el.classList.remove('active');
  });
  
  const chatMessagesDiv = document.getElementById('chatMessages');
  chatMessagesDiv.innerHTML = `
    <div class="border-bottom p-3">
      <div class="d-flex align-items-center gap-2">
        <img src="assets/avatars/${user.avatar}" class="rounded-circle" width="40" height="40">
        <div>
          <strong>${user.name}</strong>
          <div class="text-muted small">@${user.username}</div>
        </div>
      </div>
    </div>
    <div class="messages-container" id="messagesContainer"></div>
    <div class="message-input-container">
      <input type="text" class="form-control" id="messageInput" placeholder="Type a message..." onkeypress="handleMessageKeyPress(event)">
      <button class="btn btn-primary" onclick="sendMessage()">
        <i class="bi bi-send"></i>
      </button>
    </div>
  `;
  
  await loadMessages();
  subscribeToMessages();
}

async function loadMessages() {
  if (!selectedUser) return;
  
  try {
    const { data: messages } = await client
      .from('messages')
      .select('*')
      .or(`and(from_user_id.eq.${currentUser.id},to_user_id.eq.${selectedUser.id}),and(from_user_id.eq.${selectedUser.id},to_user_id.eq.${currentUser.id})`)
      .order('created_at', { ascending: true });
    
    const messagesHtml = messages && messages.length > 0
      ? messages.map(msg => createMessageElement(msg)).join('')
      : '<p class="text-center text-muted">No messages yet. Start the conversation!</p>';
    
    const container = document.getElementById('messagesContainer');
    if (container) {
      container.innerHTML = messagesHtml;
      container.scrollTop = container.scrollHeight;
    }
    
    await markMessagesAsRead();
  } catch (error) {
    console.error('Error loading messages:', error);
  }
}

function createMessageElement(message) {
  const isSent = message.from_user_id === currentUser.id;
  return `
    <div class="message ${isSent ? 'sent' : ''}">
      <div class="message-bubble">
        ${parseContent(message.content)}
        <div class="text-muted small mt-1">${formatTimestamp(message.created_at)}</div>
      </div>
    </div>
  `;
}

async function sendMessage() {
  if (!selectedUser) return;
  
  const input = document.getElementById('messageInput');
  const content = input.value.trim();
  
  if (!content) return;
  
  try {
    const { error } = await client
      .from('messages')
      .insert([{
        from_user_id: currentUser.id,
        to_user_id: selectedUser.id,
        content: sanitizeInput(content),
        read: false
      }]);
    
    if (error) throw error;
    
    input.value = '';
    await loadMessages();
  } catch (error) {
    console.error('Error sending message:', error);
    showToast('Error sending message', 'danger');
  }
}

function handleMessageKeyPress(event) {
  if (event.key === 'Enter') {
    sendMessage();
  }
}

async function markMessagesAsRead() {
  if (!selectedUser) return;
  
  try {
    await client
      .from('messages')
      .update({ read: true })
      .eq('from_user_id', selectedUser.id)
      .eq('to_user_id', currentUser.id)
      .eq('read', false);
  } catch (error) {
    console.error('Error marking messages as read:', error);
  }
}

function subscribeToMessages() {
  if (messageSubscription) {
    messageSubscription.unsubscribe();
  }
  
  if (!selectedUser) return;
  
  messageSubscription = client
    .channel('messages')
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'messages',
      filter: `to_user_id=eq.${currentUser.id}`
    }, payload => {
      if (payload.new.from_user_id === selectedUser.id) {
        loadMessages();
      }
    })
    .subscribe();
}

function generateChatLink() {
  const url = `${window.location.origin}/chat.html?user=${currentUser.username}`;
  shareLink(url, 'Chat with me on SpeakOut');
}

window.searchUsers = searchUsers;
window.selectUserById = selectUserById;
window.sendMessage = sendMessage;
window.handleMessageKeyPress = handleMessageKeyPress;
window.generateChatLink = generateChatLink;
