/** Asks for the Cesium ion token. The token is never stored in the source code. */
const STORAGE_KEY = 'flightsim.ionToken';

function readToken() {
  try { return localStorage.getItem(STORAGE_KEY) ?? ''; } catch { return ''; }
}
function writeToken(token) {
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token);
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* storage unavailable: the token is simply asked for again */ }
}

export const forgetToken = () => writeToken('');

/** Show the form until `load(token)` succeeds, then resolve with its result. */
export function runStartScreen(load) {
  const form = document.getElementById('startScreen');
  const input = document.getElementById('tokenInput');
  const remember = document.getElementById('rememberToken');
  const errorText = document.getElementById('startError');
  const button = form.querySelector('button');

  input.value = readToken();
  form.hidden = false;

  return new Promise((resolve) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const token = input.value.trim();
      if (!token) return;
      button.disabled = true;
      button.textContent = 'Loading…';
      errorText.textContent = '';
      try {
        const result = await load(token);
        writeToken(remember.checked ? token : '');
        form.hidden = true;
        resolve(result);
      } catch (error) {
        const status = error?.statusCode;
        errorText.textContent = status === 401 || status === 404
          ? `Cesium ion refused this token (HTTP ${status}). Check it and its asset access.`
          : `Could not load the world: ${error?.message ?? error}`;
        button.disabled = false;
        button.textContent = 'Load world';
      }
    });
  });
}
