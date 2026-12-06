type GoogleOAuthClient = {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
  }) => { requestAccessToken: () => void };
};

function getGoogleOAuthClient(): GoogleOAuthClient | undefined {
  return (window as any).google?.accounts?.oauth2 as GoogleOAuthClient | undefined;
}

let googleScriptPromise: Promise<void> | null = null;

async function ensureGoogleIdentityScript(): Promise<void> {
  if (getGoogleOAuthClient()) return;
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.getElementById('google-gsi-client');
      // If an earlier sign-in attempt left a failed script element behind, retry it cleanly.
      existing?.remove();
      const script = document.createElement('script');
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => reject(new Error('Google sign-in could not be loaded.')), { once: true });
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }).catch((error) => {
      googleScriptPromise = null;
      throw error;
    });
  }
  await googleScriptPromise;
  if (!getGoogleOAuthClient()) throw new Error('Google profile import is unavailable.');
}

export async function requestGoogleProfileAccessToken(clientId: string): Promise<string> {
  await ensureGoogleIdentityScript();
  return new Promise((resolve, reject) => {
    const client = getGoogleOAuthClient()!.initTokenClient({
      client_id: clientId,
      scope: [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/user.phonenumbers.read',
        'https://www.googleapis.com/auth/user.birthday.read',
        'https://www.googleapis.com/auth/user.gender.read',
      ].join(' '),
      callback: (response: { access_token?: string; error?: string; error_description?: string }) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google did not approve profile access.'));
          return;
        }
        resolve(response.access_token);
      },
    });
    client.requestAccessToken();
  });
}
