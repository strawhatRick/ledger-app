import type { AccountingEntryType } from "@prisma/client";

type TallyPosting = {
  sourceId: string;
  sourceType: string;
  accountCode: string;
  entryType: AccountingEntryType;
  amount: number;
  createdAt: Date;
};

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (character) => {
    const entities: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      "'": "&apos;",
      '"': "&quot;",
    };
    return entities[character] ?? character;
  });
}

function tallyDate(value: Date): string {
  return value.toISOString().slice(0, 10).replaceAll("-", "");
}

export function createTallyXml(projectId: string, postings: TallyPosting[]) {
  const grouped = new Map<string, TallyPosting[]>();
  for (const posting of postings) {
    const source = grouped.get(posting.sourceId) ?? [];
    source.push(posting);
    grouped.set(posting.sourceId, source);
  }

  const vouchers = [...grouped.entries()]
    .map(([sourceId, entries]) => {
      const first = entries[0];
      if (!first) return "";
      const ledgerEntries = entries
        .map((entry) => {
          const debit = entry.entryType === "DEBIT";
          const signedAmount = debit ? entry.amount : -entry.amount;
          return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${escapeXml(entry.accountCode)}</LEDGERNAME><ISDEEMEDPOSITIVE>${debit ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${signedAmount.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>`;
        })
        .join("");
      return `<TALLYMESSAGE><VOUCHER VCHTYPE="Journal" ACTION="Create"><DATE>${tallyDate(first.createdAt)}</DATE><VOUCHERTYPENAME>Journal</VOUCHERTYPENAME><NARRATION>${escapeXml(`${first.sourceType} ${sourceId} for project ${projectId}`)}</NARRATION>${ledgerEntries}</VOUCHER></TALLYMESSAGE>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(projectId)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${vouchers}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}
