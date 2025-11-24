let client;

document.addEventListener('DOMContentLoaded', () => {
  client = initSupabase();
  checkAutoLogin();
});

async function checkAutoLogin() {
  const deviceId = getDeviceId();
  const currentUser = getCurrentUser();
  
  if (currentUser) {
    window.location.href = 'index.html';
    return;
  }
  
  if (!client) return;
  
  try {
    const { data: user } = await client
      .from('users')
      .select('*')
      .eq('device_id', deviceId)
      .single();
    
    if (user) {
      setCurrentUser(user);
      window.location.href = 'index.html';
    }
  } catch (error) {
    console.log('No auto-login available');
  }
}

async function handleSignup(event) {
  event.preventDefault();
  
  const name = document.getElementById('name').value.trim();
  const username = document.getElementById('username').value.trim();
  const university = document.getElementById('university').value.trim();
  const password = document.getElementById('password').value;
  const avatar = document.getElementById('selectedAvatar').value;
  const deviceId = getDeviceId();
  
  if (!name || !username || !university || !password) {
    showToast('Please fill in all fields', 'warning');
    return;
  }
  
  try {
    const { data: existingUser } = await client
      .from('users')
      .select('username')
      .eq('username', username)
      .single();
    
    if (existingUser) {
      showToast('Username already exists', 'danger');
      return;
    }
    
    const passwordHash = await hashPassword(password);
    
    const { data: newUser, error } = await client
      .from('users')
      .insert([{
        name,
        username,
        university,
        password_hash: passwordHash,
        avatar,
        device_id: deviceId,
        bio: ''
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    setCurrentUser(newUser);
    showToast('Account created successfully!', 'success');
    
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 1000);
  } catch (error) {
    console.error('Signup error:', error);
    showToast('Error creating account', 'danger');
  }
}

async function handleLogin(event) {
  event.preventDefault();
  
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  
  if (!username || !password) {
    showToast('Please fill in all fields', 'warning');
    return;
  }
  
  try {
    const passwordHash = await hashPassword(password);
    
    const { data: user, error } = await client
      .from('users')
      .select('*')
      .eq('username', username)
      .eq('password_hash', passwordHash)
      .single();
    
    if (error || !user) {
      showToast('Invalid username or password', 'danger');
      return;
    }
    
    const deviceId = getDeviceId();
    await client
      .from('users')
      .update({ device_id: deviceId })
      .eq('id', user.id);
    
    user.device_id = deviceId;
    setCurrentUser(user);
    
    showToast('Login successful!', 'success');
    
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 1000);
  } catch (error) {
    console.error('Login error:', error);
    showToast('Error logging in', 'danger');
  }
}

function selectAvatar(element) {
  document.querySelectorAll('.avatar-option').forEach(el => {
    el.classList.remove('selected');
  });
  
  element.classList.add('selected');
  document.getElementById('selectedAvatar').value = element.dataset.avatar;
}

window.handleSignup = handleSignup;
window.handleLogin = handleLogin;
window.selectAvatar = selectAvatar;
