import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import {
  Bird, LayoutDashboard, Warehouse, Boxes, Egg, Wheat,
  Stethoscope, Wallet, Settings, LogOut, Menu, Thermometer, Bell, Table
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const nav = [
  { to: "/dashboard",  label: "Dashboard",      icon: LayoutDashboard },
  { to: "/register",   label: "Operations Register", icon: Table },
  { to: "/climate",    label: "Climate",         icon: Thermometer },
  { to: "/farms",      label: "Farms",           icon: Warehouse },
  { to: "/batches",    label: "Bird Batches",    icon: Boxes },
  { to: "/eggs",       label: "Egg Production",  icon: Egg },
  { to: "/feed",       label: "Feed",            icon: Wheat },
  { to: "/health",     label: "Health",          icon: Stethoscope },
  { to: "/alerts",     label: "Alerts",          icon: Bell },
  { to: "/finance",    label: "Finance",         icon: Wallet },
  { to: "/settings",   label: "Settings",        icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, roles, signOut } = useAuth();
  const nav2 = useNavigate();
  const [open, setOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    nav2({ to: "/auth", replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex md:flex-col">
        <SidebarInner path={path} onNav={() => {}} email={user?.email} roles={roles} onSignOut={handleSignOut} />
      </aside>


      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-3 border-b border-border bg-background/80 px-4 pb-3 backdrop-blur md:px-8">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="size-11 md:hidden" aria-label="Open navigation"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[min(18rem,90vw)] border-sidebar-border bg-sidebar p-0 text-sidebar-foreground md:hidden" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarInner path={path} onNav={() => setOpen(false)} email={user?.email} roles={roles} onSignOut={handleSignOut} />
            </SheetContent>
          </Sheet>
          <span className="font-semibold md:hidden">POULTRA</span>
          <div className="flex-1" />
          <div className="hidden text-sm text-muted-foreground sm:block">{user?.email}</div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}

function SidebarInner({ path, onNav, email, roles, onSignOut }: { path: string; onNav: () => void; email?: string; roles: string[]; onSignOut: () => void; }) {
  return (
    <div className="flex h-full min-h-0 flex-col pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-between p-5">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-primary text-primary-foreground shadow-elegant"><Bird className="h-5 w-5" /></div>
          <span className="font-display text-lg font-semibold">POULTRA</span>
        </div>
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {nav.map((item) => {
          const active = path === item.to || path.startsWith(item.to + "/");
          return (
            <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined} onClick={onNav} className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}>
              <item.icon className="h-4 w-4" /> {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg bg-sidebar-accent/40 p-3 text-xs">
          <div className="truncate font-medium text-sidebar-accent-foreground">{email}</div>
          <div className="mt-0.5 text-sidebar-foreground/70">{roles.join(", ") || "no role"}</div>
        </div>
        <Button variant="ghost" className="mt-2 w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" onClick={onSignOut}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
