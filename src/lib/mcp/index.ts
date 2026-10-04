import { auth, defineMcp } from "@lovable.dev/mcp-js";
import myAccount from "./tools/my-account";
import myNotifications from "./tools/my-notifications";

const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "remix-of-ads-your-path-to-opportunity-91",
  title: "Remix of ADS: Your Path to Opportunity (91)",
  version: "0.1.0",
  instructions: "Outils ADS pour le membre connecté : consulter son compte, son solde et ses notifications.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [myAccount, myNotifications],
});
