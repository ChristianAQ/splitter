import { describe, expect, it } from "vitest";
import { whoOwesWhom } from "../groupPeople";

const ana = { uid: "ana", name: "Ana", color: "#f00" };
const luis = { uid: "luis", name: "Luis", color: "#0f0" };
const me = { uid: "me", name: "Yo", color: "#00f" };

describe("whoOwesWhom", () => {
  it("keeps only the payments that involve me, by person, across groups", () => {
    const result = whoOwesWhom(
      [
        {
          group: { id: "piso", name: "Piso", currency: "EUR" },
          members: [me, ana, luis],
          transfers: [
            { fromUid: "me", toUid: "ana", amount: 20 },
            { fromUid: "luis", toUid: "ana", amount: 5 }, // not mine
          ],
        },
        {
          group: { id: "viaje", name: "Viaje", currency: "EUR" },
          members: [me, ana, luis],
          transfers: [
            { fromUid: "me", toUid: "ana", amount: 10.1 },
            { fromUid: "luis", toUid: "me", amount: 30 },
          ],
        },
      ],
      "me"
    );
    expect(result.iOwe).toHaveLength(1);
    expect(result.iOwe[0]).toMatchObject({ uid: "ana", name: "Ana", total: 30.1 });
    expect(result.iOwe[0].groups.map((g) => g.groupName)).toEqual(["Piso", "Viaje"]);
    expect(result.owedToMe).toEqual([expect.objectContaining({ uid: "luis", total: 30, groups: [{ groupId: "viaje", groupName: "Viaje", amount: 30 }] })]);
  });

  it("doesn't add different currencies together", () => {
    const result = whoOwesWhom(
      [
        { group: { id: "a", name: "A", currency: "EUR" }, members: [me, ana], transfers: [{ fromUid: "ana", toUid: "me", amount: 5 }] },
        { group: { id: "b", name: "B", currency: "USD" }, members: [me, ana], transfers: [{ fromUid: "ana", toUid: "me", amount: 7 }] },
      ],
      "me"
    );
    expect(result.owedToMe.map((p) => [p.currency, p.total])).toEqual([
      ["USD", 7],
      ["EUR", 5],
    ]);
  });

  it("is empty when I'm settled everywhere", () => {
    expect(whoOwesWhom([{ group: { id: "a", name: "A", currency: "EUR" }, members: [ana, luis], transfers: [{ fromUid: "ana", toUid: "luis", amount: 5 }] }], "me")).toEqual({
      iOwe: [],
      owedToMe: [],
    });
  });
});
