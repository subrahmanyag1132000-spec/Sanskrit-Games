import { sanitizeNickname } from '../../shared/learnerTypes';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_PASSWORD_LENGTH = 6;
export const PASSWORD_RESET_GENERIC_CONFIRMATION =
  'If an account exists with this email, a password reset link has been sent.';

export type AuthFieldKey =
  | 'email'
  | 'password'
  | 'confirmPassword'
  | 'nickname'
  | 'parentConsent';

export type FieldErrors = Partial<Record<AuthFieldKey, string>>;

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3;
  label: '' | 'Too short' | 'Good' | 'Strong';
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) return { score: 0, label: '' };
  if (password.length < MIN_PASSWORD_LENGTH) return { score: 1, label: 'Too short' };
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const variety = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
  if (password.length >= 10 && variety >= 2) return { score: 3, label: 'Strong' };
  if (password.length >= 8 && variety >= 3) return { score: 3, label: 'Strong' };
  return { score: 2, label: 'Good' };
}

export function validateEmailField(email: string, requiredMsg: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return requiredMsg;
  if (!EMAIL_PATTERN.test(trimmed)) {
    return 'Please enter a valid email address (for example: name@example.com).';
  }
  return undefined;
}

export function validateLoginForm(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  const emailErr = validateEmailField(email, 'Please enter your email address.');
  if (emailErr) errors.email = emailErr;
  if (!password) {
    errors.password = 'Please enter your password.';
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return errors;
}

export function validateRegisterForm(input: {
  email: string;
  password: string;
  confirmPassword: string;
  nickname: string;
  parentConsentConfirmed: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};
  const emailErr = validateEmailField(
    input.email,
    'Please enter a parent or learner email address.',
  );
  if (emailErr) errors.email = emailErr;

  if (!input.password) {
    errors.password = 'Please create a password.';
  } else if (input.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Please re-enter your password to confirm.';
  } else if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Passwords do not match. Please enter the same password.';
  }

  const cleanNick = sanitizeNickname(input.nickname);
  if (!input.nickname.trim()) {
    errors.nickname = 'Please choose a Sanskrit nickname for your profile.';
  } else if (cleanNick.length < 2) {
    errors.nickname = 'Nickname must be between 2 and 32 characters.';
  }

  if (!input.parentConsentConfirmed) {
    errors.parentConsent =
      'Please confirm parent or guardian permission to create this account.';
  }
  return errors;
}

export function validateResetEmailField(email: string): FieldErrors {
  const errors: FieldErrors = {};
  const emailErr = validateEmailField(email, 'Please enter your email address.');
  if (emailErr) errors.email = emailErr;
  return errors;
}

export function validateNewPasswordForm(
  password: string,
  confirmPassword: string,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!password) {
    errors.password = 'Please enter a new password.';
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (!confirmPassword) {
    errors.confirmPassword = 'Please re-enter your new password to confirm.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match. Please enter the same password.';
  }
  return errors;
}

export function validateProfileForm(
  nickname: string,
  parentConsentConfirmed: boolean,
): FieldErrors {
  const errors: FieldErrors = {};
  const cleanNick = sanitizeNickname(nickname);
  if (cleanNick.length < 2) {
    errors.nickname =
      'Please enter a nickname between 2 and 32 characters (never use your real full name).';
  }
  if (!parentConsentConfirmed) {
    errors.parentConsent =
      'Parent or guardian consent is required to save child learner progress.';
  }
  return errors;
}

export function getAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code.toLowerCase();
  }
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const match = raw.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : '';
}

export interface FriendlyAuthError {
  message: string;
  field?: AuthFieldKey;
  hint?: string;
  isWrongPassword?: boolean;
}

/**
 * Translates authentication failures into safe, user-friendly copy without ever
 * exposing raw provider error codes, internal identifiers, or sensitive details.
 */
export function mapAuthErrorToFriendly(
  err: unknown,
  context: 'login' | 'register' | 'reset' | 'confirm-reset' | 'general' = 'general',
): FriendlyAuthError {
  const code = getAuthErrorCode(err);

  if (context === 'confirm-reset') {
    if (code === 'auth/expired-action-code') {
      return {
        message: 'This password reset link has expired. Please request a new reset link.',
      };
    }
    if (code === 'auth/invalid-action-code') {
      return {
        message:
          'This password reset link is invalid or has already been used. Please request a new reset link.',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        message: `Please choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`,
        field: 'password',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        message: 'Too many attempts right now. Please wait a minute and try again.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        message: 'Network error. Please check your internet connection and try again.',
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        message:
          'Password reset is currently unavailable. Please contact the administrator or continue as Guest.',
      };
    }
    if (code === 'auth/user-disabled' || code === 'auth/user-not-found') {
      return {
        message:
          'This password reset link is no longer valid. Please request a new reset link.',
      };
    }
    return {
      message: 'We could not update your password right now. Please request a new reset link and try again.',
    };
  }

  if (context === 'reset') {
    // Never reveal whether an email address is registered during password reset.
    if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
      return {
        message: PASSWORD_RESET_GENERIC_CONFIRMATION,
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        message: 'Please enter a valid email address (for example: name@example.com).',
        field: 'email',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        message: 'Network error. Please check your internet connection and try again.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        message: 'Too many attempts right now. Please wait a minute and try again.',
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        message:
          'Password reset is currently unavailable. Please contact the administrator or continue as Guest.',
      };
    }
    return {
      message: 'Could not send a reset email right now. Please try again shortly.',
    };
  }

  if (code === 'auth/wrong-password') {
    return {
      message: 'Incorrect password. Please try again.',
      field: 'password',
      isWrongPassword: true,
    };
  }
  if (code === 'auth/user-not-found') {
    return {
      message: 'No account found for this email address. Check the spelling or tap Sign Up.',
      field: 'email',
    };
  }
  if (code === 'auth/invalid-credential') {
    if (context === 'login') {
      return {
        message: 'Incorrect password. Please try again.',
        hint: 'Check your email spelling too, or tap Sign Up if you are new.',
        field: 'password',
        isWrongPassword: true,
      };
    }
    return {
      message: 'Your sign-in details could not be verified. Please double-check and try again.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message: 'An account with this email already exists. Try signing in or resetting your password.',
      field: 'email',
    };
  }
  if (code === 'auth/invalid-email') {
    return {
      message: 'Please enter a valid email address (for example: name@example.com).',
      field: 'email',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      message: `Please choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`,
      field: 'password',
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Email and password sign-in is currently unavailable. Please contact the administrator or continue as Guest.',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message: 'Network error. Please check your internet connection and try again.',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'Too many attempts right now. Please wait a minute and try again.',
    };
  }
  if (code === 'auth/user-disabled') {
    return {
      message: 'This account has been disabled. Please contact your coordinator for help.',
    };
  }
  return {
    message:
      context === 'register'
        ? 'Could not create your account right now. Please check your details and try again.'
        : 'Could not complete sign-in right now. Please try again.',
  };
}

/**
 * Computes a safe horizontal offset (px) for the gentle auth-error modal nudge so
 * the dialogue always stays completely inside the visible viewport with comfortable margins.
 */
export function computeSafeModalShift(
  rect: { left: number; right: number; width: number },
  viewportWidth: number,
  preferredDirection: 1 | -1,
  desiredPx = 22,
  minMarginPx = 16,
): number {
  const spaceRight = Math.max(0, viewportWidth - rect.right - minMarginPx);
  const spaceLeft = Math.max(0, rect.left - minMarginPx);
  if (preferredDirection === 1) {
    if (spaceRight >= 10) return Math.min(desiredPx, spaceRight);
    if (spaceLeft >= 10) return -Math.min(desiredPx, spaceLeft);
    return 0;
  }
  if (spaceLeft >= 10) return -Math.min(desiredPx, spaceLeft);
  if (spaceRight >= 10) return Math.min(desiredPx, spaceRight);
  return 0;
}
