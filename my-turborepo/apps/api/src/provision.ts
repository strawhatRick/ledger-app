import "./env";
import { PrismaClient } from "@prisma/client";
import { provision } from "./access";
const [slug, company, name, contact] = process.argv.slice(2);
if (!slug || !company || !name || !contact)
  throw Error(
    "Expected: company-slug 'Company name' 'Owner name' email-or-mobile",
  );
const db = new PrismaClient();
try {
  const invitation = await provision(db, slug, company, name, contact);
  console.log("Private first-owner invitation (48 hours):", invitation.link);
} finally {
  await db.$disconnect();
}
