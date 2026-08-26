import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  DollarSign,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { MarketingShell, Section, Eyebrow } from "@/components/marketing/MarketingShell";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth/client";
import {
  deleteUser,
  getAdminStats,
  listActivity,
  listUsers,
  setUserAdmin,
  setUserPlan,
} from "@/lib/auth/admin";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — Kivora" }, { name: "robots", content: "noindex" }] }),
  component: Admin,
});

function Admin() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <MarketingShell>
        <Section className="py-24 text-center">
          <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
        </Section>
      </MarketingShell>
    );
  }

  if (!user || !user.isAdmin) {
    return (
      <MarketingShell>
        <Section className="py-24 text-center">
          <ShieldCheck className="mx-auto size-8 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-semibold">Admin access required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {user ? "This account isn't an admin." : "Sign in with an admin account to continue."}
          </p>
          <Link
            to="/signin"
            className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {user ? "Back to app" : "Sign in"}
          </Link>
        </Section>
      </MarketingShell>
    );
  }

  return (
    <MarketingShell>
      <Section className="py-12 lg:py-16">
        <Eyebrow>Admin</Eyebrow>
        <h1 className="mt-2.5 text-3xl font-bold tracking-tight">Control center</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Signed in as {user.email}. Manage members, plans and activity.
        </p>

        <StatsRow />
        <UsersPanel adminEmail={user.email} />
        <ActivityPanel />
      </Section>
    </MarketingShell>
  );
}

/* --------------------------------- stats -------------------------------- */

function StatsRow() {
  const { data } = useQuery({ queryKey: ["admin", "stats"], queryFn: () => getAdminStats() });
  const cards = [
    { label: "Total users", value: data?.totalUsers ?? "—", icon: Users },
    { label: "Pro subscribers", value: data?.proUsers ?? "—", icon: ShieldCheck },
    { label: "Est. MRR", value: data ? `$${data.mrrUsd}` : "—", icon: DollarSign },
    { label: "Signups / 7d", value: data?.signupsThisWeek ?? "—", icon: UserPlus },
  ];
  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="surface p-5">
          <c.icon className="size-5 text-primary" />
          <p className="num mt-3 text-2xl font-bold">{c.value}</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">{c.label}</p>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------- users -------------------------------- */

function UsersPanel({ adminEmail }: { adminEmail: string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const { data: users, isLoading } = useQuery({
    queryKey: ["admin", "users", search],
    queryFn: () => listUsers({ data: { search } }),
  });

  async function act(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action failed.");
    }
  }

  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Users</h2>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email…"
            className="rounded-full border border-border bg-white py-2 pl-9 pr-3 text-[13px] outline-none focus:border-primary/50"
          />
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border">
        {isLoading ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : !users || users.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-muted-foreground">No users found.</p>
        ) : (
          <ul className="divide-y divide-border">
            {users.map((u) => (
              <li
                key={u.id}
                className="grid gap-3 p-4 lg:grid-cols-[1.4fr_auto_auto_auto] lg:items-center lg:gap-6"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13px] font-medium">{u.email}</p>
                    {u.isAdmin ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        admin
                      </span>
                    ) : null}
                  </div>
                  <p className="num mt-0.5 text-[11px] text-muted-foreground">
                    joined {new Date(u.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <span
                  className={cn(
                    "justify-self-start rounded-full px-2.5 py-1 text-[11px] font-semibold",
                    u.plan === "pro"
                      ? "bg-local/12 text-local"
                      : "bg-secondary text-muted-foreground",
                  )}
                >
                  {u.plan}
                </span>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() =>
                      act(
                        () =>
                          setUserPlan({
                            data: { userId: u.id, plan: u.plan === "pro" ? "free" : "pro" },
                          }),
                        u.plan === "pro" ? "Downgraded to Free" : "Granted Pro",
                      )
                    }
                    className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary"
                  >
                    {u.plan === "pro" ? "Revoke Pro" : "Grant Pro"}
                  </button>
                  <button
                    onClick={() =>
                      act(
                        () => setUserAdmin({ data: { userId: u.id, isAdmin: !u.isAdmin } }),
                        u.isAdmin ? "Removed admin" : "Made admin",
                      )
                    }
                    className="rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary"
                  >
                    {u.isAdmin ? "Remove admin" : "Make admin"}
                  </button>
                </div>

                <button
                  onClick={() => {
                    if (u.email === adminEmail) {
                      toast.error("You can't delete your own account.");
                      return;
                    }
                    if (confirm(`Delete ${u.email}? This removes their account and data.`)) {
                      void act(() => deleteUser({ data: { userId: u.id } }), "User deleted");
                    }
                  }}
                  aria-label="Delete user"
                  className="justify-self-end text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* -------------------------------- activity ------------------------------ */

function ActivityPanel() {
  const { data } = useQuery({
    queryKey: ["admin", "activity"],
    queryFn: () => listActivity({ data: { limit: 50 } }),
  });
  return (
    <div className="mt-10">
      <div className="flex items-center gap-2">
        <Activity className="size-4 text-primary" />
        <h2 className="text-sm font-semibold">Recent activity</h2>
      </div>
      <div className="mt-4 overflow-hidden rounded-xl border border-border">
        {!data || data.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 p-3.5 text-[12px]">
                <span className="rounded-md bg-secondary px-2 py-0.5 font-medium text-muted-foreground">
                  {a.type}
                </span>
                <span className="font-medium">{a.email ?? "system"}</span>
                {a.detail ? <span className="text-muted-foreground">{a.detail}</span> : null}
                <span className="num ml-auto text-[11px] text-muted-foreground">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
