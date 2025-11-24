const SUPABASE_URL = 'https://xrkltpomwporawoaewsm.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhya2x0cG9td3BvcmF3b2Fld3NtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk5MDY5MzcsImV4cCI6MjA3NTQ4MjkzN30.t3wTFmYA5TLn60E_QSaMxb2za9cwWv8lxV35_z4G2-s';

let supabaseClient;

function initSupabase() {
  if (typeof supabase === 'undefined') {
    console.error('Supabase library not loaded');
    return null;
  }
  
  if (!supabaseClient) {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  
  return supabaseClient;
}

async function checkDatabaseTables() {
  const client = initSupabase();
  if (!client) return;
  
  try {
    const { data: usersCheck } = await client.from('users').select('count').limit(1);
    const { data: confessionsCheck } = await client.from('confessions').select('count').limit(1);
    const { data: messagesCheck } = await client.from('messages').select('count').limit(1);
    
    console.log('Database tables are accessible');
  } catch (error) {
    console.warn('Some database tables may not exist yet:', error.message);
    console.log('Please create the following tables in Supabase:');
    console.log(`
      -- Users table
      CREATE TABLE users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        username TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        university TEXT,
        bio TEXT,
        avatar TEXT,
        device_id TEXT UNIQUE,
        password_hash TEXT NOT NULL,
        instagram TEXT,
        whatsapp TEXT,
        arattai TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- Confessions table
      CREATE TABLE confessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        likes INTEGER DEFAULT 0,
        reports INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- Likes table
      CREATE TABLE likes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        confession_id UUID REFERENCES confessions(id) ON DELETE CASCADE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(user_id, confession_id)
      );

      -- Messages table
      CREATE TABLE messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        from_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        to_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- Create indexes
      CREATE INDEX idx_confessions_created_at ON confessions(created_at DESC);
      CREATE INDEX idx_messages_users ON messages(from_user_id, to_user_id);
      CREATE INDEX idx_messages_created_at ON messages(created_at DESC);
    `);
  }
}

if (typeof window !== 'undefined') {
  window.initSupabase = initSupabase;
  window.supabaseClient = null;
}
