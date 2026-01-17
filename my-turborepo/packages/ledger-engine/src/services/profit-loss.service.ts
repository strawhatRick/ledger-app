import { LedgerRepository } from "../ports/repository.port";

export class ProfitLossService {
  constructor(private repo: LedgerRepository) {}

  async compute(projectId: string) {
    const entries = await this.repo.getLedgerEntries(projectId);

    let income = 0;
    let expense = 0;

    for (const e of entries) {
      if (e.entryType === "INCOME") income += e.amount;
      else expense += e.amount;
    }

    return {
      income,
      expense,
      profit: income - expense
    };
  }
}
