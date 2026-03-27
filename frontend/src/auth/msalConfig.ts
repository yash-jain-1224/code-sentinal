/**
 * MSAL (Microsoft Authentication Library) configuration.
 * Uses redirect flow (not popup) for production compatibility.
 */
import { Configuration, RedirectRequest } from '@azure/msal-browser';

export const TENANT_ID = 'e4e34038-ea1f-4882-b6e8-ccd776459ca0';
export const CLIENT_ID = 'ab369604-9f92-4faa-8c73-b3a803be9fe1';

// Production redirect URI — must match Azure AD app registration exactly.
const REDIRECT_URI = import.meta.env.DEV
  ? window.location.origin
  : 'https://codeanalysis-frontend.salmonpond-08e00bc6.eastus2.azurecontainerapps.io';

export const msalConfig: Configuration = {
  auth: {
    clientId: CLIENT_ID,
    authority: `https://login.microsoftonline.com/${TENANT_ID}`,
    redirectUri: REDIRECT_URI,
    postLogoutRedirectUri: REDIRECT_URI,
  },
  cache: {
    cacheLocation: 'localStorage',
  },
};

/**
 * Scopes to request — openid/profile/email for ID token claims.
 * We use the access token to exchange for a session JWT on our backend.
 */
export const loginRequest: RedirectRequest = {
  scopes: ['openid', 'profile', 'email', 'User.Read'],
};
