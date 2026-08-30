// ============================================
// auth.js — Frontend Authentication Helpers
// ============================================
// This file contains functions for:
//   - Signing up a new user
//   - Logging in an existing user
//   - Logging out
//   - Checking if a user is currently logged in
//   - Saving/reading the JWT from localStorage

// ── Backend URL ─────────────────────────────
// Change this if your backend runs on a different port or domain
const API_URL = 'http://localhost:3000';

// ── signup(username, email, password) ────────
// Sends a POST to /auth/signup
// Returns: { success: true/false, message: "..." }
async function signup(username, email, password) {
  try {
    const response = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });

    const data = await response.json();

    if (response.ok) {
      // Save JWT token and username to localStorage
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.username);
      return { success: true };
    } else {
      return { success: false, message: data.message || 'Signup failed.' };
    }
  } catch (err) {
    // Network error (backend not running, etc.)
    return { success: false, message: 'Cannot reach server. Is the backend running?' };
  }
}

// ── login(email, password) ────────────────────
// Sends a POST to /auth/login
// Returns: { success: true/false, message: "..." }
async function login(email, password) {
  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (response.ok) {
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.username);
      return { success: true };
    } else {
      return { success: false, message: data.message || 'Login failed.' };
    }
  } catch (err) {
    return { success: false, message: 'Cannot reach server. Is the backend running?' };
  }
}

// ── logout() ─────────────────────────────────
// Clears saved credentials and goes to login page
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  window.location.href = 'login.html';
}

// ── isLoggedIn() ─────────────────────────────
// Returns true if a token is stored
function isLoggedIn() {
  return !!localStorage.getItem('token');
}

// ── getToken() ───────────────────────────────
function getToken() {
  return localStorage.getItem('token');
}

// ── getUsername() ────────────────────────────
function getUsername() {
  return localStorage.getItem('username') || 'Player';
}

// ── saveScore(score) ─────────────────────────
// POSTs the final score to the backend with the JWT token
// Only works if user is logged in
async function saveScore(score) {
  const token = getToken();
  if (!token) return { success: false, message: 'Not logged in.' };

  try {
    const response = await fetch(`${API_URL}/score`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,   // JWT goes in the Authorization header
      },
      body: JSON.stringify({ score }),
    });

    const data = await response.json();
    return response.ok
      ? { success: true }
      : { success: false, message: data.message };

  } catch (err) {
    return { success: false, message: 'Could not save score.' };
  }
}

// ── fetchLeaderboard() ───────────────────────
// GET /leaderboard — no token needed
async function fetchLeaderboard() {
  try {
    const response = await fetch(`${API_URL}/leaderboard`);
    const data = await response.json();
    return data.leaderboard || [];
  } catch (err) {
    return [];
  }
}

// ── UI helpers (used by login.html / signup.html) ──

// Show a success or error message banner
function showMsg(text, type = 'error') {
  const el = document.getElementById('msg');
  if (!el) return;
  el.textContent = text;
  el.className = `msg ${type}`;
}

// Toggle the loading state of a button
function setLoading(btn, isLoading) {
  const textEl   = btn.querySelector('.btn-text');
  const loaderEl = btn.querySelector('.btn-loader');
  btn.disabled   = isLoading;
  textEl.classList.toggle('hidden', isLoading);
  loaderEl.classList.toggle('hidden', !isLoading);
}
