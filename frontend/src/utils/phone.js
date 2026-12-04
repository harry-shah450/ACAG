export const PAK_PHONE_REGEX = /^\+92\d{10}$/;

export const PAK_PHONE_ERROR =
  'Phone number must start with +92 followed by exactly 10 digits (e.g. +923001234567).';

export const isValidPakPhone = (value) => PAK_PHONE_REGEX.test(String(value || '').trim());

/**
 * Normalize Pakistan phone input to '+92' followed by up to 10 digits.
 */
export const formatPakPhoneInput = (value) => {
  const raw = String(value || '');
  if (!raw || raw === '+' || raw === '+9') return '';
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+92') || digits.startsWith('92')) {
    return `+92${digits.slice(2, 12)}`;
  }
  if (digits.startsWith('0')) {
    return `+92${digits.slice(1, 11)}`;
  }
  return `+92${digits.slice(0, 10)}`;
};
