import { invitationalEmail, invitationalEmailPattern, invitationalRoles } from "./invitational";

function field(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

// Keep unrelated defaults from the shared form out of the application and CRM.
export function parseApplication(body: Record<string, unknown>) {
  const name = field(body.name);
  const email = field(body.email);
  const teamName = field(body.teamName);
  const homeLeague = field(body.homeLeague);
  const noLeague = body.noLeague === true;
  const ageCategory = field(body.ageCategory);
  const role = invitationalRoles.find(({ value }) => value === field(body.enquiryType));
  const anythingElse = field(body.anythingElse);

  if (
    !name || !teamName || !invitationalEmailPattern.test(email) ||
    name.length > 200 || email.length > 254 || teamName.length > 150 ||
    homeLeague.length > 150 || anythingElse.length > 5000 ||
    [name, teamName, homeLeague].some((s) => /[\r\n]/.test(s)) ||
    (noLeague ? homeLeague !== "" : homeLeague === "") ||
    !["Division 1: 35+", "Division 2: 35+"].includes(ageCategory) ||
    !role
  ) return null;

  return {
    type: "tournaments",
    name, email, teamName, ageCategory, enquiryType: role.value, anythingElse,
    noLeague,
    homeLeague: noLeague ? "No league" : homeLeague,
    ownsBusiness: body.ownsBusiness === true,
    marketingConsent: body.marketingConsent === true,
  };
}

type Application = NonNullable<ReturnType<typeof parseApplication>>;

export async function emailApplication(application: Application) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.INVITATIONAL_EMAIL_FROM;
  if (!key || !from) {
    console.error("[Invitational] Missing RESEND_API_KEY or INVITATIONAL_EMAIL_FROM.");
    return false;
  }

  const text = [
    "VEDDIE HOCKEY 35+ Invitational Application",
    "",
    `Name: ${application.name}`,
    `Email: ${application.email}`,
    `Division: ${application.ageCategory}`,
    `Team: ${application.teamName}`,
    `League: ${application.homeLeague}`,
    `Enquiring as: ${invitationalRoles.find(({ value }) => value === application.enquiryType)?.label}`,
    `Local business owner: ${application.ownsBusiness ? "Yes" : "Not selected"}`,
    `Marketing consent: ${application.marketingConsent ? "Yes" : "No"}`,
    "",
    "Anything else we should know?",
    application.anythingElse || "No additional notes.",
  ].join("\n");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [invitationalEmail],
        subject: "New VEDDIE HOCKEY Invitational Application",
        text,
      }),
    });
    if (response.ok && (await response.json()).id) return true;
    console.error("[Invitational] Email rejected:", response.status);
  } catch {
    console.error("[Invitational] Could not confirm email submission.");
  }
  return false;
}
