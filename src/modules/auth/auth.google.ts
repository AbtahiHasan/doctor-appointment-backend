import { OAuth2Client } from 'google-auth-library';
import { config } from '../../config';
import { ApiError } from '../../shared/ApiError';

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  email_verified: boolean;
}

function getClient(): OAuth2Client {
  if (!config.google.isConfigured) {
    throw ApiError.internal('Google auth is not configured');
  }
  return new OAuth2Client(
    config.google.clientId,
    config.google.clientSecret,
    config.google.callbackUrl,
  );
}

export function getGoogleAuthUrl(state?: string): string {
  return getClient().generateAuthUrl({
    redirect_uri: config.google.callbackUrl,
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    ...(state ? { state } : {}),
  });
}

export async function exchangeCodeForProfile(code: string): Promise<GoogleProfile> {
  const client = getClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.id_token) {
    throw ApiError.badRequest('Google sign-in failed: no ID token returned');
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: config.google.clientId,
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email) {
    throw ApiError.badRequest('Google sign-in failed: incomplete profile');
  }

  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name ?? payload.email.split('@')[0],
    picture: payload.picture,
    email_verified: payload.email_verified === true,
  };
}
