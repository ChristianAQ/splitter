import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Check, ChevronRight, Link2, Plus, UserPlus, Users } from "lucide-react";
import { TopBar } from "../components/layout/TopBar";
import { PageContainer } from "../components/layout/PageContainer";
import { GroupList } from "../components/group/GroupList";
import { CardListSkeleton } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { Button } from "../components/ui/Button";
import { Avatar } from "../components/ui/Avatar";
import { Collapsible } from "../components/ui/Collapsible";
import { BottomSheet } from "../components/ui/BottomSheet";
import { CreateGroupSheet } from "../components/group/CreateGroupSheet";
import { JoinGroupSheet } from "../components/group/JoinGroupSheet";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { setGroupArchivedForMe } from "../services/users.service";
import { useGroups } from "../hooks/useGroups";
import { useGroupsSummary } from "../hooks/useGroupsSummary";
import { formatCurrency } from "../lib/format";
import type { Currency, Group } from "../types";
import { whoOwesWhom, type PersonBalance } from "../domain/groupPeople";

/**
 * Grupos, answering one question first: who do I have to pay, and who has
 * to pay me? By person, across every group, with the totals on top. The
 * groups themselves come after, money still to settle first. Friends live
 * behind the header's button; creating and joining behind the "+".
 */
export function Groups() {
  const { profile } = useAuth();
  const { show } = useToast();
  const { groups, archivedGroups, loading } = useGroups();
  const allGroups = useMemo(() => [...groups, ...archivedGroups], [groups, archivedGroups]);
  const summaries = useGroupsSummary(allGroups, profile?.uid);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [adding, setAdding] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const currency = profile?.currency ?? "EUR";

  useEffect(() => {
    if (searchParams.get("crear") === "1") {
      setCreating(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { pending, settled } = useMemo(() => {
    const isSettled = (g: Group) => Math.abs(summaries[g.id]?.balance ?? 0) < 0.005;
    return {
      pending: groups.filter((g) => !isSettled(g)),
      settled: groups.filter((g) => isSettled(g)),
    };
  }, [groups, summaries]);

  // Who I owe and who owes me, by person, across the active groups.
  const people = useMemo(
    () =>
      profile
        ? whoOwesWhom(
            groups.flatMap((g) => (summaries[g.id] ? [{ group: g, members: summaries[g.id]!.members, transfers: summaries[g.id]!.transfers }] : [])),
            profile.uid
          )
        : { iOwe: [], owedToMe: [] },
    [groups, summaries, profile]
  );
  const balancesLoaded = groups.every((g) => summaries[g.id] !== undefined);
  // Headline totals in my currency (no exchange rates to add the rest).
  const totals = useMemo(() => {
    const sum = (list: PersonBalance[]) => list.filter((p) => p.currency === currency).reduce((t, p) => t + p.total, 0);
    return { owe: sum(people.iOwe), owed: sum(people.owedToMe) };
  }, [people, currency]);
  const [openedPerson, setOpenedPerson] = useState<{ person: PersonBalance; tone: "negative" | "positive" } | null>(null);
  const navigate = useNavigate();
  // One group: straight to its Saldos. Several: pick which.
  const openPerson = (person: PersonBalance, tone: "negative" | "positive") => {
    if (person.groups.length === 1) navigate(`/grupos/${person.groups[0].groupId}?tab=balance`);
    else setOpenedPerson({ person, tone });
  };

  async function handleArchiveForMe(group: Group, archived: boolean) {
    if (!profile) return;
    try {
      await setGroupArchivedForMe(profile.uid, group.id, archived);
      show(archived ? `«${group.name}» archivado` : `«${group.name}» vuelve a estar activo`, "success");
    } catch (err) {
      show(err instanceof Error ? err.message : "No se pudo actualizar.", "error");
    }
  }



  const hasNoGroupsAtAll = groups.length === 0 && archivedGroups.length === 0;
  const iconButton = "hit-slop pressable flex h-9 w-9 items-center justify-center rounded-full well well-press text-neutral-500 dark:text-neutral-400";

  return (
    <>
      <TopBar
        title="Grupos"
        right={
          <div className="flex gap-2">
            <Link to="/amigos" aria-label="Amigos" className="well well-press pressable flex h-11 w-11 items-center justify-center rounded-full text-neutral-900 dark:text-neutral-50">
              <UserPlus size={19} strokeWidth={2.1} />
            </Link>
            <Button size="icon" onClick={() => setAdding(true)} aria-label="Crear o unirse a un grupo">
              <Plus size={20} strokeWidth={2.25} />
            </Button>
          </div>
        }
      />
      <PageContainer>
        {loading ? (
          <CardListSkeleton />
        ) : hasNoGroupsAtAll ? (
          <EmptyState
            icon={Users}
            title="Comparte gastos con un grupo"
            description="Viajes, pisos compartidos, cenas con amigos... cada uno apunta lo que paga y la app hace las cuentas."
            action={
              <div className="flex gap-2">
                <Button onClick={() => setCreating(true)}>Crear grupo</Button>
                <Button variant="secondary" onClick={() => setJoining(true)}>
                  Unirme con código
                </Button>
              </div>
            }
          />
        ) : (
          <div className="stagger flex flex-col gap-6">
            {/* ------------------------------------------ Who owes whom
             * The one thing this screen is for: who I have to pay and
             * who has to pay me, by person, across every group. */}
            {groups.length > 0 && (
              <section className="hero-card rounded-[28px] p-5">
                {!balancesLoaded ? (
                  <div className="h-[68px] animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.06]" aria-hidden />
                ) : people.iOwe.length === 0 && people.owedToMe.length === 0 ? (
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-positive/15 text-positive dark:bg-positive/20 dark:text-positive-dark">
                      <Check size={24} strokeWidth={2.6} />
                    </span>
                    <span>
                      <span className="block text-[22px] font-semibold tracking-tight">Estás al día</span>
                      <span className="block text-[13px] text-neutral-500 dark:text-neutral-400">No debes nada y nadie te debe nada.</span>
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <HeroTotal label="Debes" amount={totals.owe} currency={currency} tone="negative" count={people.iOwe.length} />
                    <HeroTotal label="Te deben" amount={totals.owed} currency={currency} tone="positive" count={people.owedToMe.length} />
                  </div>
                )}
              </section>
            )}

            {people.iOwe.length > 0 && (
              <PeopleSection title="Tienes que pagar a" people={people.iOwe} tone="negative" onOpen={openPerson} />
            )}
            {people.owedToMe.length > 0 && (
              <PeopleSection title="Te tienen que pagar" people={people.owedToMe} tone="positive" onOpen={openPerson} />
            )}

            {/* ------------------------------------------ Groups */}
            {groups.length > 0 && (
              <section>
                <div className="mb-2.5 flex items-baseline justify-between px-1">
                  <h2 className="text-[17px] font-semibold tracking-tight">Tus grupos</h2>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">{groups.length}</span>
                </div>
                <GroupList
                  groups={[...pending, ...settled]}
                  balances={summaries}
                  trailing={(g) =>
                    // Only settled groups can be put away from here.
                    summaries[g.id] && Math.abs(summaries[g.id]!.balance) < 0.005 ? (
                      <button
                        type="button"
                        onClick={() => handleArchiveForMe(g, true)}
                        aria-label={`Archivar ${g.name}`}
                        title="Archivar"
                        className={iconButton}
                      >
                        <Archive size={16} strokeWidth={2} />
                      </button>
                    ) : undefined
                  }
                />
              </section>
            )}

            {archivedGroups.length > 0 && (
              <Collapsible title={`Archivados · ${archivedGroups.length}`} defaultOpen={false}>
                <GroupList
                  groups={archivedGroups}
                  balances={summaries}
                  archived={() => true}
                  trailing={(g) =>
                    // Only the personal archive can be undone — a group its
                    // admin closed for everyone stays closed.
                    g.archivedAt ? undefined : (
                      <button type="button" onClick={() => handleArchiveForMe(g, false)} aria-label={`Desarchivar ${g.name}`} title="Desarchivar" className={iconButton}>
                        <ArchiveRestore size={16} strokeWidth={2} />
                      </button>
                    )
                  }
                />
              </Collapsible>
            )}
          </div>
        )}
      </PageContainer>

      {/* ---------------------------------------------- Create or join */}
      <BottomSheet open={adding} onClose={() => setAdding(false)} title="Nuevo grupo">
        <div className="flex flex-col gap-2 pb-2 pt-1">
          <ChoiceRow
            icon={<Plus size={19} strokeWidth={2.1} />}
            title="Crear un grupo"
            detail="Para un viaje, un piso, una cena..."
            onClick={() => {
              setAdding(false);
              setCreating(true);
            }}
          />
          <ChoiceRow
            icon={<Link2 size={19} strokeWidth={2.1} />}
            title="Unirme con un código"
            detail="Si alguien te ha pasado el código de su grupo"
            onClick={() => {
              setAdding(false);
              setJoining(true);
            }}
          />
        </div>
      </BottomSheet>

      <CreateGroupSheet open={creating} onClose={() => setCreating(false)} />
      <JoinGroupSheet open={joining} onClose={() => setJoining(false)} />

      {/* ---------------------------------------------- One person, several groups */}
      <BottomSheet open={Boolean(openedPerson)} onClose={() => setOpenedPerson(null)} title={openedPerson?.person.name}>
        {openedPerson && (
          <div className="flex flex-col gap-3 pb-2 pt-1">
            <p className="px-1 text-sm text-neutral-500 dark:text-neutral-400">
              {openedPerson.tone === "negative" ? "Le debes" : "Te debe"}{" "}
              <span className="font-semibold text-neutral-900 dark:text-neutral-50">{formatCurrency(openedPerson.person.total, openedPerson.person.currency)}</span> en{" "}
              {openedPerson.person.groups.length} grupos. Cada pago se apunta en su grupo.
            </p>
            <div className="well divide-y divide-black/[0.06] rounded-[22px] dark:divide-white/[0.08]">
              {openedPerson.person.groups.map((line) => (
                <Link
                  key={line.groupId}
                  to={`/grupos/${line.groupId}?tab=balance`}
                  onClick={() => setOpenedPerson(null)}
                  className="well-press flex items-center gap-3 px-4 py-3.5 first:rounded-t-[22px] last:rounded-b-[22px]"
                >
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{line.groupName}</span>
                  <span
                    className={`shrink-0 text-[15px] font-semibold tabular-nums ${
                      openedPerson.tone === "negative" ? "text-negative dark:text-negative-dark" : "text-positive dark:text-positive-dark"
                    }`}
                  >
                    {formatCurrency(line.amount, openedPerson.person.currency)}
                  </span>
                  <ChevronRight size={16} strokeWidth={2.2} className="shrink-0 text-neutral-300 dark:text-neutral-600" aria-hidden />
                </Link>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>

    </>
  );
}

function ChoiceRow({ icon, title, detail, onClick }: { icon: React.ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="well well-press pressable flex w-full items-center gap-3 rounded-[22px] p-4 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent dark:bg-accent/20 dark:text-accent-300">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-xs text-neutral-500 dark:text-neutral-400">{detail}</span>
      </span>
      <ChevronRight size={16} strokeWidth={2.2} className="shrink-0 text-neutral-300 dark:text-neutral-600" aria-hidden />
    </button>
  );
}

function HeroTotal({ label, amount, currency, tone, count }: { label: string; amount: number; currency: Currency; tone: "negative" | "positive"; count: number }) {
  const active = amount > 0.004;
  const color = tone === "negative" ? "text-negative dark:text-negative-dark" : "text-positive dark:text-positive-dark";
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-neutral-500 dark:text-neutral-400">{label}</p>
      <p className={`mt-0.5 truncate text-[26px] font-semibold leading-tight tracking-[-0.03em] tabular-nums ${active ? color : "text-neutral-400 dark:text-neutral-500"}`}>
        {formatCurrency(amount, currency)}
      </p>
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{count === 0 ? "a nadie" : `${count} persona${count === 1 ? "" : "s"}`}</p>
    </div>
  );
}

/** People to pay, or to be paid by: who, how much, and from which group. */
function PeopleSection({
  title,
  people,
  tone,
  onOpen,
}: {
  title: string;
  people: PersonBalance[];
  tone: "negative" | "positive";
  onOpen: (person: PersonBalance, tone: "negative" | "positive") => void;
}) {
  const color = tone === "negative" ? "text-negative dark:text-negative-dark" : "text-positive dark:text-positive-dark";
  return (
    <section>
      <h2 className="mb-2.5 px-1 text-[17px] font-semibold tracking-tight">{title}</h2>
      <div className="surface divide-y divide-black/[0.06] rounded-[22px] dark:divide-white/[0.08]">
        {people.map((p) => (
          <button
            key={`${p.uid}:${p.currency}`}
            type="button"
            onClick={() => onOpen(p, tone)}
            className="well-press flex w-full items-center gap-3 px-4 py-3 text-left first:rounded-t-[22px] last:rounded-b-[22px]"
          >
            <Avatar name={p.name} color={p.color} photoUrl={p.photoUrl} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold">{p.name}</span>
              <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                {p.groups.length === 1 ? p.groups[0].groupName : `En ${p.groups.length} grupos`}
              </span>
            </span>
            <span className={`shrink-0 text-[17px] font-semibold tabular-nums ${color}`}>{formatCurrency(p.total, p.currency)}</span>
            <ChevronRight size={16} strokeWidth={2.2} className="shrink-0 text-neutral-300 dark:text-neutral-600" aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}
