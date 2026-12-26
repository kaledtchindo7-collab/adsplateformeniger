/** Petits utilitaires de formatage partagés. */

const fcfa = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Formatage FCFA avec chiffres tabulaires (ex. 12 500 FCFA). */
export function fmtFcfa(value: number | string | null | undefined): string {
  return `${fcfa.format(Number(value ?? 0))} FCFA`;
}
