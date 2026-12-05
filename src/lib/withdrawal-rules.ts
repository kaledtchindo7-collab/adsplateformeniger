export const WITHDRAWAL_DAILY_CAP = 90_000;
export const WITHDRAWAL_FEE_RATE = 0.03;
export const WITHDRAWAL_MINIMUM = 1_000;

export function withdrawalAmounts(amount: number) {
  const fee = Math.round(amount * WITHDRAWAL_FEE_RATE);
  return { fee, net: amount - fee };
}

export function withdrawalCapExceeded(amount: number, alreadyRequested: number) {
  return amount > WITHDRAWAL_DAILY_CAP || alreadyRequested + amount > WITHDRAWAL_DAILY_CAP;
}
