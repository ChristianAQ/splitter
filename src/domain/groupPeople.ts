import type { Currency, SettlementTransfer } from "../types";

/** One group's share of what I owe someone, or they owe me. */
export interface PersonGroupLine {
  groupId: string;
  groupName: string;
  amount: number;
}

/** Someone I have to pay, or who has to pay me, across all my groups. */
export interface PersonBalance {
  uid: string;
  name: string;
  color: string;
  photoUrl?: string;
  currency: Currency;
  total: number;
  /** Biggest first. */
  groups: PersonGroupLine[];
}

export interface GroupSettlementInput {
  group: { id: string; name: string; currency: Currency };
  members: { uid: string; name: string; color: string; photoUrl?: string }[];
  /** The group's settlement (optimizeSettlement) — every transfer, mine or not. */
  transfers: SettlementTransfer[];
}

const cents = (n: number) => Math.round(n * 100);

/**
 * The answer to "who do I owe, and who owes me?" across every group: each
 * group's suggested payments that involve me, gathered by person.
 *
 * The same person can appear on both sides — owing me in one group while I
 * owe them in another. They're kept apart on purpose: each payment is
 * recorded in its own group, so a single netted figure couldn't actually
 * be paid. Different currencies are never added together.
 */
export function whoOwesWhom(entries: GroupSettlementInput[], me: string): { iOwe: PersonBalance[]; owedToMe: PersonBalance[] } {
  const iOwe = new Map<string, PersonBalance>();
  const owedToMe = new Map<string, PersonBalance>();

  for (const { group, members, transfers } of entries) {
    for (const t of transfers) {
      const mine = t.fromUid === me ? "pay" : t.toUid === me ? "receive" : null;
      if (!mine) continue;
      const other = mine === "pay" ? t.toUid : t.fromUid;
      const member = members.find((m) => m.uid === other);
      const bucket = mine === "pay" ? iOwe : owedToMe;
      const key = `${other}:${group.currency}`;
      const person = bucket.get(key) ?? {
        uid: other,
        name: member?.name ?? "Alguien",
        color: member?.color ?? "#9CA3AF",
        photoUrl: member?.photoUrl,
        currency: group.currency,
        total: 0,
        groups: [],
      };
      person.total = (cents(person.total) + cents(t.amount)) / 100;
      const line = person.groups.find((g) => g.groupId === group.id);
      if (line) line.amount = (cents(line.amount) + cents(t.amount)) / 100;
      else person.groups.push({ groupId: group.id, groupName: group.name, amount: t.amount });
      bucket.set(key, person);
    }
  }

  const sorted = (m: Map<string, PersonBalance>) =>
    [...m.values()]
      .map((p) => ({ ...p, groups: [...p.groups].sort((a, b) => b.amount - a.amount) }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return { iOwe: sorted(iOwe), owedToMe: sorted(owedToMe) };
}
