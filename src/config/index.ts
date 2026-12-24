import { env } from './env';

const googleIsConfigured = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_CALLBACK_URL,
);

/**
 * Global application config — the single place the rest of the codebase
 * reads settings from. Values come from validated env (src/config/env.ts);
 * non-env constants that are code concerns live here too.
 */
export const config = {
  app: {
    env: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isDevelopment: env.NODE_ENV === 'development',
    port: env.PORT,
    frontendUrl: env.FRONTEND_URL,
  },
  auth: {
    bcryptRounds: env.BCRYPT_ROUNDS,
    accessSecret: env.JWT_ACCESS_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresDays: env.REFRESH_TOKEN_EXPIRES_DAYS,
    refreshTokenBytes: env.REFRESH_TOKEN_BYTES,
    accessCookieName: env.ACCESS_TOKEN_COOKIE_NAME,
    refreshCookieName: env.REFRESH_TOKEN_COOKIE_NAME,
    refreshCookiePath: '/api/auth',
    passwordMinLength: env.PASSWORD_MIN_LENGTH,
    passwordMaxLength: env.PASSWORD_MAX_LENGTH,
  },
  google: {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    callbackUrl: env.GOOGLE_CALLBACK_URL,
    isConfigured: googleIsConfigured,
  },
  backendUrl: env.BACKEND_URL ?? `http://localhost:${env.PORT}`,
  payments: {
    expiryMinutes: env.PAYMENT_EXPIRY_MINUTES,
  },
  sslcommerz: (() => {
    const isConfigured = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
    const baseUrl = env.SSLCOMMERZ_SANDBOX
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
    return {
      storeId: env.SSLCOMMERZ_STORE_ID,
      storePassword: env.SSLCOMMERZ_STORE_PASSWORD,
      isSandbox: env.SSLCOMMERZ_SANDBOX,
      isConfigured,
      baseUrl,
      gatewayUrl: `${baseUrl}/gwprocess/v4/api.php`,
      validationUrl: `${baseUrl}/validator/api/validationserverAPI.php`,
    };
  })(),
} as const;
