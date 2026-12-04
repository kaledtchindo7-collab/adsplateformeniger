import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSaspayPaymentOptions } from "@/lib/saspay.functions";

export type SaspayCountry = { code: string; name: string; currency: string };
export type SaspayMethod = { id: string; label: string; country: string };

const fallbackCountries: SaspayCountry[] = [{ code: "NE", name: "Niger", currency: "XOF" }];
const fallbackMethods: SaspayMethod[] = [{ id: "airtel_ne", label: "Airtel Money", country: "NE" }];

export function useSaspayOptions() {
  const getOptions = useServerFn(getSaspayPaymentOptions);
  const [countries, setCountries] = useState<SaspayCountry[]>(fallbackCountries);
  const [methods, setMethods] = useState<SaspayMethod[]>(fallbackMethods);
  const [country, setCountry] = useState("NE");
  const [network, setNetwork] = useState("airtel_ne");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getOptions().then((result) => {
      if (!active) return;
      if (result.countries.length) setCountries(result.countries);
      if (result.methods.length) setMethods(result.methods);
    }).catch(() => {
      // Niger/Airtel remains available; other networks are never invented.
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [getOptions]);

  const availableMethods = useMemo(() => methods.filter((m) => m.country === country), [methods, country]);
  const selectedCountry = countries.find((c) => c.code === country) ?? countries[0] ?? fallbackCountries[0]!;

  function changeCountry(code: string) {
    setCountry(code);
    const first = methods.find((m) => m.country === code);
    setNetwork(first?.id ?? "");
  }

  return { countries, methods, availableMethods, country, network, selectedCountry, loading, setNetwork, changeCountry };
}
