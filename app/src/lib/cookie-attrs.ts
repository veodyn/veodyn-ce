export const COOKIE_SECURE = process.env.NODE_ENV === 'production'

export const COOKIE_SECURE_ATTR = COOKIE_SECURE ? '; Secure' : ''
